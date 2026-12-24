import type { DocJSON, DocNode, DocPackage, MarkJSON, StyleDef } from '../types';
import { createDefaultPackage, DEFAULT_STYLES, hexNoHash, rawDoc } from './defaults';
import { docToText } from './editorUtils';

/* ------------------------------------------------------------------ */
/* RTF export                                                          */
/* ------------------------------------------------------------------ */

const FONT_TABLE: { name: string; family: string }[] = [
  { name: 'Calibri', family: 'swiss' },
  { name: 'Arial', family: 'swiss' },
  { name: 'Georgia', family: 'roman' },
  { name: 'Times New Roman', family: 'roman' },
  { name: 'Cambria', family: 'roman' },
  { name: 'Courier New', family: 'modern' },
  { name: 'Consolas', family: 'modern' },
  { name: 'Segoe UI', family: 'swiss' },
  { name: 'Verdana', family: 'swiss' },
  { name: 'Tahoma', family: 'swiss' },
  { name: 'Garamond', family: 'roman' },
  { name: 'Trebuchet MS', family: 'swiss' },
  { name: 'Aptos', family: 'swiss' },
];

function escRtf(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === '\\' || ch === '{' || ch === '}') out += `\\${ch}`;
    else if (ch === '\n') out += '\\line ';
    else if (ch === '\t') out += '\\tab ';
    else if (code < 128) out += ch;
    else if (code <= 0xffff) out += `\\u${code > 32767 ? code - 65536 : code}?`;
    else {
      // surrogate pair
      const high = Math.floor((code - 0x10000) / 0x400) + 0xd800;
      const low = ((code - 0x10000) % 0x400) + 0xdc00;
      out += `\\u${high - 65536}?\\u${low - 65536}?`;
    }
  }
  return out;
}

function findMark(marks: MarkJSON[] | undefined, type: string): MarkJSON | undefined {
  return marks?.find((m) => m.type === type);
}

