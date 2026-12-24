import { generateHTML } from '@tiptap/html';
import type { Editor } from '@tiptap/react';
import type { DocJSON, DocNode, MarkJSON, OutlineItem, StyleDef } from '../types';
import { buildExtensions } from './editorSetup';
import { runtime } from './runtime';
import { DEFAULT_STYLES, rawDoc } from './defaults';
import { setSearchDecorations } from './editorExtensions';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/* ---------------------------------------------------------------- */
/* Extraction helpers                                                */
/* ---------------------------------------------------------------- */

export function nodeText(node: DocNode | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'docField' || node.type === 'mergeField' || node.type === 'crossRef' || node.type === 'citation' || node.type === 'noteRef') return '';
  if (node.type === 'toc' || node.type === 'indexBlock') return '';
  if (node.type === 'equation') return node.attrs?.latex || '';
  return (node.content || []).map(nodeText).join('');
}

export function docToText(doc: DocJSON | null | undefined, opts: { lists?: boolean; tables?: boolean } = {}): string {
  if (!doc) return '';
  const { lists = true, tables = true } = opts;
  const lines: string[] = [];
  let orderedCounter = 0;
  const walkBlock = (node: DocNode, depth = 0, prefix = '') => {
    switch (node.type) {
      case 'heading': {
        const prefixMarks = '#'.repeat(Math.min(9, Math.max(1, Number(node.attrs?.level) || 1)));
        lines.push(`${prefixMarks} ${nodeText(node)}`);
        orderedCounter = 0;
        break;
      }
      case 'paragraph': {
        let value = nodeText(node);
        if (node.attrs?.wrdStyle === 'title') value = value;
        lines.push(prefix + value);
        orderedCounter = 0;
        break;
      }
      case 'bulletList': {
        for (const item of node.content || []) {
          const paras = (item.content || []).filter((c) => c.type === 'paragraph');
          const nested = (item.content || []).filter((c) => c.type !== 'paragraph');
          paras.forEach((para, idx) => {
            if (lists) lines.push(`${'  '.repeat(depth)}${idx === 0 ? '• ' : '  '}${nodeText(para)}`);
            else lines.push(nodeText(para));
          });
          if (lists) nested.forEach((n) => walkBlock(n, depth + 1));
        }
        break;
      }
      case 'orderedList': {
        let n = Number(node.attrs?.start) || 1;
        for (const item of node.content || []) {
          const paras = (item.content || []).filter((c) => c.type === 'paragraph');
          const nested = (item.content || []).filter((c) => c.type !== 'paragraph');
          paras.forEach((para, idx) => {
            if (lists) lines.push(`${'  '.repeat(depth)}${idx === 0 ? `${n}. ` : '   '}${nodeText(para)}`);
            else lines.push(nodeText(para));
          });
          n += 1;
          if (lists) nested.forEach((nestedNode) => walkBlock(nestedNode, depth + 1));
        }
        break;
      }
      case 'blockquote':
        lines.push(...(node.content || []).map((c) => `> ${nodeText(c)}`));
        break;
      case 'codeBlock':
        lines.push(nodeText(node));
        break;
      case 'table': {
        if (tables) {
          for (const row of node.content || []) {
            lines.push(
              (row.content || [])
                .map((cell) => (cell.content || []).map((c) => nodeText(c)).join(' ').trim())
                .join('\t'),
            );
          }
        } else {
          for (const row of node.content || []) for (const cell of row.content || []) lines.push((cell.content || []).map(nodeText).join(' '));
        }
        break;
      }
      case 'textBox':
        for (const child of node.content || []) walkBlock(child, depth);
        break;
      case 'pageBreak':
        if (node.attrs?.type === 'section') lines.push('— sectie-einde —');
        break;
      case 'graphic':
        if (node.attrs?.kind === 'signature') lines.push(node.attrs?.text || 'Handtekening');
        else if (node.attrs?.text) lines.push(node.attrs.text);
        break;
      case 'toc':
        lines.push(node.attrs?.title || 'Inhoudsopgave');
        for (const e of node.attrs?.entries || []) lines.push(`${'  '.repeat(Math.max(0, (e.level || 1) - 1))}${e.text}${e.page ? `\t${e.page}` : ''}`);
        break;
      case 'indexBlock':
        lines.push(node.attrs?.title || 'Index');
        for (const e of node.attrs?.entries || []) lines.push(`${e.term}, ${(e.pages || []).join(', ')}`);
        break;
      default:
        if (node.content) {
          for (const child of node.content) {
            if (child.type === 'table' || child.type === 'paragraph' || child.type === 'heading' || child.type === 'bulletList' || child.type === 'orderedList' || child.type === 'pageBreak' || child.type === 'toc' || child.type === 'textBox' || child.type === 'graphic' || child.type === 'blockquote' || child.type === 'codeBlock' || child.type === 'indexBlock') {
              walkBlock(child, depth);
            } else if (child.content) {
              const t = nodeText(child);
              if (t) lines.push(t);
            }
          }
        }
    }
  };
  for (const node of doc.content || []) walkBlock(node);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
}

