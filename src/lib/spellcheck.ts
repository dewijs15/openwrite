import nspell from 'nspell';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Editor } from '@tiptap/react';
import type { SpellIssue } from '../types';
import { setSpellDecorations } from './editorExtensions';

export type SpellLang = 'nl-NL' | 'en-US' | 'en-GB';

interface LoadedDict {
  spell: ReturnType<typeof nspell>;
  lang: SpellLang;
}

const cache: Record<string, Promise<LoadedDict>> = {};
const WORD_RE = /[\p{L}][\p{L}'’\-]*[\p{L}]|[\p{L}]{2,}/gu;

async function fetchText(path: string): Promise<string> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Woordenlijst ${path} niet gevonden (${res.status}).`);
  return res.text();
}

export async function loadDictionary(lang: SpellLang, fetcher: (path: string) => Promise<string> = fetchText): Promise<LoadedDict> {
  const key = lang.startsWith('nl') ? 'nl' : 'en';
  if (!cache[key]) {
    cache[key] = (async () => {
      const [aff, dic] = await Promise.all([fetcher(`/dictionaries/${key}.aff`), fetcher(`/dictionaries/${key}.dic`)]);
      return { spell: nspell(aff, dic), lang } as LoadedDict;
    })();
  }
  return cache[key];
}

/** Creates an in-memory Hunspell checker directly from strings (used by tests and offline callers). */
export function createChecker(aff: string, dic: string): ReturnType<typeof nspell> {
  return nspell(aff, dic);
}

export function clearDictionaryCache(): void {
  for (const key of Object.keys(cache)) delete cache[key];
}

interface TextSegment {
  text: string;
  from: number;
  paragraph: number;
}

function collectTextSegments(editor: Editor): TextSegment[] {
  const segments: TextSegment[] = [];
  let para = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') para += 1;
    if (node.isText && node.text) segments.push({ text: node.text, from: pos, paragraph: para });
    return true;
  });
  return segments;
}

export function findSpellingIssues(editor: Editor, checker: ReturnType<typeof nspell>, opts: { customWords?: string[]; ignored?: string[] } = {}): SpellIssue[] {
  const issues: SpellIssue[] = [];
  const custom = new Set((opts.customWords || []).map((w) => w.toLowerCase()));
  const ignored = new Set((opts.ignored || []).map((w) => w.toLowerCase()));
  const segments = collectTextSegments(editor);
  const seenPerParagraph = new Set<string>();

  for (const seg of segments) {
    WORD_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = WORD_RE.exec(seg.text))) {
      const word = m[0];
      const clean = word.replace(/^['’\-]+|['’\-]+$/g, '');
      if (clean.length < 2) continue;
      // Skip abbreviations, acronyms, Roman numerals and words with digits.
      if (/^[A-Z]{2,}$/.test(clean)) continue;
      if (/^[IVXLCDM]+$/.test(clean)) continue;
      if (/\d/.test(clean)) continue;
      // Strip trailing possessive 's for English.
      const candidates = [clean];
      if (/['’]s$/i.test(clean)) candidates.push(clean.slice(0, -2));
      const lower = clean.toLowerCase();
      if (custom.has(lower) || ignored.has(lower)) continue;
      const ok = candidates.some((c) => {
        try {
          return checker.correct(c) || checker.correct(c.toLowerCase());
        } catch {
          return true;
        }
      });
      if (ok) continue;
      const key = `${seg.paragraph}:${clean.toLowerCase()}:${m.index}`;
      if (seenPerParagraph.has(key)) continue;
      seenPerParagraph.add(key);
      let suggestions: string[] = [];
      try {
        suggestions = Array.from(new Set(checker.suggest(clean).map((s) => s.trim()).filter((s) => s && s.toLowerCase() !== lower))).slice(0, 6);
      } catch {
        suggestions = [];
      }
      const contextStart = Math.max(0, m.index - 26);
      const contextEnd = Math.min(seg.text.length, m.index + word.length + 30);
      issues.push({
        word: clean,
        from: seg.from + m.index,
        to: seg.from + m.index + word.length,
        suggestions,
        context: seg.text.slice(contextStart, contextEnd).trim(),
        paragraph: seg.paragraph,
      });
    }
  }
  return issues;
}

export function applySpellDecorations(editor: Editor | null, issues: SpellIssue[]): void {
  if (!editor || editor.isDestroyed) return;
  const docSize = editor.state.doc.content.size;
  const decos = issues
    .filter((i) => i.from >= 0 && i.to <= docSize && i.to > i.from)
    .map((i) => Decoration.inline(i.from, i.to, { class: 'spell-error', 'data-spell-word': i.word }));
  try {
    setSpellDecorations(editor, DecorationSet.create(editor.state.doc, decos));
  } catch {
    /* ignore stale positions */
  }
}

/* ---------------------------------------------------------------- */
/* Rule-based grammar checks                                         */
/* ---------------------------------------------------------------- */

export interface GrammarIssue {
  kind: string;
  message: string;
  excerpt: string;
  from: number;
  to: number;
  replacement?: string;
}

export function findGrammarIssues(editor: Editor, language: SpellLang = 'nl-NL'): GrammarIssue[] {
  const issues: GrammarIssue[] = [];
  const seen = new Set<string>();
  const push = (issue: GrammarIssue) => {
    const key = `${issue.kind}:${issue.from}:${issue.to}`;
    if (!seen.has(key)) {
      seen.add(key);
      issues.push(issue);
    }
  };
  let paraIndex = 0;
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return true;
    const text = node.text;
    const test = (kind: string, regex: RegExp, message: string, fix?: (m: RegExpExecArray) => string) => {
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text))) {
        if (m[0].length === 0) {
          regex.lastIndex += 1;
          continue;
        }
        push({ kind, message, excerpt: text.slice(Math.max(0, m.index - 20), Math.min(text.length, m.index + m[0].length + 28)).trim(), from: pos + m.index, to: pos + m.index + m[0].length, replacement: fix ? fix(m) : undefined });
      }
    };
    test('double-space', /(?<=\S) {2,}(?=\S)/g, 'Dubbele spatie gevonden.', () => ' ');
    test('space-before-punct', / +([,.;:!?])/g, 'Spatie vóór leesteken.', (m) => m[1]);
    test('missing-space', /([,;:])(?=[A-Za-zÀ-ÿ])/g, 'Spatie na leesteken ontbreekt.', (m) => `${m[1]} `);
    test('repeated-word', /\b([\p{L}]{2,})\s+\1\b/giu, 'Hetzelfde woord staat twee keer achter elkaar.', (m) => m[1]);
    if (node.marks.some((mk) => mk.type.name === 'link')) return true;
    void paraIndex;
    return true;
  });

  // Sentence-level checks across paragraph text
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return;
    const text = node.textContent;
    if (!text) return;
    paraIndex += 1;
    // Repeated word across inline marks
    const rep = /\b([\p{L}]{2,})\s+\1\b/giu;
    let m: RegExpExecArray | null;
    while ((m = rep.exec(text))) {
      // Approximate position: only safe when paragraph has no non-text inline atoms.
      if (editor.state.doc.resolve(pos + 1).node().type.name === node.type.name) {
        const offsetInPara = m.index;
        push({ kind: 'repeated-word', message: 'Hetzelfde woord staat twee keer achter elkaar.', excerpt: text.slice(Math.max(0, m.index - 20), Math.min(text.length, m.index + m[0].length + 24)).trim(), from: pos + 1 + offsetInPara, to: pos + 1 + offsetInPara + m[0].length, replacement: m[1] });
      }
    }
    // Capitalisation after sentence-ending punctuation
    const cap = /([.!?]\s+)([a-zà-ÿ])/g;
    while ((m = cap.exec(text))) {
      const from = pos + 1 + m.index + m[1].length;
      push({ kind: 'capitalisation', message: 'Begin een nieuwe zin met een hoofdletter.', excerpt: text.slice(Math.max(0, m.index - 18), Math.min(text.length, m.index + m[0].length + 24)).trim(), from, to: from + 1, replacement: m[2].toUpperCase() });
    }
    // Lowercase first letter of paragraph
    if (text.length > 3 && /^[a-zà-ÿ]/.test(text) && !/^[a-z]+$/.test(text.split(/\s/)[0] || '')) {
      push({ kind: 'capitalisation', message: 'Begin de alinea met een hoofdletter.', excerpt: text.slice(0, 48), from: pos + 1, to: pos + 2, replacement: text[0].toUpperCase() });
    }
    // "ik" lowercase in Dutch
    if (language.startsWith('nl')) {
      const ik = /(^|[\s(])ik(?=[\s,.;:!?)]|$)/g;
      while ((m = ik.exec(text))) {
        const idx = m.index + m[1].length;
        const from = pos + 1 + idx;
        push({ kind: 'capitalisation', message: 'Schrijf “ik” met een hoofdletter als het om uzelf gaat (tenzij het een citaat is).', excerpt: text.slice(Math.max(0, idx - 14), Math.min(text.length, idx + 24)).trim(), from, to: from + 2, replacement: 'Ik' });
      }
    }
  });
  return issues.sort((a, b) => a.from - b.from);
}