function buildRtf(pkg: DocPackage): string {
  const colors: string[] = [];
  const colorIndex = (hex: string | undefined): number => {
    const clean = hexNoHash(hex || '');
    if (!clean) return 0;
    const idx = colors.indexOf(clean);
    if (idx >= 0) return idx + 1;
    colors.push(clean);
    return colors.length;
  };
  // Common colors first
  colorIndex('#000000');
  colorIndex('#1F2937');
  colorIndex('#3766F0');
  colorIndex('#1B3A8F');

  const fontIndex = (name: string | undefined): number => {
    if (!name) return 0;
    const idx = FONT_TABLE.findIndex((f) => f.name.toLowerCase() === name.toLowerCase());
    return idx >= 0 ? idx : 0;
  };

  const styleDef = (node: DocNode): Partial<StyleDef> => {
    let id = node.attrs?.wrdStyle;
    if (!id && node.type === 'heading') id = `heading${Math.min(9, Math.max(1, Number(node.attrs?.level) || 1))}`;
    return pkg.styles.find((s) => s.id === id) || DEFAULT_STYLES.find((s) => s.id === id) || DEFAULT_STYLES[0];
  };

  const body: string[] = [];

  const runRtf = (text: string, marks: MarkJSON[] | undefined, base: { font: number; sizeHalf: number; bold?: boolean; italic?: boolean; color?: number }): string => {
    let font = base.font;
    let size = base.sizeHalf;
    let bold = !!base.bold;
    let italic = !!base.italic;
    let underline = false;
    let strike = false;
    let sub = false;
    let sup = false;
    let color = base.color ?? 0;
    let highlight = 0;
    for (const m of marks || []) {
      if (m.type === 'bold') bold = true;
      else if (m.type === 'italic') italic = true;
      else if (m.type === 'underline') underline = true;
      else if (m.type === 'strike') strike = true;
      else if (m.type === 'subscript') sub = true;
      else if (m.type === 'superscript') sup = true;
      else if (m.type === 'fontSize' && m.attrs?.size) size = Math.round(Number(m.attrs.size) * 2);
      else if (m.type === 'textStyle') {
        if (m.attrs?.fontFamily) font = fontIndex(m.attrs.fontFamily);
        if (m.attrs?.color) color = colorIndex(m.attrs.color);
      } else if (m.type === 'highlight' && m.attrs?.color) highlight = colorIndex(m.attrs.color);
      else if (m.type === 'link') {
        underline = true;
        color = colorIndex('#2563EB');
      }
    }
    let ctrl = `\\f${font}\\fs${size}\\cf${color}`;
    if (bold) ctrl += '\\b';
    if (italic) ctrl += '\\i';
    if (underline) ctrl += '\\ul';
    if (strike) ctrl += '\\strike';
    if (sub) ctrl += '\\sub';
    if (sup) ctrl += '\\super';
    if (highlight) ctrl += `\\highlight${highlight}`;
    return `{${ctrl} ${escRtf(text)}}`;
  };

  const inlineRtf = (nodes: DocNode[] | undefined, base: { font: number; sizeHalf: number; bold?: boolean; italic?: boolean; color?: number }): string => {
    let out = '';
    for (const node of nodes || []) {
      if (node.type === 'text') out += runRtf(node.text || '', node.marks, base);
      else if (node.type === 'hardBreak') out += '\\line ';
      else if (node.type === 'image') out += `{${base.bold ? '\\b' : ''}\\i [Afbeelding: ${escRtf(node.attrs?.alt || 'afbeelding')}]}`;
      else if (node.type === 'docField') {
        const name = node.attrs?.name || '';
        if (name === 'pageNumber') out += '{\\field{\\*\\fldinst PAGE}{\\fldrslt 1}}';
        else if (name === 'totalPages') out += '{\\field{\\*\\fldinst NUMPAGES}{\\fldrslt 1}}';
        else out += `{${runRtf(name === 'author' ? pkg.metadata.author || 'Auteur' : name === 'fileName' ? pkg.name : new Date().toLocaleDateString('nl-NL'), undefined, base)}}`;
      } else if (node.type === 'mergeField') out += runRtf(`«${node.attrs?.field || ''}»`, undefined, base);
      else if (node.type === 'noteRef') out += `{\\super ${escRtf('[noot]')}}`;
      else if (node.type === 'equation') out += runRtf(` ${node.attrs?.latex || ''} `, [{ type: 'italic' }], base);
      else if (node.type === 'iconNode') out += runRtf('◆', undefined, base);
      else if (node.type === 'citation' || node.type === 'crossRef') out += runRtf(node.type === 'crossRef' ? node.attrs?.label || 'verwijzing' : '(bron)', undefined, base);
      else if (node.content) out += inlineRtf(node.content, base);
    }
    return out;
  };

  const paragraphRtf = (node: DocNode, extraPrefix = '', indentOverride?: number, listLevel = 0): string => {
    const a = node.attrs || {};
    const def = styleDef(node);
    const font = fontIndex(def.fontFamily);
    const sizeHalf = Math.round((Number(def.fontSize) || 11) * 2);
    const color = def.color ? colorIndex(def.color) : 0;
    const base = { font, sizeHalf, bold: !!def.bold || node.type === 'heading', italic: !!def.italic, color };
    const align = a.textAlign || def.align || 'left';
    const jc = align === 'center' ? '\\qc' : align === 'right' ? '\\qr' : align === 'justify' ? '\\qj' : '\\ql';
    const indent = indentOverride != null ? indentOverride : a.indent != null ? Number(a.indent) * 15 : 0;
    const first = a.firstLineIndent != null ? Number(a.firstLineIndent) * 15 : 0;
    const before = a.spaceBefore != null ? Number(a.spaceBefore) * 15 : def.spaceBefore != null ? def.spaceBefore * 15 : 0;
    const after = a.spaceAfter != null ? Number(a.spaceAfter) * 15 : def.spaceAfter != null ? def.spaceAfter * 15 : 0;
    let lh = 1.35;
    if (a.lineHeight != null) {
      if (typeof a.lineHeight === 'number') lh = a.lineHeight;
      else if (String(a.lineHeight).endsWith('px')) lh = parseFloat(String(a.lineHeight)) / ((Number(def.fontSize) || 11) * 1.333) || 1.3;
    } else if (def.lineHeight) lh = def.lineHeight;
    const sl = Math.round(lh * 240);
    let ctrl = `\\pard\\plain${jc}\\f${font}\\fs${sizeHalf}\\cf${color}\\li${Math.round(indent)}\\ri0\\fi${Math.round(first)}\\sb${Math.round(before)}\\sa${Math.round(after)}\\sl${sl}\\slmult1`;
    if (node.type === 'heading') ctrl += `\\outlinelevel${Math.max(0, Math.min(8, Number(a.level) - 1))}\\keepn`;
    if (a.border) ctrl += '\\brdrt\\brdrs\\brdrw10\\brsp40\\brdrb\\brdrs\\brdrw10\\brsp40';
    if (a.shading) ctrl += `\\cbpat${colorIndex(a.shading)}`;
    if (listLevel > 0) ctrl += `\\li${360 + listLevel * 360}`;
    return `{${ctrl} ${extraPrefix}${inlineRtf(node.content, base)}}\\par\n`;
  };

  const blockRtf = (node: DocNode, listLevel = 0): string => {
    switch (node.type) {
      case 'paragraph':
      case 'heading':
        return paragraphRtf(node);
      case 'bulletList':
      case 'orderedList': {
        let out = '';
        let n = Number(node.attrs?.start) || 1;
        for (const item of node.content || []) {
          let first = true;
          for (const child of item.content || []) {
            if (child.type === 'paragraph' || child.type === 'heading') {
              const prefix = first ? `\\bullet\\tab ` : '';
              const prefixText = first ? (node.type === 'orderedList' ? `${n}.\\tab ` : '\\bullet\\tab ') : '';
              let ctrl = paragraphRtf(child, '', 360 + listLevel * 360);
              if (first) {
                const bullet = node.type === 'orderedList' ? `${n}. ` : '• ';
                ctrl = paragraphRtf(child, escRtf(bullet), 360 + listLevel * 360, listLevel + 1);
              }
              out += ctrl;
              first = false;
              if (prefix) void prefix;
              if (prefixText) void prefixText;
            } else if (child.type === 'bulletList' || child.type === 'orderedList') {
              out += blockRtf(child, listLevel + 1);
            } else {
              out += blockRtf(child, listLevel);
            }
          }
          n += 1;
        }
        return out;
      }
      case 'blockquote':
        return (node.content || []).map((c) => paragraphRtf(c, '', 360)).join('');
      case 'codeBlock': {
        const text = (node.content || []).map((n) => n.text || '').join('');
        return `{\\pard\\plain\\f5\\fs19\\cf0\\sl240\\slmult1 ${escRtf(text)}}\\par\n`;
      }
      case 'horizontalRule':
        return `{\\pard\\plain\\brdrb\\brdrs\\brdrw10\\brsp20 \\par}\n`;
      case 'pageBreak':
        return '\\page\n';
      case 'table': {
        const rows = node.content || [];
        const colCount = Math.max(1, ...rows.map((r) => (r.content || []).reduce((s, c) => s + Math.max(1, Number(c.attrs?.colspan) || 1), 0)));
        const cellW = Math.floor(9000 / colCount);
        let out = '';
        for (const row of rows) {
          out += '\\trowd\\trgaph80\\trleft0';
          let col = 0;
          for (const cell of row.content || []) {
            const span = Math.max(1, Number(cell.attrs?.colspan) || 1);
            col += span;
            out += `\\cellx${col * cellW}`;
          }
          out += '\n';
          for (const cell of row.content || []) {
            out += '\\pard\\intbl ';
            const blocks = cell.content || [];
            blocks.forEach((b, idx) => {
              if (b.type === 'paragraph' || b.type === 'heading') {
                const base = { font: 0, sizeHalf: 21, bold: cell.type === 'tableHeader', color: colorIndex('#1F2937') };
                out += inlineRtf(b.content, base);
                if (idx < blocks.length - 1) out += '\\par ';
              } else {
                out += escRtf(plainText(b));
              }
            });
            out += '\\cell\n';
          }
          out += '\\row\n';
        }
        return out;
      }
      case 'toc': {
        let out = `{\\pard\\plain\\b\\fs32\\cf${colorIndex('#1B3A8F')} ${escRtf(node.attrs?.title || 'Inhoudsopgave')}}\\par\n`;
        for (const e of node.attrs?.entries || []) {
          out += `{\\pard\\plain\\li${Math.max(0, (e.level || 1) - 1) * 360}\\fs22 ${escRtf(e.text)}${e.page ? `\\tab ${e.page}` : ''}}\\par\n`;
        }
        return out;
      }
      case 'indexBlock': {
        let out = `{\\pard\\plain\\b\\fs28 ${escRtf(node.attrs?.title || 'Index')}}\\par\n`;
        for (const e of node.attrs?.entries || []) out += `{\\pard\\plain\\fs22 ${escRtf(`${e.term}, ${(e.pages || []).join(', ')}`)}}\\par\n`;
        return out;
      }
      case 'textBox':
        return (node.content || []).map((c) => paragraphRtf(c, '', 720)).join('');
      case 'graphic': {
        if (node.attrs?.kind === 'chart') {
          const data = node.attrs?.data || {};
          const labels: string[] = data.labels || [];
          const values: number[] = data.values || [];
          return `{\\pard\\plain\\b ${escRtf('Grafiek')}}\\par\n` + labels.map((l, i) => `{\\pard\\plain\\li360 ${escRtf(`${l}: ${values[i] ?? 0}`)}}\\par\n`).join('');
        }
        if (node.attrs?.kind === 'signature') return `{\\pard\\plain ${escRtf('_____________________________')}}\\par\n{\\pard\\plain\\b ${escRtf(node.attrs?.text || 'Handtekening')}}\\par\n`;
        return `{\\pard\\plain\\i ${escRtf(node.attrs?.text || `[Vorm: ${node.attrs?.shape || 'vorm'}]`)}}\\par\n`;
      }
      default: {
        if (node.content) return node.content.map((c) => blockRtf(c, listLevel)).join('');
        return '';
      }
    }
  };

  const plainText = (n: DocNode): string => {
    if (n.type === 'text') return n.text || '';
    if (n.type === 'hardBreak') return ' ';
    return (n.content || []).map(plainText).join('');
  };

  for (const node of pkg.doc.content || []) body.push(blockRtf(node));

  const header = pkg.headersFooters.headerDefault;
  const footer = pkg.headersFooters.footerDefault;
  let special = '';
  if (header && (header.content || []).some((b) => b.content?.length)) {
    special += `{\\header\\pard\\plain\\qc\\fs18 ${escRtf(docToText(header, { lists: false }))}\\par}\n`;
  }
  if (footer && (footer.content || []).some((b) => b.content?.length)) {
    const txt = docToText(footer, { lists: false });
    special += `{\\footer\\pard\\plain\\qc\\fs18 ${escRtf(txt).replace(/1 van 1/g, '')}{\\field{\\*\\fldinst PAGE}{\\fldrslt 1}} van {\\field{\\*\\fldinst NUMPAGES}{\\fldrslt 1}}\\par}\n`;
  }

  const fontTable = `{\\fonttbl${FONT_TABLE.map((f, i) => `{\\f${i}\\fnil\\fcharset0 ${f.name};}`).join('')}}`;
  const colorTable = `{\\colortbl ;${colors.map((c) => `\\red${parseInt(c.slice(0, 2), 16)}\\green${parseInt(c.slice(2, 4), 16)}\\blue${parseInt(c.slice(4, 6), 16)};`).join('')}}`;
  return `{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1\n${fontTable}\n${colorTable}\n\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\n${special}${body.join('')}}`;
}