export function countWordsInText(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

export function getDocTextPlain(doc: DocJSON | null | undefined): string {
  if (!doc) return '';
  return docToText(doc, { lists: false, tables: true });
}

export function countWords(doc: DocJSON | null | undefined, notes: { text: string }[] = []): number {
  const main = countWordsInText(docToText(doc, { lists: false, tables: true }));
  const noteWords = notes.reduce((sum, n) => sum + countWordsInText(n.text), 0);
  return main + noteWords;
}

export function getDocStats(doc: DocJSON, notes: { text: string }[] = []) {
  const text = docToText(doc, { lists: false });
  const words = countWords(doc, notes);
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const paragraphs = countParagraphs(doc);
  const readingMinutes = Math.max(1, Math.ceil(words / 200));
  return { words, characters, charactersNoSpaces, paragraphs, readingMinutes, pages: 1 };
}

export function countParagraphs(node: DocNode): number {
  let count = 0;
  if (node.type === 'paragraph' || node.type === 'heading') return nodeText(node).trim() ? 1 : 0;
  if (node.type === 'listItem') return (node.content || []).reduce((s, c) => s + Math.max(1, countParagraphs(c)), 0);
  if (node.content) {
    for (const child of node.content) count += countParagraphs(child);
  }
  return count;
}

export function selectedText(editor: Editor | null): string {
  if (!editor) return '';
  const { from, to } = editor.state.selection;
  if (from === to) return '';
  return editor.state.doc.textBetween(from, to, ' ');
}

/* ---------------------------------------------------------------- */
/* Headings / outline                                                */
/* ---------------------------------------------------------------- */

export function getOutline(doc: DocJSON): OutlineItem[] {
  const items: OutlineItem[] = [];
  let offset = 0;
  const seen: Record<string, number> = {};
  (doc.content || []).forEach((node, index) => {
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level) || 1;
      const text = nodeText(node).trim() || `Kop ${level}`;
      const base = `h-${text.toLowerCase().replace(/[^a-z0-9à-ÿ]+/gi, '-').replace(/^-|-$/g, '') || index}`;
      seen[base] = (seen[base] || 0) + 1;
      const id = seen[base] > 1 ? `${base}-${seen[base]}` : base;
      items.push({ level, text, pos: offset, id, page: runtime.headingPages[String(offset)] });
    }
    offset += 1 + (node.content ? JSON.stringify(node).length : 0) * 0; // recalculated below with real nodeSize
  });
  return items;
}

/** Accurate outline using ProseMirror positions. */
export function getEditorOutline(editor: Editor | null): OutlineItem[] {
  if (!editor) return [];
  const items: OutlineItem[] = [];
  const seen: Record<string, number> = {};
  editor.state.doc.forEach((node, offset, index) => {
    if (node.type.name === 'heading') {
      const level = Number(node.attrs.level) || 1;
      const text = node.textContent.trim() || `Kop ${level}`;
      const base = `h-${text.toLowerCase().replace(/[^a-z0-9à-ÿ]+/gi, '-').replace(/^-|-$/g, '') || index}`;
      seen[base] = (seen[base] || 0) + 1;
      const id = seen[base] > 1 ? `${base}-${seen[base]}` : base;
      items.push({ level, text, pos: offset, id, page: runtime.headingPages[String(offset)] });
    }
  });
  return items;
}