export function exportRtf(pkg: DocPackage): { text: string; bytes: Uint8Array; fileName: string } {
  const text = buildRtf(pkg);
  const bytes = new TextEncoder().encode(text);
  const fileName = pkg.name.toLowerCase().endsWith('.rtf') ? pkg.name : `${pkg.name.replace(/\.(wrdpro|docx|rtf)$/i, '')}.rtf`;
  return { text, bytes, fileName };
}

/* ------------------------------------------------------------------ */
/* RTF import                                                          */
/* ------------------------------------------------------------------ */

const CP1252: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž',
  0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

interface RtfState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  sub: boolean;
  sup: boolean;
  size: number;
  color: number;
  skip: boolean;
  outlineLevel: number | null;
  align: 'left' | 'center' | 'right' | 'justify';
  indent: number;
  fontSize: number;
  inTable: boolean;
}

interface RtfRun {
  text: string;
  marks: MarkJSON[];
}

function cloneState(s: RtfState): RtfState {
  return { ...s };
}

export function importRtf(input: { name: string; bytes: Uint8Array }): { pkg: DocPackage; warnings: string[] } {
  const raw = new TextDecoder('windows-1252').decode(input.bytes);
  if (!/^\s*\{\\rtf/.test(raw)) {
    throw new Error('Dit is geen geldig RTF-bestand.');
  }
  const warnings: string[] = ['RTF-import ondersteunt tekst, alinea’s, basisopmaak, koppen, lijsten als tekst en eenvoudige tabellen. Afbeeldingen en geavanceerde RTF-objecten worden niet geïmporteerd.'];
  const stack: RtfState[] = [];
  let state: RtfState = { bold: false, italic: false, underline: false, strike: false, sub: false, sup: false, size: 22, color: 0, skip: false, outlineLevel: null, align: 'left', indent: 0, fontSize: 22, inTable: false };
  const paragraphs: { runs: RtfRun[]; attrs: Record<string, any>; headingLevel: number | null }[] = [];
  let current: { runs: RtfRun[]; attrs: Record<string, any>; headingLevel: number | null } = { runs: [], attrs: {}, headingLevel: null };
  let skipGroupUntil = -1;
  let i = 0;
  const pushText = (text: string) => {
    if (state.skip || !text) return;
    const marks: MarkJSON[] = [];
    if (state.bold) marks.push({ type: 'bold' });
    if (state.italic) marks.push({ type: 'italic' });
    if (state.underline) marks.push({ type: 'underline' });
    if (state.strike) marks.push({ type: 'strike' });
    if (state.sub) marks.push({ type: 'subscript' });
    if (state.sup) marks.push({ type: 'superscript' });
    if (state.fontSize !== 22) marks.push({ type: 'fontSize', attrs: { size: state.fontSize / 2 } });
    const last = current.runs[current.runs.length - 1];
    if (last && JSON.stringify(last.marks) === JSON.stringify(marks)) last.text += text;
    else current.runs.push({ text, marks });
  };

  const flushParagraphRef = () => {
    // Trim trailing line breaks that only exist because of paragraph endings.
    while (current.runs.length) {
      const last = current.runs[current.runs.length - 1];
      if (last.text.endsWith('\n')) {
        last.text = last.text.replace(/\n+$/, '');
        if (!last.text) current.runs.pop();
      } else break;
    }
    if (current.runs.length || current.headingLevel != null || current.attrs.indent || current.attrs.textAlign) paragraphs.push(current);
    current = { runs: [], attrs: {}, headingLevel: null };
    state.bold = false;
    state.italic = false;
    state.underline = false;
    state.strike = false;
    state.sub = false;
    state.sup = false;
    state.outlineLevel = null;
    state.align = 'left';
    state.indent = 0;
  };

  const skipDestinations = ['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer', 'headerl', 'headerr', 'headerf', 'footerl', 'footerr', 'footerf', 'listtable', 'listoverridetable', 'revtbl', 'rsidtbl', 'generator', 'xmlnstbl', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'fldinst'];

  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '{') {
      stack.push(cloneState(state));
      i += 1;
      // destination control word immediately after {
      const m = raw.slice(i).match(/^\\([a-zA-Z]+)/);
      if (m && skipDestinations.includes(m[1])) {
        state.skip = true;
        i += m[0].length;
      } else if (m && (m[1] === 'fldinst')) {
        state.skip = true;
        i += m[0].length;
      }
      // \* destination marker
      if (raw.slice(i, i + 2) === '\\*') {
        state.skip = true;
        i += 2;
      }
      continue;
    }
    if (ch === '}') {
      state = stack.pop() || state;
      i += 1;
      continue;
    }
    if (ch === '\\') {
      const next = raw[i + 1];
      if (next === undefined) break;
      if (next === '\\' || next === '{' || next === '}') {
        pushText(next);
        i += 2;
        continue;
      }
      if (next === '~') {
        pushText('\u00a0');
        i += 2;
        continue;
      }
      if (next === '*') {
        state.skip = true;
        i += 2;
        continue;
      }
      if (next === "'") {
        const hex = raw.slice(i + 2, i + 4);
        const code = parseInt(hex, 16);
        if (Number.isFinite(code)) pushText(CP1252[code] ?? String.fromCharCode(code));
        i += 4;
        continue;
      }
      if (next === '\n' || next === '\r') {
        i += 2;
        continue;
      }
      const m = raw.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)? ?/);
      if (m) {
        const word = m[1];
        const param = m[2] !== undefined ? Number(m[2]) : null;
        i += 1 + m[0].length;
        if (state.skip) {
          if (word === 'par') {
            /* ignore */
          }
          continue;
        }
        switch (word) {
          case 'par': {
            flushParagraphRef();
            break;
          }
          case 'line':
            pushText('\n');
            break;
          case 'tab':
            pushText('\t');
            break;
          case 'b':
            state.bold = param !== 0;
            break;
          case 'i':
            state.italic = param !== 0;
            break;
          case 'ul':
            state.underline = param !== 0;
            break;
          case 'strike':
            state.strike = param !== 0;
            break;
          case 'sub':
            state.sub = true;
            state.sup = false;
            break;
          case 'super':
            state.sup = true;
            state.sub = false;
            break;
          case 'nosupersub':
            state.sup = false;
            state.sub = false;
            break;
          case 'plain':
            state.bold = false;
            state.italic = false;
            state.underline = false;
            state.strike = false;
            state.sub = false;
            state.sup = false;
            state.fontSize = 22;
            break;
          case 'fs':
            if (param) {
              state.fontSize = param;
              state.size = param;
            }
            break;
          case 'cf':
            state.color = param ?? 0;
            break;
          case 'pard':
            state.align = 'left';
            state.indent = 0;
            break;
          case 'qc':
            state.align = 'center';
            current.attrs.textAlign = 'center';
            break;
          case 'qr':
            state.align = 'right';
            current.attrs.textAlign = 'right';
            break;
          case 'qj':
            state.align = 'justify';
            current.attrs.textAlign = 'justify';
            break;
          case 'ql':
            state.align = 'left';
            break;
          case 'li':
            state.indent = Math.round((param || 0) / 15);
            if (state.indent > 0) current.attrs.indent = state.indent;
            break;
          case 'fi':
          case 'sa':
          case 'sb':
          case 'sl':
          case 'slmult':
          case 'ri':
          case 'intbl':
          case 'cell':
          case 'row':
          case 'cellx':
          case 'trowd':
          case 'trgaph':
          case 'trleft':
          case 'f':
          case 'highlight':
          case 'cbpat':
          case 'brdrb':
          case 'brdrs':
          case 'brdrw':
          case 'brsp':
          case 'brdrt':
          case 'keepn':
          case 'bullet':
          case 'deleted':
          case 'ulnone':
            if (word === 'ulnone') state.underline = false;
            break;
          case 'outlinelevel':
            if (param != null && param >= 0 && param <= 8) {
              state.outlineLevel = param + 1;
              current.headingLevel = param + 1;
              current.attrs.wrdStyle = `heading${param + 1}`;
            }
            break;
          case 'u': {
            let code = param ?? 0;
            if (code < 0) code += 65536;
            pushText(String.fromCharCode(code));
            // RTF \uN is followed by a fallback character (often '?'); skip it.
            if (raw[i] === '?') i += 1;
            else if (raw[i] === '\\' && raw[i + 1] === "'") i += 4;
            break;
          }
          case 'emdash':
            pushText('—');
            break;
          case 'endash':
            pushText('–');
            break;
          case 'lquote':
            pushText('‘');
            break;
          case 'rquote':
            pushText('’');
            break;
          case 'ldblquote':
            pushText('“');
            break;
          case 'rdblquote':
            pushText('”');
            break;
          case 'bullet':
            pushText('•');
            break;
          default:
            break;
        }
        continue;
      }
      // control symbol like \\: or \- optional hyphen
      if (next === '-') {
        i += 2;
        continue;
      }
      i += 2;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      i += 1;
      continue;
    }
    // Plain text run
    let j = i + 1;
    while (j < raw.length && raw[j] !== '\\' && raw[j] !== '{' && raw[j] !== '}' && raw[j] !== '\r' && raw[j] !== '\n') j += 1;
    const chunk = raw.slice(i, j);
    if (!state.skip) pushText(chunk);
    i = j;
  }
  flushParagraphRef();

  const blocks: DocNode[] = [];
  for (const para of paragraphs) {
    const text = para.runs.map((r) => r.text).join('');
    // Skip empty paragraphs that stem from RTF structure, keep meaningful blanks.
    if (!text.trim() && !para.headingLevel && !para.attrs.textAlign) continue;
    const attrs: Record<string, any> = {};
    // Determine alignment from any \qc marker lost in runs: infer from paragraph runs? Keep basic.
    const trimmed = text.replace(/^\n+|\n+$/g, '');
    if (para.headingLevel) {
      attrs.level = Math.max(1, Math.min(9, para.headingLevel));
      attrs.wrdStyle = `heading${attrs.level}`;
      blocks.push({ type: 'heading', attrs, content: runsToNodes(para.runs) });
    } else {
      blocks.push({ type: 'paragraph', attrs, content: runsToNodes(para.runs) });
    }
    void trimmed;
  }
  if (!blocks.length) blocks.push({ type: 'paragraph' });
  const title = (input.name || 'Document').replace(/\.rtf$/i, '');
  const pkg = createDefaultPackage(`${title}.rtf`, rawDoc(blocks));
  pkg.metadata.title = title;
  return { pkg, warnings };
}

function runsToNodes(runs: RtfRun[]): DocNode[] {
  const nodes: DocNode[] = [];
  for (const run of runs) {
    const parts = run.text.split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) nodes.push({ type: 'hardBreak' });
      if (part) nodes.push(run.marks.length ? { type: 'text', text: part, marks: run.marks } : { type: 'text', text: part });
    });
  }
  return nodes;
}

/* ------------------------------------------------------------------ */
/* TXT                                                                 */
/* ------------------------------------------------------------------ */

export function exportTxt(pkg: DocPackage): { text: string; bytes: Uint8Array; fileName: string } {
  const text = docToText(pkg.doc, { lists: true, tables: true });
  const bytes = new TextEncoder().encode(text.endsWith('\n') ? text : `${text}\n`);
  const fileName = pkg.name.toLowerCase().endsWith('.txt') ? pkg.name : `${pkg.name.replace(/\.(wrdpro|docx|txt)$/i, '')}.txt`;
  return { text, bytes, fileName };
}

export function importTxt(input: { name: string; bytes: Uint8Array }): DocPackage {
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(input.bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(input.bytes);
  }
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  // Trim trailing empty lines only.
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const blocks: DocNode[] = lines.map((line) => (line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' }));
  if (!blocks.length) blocks.push({ type: 'paragraph' });
  const title = (input.name || 'Document').replace(/\.txt$/i, '');
  const pkg = createDefaultPackage(`${title}.txt`, rawDoc(blocks));
  pkg.metadata.title = title;
  return pkg;
}