/* ---------------------------------------------------------------- */
/* Refresh custom node labels                                        */
/* ---------------------------------------------------------------- */

export function refreshRuntimeLabels(editor: Editor | null, opts: { fields?: boolean; merge?: boolean; notes?: boolean } = {}) {
  if (!editor || editor.isDestroyed) return;
  const dom = editor.view.dom as HTMLElement;
  if (opts.notes) {
    dom.querySelectorAll<HTMLElement>('.note-ref[data-note-id]').forEach((el) => {
      const id = el.dataset.noteId || '';
      const type = (el.dataset.noteType as 'footnote' | 'endnote') || 'footnote';
      el.textContent = String(requireNoteNumber(id, type));
    });
  }
  if (opts.fields) {
    dom.querySelectorAll<HTMLElement>('.doc-field[data-doc-field]').forEach((el) => {
      const name = el.dataset.docField || '';
      const value = resolveField(name);
      el.textContent = value;
    });
  }
  if (opts.merge) {
    dom.querySelectorAll<HTMLElement>('.merge-field[data-merge-field]').forEach((el) => {
      const field = el.dataset.mergeField || '';
      el.textContent = requireMergeValue(field);
    });
  }
  dom.querySelectorAll<HTMLElement>('.comment-mark[data-comment-id]').forEach((el) => {
    const id = el.dataset.commentId || '';
    const resolved = runtime.commentResolved?.[id];
    el.classList.toggle('is-resolved', !!resolved);
  });
}

import { docFieldValue, mergeValue, noteNumber } from './runtime';
const requireNoteNumber = (id: string, type: 'footnote' | 'endnote') => noteNumber(id, type);
const resolveField = (name: string) => docFieldValue(name);
const requireMergeValue = (field: string) => (runtime.mergePreview ? mergeValue(field) : `«${field}»`);

/* ---------------------------------------------------------------- */
/* Word count & html helpers                                         */
/* ---------------------------------------------------------------- */

export function docJsonToHtml(doc: DocJSON | null | undefined): string {
  if (!doc) return '';
  try {
    return generateHTML(doc as any, buildExtensions());
  } catch {
    return `<p>${escapeHtml(docToText(doc))}</p>`;
  }
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/* ---------------------------------------------------------------- */
/* Search & replace                                                  */
/* ---------------------------------------------------------------- */

export interface MatchRange {
  from: number;
  to: number;
  text: string;
  context: string;
  paragraph: number;
}

export function findMatches(editor: Editor | null, query: string, caseSensitive = false): MatchRange[] {
  if (!editor || !query) return [];
  const results: MatchRange[] = [];
  const needle = caseSensitive ? query : query.toLocaleLowerCase();
  let paraIndex = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text) {
      const hay = caseSensitive ? node.text : node.text.toLocaleLowerCase();
      let idx = hay.indexOf(needle);
      while (idx !== -1) {
        results.push({
          from: pos + idx,
          to: pos + idx + query.length,
          text: node.text.slice(idx, idx + query.length),
          context: node.text.slice(Math.max(0, idx - 28), Math.min(node.text.length, idx + query.length + 34)),
          paragraph: paraIndex,
        });
        idx = hay.indexOf(needle, idx + Math.max(1, query.length));
      }
    }
    return true;
  });
  if (!editor.state.doc.textContent.length) return [];
  return results;
}

export function applySearchDecorations(editor: Editor | null, matches: MatchRange[], activeIndex = 0) {
  if (!editor || editor.isDestroyed) return;
  const decos = matches.map((m, i) =>
    Decoration.inline(m.from, m.to, { class: i === activeIndex ? 'search-match search-match-active' : 'search-match' }),
  );
  setSearchDecorations(editor, DecorationSet.create(editor.state.doc, decos));
}

export function scrollToSelection(editor: Editor | null, from: number, to = from) {
  if (!editor) return;
  try {
    editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
    const dom = editor.view.domAtPos(from).node;
    const el = (dom.nodeType === 1 ? dom : dom.parentElement) as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch {
    /* ignore invalid positions */
  }
}

export function replaceMatch(editor: Editor, match: MatchRange, replacement: string) {
  editor.chain().focus().insertContentAt({ from: match.from, to: match.to }, replacement).run();
}

export function replaceAllMatches(editor: Editor, matches: MatchRange[], replacement: string): number {
  if (!matches.length) return 0;
  const { tr } = editor.state;
  for (let i = matches.length - 1; i >= 0; i--) {
    tr.insertText(replacement, matches[i].from, matches[i].to);
  }
  editor.view.dispatch(tr);
  return matches.length;
}

/* ---------------------------------------------------------------- */
/* Style application                                                 */
/* ---------------------------------------------------------------- */

export function styleMarksFromDef(style: StyleDef): MarkJSON[] {
  const marks: MarkJSON[] = [];
  if (style.bold) marks.push({ type: 'bold' });
  if (style.italic) marks.push({ type: 'italic' });
  if (style.underline) marks.push({ type: 'underline' });
  const textStyleAttrs: Record<string, any> = {};
  if (style.fontFamily) textStyleAttrs.fontFamily = style.fontFamily;
  if (style.color) textStyleAttrs.color = style.color;
  if (Object.keys(textStyleAttrs).length) marks.push({ type: 'textStyle', attrs: textStyleAttrs });
  if (style.fontSize) marks.push({ type: 'fontSize', attrs: { size: style.fontSize } });
  return marks;
}

export function applyParagraphStyle(editor: Editor, style: StyleDef) {
  const marks = styleMarksFromDef(style);
  const attrs: Record<string, any> = {
    wrdStyle: style.id,
    lineHeight: style.lineHeight ?? null,
    spaceBefore: style.spaceBefore ?? null,
    spaceAfter: style.spaceAfter ?? null,
    ...(style.align ? { textAlign: style.align } : {}),
    ...(style.background ? { shading: style.background } : {}),
    ...(style.border ? { border: true } : {}),
  };
  const chain = editor.chain().focus();
  if (style.kind === 'heading' && style.headingLevel) {
    chain.setHeading({ level: style.headingLevel as any }).updateAttributes('heading', attrs).unsetAllMarks();
  } else {
    chain.setParagraph().updateAttributes('paragraph', attrs).unsetAllMarks();
  }
  marks.forEach((m) => chain.setMark(m.type, m.attrs));
  chain.run();
}

/** Update all blocks that use a style after its definition changes. */
export function updateStyleInDocument(editor: Editor, style: StyleDef) {
  const { state } = editor;
  const { tr, schema } = state;
  const markTypesToReset = ['bold', 'italic', 'underline', 'textStyle', 'fontSize'].map((n) => schema.marks[n]).filter(Boolean);
  const newMarks: any[] = [];
  if (style.bold) newMarks.push(schema.marks.bold.create());
  if (style.italic) newMarks.push(schema.marks.italic.create());
  if (style.underline) newMarks.push(schema.marks.underline.create());
  const tsAttrs: Record<string, any> = {};
  if (style.fontFamily) tsAttrs.fontFamily = style.fontFamily;
  if (style.color) tsAttrs.color = style.color;
  if (Object.keys(tsAttrs).length && schema.marks.textStyle) newMarks.push(schema.marks.textStyle.create(tsAttrs));
  if (style.fontSize && schema.marks.fontSize) newMarks.push(schema.marks.fontSize.create({ size: style.fontSize }));
  state.doc.descendants((node, pos) => {
    if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return;
    if (node.attrs.wrdStyle !== style.id) return;
    const from = pos + 1;
    const to = pos + node.nodeSize - 1;
    if (to > from) {
      markTypesToReset.forEach((mt) => tr.removeMark(from, to, mt));
      newMarks.forEach((mark) => tr.addMark(from, to, mark));
    }
    tr.setNodeMarkup(pos, undefined, {
      ...node.attrs,
      textAlign: style.align ?? node.attrs.textAlign,
      lineHeight: style.lineHeight ?? node.attrs.lineHeight,
      spaceBefore: style.spaceBefore ?? node.attrs.spaceBefore,
      spaceAfter: style.spaceAfter ?? node.attrs.spaceAfter,
      shading: style.background ?? node.attrs.shading,
      border: style.border ?? node.attrs.border,
    });
  });
  editor.view.dispatch(tr);
}

export function ensureStyles(styles: StyleDef[] | undefined | null): StyleDef[] {
  const list = styles?.length ? styles : DEFAULT_STYLES;
  const merged = [...list];
  for (const def of DEFAULT_STYLES) {
    if (!merged.find((s) => s.id === def.id)) merged.push(def);
  }
  return merged;
}

/* ---------------------------------------------------------------- */
/* Notes / comments / changes                                        */
/* ---------------------------------------------------------------- */

export function deleteNoteRefs(editor: Editor | null, noteId: string) {
  if (!editor) return;
  const { tr, doc } = editor.state;
  const positions: { from: number; to: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'noteRef' && node.attrs.id === noteId) positions.push({ from: pos, to: pos + node.nodeSize });
  });
  for (let i = positions.length - 1; i >= 0; i--) tr.delete(positions[i].from, positions[i].to);
  if (positions.length) editor.view.dispatch(tr);
}

export function removeMarkById(editor: Editor | null, markName: string, id: string) {
  if (!editor) return;
  const { tr, doc } = editor.state;
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const mark = node.marks.find((m) => m.type.name === markName && m.attrs.id === id);
    if (mark) tr.removeMark(pos, pos + node.nodeSize, mark);
  });
  if (tr.docChanged) editor.view.dispatch(tr);
}

export interface TrackedChange {
  id: string;
  kind: 'insertion' | 'deletion';
  text: string;
  author: string;
  date: string;
  from: number;
  to: number;
}

export function getTrackedChanges(editor: Editor | null): TrackedChange[] {
  if (!editor) return [];
  const list: TrackedChange[] = [];
  const seen = new Set<string>();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const mark of node.marks) {
      if (mark.type.name === 'insertion' || mark.type.name === 'deletion') {
        const id = mark.attrs.id || `${mark.type.name}-${list.length}`;
        const existing = list.find((c) => c.id === id);
        if (existing) {
          existing.text += node.text;
          existing.to = pos + node.nodeSize;
        } else if (!seen.has(id)) {
          seen.add(id);
          list.push({ id, kind: mark.type.name, text: node.text || '', author: mark.attrs.author || '', date: mark.attrs.date || '', from: pos, to: pos + node.nodeSize });
        }
      }
    }
  });
  return list;
}

export function resolveTrackedChanges(editor: Editor | null, action: 'accept' | 'reject', onlyId?: string) {
  if (!editor) return;
  const { state } = editor;
  const { tr, schema } = state;
  const deletions: { from: number; to: number; id: string }[] = [];
  const insertions: { from: number; to: number; id: string }[] = [];
  const markRemovals: { from: number; to: number; mark: any }[] = [];
  state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const mark of node.marks) {
      if (mark.type.name !== 'insertion' && mark.type.name !== 'deletion') continue;
      const id = mark.attrs.id || '';
      if (onlyId && id !== onlyId) continue;
      markRemovals.push({ from: pos, to: pos + node.nodeSize, mark });
      const record = { from: pos, to: pos + node.nodeSize, id };
      if (mark.type.name === 'deletion') deletions.push(record);
      else insertions.push(record);
    }
  });
  // Remove tracking marks first.
  for (const r of markRemovals) tr.removeMark(r.from, r.to, r.mark);
  // Collect ranges to delete; merge adjacent ranges.
  const ranges = action === 'accept' ? deletions : insertions;
  const toDelete: { from: number; to: number }[] = [];
  for (let i = 0; i < ranges.length; i++) {
    const cur = ranges[i];
    for (const d of deletions) {
      if (onlyId && d.id !== onlyId) continue;
      if (d.id === cur.id) toDelete.push({ from: d.from, to: d.to });
    }
    for (const ins of insertions) {
      if (onlyId && ins.id !== onlyId) continue;
      if (ins.id === cur.id) toDelete.push({ from: ins.from, to: ins.to });
    }
  }
  const sorted = toDelete
    .filter((r, i, arr) => arr.findIndex((x) => x.from === r.from && x.to === r.to) === i)
    .sort((a, b) => b.from - a.from);
  for (const r of sorted) {
    try {
      if (r.to > r.from) tr.delete(r.from, r.to);
    } catch {
      /* ignore */
    }
  }
  if (tr.docChanged || markRemovals.length) editor.view.dispatch(tr);
  // Remove empty paragraphs that became empty after deleting tracked content.
  if (sorted.length) {
    const clean = editor.state.tr;
    const empties: number[] = [];
    editor.state.doc.forEach((node, offset) => {
      if (node.type.name === 'paragraph' && node.content.size === 0 && editor.state.doc.childCount > 1) empties.push(offset);
    });
    // Only clean trailing empty paragraphs if many were created.
    if (empties.length > 3) {
      editor.commands.command(({ tr: t }) => {
        for (let i = empties.length - 1; i >= 0; i--) {
          const pos = empties[i];
          const node = t.doc.nodeAt(pos);
          if (node && node.content.size === 0) {
            try {
              t.delete(pos, pos + node.nodeSize);
            } catch {
              /* ignore */
            }
          }
        }
        return true;
      });
    }
  }
}

/* ---------------------------------------------------------------- */
/* Cover page & helpers                                              */
/* ---------------------------------------------------------------- */

export function insertCoverPage(editor: Editor, title: string, subtitle: string, author: string) {
  const date = new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
  const content: DocNode[] = [
    { type: 'paragraph', attrs: { spaceBefore: 150, textAlign: 'center' }, content: [{ type: 'text', text: 'OPENWRITE', marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#3766f0' } }, { type: 'fontSize', attrs: { size: 11 } }] }] },
    { type: 'heading', attrs: { level: 1, wrdStyle: 'title', textAlign: 'center', spaceBefore: 10, spaceAfter: 12 }, content: [{ type: 'text', text: title || 'Documenttitel', marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { fontFamily: 'Georgia', color: '#14265c' } }, { type: 'fontSize', attrs: { size: 36 } }] }] },
    { type: 'paragraph', attrs: { textAlign: 'center', spaceAfter: 150, wrdStyle: 'subtitle' }, content: [{ type: 'text', text: subtitle || 'Ondertitel van het document', marks: [{ type: 'textStyle', attrs: { color: '#51607a' } }, { type: 'fontSize', attrs: { size: 15 } }] }] },
    { type: 'paragraph', attrs: { textAlign: 'center', spaceAfter: 4 }, content: [{ type: 'text', text: author || 'Auteur', marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#1f2937' } }] }] },
    { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: date, marks: [{ type: 'textStyle', attrs: { color: '#64748b' } }, { type: 'fontSize', attrs: { size: 10.5 } }] }] },
    { type: 'pageBreak', attrs: { type: 'page' } },
  ];
  const first = editor.state.doc.firstChild;
  editor.chain().focus().insertContentAt(0, content).run();
  if (first) {
    // Move original first paragraph after the cover page.
    const insertAt = content.reduce((sum, n) => sum + (n.type === 'pageBreak' ? 1 : 1 + JSON.stringify(n).length * 0), 0);
    void insertAt;
  }
}

export function uniqId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadImageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') return resolve({ width: 480, height: 320 });
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 480, height: img.naturalHeight || 320 });
    img.onerror = () => resolve({ width: 480, height: 320 });
    img.src = src;
  });
}

export async function insertImageFile(editor: Editor, file: File | Blob, attrs: Record<string, any> = {}) {
  const dataUrl = await fileToDataUrl(file);
  const size = await loadImageSize(dataUrl);
  const maxW = 440;
  const ratio = size.width ? Math.min(1, maxW / size.width) : 1;
  const width = Math.round(size.width * ratio);
  const height = Math.round(size.height * ratio);
  (editor.chain().focus() as any)
    .setImage({
      src: dataUrl,
      alt: (file as File).name ? (file as File).name.replace(/\.[^.]+$/, '') : 'Afbeelding',
      width,
      height,
      wrap: 'inline',
      ...attrs,
    })
    .run();
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Bestand lezen mislukt.'));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:${mime};base64,${btoa(bin)}`;
}

export function ensureDoc(doc: any): DocJSON {
  if (doc && doc.type === 'doc' && Array.isArray(doc.content)) return doc;
  return rawDoc([{ type: 'paragraph' }]);
}

export function getStyle(styles: StyleDef[], id: string | null | undefined): StyleDef | undefined {
  return styles.find((s) => s.id === id);
}
