import JSZip from 'jszip';
import type {
  CompatItem,
  CompatibilityReport,
  DocJSON,
  DocNode,
  DocPackage,
  HeadersFooters,
  MarkJSON,
  Metadata,
  NoteItem,
  PageSettings,
  PreservedParts,
  StyleDef,
} from '../../types';
import {
  DEFAULT_PAGE_SETTINGS,
  DEFAULT_STYLES,
  PAPER_SIZES_MM,
  createDefaultPackage,
  fromHexNoHash,
  normalizeHex,
  rawDoc,
  twipsToMm,
  twipsToPx,
  emptyDoc,
} from '../defaults';
import { bytesToDataUrl, countWords, ensureDoc } from '../editorUtils';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const MAX_FILE_BYTES = 60 * 1024 * 1024;
const MAX_UNCOMPRESSED = 180 * 1024 * 1024;
const MAX_ENTRIES = 2500;

export interface DocxImportResult {
  pkg: DocPackage;
  report: CompatibilityReport;
  warnings: string[];
  stats: { paragraphs: number; tables: number; images: number; notes: number; sections: number };
}

class DocxError extends Error {}

function localName(el: Element): string {
  return el.localName || el.nodeName.replace(/^.*:/, '');
}

function childrenBy(el: Element | Document | undefined | null, name: string): Element[] {
  if (!el) return [];
  const out: Element[] = [];
  const nodes = el.childNodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.nodeType === 1 && localName(n as Element) === name) out.push(n as Element);
  }
  return out;
}

function firstChild(el: Element | Document | undefined | null, name: string): Element | null {
  return childrenBy(el, name)[0] || null;
}

function descendants(el: Element | Document | undefined | null, name: string): Element[] {
  if (!el) return [];
  return Array.from(el.getElementsByTagNameNS('*', name));
}

function attr(el: Element | null | undefined, name: string, ns?: string): string | null {
  if (!el) return null;
  if (ns) {
    const v = el.getAttributeNS(ns, name);
    if (v !== null) return v;
  }
  return el.getAttribute(`w:${name}`) ?? el.getAttribute(name);
}

function parseXml(xml: string, label: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new DocxError(`XML-fout in ${label}.`);
  return doc;
}

function sanitizeZipPath(path: string): string | null {
  const norm = path.replace(/\\/g, '/');
  if (norm.startsWith('/') || /^[a-zA-Z]:/.test(norm)) return null;
  const parts = norm.split('/');
  if (parts.some((p) => p === '..' || p === '.' || p === '')) return null;
  return parts.join('/');
}

/* ------------------------------------------------------------------ */
/* Types for parsed OOXML                                              */
/* ------------------------------------------------------------------ */

interface RunProps {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  caps?: boolean;
  vanish?: boolean;
  color?: string;
  font?: string;
  size?: number;
  vertAlign?: 'superscript' | 'subscript' | 'baseline';
  highlight?: string;
  shading?: string;
  effect?: string;
  rStyle?: string;
}

interface ParaProps {
  pStyle?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  lineHeight?: number | string;
  before?: number;
  after?: number;
  indentLeft?: number;
  indentRight?: number;
  firstLine?: number;
  hanging?: number;
  numId?: string;
  ilvl?: number;
  shading?: string;
  borderColor?: string;
  hasBorder?: boolean;
  tabs?: { pos: number; align: string }[];
  keepNext?: boolean;
  outlineLevel?: number;
  pageBreakBefore?: boolean;
}

interface StyleInfo {
  id: string;
  name: string;
  type: string;
  basedOn?: string;
  pPr: ParaProps;
  rPr: RunProps;
}

interface NumberingLevelInfo {
  numFmt: string;
  start: number;
  lvlText: string;
  indentLeft: number;
  hanging: number;
}

interface NumberingMap {
  [numId: string]: Record<string, NumberingLevelInfo>;
}

interface PkgCtx {
  styles: Record<string, StyleInfo>;
  docDefaultsPPr: ParaProps;
  docDefaultsRPr: RunProps;
  numbering: NumberingMap;
  rels: Record<string, { target: string; type: string }>;
  media: Record<string, { dataUrl: string; bytes: number }>;
  notes: NoteItem[];
  footnoteIdToNote: Record<string, string>;
  endnoteIdToNote: Record<string, string>;
  comments: Record<string, string>;
  warnings: string[];
  stats: { paragraphs: number; tables: number; images: number; sections: number };
  isHeaderFooter?: boolean;
  tocDetected?: boolean;
}

/* ------------------------------------------------------------------ */
/* Property parsing                                                    */
/* ------------------------------------------------------------------ */

const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: '#FFFF00',
  green: '#00FF00',
  cyan: '#00FFFF',
  magenta: '#FF00FF',
  blue: '#0000FF',
  red: '#FF0000',
  darkBlue: '#000080',
  darkCyan: '#008080',
  darkGreen: '#008000',
  darkMagenta: '#800080',
  darkRed: '#800000',
  darkYellow: '#808000',
  darkGray: '#808080',
  lightGray: '#C0C0C0',
  black: '#000000',
  white: '#FFFFFF',
};

function parseRPr(rPr: Element | null | undefined): RunProps {
  const props: RunProps = {};
  if (!rPr) return props;
  const onOff = (name: string): boolean | undefined => {
    const el = firstChild(rPr, name);
    if (!el) return undefined;
    const v = attr(el, 'val');
    return !(v === '0' || v === 'false' || v === 'off');
  };
  const b = onOff('b');
  if (b !== undefined) props.bold = b;
  const i = onOff('i');
  if (i !== undefined) props.italic = i;
  const strike = onOff('strike') ?? onOff('dstrike');
  if (strike !== undefined) props.strike = strike;
  const caps = onOff('caps');
  if (caps !== undefined) props.caps = caps;
  const vanish = onOff('vanish');
  if (vanish !== undefined) props.vanish = vanish;
  const u = firstChild(rPr, 'u');
  if (u) props.underline = (attr(u, 'val') || 'single') !== 'none';
  const color = firstChild(rPr, 'color');
  if (color) {
    const v = attr(color, 'val');
    if (v && v !== 'auto' && /^[0-9a-fA-F]{6}$/.test(v)) props.color = `#${v.toUpperCase()}`;
    else if (v === 'auto') props.color = '#000000';
  }
  const rFonts = firstChild(rPr, 'rFonts');
  if (rFonts) {
    const font = attr(rFonts, 'ascii') || attr(rFonts, 'hAnsi') || attr(rFonts, 'cs') || attr(rFonts, 'eastAsia');
    if (font) props.font = font;
  }
  const sz = firstChild(rPr, 'sz');
  if (sz) {
    const v = Number(attr(sz, 'val'));
    if (Number.isFinite(v) && v > 0) props.size = v / 2;
  }
  const vert = firstChild(rPr, 'vertAlign');
  if (vert) {
    const v = attr(vert, 'val');
    if (v === 'superscript' || v === 'subscript' || v === 'baseline') props.vertAlign = v;
  }
  const hl = firstChild(rPr, 'highlight');
  if (hl) {
    const v = attr(hl, 'val') || '';
    if (v && v !== 'none') props.highlight = HIGHLIGHT_COLORS[v] || (/^[0-9a-fA-F]{6}$/.test(v) ? `#${v.toUpperCase()}` : undefined);
  }
  const shd = firstChild(rPr, 'shd');
  if (shd) {
    const fill = attr(shd, 'fill');
    if (fill && /^[0-9a-fA-F]{6}$/.test(fill) && fill.toUpperCase() !== 'FFFFFF' && fill !== 'auto') props.shading = `#${fill.toUpperCase()}`;
  }
  const rStyle = firstChild(rPr, 'rStyle');
  if (rStyle) props.rStyle = attr(rStyle, 'val') || undefined;
  const effect = firstChild(rPr, 'effect');
  if (effect && attr(effect, 'val') && attr(effect, 'val') !== 'none') props.effect = attr(effect, 'val') || undefined;
  const emph = firstChild(rPr, 'em');
  if (emph && attr(emph, 'val') && attr(emph, 'val') !== 'none') props.effect = props.effect || 'dot';
  return props;
}

function parsePPr(pPr: Element | null | undefined): ParaProps {
  const props: ParaProps = {};
  if (!pPr) return props;
  const pStyle = firstChild(pPr, 'pStyle');
  if (pStyle) props.pStyle = attr(pStyle, 'val') || undefined;
  const jc = firstChild(pPr, 'jc');
  if (jc) {
    const v = attr(jc, 'val') || '';
    if (v === 'center') props.align = 'center';
    else if (v === 'right' || v === 'end') props.align = 'right';
    else if (v === 'both' || v === 'distribute') props.align = 'justify';
    else props.align = 'left';
  }
  const spacing = firstChild(pPr, 'spacing');
  if (spacing) {
    const before = attr(spacing, 'before');
    const after = attr(spacing, 'after');
    const line = attr(spacing, 'line');
    const rule = attr(spacing, 'lineRule') || 'auto';
    if (before !== null) props.before = Number(before);
    if (after !== null) props.after = Number(after);
    if (line !== null) {
      const n = Number(line);
      if (rule === 'auto') props.lineHeight = Math.round((n / 240) * 100) / 100;
      else props.lineHeight = `${Math.round(twipsToPx(n))}px`;
    }
  }
  const ind = firstChild(pPr, 'ind');
  if (ind) {
    const left = attr(ind, 'left') ?? attr(ind, 'start');
    const right = attr(ind, 'right') ?? attr(ind, 'end');
    const firstLine = attr(ind, 'firstLine');
    const hanging = attr(ind, 'hanging');
    if (left !== null) props.indentLeft = twipsToPx(Number(left));
    if (right !== null) props.indentRight = twipsToPx(Number(right));
    if (firstLine !== null) props.firstLine = twipsToPx(Number(firstLine));
    if (hanging !== null) props.hanging = twipsToPx(Number(hanging));
  }
  const numPr = firstChild(pPr, 'numPr');
  if (numPr) {
    const numId = firstChild(numPr, 'numId');
    const ilvl = firstChild(numPr, 'ilvl');
    if (numId && attr(numId, 'val')) props.numId = attr(numId, 'val') || undefined;
    if (ilvl && attr(ilvl, 'val')) props.ilvl = Number(attr(ilvl, 'val'));
  }
  const shd = firstChild(pPr, 'shd');
  if (shd) {
    const fill = attr(shd, 'fill');
    if (fill && /^[0-9a-fA-F]{6}$/.test(fill) && fill.toUpperCase() !== 'FFFFFF' && fill !== 'auto') props.shading = `#${fill.toUpperCase()}`;
  }
  const pBdr = firstChild(pPr, 'pBdr');
  if (pBdr) {
    const sides = ['top', 'left', 'bottom', 'right', 'between'];
    for (const side of sides) {
      const b = firstChild(pBdr, side);
      if (b && (attr(b, 'val') || 'single') !== 'nil' && (attr(b, 'val') || 'single') !== 'none') {
        props.hasBorder = true;
        const col = attr(b, 'color');
        if (col && /^[0-9a-fA-F]{6}$/.test(col) && col !== 'auto') props.borderColor = `#${col.toUpperCase()}`;
        break;
      }
    }
  }
  const tabs = firstChild(pPr, 'tabs');
  if (tabs) {
    const list: { pos: number; align: string }[] = [];
    for (const tab of childrenBy(tabs, 'tab')) {
      const pos = Number(attr(tab, 'pos') || 0);
      if (pos > 0) list.push({ pos: Math.round(pos / 15), align: attr(tab, 'val') || 'left' });
    }
    if (list.length) props.tabs = list;
  }
  const keepNext = firstChild(pPr, 'keepNext');
  if (keepNext && attr(keepNext, 'val') !== '0' && attr(keepNext, 'val') !== 'false') props.keepNext = true;
  const outline = firstChild(pPr, 'outlineLvl');
  if (outline) props.outlineLevel = Number(attr(outline, 'val'));
  const pbb = firstChild(pPr, 'pageBreakBefore');
  if (pbb && attr(pbb, 'val') !== '0' && attr(pbb, 'val') !== 'false') props.pageBreakBefore = true;
  return props;
}

/* ------------------------------------------------------------------ */
/* Styles & numbering                                                  */
/* ------------------------------------------------------------------ */

function parseStyles(xml: string | null): { styles: Record<string, StyleInfo>; docDefaultsPPr: ParaProps; docDefaultsRPr: RunProps } {
  const styles: Record<string, StyleInfo> = {};
  let docDefaultsPPr: ParaProps = {};
  let docDefaultsRPr: RunProps = {};
  if (!xml) return { styles, docDefaultsPPr, docDefaultsRPr };
  let doc: Document;
  try {
    doc = parseXml(xml, 'styles.xml');
  } catch {
    return { styles, docDefaultsPPr, docDefaultsRPr };
  }
  const root = doc.documentElement;
  const docDefaults = descendants(root, 'docDefaults')[0];
  if (docDefaults) {
    docDefaultsPPr = parsePPr(firstChild(descendants(docDefaults, 'pPrDefault')[0], 'pPr'));
    docDefaultsRPr = parseRPr(firstChild(descendants(docDefaults, 'rPrDefault')[0], 'rPr'));
  }
  for (const el of Array.from(root.getElementsByTagNameNS('*', 'style'))) {
    const id = attr(el, 'styleId');
    if (!id) continue;
    const nameEl = firstChild(el, 'name');
    const basedOnEl = firstChild(el, 'basedOn');
    styles[id] = {
      id,
      name: attr(nameEl, 'val') || id,
      type: attr(el, 'type') || 'paragraph',
      basedOn: attr(basedOnEl, 'val') || undefined,
      pPr: parsePPr(firstChild(el, 'pPr')),
      rPr: parseRPr(firstChild(el, 'rPr')),
    };
  }
  return { styles, docDefaultsPPr, docDefaultsRPr };
}

function resolveStyle(ctx: PkgCtx, id: string | undefined, depth = 0): { pPr: ParaProps; rPr: RunProps; style?: StyleInfo } {
  if (!id || depth > 8) return { pPr: {}, rPr: {} };
  const style = ctx.styles[id];
  if (!style) return { pPr: {}, rPr: {} };
  const parent = style.basedOn ? resolveStyle(ctx, style.basedOn, depth + 1) : { pPr: {}, rPr: {} };
  return {
    pPr: { ...parent.pPr, ...style.pPr },
    rPr: { ...parent.rPr, ...style.rPr },
    style,
  };
}

function parseNumbering(xml: string | null): NumberingMap {
  const out: NumberingMap = {};
  if (!xml) return out;
  let doc: Document;
  try {
    doc = parseXml(xml, 'numbering.xml');
  } catch {
    return out;
  }
  const root = doc.documentElement;
  const abstracts: Record<string, Record<string, NumberingLevelInfo>> = {};
  for (const abs of Array.from(root.getElementsByTagNameNS('*', 'abstractNum'))) {
    const absId = attr(abs, 'abstractNumId');
    if (absId === null) continue;
    const levels: Record<string, NumberingLevelInfo> = {};
    for (const lvl of childrenBy(abs, 'lvl')) {
      const ilvl = attr(lvl, 'ilvl') || '0';
      const startEl = firstChild(lvl, 'start');
      const fmtEl = firstChild(lvl, 'numFmt');
      const textEl = firstChild(lvl, 'lvlText');
      const pPr = parsePPr(firstChild(lvl, 'pPr'));
      levels[ilvl] = {
        numFmt: attr(fmtEl, 'val') || 'decimal',
        start: Number(attr(startEl, 'val') || 1),
        lvlText: attr(textEl, 'val') || '',
        indentLeft: pPr.indentLeft ?? Math.round(Number(ilvl) * 18 + 18),
        hanging: pPr.hanging ?? pPr.firstLine ?? 18,
      };
    }
    abstracts[absId] = levels;
  }
  for (const num of childrenBy(root, 'num')) {
    const numId = attr(num, 'numId');
    const absRef = firstChild(num, 'abstractNumId');
    if (!numId || !absRef) continue;
    const absId = attr(absRef, 'val') || '';
    const levels = { ...(abstracts[absId] || {}) };
    for (const override of childrenBy(num, 'lvlOverride')) {
      const ilvl = attr(override, 'ilvl') || '0';
      const lvl = firstChild(override, 'lvl');
      const startOverride = firstChild(override, 'startOverride');
      if (lvl) {
        const pPr = parsePPr(firstChild(lvl, 'pPr'));
        const fmtEl = firstChild(lvl, 'numFmt');
        const textEl = firstChild(lvl, 'lvlText');
        const startEl = firstChild(lvl, 'start');
        levels[ilvl] = {
          numFmt: attr(fmtEl, 'val') || 'decimal',
          start: Number(attr(startEl, 'val') || 1),
          lvlText: attr(textEl, 'val') || '',
          indentLeft: pPr.indentLeft ?? Math.round(Number(ilvl) * 18 + 18),
          hanging: pPr.hanging ?? 18,
        };
      }
      if (startOverride && levels[ilvl]) levels[ilvl].start = Number(attr(startOverride, 'val') || 1);
    }
    out[numId] = levels;
  }
  return out;
}

function parseRels(xml: string | null): Record<string, { target: string; type: string }> {
  const out: Record<string, { target: string; type: string }> = {};
  if (!xml) return out;
  try {
    const doc = parseXml(xml, 'rels');
    for (const rel of Array.from(doc.documentElement.getElementsByTagNameNS('*', 'Relationship'))) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      const type = rel.getAttribute('Type') || '';
      const mode = rel.getAttribute('TargetMode') || '';
      if (id && target) out[id] = { target: target + (mode === 'External' ? '|external' : ''), type };
    }
  } catch {
    /* ignore malformed rels */
  }
  return out;
}

function resolveTarget(ctx: PkgCtx, rid: string | null | undefined, baseDir = 'word'): { path: string | null; external: boolean } {
  if (!rid) return { path: null, external: false };
  const rel = ctx.rels[rid];
  if (!rel) return { path: null, external: false };
  if (rel.target.endsWith('|external')) return { path: rel.target.replace(/\|external$/, ''), external: true };
  let target = rel.target.split('#')[0];
  if (!target) return { path: null, external: false };
  target = target.replace(/\\/g, '/');
  let path: string;
  if (target.startsWith('/')) path = target.slice(1);
  else if (target.startsWith('word/')) path = target;
  else {
    const parts = `${baseDir}/${target}`.split('/');
    const stack: string[] = [];
    for (const part of parts) {
      if (part === '..') stack.pop();
      else if (part && part !== '.') stack.push(part);
    }
    path = stack.join('/');
  }
  const safe = sanitizeZipPath(path);
  return { path: safe, external: false };
}

/* ------------------------------------------------------------------ */
/* Marks & helpers                                                     */
/* ------------------------------------------------------------------ */

function buildRunMarks(rp: RunProps, extra: MarkJSON[] = []): MarkJSON[] {
  const marks: MarkJSON[] = [...extra];
  if (rp.bold) marks.push({ type: 'bold' });
  if (rp.italic) marks.push({ type: 'italic' });
  if (rp.underline) marks.push({ type: 'underline' });
  if (rp.strike) marks.push({ type: 'strike' });
  const ts: Record<string, any> = {};
  if (rp.font) ts.fontFamily = rp.font;
  if (rp.color) ts.color = rp.color;
  if (Object.keys(ts).length) marks.push({ type: 'textStyle', attrs: ts });
  if (rp.size) marks.push({ type: 'fontSize', attrs: { size: rp.size } });
  if (rp.highlight) marks.push({ type: 'highlight', attrs: { color: rp.highlight } });
  if (rp.shading) marks.push({ type: 'highlight', attrs: { color: rp.shading } });
  if (rp.vertAlign === 'superscript') marks.push({ type: 'superscript' });
  if (rp.vertAlign === 'subscript') marks.push({ type: 'subscript' });
  if (rp.effect) marks.push({ type: 'textEffect', attrs: { effect: rp.effect === 'shadow' ? 'shadow' : 'glow' } });
  return marks;
}

function markKey(marks: MarkJSON[]): string {
  return JSON.stringify(marks);
}

function normalizeStyleName(value: string): string {
  return value.toLowerCase().replace(/[\s_\-]+/g, '');
}

function styleRole(style: StyleInfo | undefined, id: string | undefined): { kind: 'heading' | 'title' | 'subtitle' | 'quote' | 'caption' | 'toc' | 'normal'; level?: number } {
  const raw = `${style?.name || ''} ${style?.id || id || ''}`;
  const n = normalizeStyleName(raw);
  const idN = normalizeStyleName(style?.id || id || '');
  const nameN = normalizeStyleName(style?.name || '');
  for (const key of [idN, nameN]) {
    const m = key.match(/^(?:heading|kop|titel|überschrift|titre|titolo)([1-9])$/);
    if (m) return { kind: 'heading', level: Number(m[1]) };
  }
  if (/(^|[^a-z])toc[0-9]?|inhoudsopgave/.test(n)) return { kind: 'toc' };
  if (nameN === 'title' || idN === 'title' || nameN === 'titel' || nameN === 'documenttitel') return { kind: 'title' };
  if (nameN === 'subtitle' || idN === 'subtitle' || nameN === 'ondertitel') return { kind: 'subtitle' };
  if (nameN === 'quote' || idN === 'quote' || nameN === 'citaat' || nameN === 'intensequote') return { kind: 'quote' };
  if (nameN === 'caption' || idN === 'caption' || nameN === 'bijschrift') return { kind: 'caption' };
  return { kind: 'normal' };
}

function paragraphAttrsFromProps(p: ParaProps, kind: string): Record<string, any> {
  const attrs: Record<string, any> = {};
  if (p.align) attrs.textAlign = p.align;
  if (p.lineHeight != null) attrs.lineHeight = p.lineHeight;
  if (p.before != null) attrs.spaceBefore = Math.round(twipsToPx(p.before) * 100) / 100;
  if (p.after != null) attrs.spaceAfter = Math.round(twipsToPx(p.after) * 100) / 100;
  if (p.indentLeft != null && p.indentLeft > 0) attrs.indent = Math.round(p.indentLeft);
  if (p.hanging != null && p.hanging > 0) attrs.firstLineIndent = -Math.round(p.hanging);
  else if (p.firstLine != null && p.firstLine !== 0) attrs.firstLineIndent = Math.round(p.firstLine);
  if (p.shading) attrs.shading = p.shading;
  if (p.hasBorder) {
    attrs.border = true;
    if (p.borderColor) attrs.borderColor = p.borderColor;
  }
  if (kind !== 'normal' && kind !== 'heading') attrs.wrdStyle = kind;
  if (p.tabs?.length) attrs.tabs = p.tabs;
  return attrs;
}

function mergeRunProps(...list: (RunProps | undefined)[]): RunProps {
  const out: RunProps = {};
  for (const rp of list) {
    if (!rp) continue;
    for (const [k, v] of Object.entries(rp)) {
      if (v !== undefined) (out as any)[k] = v;
    }
  }
  return out;
}

function mergeParaProps(...list: (ParaProps | undefined)[]): ParaProps {
  const out: ParaProps = {};
  for (const pp of list) {
    if (!pp) continue;
    for (const [k, v] of Object.entries(pp)) {
      if (v !== undefined) (out as any)[k] = v;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Paragraph / run parsing                                             */
/* ------------------------------------------------------------------ */

interface ParagraphResult {
  node: DocNode;
  listInfo?: { level: number; ordered: boolean; start: number; numId: string };
  pageBreakAfter?: boolean;
  afterBlocks?: DocNode[];
  isToc?: boolean;
  tocText?: string;
}

interface RunContext {
  inheritedMarks: MarkJSON[];
  deletion: boolean;
  extraRPr: RunProps;
}

function textNode(value: string, marks: MarkJSON[]): DocNode | null {
  if (!value) return null;
  return marks.length ? { type: 'text', text: value, marks } : { type: 'text', text: value };
}

function pushInline(content: DocNode[], node: DocNode | null) {
  if (!node) return;
  if (node.type === 'text') {
    const last = content[content.length - 1];
    if (last && last.type === 'text' && markKey(last.marks || []) === markKey(node.marks || [])) {
      last.text = (last.text || '') + (node.text || '');
      return;
    }
  }
  content.push(node);
}

function extractImageNode(runEl: Element, ctx: PkgCtx): DocNode | null {
  // Handle AlternateContent by only taking one branch.
  const blips = descendants(runEl, 'blip');
  if (!blips.length) return null;
  const blip = blips[0];
  const rid = blip.getAttributeNS(R_NS, 'embed') || blip.getAttribute('r:embed');
  const resolved = resolveTarget(ctx, rid);
  if (!resolved.path || resolved.external) return null;
  const media = ctx.media[resolved.path];
  if (!media) {
    ctx.warnings.push(`Afbeelding ${resolved.path} ontbreekt in het DOCX-pakket.`);
    return null;
  }
  ctx.stats.images += 1;
  let width: number | null = null;
  let height: number | null = null;
  const extent = descendants(runEl, 'extent')[0];
  if (extent) {
    const cx = Number(extent.getAttribute('cx'));
    const cy = Number(extent.getAttribute('cy'));
    if (cx > 0) width = Math.round(cx / 9525);
    if (cy > 0) height = Math.round(cy / 9525);
  }
  if (!width) {
    const aExt = descendants(runEl, 'ext')[0];
    if (aExt) {
      const cx = Number(aExt.getAttribute('cx'));
      if (cx > 0) width = Math.round(cx / 9525);
    }
  }
  const docPr = descendants(runEl, 'docPr')[0];
  const alt = docPr?.getAttribute('descr') || docPr?.getAttribute('title') || docPr?.getAttribute('name') || 'Afbeelding';
  let wrap = 'inline';
  const anchor = descendants(runEl, 'anchor')[0];
  if (anchor) {
    if (anchor.getAttribute('behindDoc') === '1') wrap = 'behind';
    else if (descendants(anchor, 'wrapSquare').length) {
      const align = descendants(anchor, 'wrapSquare')[0]?.getAttribute('wrapText') || '';
      wrap = align === 'left' ? 'right' : 'left';
    } else if (descendants(anchor, 'wrapTight').length) {
      wrap = 'left';
    } else if (descendants(anchor, 'wrapTopAndBottom').length) wrap = 'center';
    else wrap = 'inline';
  }
  return {
    type: 'image',
    attrs: { src: media.dataUrl, alt, title: alt, width, height, wrap, rotation: 0, opacity: 1 },
  };
}

function parseRun(runEl: Element, ctx: PkgCtx, rctx: RunContext, paragraphRPr: RunProps, paragraphStyleRPr: RunProps): { nodes: DocNode[]; fields: { kind: string | null; isToc: boolean } } {
  const rPrEl = firstChild(runEl, 'rPr');
  const direct = parseRPr(rPrEl);
  const styleResolved = direct.rStyle ? resolveStyle(ctx, direct.rStyle).rPr : {};
  const rp = mergeRunProps(ctx.docDefaultsRPr, paragraphStyleRPr, paragraphRPr, styleResolved, rctx.extraRPr, direct);
  const nodes: DocNode[] = [];
  const fields: { kind: string | null; isToc: boolean } = { kind: null, isToc: false };
  if (rp.vanish) return { nodes, fields };

  const marks = buildRunMarks(rp, rctx.inheritedMarks);

  // Field characters
  const fldChar = firstChild(runEl, 'fldChar');
  if (fldChar) {
    const type = attr(fldChar, 'fldCharType') || '';
    return { nodes, fields: { kind: type === 'begin' ? 'BEGIN' : type === 'end' ? 'END' : type === 'separate' ? 'SEPARATE' : null, isToc: false } };
  }
  const instr = firstChild(runEl, 'instrText');
  if (instr) {
    return { nodes, fields: { kind: `INSTR:${instr.textContent || ''}`, isToc: false } };
  }

  for (let i = 0; i < runEl.childNodes.length; i++) {
    const child = runEl.childNodes[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const name = localName(el);
    if (name === 'rPr' || name === 'instrText' || name === 'fldChar' || name === 'delText' || name === 'commentReference' || name === 'lastRenderedPageBreak') continue;
    if (name === 'AlternateContent') {
      const choice = firstChild(el, 'Choice') || firstChild(el, 'Fallback');
      const img = choice ? extractImageNode(choice, ctx) : extractImageNode(el, ctx);
      if (img) pushInline(nodes, img);
      continue;
    }
    if (name === 't' && !rctx.deletion) {
      let value = el.textContent || '';
      if (value) {
        if (rp.caps) value = value.toUpperCase();
        pushInline(nodes, textNode(value, marks));
      }
      continue;
    }
    if (name === 'delText') {
      const value = el.textContent || '';
      if (value) pushInline(nodes, textNode(value, marks));
      continue;
    }
    if (name === 'tab') {
      pushInline(nodes, textNode('\t', marks));
      continue;
    }
    if (name === 'br') {
      const type = attr(el, 'type') || '';
      if (type === 'page') fields.kind = 'PAGEBREAK';
      else if (type === 'column') fields.kind = 'COLUMN';
      else pushInline(nodes, { type: 'hardBreak' });
      continue;
    }
    if (name === 'cr') {
      pushInline(nodes, { type: 'hardBreak' });
      continue;
    }
    if (name === 'noBreakHyphen') {
      pushInline(nodes, textNode('\u2011', marks));
      continue;
    }
    if (name === 'softHyphen') {
      pushInline(nodes, textNode('\u00AD', marks));
      continue;
    }
    if (name === 'sym') {
      const hex = attr(el, 'char');
      if (hex) {
        const code = parseInt(hex, 16);
        if (Number.isFinite(code)) pushInline(nodes, textNode(String.fromCharCode(code), marks));
      }
      continue;
    }
    if (name === 'footnoteReference') {
      const rawId = attr(el, 'id') || '';
      const noteId = ctx.footnoteIdToNote[rawId];
      if (noteId) pushInline(nodes, { type: 'noteRef', attrs: { id: noteId, noteType: 'footnote' } });
      continue;
    }
    if (name === 'endnoteReference') {
      const rawId = attr(el, 'id') || '';
      const noteId = ctx.endnoteIdToNote[rawId];
      if (noteId) pushInline(nodes, { type: 'noteRef', attrs: { id: noteId, noteType: 'endnote' } });
      continue;
    }
    if (name === 'drawing' || name === 'pict' || name === 'object') {
      const img = extractImageNode(el, ctx);
      if (img) pushInline(nodes, img);
      const txbx = descendants(el, 'txbxContent')[0];
      if (txbx) {
        const blocks = parseBlocksFromContainer(txbx, ctx);
        if (blocks.length) {
          (paragraphRPr as any).__afterBlocks = (paragraphRPr as any).__afterBlocks || [];
          (paragraphRPr as any).__afterBlocks.push({ type: 'textBox', attrs: { width: '72%' }, content: blocks });
        }
      }
      continue;
    }
    if (name === 'ruby') {
      const base = firstChild(el, 'rubyBase');
      const texts = base ? descendants(base, 't').map((t) => t.textContent || '').join('') : '';
      pushInline(nodes, textNode(texts, marks));
      continue;
    }
  }
  return { nodes, fields };
}

function parseParagraph(pEl: Element, ctx: PkgCtx): ParagraphResult {
  ctx.stats.paragraphs += 1;
  const pPrEl = firstChild(pEl, 'pPr');
  const directPPr = parsePPr(pPrEl);
  const styleId = directPPr.pStyle;
  const resolved = resolveStyle(ctx, styleId);
  const pPr = mergeParaProps(ctx.docDefaultsPPr, resolved.pPr, directPPr);
  const role = styleRole(resolved.style, styleId);
  // Also respect outline level for headings when style is not recognised.
  let headingLevel = role.kind === 'heading' ? role.level || 1 : role.kind === 'normal' && pPr.outlineLevel != null && pPr.outlineLevel >= 0 && pPr.outlineLevel <= 8 ? pPr.outlineLevel + 1 : 0;
  if (role.kind === 'normal' && pPr.outlineLevel != null && pPr.outlineLevel >= 0 && pPr.outlineLevel <= 8 && !normalizeStyleName(resolved.style?.name || styleId || '').includes('toc')) {
    headingLevel = pPr.outlineLevel + 1;
  }
  const paragraphStyleRPr = mergeRunProps(ctx.docDefaultsRPr, resolved.rPr);
  const paraRPr = parseRPr(firstChild(pPrEl, 'rPr'));
  const content: DocNode[] = [];
  const afterBlocks: DocNode[] = [];
  let pageBreakAfter = false;
  let hasPageBreakBefore = !!pPr.pageBreakBefore;
  let isTocParagraph = role.kind === 'toc';
  let tocField = false;

  // Comments ranges
  const activeComments: string[] = [];
  // Track complex fields
  const fields: { instr: string; inResult: boolean; emitted: boolean; emitKind?: string; toc?: boolean }[] = [];

  const handleFieldNode = (child: Element): boolean => {
    // Field status is handled at run level; this helper handles fldSimple and hyperlink wrappers.
    const name = localName(child);
    if (name === 'fldSimple') {
      const instrText = attr(child, 'instr') || '';
      const kind = fieldKindFromInstr(instrText);
      if (kind === 'toc') tocField = true;
      if (kind === 'field') {
        const fieldName = fieldNameFromInstr(instrText);
        if (fieldName) pushInline(content, { type: 'docField', attrs: { name: fieldName } });
        else {
          for (const r of childrenBy(child, 'r')) {
            const res = parseRun(r, ctx, { inheritedMarks: [...linkMarks, ...commentMarks()], deletion: false, extraRPr: {} }, paraRPr, paragraphStyleRPr);
            res.nodes.forEach((n) => pushInline(content, n));
          }
        }
        return true;
      }
    }
    return false;
  };

  let linkMarks: MarkJSON[] = [];
  const commentMarks = (): MarkJSON[] => activeComments.map((id) => ({ type: 'comment', attrs: { id: `c-${id}` } }));

  const processChildren = (parent: Element, depth = 0) => {
    if (depth > 12) return;
    for (let i = 0; i < parent.childNodes.length; i++) {
      const child = parent.childNodes[i];
      if (child.nodeType !== 1) continue;
      const el = child as Element;
      const name = localName(el);
      if (name === 'pPr' || name === 'bookmarkStart' || name === 'bookmarkEnd' || name === 'proofErr' || name === 'commentRangeEnd' && false) continue;
      if (name === 'commentRangeStart') {
        const id = attr(el, 'id');
        if (id) activeComments.push(id);
        continue;
      }
      if (name === 'commentRangeEnd') {
        const id = attr(el, 'id');
        const idx = activeComments.indexOf(id || '');
        if (idx >= 0) activeComments.splice(idx, 1);
        continue;
      }
      if (name === 'hyperlink') {
        const rid = el.getAttributeNS(R_NS, 'id') || el.getAttribute('r:id');
        const anchor = attr(el, 'anchor');
        const target = resolveTarget(ctx, rid);
        let href = '';
        if (target.path && target.external) href = target.path;
        else if (anchor) href = `#${anchor}`;
        if (href && !/^(https?:|mailto:|tel:|#)/i.test(href)) href = '';
        const prev = linkMarks;
        linkMarks = href ? [...prev, { type: 'link', attrs: { href, target: '_blank', rel: 'noopener noreferrer nofollow' } }] : prev;
        processChildren(el, depth + 1);
        linkMarks = prev;
        continue;
      }
      if (name === 'r') {
        // Complex field state machine
        const activeField = fields[fields.length - 1];
        const fldChar = firstChild(el, 'fldChar');
        if (fldChar) {
          const t = attr(fldChar, 'fldCharType');
          if (t === 'begin') {
            fields.push({ instr: '', inResult: false, emitted: false });
          } else if (t === 'separate') {
            if (activeField) activeField.inResult = true;
          } else if (t === 'end') {
            fields.pop();
          }
          continue;
        }
        const instrEl = firstChild(el, 'instrText');
        if (instrEl) {
          const cur = fields[fields.length - 1];
          if (cur && !cur.inResult) cur.instr += instrEl.textContent || '';
          continue;
        }
        const cur = fields[fields.length - 1];
        if (cur) {
          if (!cur.inResult) continue; // instruction text runs
          if (!cur.emitted) {
            cur.emitted = true;
            const k = fieldKindFromInstr(cur.instr);
            if (k === 'toc') {
              tocField = true;
              cur.emitKind = 'suppress';
            } else if (k === 'field') {
              const fieldName = fieldNameFromInstr(cur.instr);
              if (fieldName) pushInline(content, { type: 'docField', attrs: { name: fieldName } });
              cur.emitKind = 'suppress';
            } else if (k === 'hyperlink') {
              // TOC hyperlink result: keep runs, TOC paragraph handling strips them later.
              cur.emitKind = 'keep';
            } else {
              cur.emitKind = 'keep';
            }
          }
          if (cur.emitKind === 'suppress') continue;
        }
        const res = parseRun(el, ctx, { inheritedMarks: [...linkMarks, ...commentMarks()], deletion: false, extraRPr: {} }, paraRPr, paragraphStyleRPr);
        res.nodes.forEach((n) => pushInline(content, n));
        if (res.fields.kind === 'PAGEBREAK') pageBreakAfter = true;
        if (res.fields.kind === 'COLUMN') pageBreakAfter = true;
        continue;
      }
      if (name === 'ins' || name === 'moveTo') {
        const author = attr(el, 'author') || '';
        const date = attr(el, 'date') || '';
        const id = attr(el, 'id') || `ins-${Math.random().toString(36).slice(2, 8)}`;
        const mark: MarkJSON = { type: 'insertion', attrs: { id: `trk-${id}`, author, date } };
        for (const r of childrenBy(el, 'r')) {
          const res = parseRun(r, ctx, { inheritedMarks: [...linkMarks, ...commentMarks(), mark], deletion: false, extraRPr: {} }, paraRPr, paragraphStyleRPr);
          res.nodes.forEach((n) => pushInline(content, n));
        }
        continue;
      }
      if (name === 'del' || name === 'moveFrom') {
        const author = attr(el, 'author') || '';
        const date = attr(el, 'date') || '';
        const id = attr(el, 'id') || `del-${Math.random().toString(36).slice(2, 8)}`;
        const mark: MarkJSON = { type: 'deletion', attrs: { id: `trk-${id}`, author, date } };
        for (const r of childrenBy(el, 'r')) {
          const res = parseRun(r, ctx, { inheritedMarks: [...linkMarks, ...commentMarks(), mark], deletion: true, extraRPr: {} }, paraRPr, paragraphStyleRPr);
          res.nodes.forEach((n) => pushInline(content, n));
        }
        continue;
      }
      if (name === 'sdt') {
        const sdtContent = firstChild(el, 'sdtContent');
        if (sdtContent) processChildren(sdtContent, depth + 1);
        continue;
      }
      if (name === 'smartTag' || name === 'customXml' || name === 'bdo' || name === 'dir' || name === 'sdtContent') {
        processChildren(el, depth + 1);
        continue;
      }
      if (handleFieldNode(el)) continue;
    }
  };

  processChildren(pEl);

  // Text boxes queued on paraRPr
  if ((paraRPr as any).__afterBlocks) afterBlocks.push(...(paraRPr as any).__afterBlocks);

  // Determine paragraph type
  const roleKind = headingLevel > 0 ? 'heading' : role.kind;
  let node: DocNode;
  const attrs = paragraphAttrsFromProps(pPr, roleKind === 'normal' ? 'normal' : role.kind);
  if (headingLevel > 0) {
    attrs.level = headingLevel;
    attrs.wrdStyle = `heading${Math.min(9, headingLevel)}`;
    node = { type: 'heading', attrs, content };
  } else {
    node = { type: 'paragraph', attrs, content };
  }

  let listInfo: ParagraphResult['listInfo'];
  if (pPr.numId && pPr.numId !== '0') {
    const ilvl = pPr.ilvl || 0;
    const levels = ctx.numbering[pPr.numId];
    const level = levels?.[String(ilvl)];
    const numFmt = level?.numFmt || 'bullet';
    const ordered = !['bullet', 'none'].includes(numFmt);
    listInfo = { level: ilvl, ordered, numId: pPr.numId, start: level?.start || 1 };
    if (pPr.indentLeft != null) attrs.indent = Math.round(pPr.indentLeft);
  }

  const tocLike = isTocParagraph || tocField || /^toc/i.test(normalizeStyleName(resolved.style?.name || '')) || normalizeStyleName(resolved.style?.name || '').startsWith('inhoudsopgave');
  return { node, listInfo, pageBreakAfter, afterBlocks, isToc: tocLike && !listInfo, tocText: tocLike ? extractTocEntryText(pEl, content) : undefined };
}

function fieldKindFromInstr(instr: string): 'field' | 'toc' | 'hyperlink' | 'other' {
  const s = instr.trim().toUpperCase();
  if (/^TOC\b/.test(s)) return 'toc';
  if (/^(HYPERLINK|REF|PAGEREF|NOTEREF|SEQ|STYLEREF)\b/.test(s)) return 'hyperlink';
  if (/^(PAGE|NUMPAGES|SECTIONPAGES|AUTHOR|FILENAME|DATE|TIME|TITLE|SUBJECT)\b/.test(s)) return 'field';
  return 'other';
}

function fieldNameFromInstr(instr: string): string | null {
  const s = instr.trim().toUpperCase();
  if (/^PAGE\b/.test(s)) return 'pageNumber';
  if (/^(NUMPAGES|SECTIONPAGES)\b/.test(s)) return 'totalPages';
  if (/^AUTHOR\b/.test(s)) return 'author';
  if (/^FILENAME\b/.test(s)) return 'fileName';
  if (/^DATE\b|^TIME\b/.test(s)) return 'date';
  if (/^TITLE\b/.test(s)) return 'title';
  return null;
}

function extractTocEntryText(pEl: Element, content: DocNode[]): string {
  const textParts: string[] = [];
  const walk = (n: DocNode) => {
    if (n.type === 'text') textParts.push(n.text || '');
    else if (n.type === 'hardBreak') textParts.push('\n');
    else n.content?.forEach(walk);
  };
  content.forEach(walk);
  const raw = textParts.join('').replace(/\t+/g, '\t').trim();
  return raw;
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

function parseTable(tblEl: Element, ctx: PkgCtx): DocNode {
  ctx.stats.tables += 1;
  const rows: DocNode[] = [];
  const trs = childrenBy(tblEl, 'tr');
  let headerFlagged = false;
  for (const tr of trs) {
    const trPr = firstChild(tr, 'trPr');
    const isHeader = !!firstChild(trPr, 'tblHeader');
    if (isHeader) headerFlagged = true;
    const cells: DocNode[] = [];
    for (const tc of childrenBy(tr, 'tc')) {
      const tcPr = firstChild(tc, 'tcPr');
      const gridSpan = firstChild(tcPr, 'gridSpan');
      const colspan = Math.max(1, Number(attr(gridSpan, 'val') || 1));
      const tcW = firstChild(tcPr, 'tcW');
      let colwidth: number[] | null = null;
      if (tcW && attr(tcW, 'type') === 'dxa') {
        const w = Math.round(Number(attr(tcW, 'w') || 0) / 15);
        if (w > 0) colwidth = Array.from({ length: colspan }, () => w);
      }
      const shd = firstChild(tcPr, 'shd');
      const fill = attr(shd, 'fill');
      const vAlign = attr(firstChild(tcPr, 'vAlign'), 'val');
      const borders = firstChild(tcPr, 'tcBorders');
      let borderColor: string | null = null;
      if (borders) {
        const b = firstChild(borders, 'top') || firstChild(borders, 'bottom') || firstChild(borders, 'left');
        const col = attr(b, 'color');
        if (col && /^[0-9a-fA-F]{6}$/.test(col) && col !== 'auto') borderColor = `#${col.toUpperCase()}`;
      }
      const childrenBlocks = parseBlocksFromContainer(tc, ctx, true);
      const attrs: Record<string, any> = { colspan, rowspan: 1, colwidth };
      if (fill && /^[0-9a-fA-F]{6}$/.test(fill) && fill !== 'auto') attrs.backgroundColor = `#${fill.toUpperCase()}`;
      if (borderColor) attrs.borderColor = borderColor;
      if (vAlign && ['top', 'center', 'bottom'].includes(vAlign)) attrs.verticalAlign = vAlign === 'center' ? 'middle' : vAlign;
      cells.push({ type: isHeader ? 'tableHeader' : 'tableCell', attrs, content: childrenBlocks.length ? childrenBlocks : [{ type: 'paragraph' }] });
      // Vertical merge is flattened; flag partial compatibility.
    }
    if (cells.length) rows.push({ type: 'tableRow', content: cells });
  }
  const tblPr = firstChild(tblEl, 'tblPr');
  const tblW = firstChild(tblPr, 'tblW');
  let tableWidth = '100%';
  if (tblW && attr(tblW, 'type') === 'pct') {
    const pct = Number(attr(tblW, 'w') || 0);
    if (pct > 0) tableWidth = `${Math.round((pct / 5000) * 100)}%`;
  }
  return {
    type: 'table',
    attrs: { tableStyle: headerFlagged ? 'accent' : 'grid', tableWidth, layoutMode: 'auto' },
    content: rows.length ? rows : [{ type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }] }],
  };
}

/* ------------------------------------------------------------------ */
/* Block assembly (lists, TOC, page breaks)                            */
/* ------------------------------------------------------------------ */

function parseBlocksFromContainer(container: Element, ctx: PkgCtx, isCell = false): DocNode[] {
  const blocks: DocNode[] = [];
  let listStack: { level: number; list: DocNode; lastItem: DocNode }[] = [];
  let tocAccum: { entries: { level: number; text: string; page?: number }[] } | null = null;

  const flushToc = () => {
    if (tocAccum && tocAccum.entries.length) {
      blocks.push({ type: 'toc', attrs: { entries: tocAccum.entries, title: 'Inhoudsopgave' } });
    }
    tocAccum = null;
  };
  const flushLists = () => {
    listStack = [];
  };

  const addListItem = (info: NonNullable<ParagraphResult['listInfo']>, paraNode: DocNode) => {
    while (listStack.length && listStack[listStack.length - 1].level > info.level) listStack.pop();
    let top = listStack[listStack.length - 1];
    if (top && top.level === info.level) {
      // Merge into current list, but start a new list when switching type.
      if (top.list.type !== (info.ordered ? 'orderedList' : 'bulletList')) {
        listStack.pop();
        top = listStack[listStack.length - 1];
      } else {
        const item: DocNode = { type: 'listItem', content: [paraNode] };
        (top.list.content as DocNode[]).push(item);
        top.lastItem = item;
        return;
      }
    }
    if (top && top.level < info.level) {
      const listNode: DocNode = {
        type: info.ordered ? 'orderedList' : 'bulletList',
        attrs: info.ordered ? { start: info.start, type: null } : {},
        content: [],
      };
      const item: DocNode = { type: 'listItem', content: [paraNode] };
      (listNode.content as DocNode[]).push(item);
      (top.lastItem.content as DocNode[]).push(listNode);
      listStack.push({ level: info.level, list: listNode, lastItem: item });
      return;
    }
    const listNode: DocNode = {
      type: info.ordered ? 'orderedList' : 'bulletList',
      attrs: info.ordered ? { start: info.start, type: null } : {},
      content: [{ type: 'listItem', content: [paraNode] }],
    };
    blocks.push(listNode);
    listStack.push({ level: info.level, list: listNode, lastItem: (listNode.content as DocNode[])[0] });
  };

  const handleParagraph = (pEl: Element) => {
    const result = parseParagraph(pEl, ctx);
    // Check for section break in paragraph properties
    const pPr = firstChild(firstChild(pEl, 'pPr'), 'sectPr');
    const hasSectPr = !!pPr;

    if (result.isToc) {
      flushLists();
      if (!tocAccum) tocAccum = { entries: [] };
      const raw = result.tocText || '';
      const parts = raw.split('\t').map((s) => s.trim()).filter(Boolean);
      let text = parts[0] || raw;
      let page: number | undefined;
      const last = parts[parts.length - 1];
      if (parts.length > 1 && /^\d{1,4}$/.test(last)) {
        page = Number(last);
        text = parts.slice(0, -1).join(' ');
      } else {
        const m = raw.match(/^(.*?)\s+(\d{1,4})$/);
        if (m) {
          text = m[1].trim();
          page = Number(m[2]);
        }
      }
      if (text) {
        const pStyleId = parsePPr(firstChild(pEl, 'pPr')).pStyle;
        const style = pStyleId ? ctx.styles[pStyleId] : undefined;
        const levelMatch = `${style?.name || ''} ${pStyleId || ''}`.match(/([1-9])/);
        tocAccum.entries.push({ level: levelMatch ? Number(levelMatch[1]) : 1, text, page });
      }
      if (hasSectPr) {
        flushToc();
        blocks.push({ type: 'pageBreak', attrs: { type: 'section' } });
        ctx.stats.sections += 1;
      }
      return;
    }
    flushToc();

    if (result.listInfo && !isCell) {
      addListItem(result.listInfo, result.node);
    } else {
      flushLists();
      blocks.push(result.node);
    }
    if (result.afterBlocks?.length) {
      flushLists();
      blocks.push(...result.afterBlocks);
    }
    if (result.pageBreakAfter) {
      flushLists();
      blocks.push({ type: 'pageBreak', attrs: { type: 'page' } });
    }
    if (hasSectPr) {
      flushLists();
      blocks.push({ type: 'pageBreak', attrs: { type: 'section' } });
      ctx.stats.sections += 1;
    }
  };

  const walk = (parent: Element, depth = 0) => {
    if (depth > 6) return;
    for (let i = 0; i < parent.childNodes.length; i++) {
      const child = parent.childNodes[i];
      if (child.nodeType !== 1) continue;
      const el = child as Element;
      const name = localName(el);
      if (name === 'p') handleParagraph(el);
      else if (name === 'tbl') {
        flushToc();
        flushLists();
        blocks.push(parseTable(el, ctx));
      } else if (name === 'sdt') {
        const content = firstChild(el, 'sdtContent');
        if (content) walk(content, depth + 1);
      } else if (name === 'customXml' || name === 'ins' || name === 'del' || name === 'moveTo' || name === 'moveFrom') {
        // Block-level tracked container: unwrap content.
        walk(el, depth + 1);
      } else if (name === 'sectPr' || name === 'tblPr' || name === 'tcPr' || name === 'trPr') {
        // handled elsewhere
      } else if (name === 'AlternateContent') {
        const choice = firstChild(el, 'Choice') || firstChild(el, 'Fallback');
        if (choice) walk(choice, depth + 1);
      }
    }
  };
  walk(container);
  flushToc();
  return blocks;
}

/* ------------------------------------------------------------------ */
/* Section properties, headers, footers                                */
/* ------------------------------------------------------------------ */

interface SectInfo {
  pageSettings: PageSettings;
  headerRefs: Record<string, string>;
  footerRefs: Record<string, string>;
  titlePg: boolean;
  hasColumns: boolean;
  hasPageBorders: boolean;
  hasLineNumbers: boolean;
  hasVAlign: boolean;
}

function parseSectPr(sectPr: Element | null): SectInfo {
  const pageSettings: PageSettings = {
    ...DEFAULT_PAGE_SETTINGS,
    margins: { ...DEFAULT_PAGE_SETTINGS.margins },
    pageBorder: { ...DEFAULT_PAGE_SETTINGS.pageBorder },
    watermark: { ...DEFAULT_PAGE_SETTINGS.watermark },
  };
  const info: SectInfo = { pageSettings, headerRefs: {}, footerRefs: {}, titlePg: false, hasColumns: false, hasPageBorders: false, hasLineNumbers: false, hasVAlign: false };
  if (!sectPr) return info;
  const pgSz = firstChild(sectPr, 'pgSz');
  if (pgSz) {
    const w = Number(attr(pgSz, 'w') || 0);
    const h = Number(attr(pgSz, 'h') || 0);
    const orient = attr(pgSz, 'orient');
    if (w > 0 && h > 0) {
      const landscape = orient === 'landscape' || w > h;
      const shortMm = Math.round(twipsToMm(Math.min(w, h)) * 10) / 10;
      const longMm = Math.round(twipsToMm(Math.max(w, h)) * 10) / 10;
      let matched: PageSettings['size'] = 'Custom';
      for (const [name, dims] of Object.entries(PAPER_SIZES_MM)) {
        if (Math.abs(dims.width - shortMm) < 2.5 && Math.abs(dims.height - longMm) < 2.5) {
          matched = name as PageSettings['size'];
          break;
        }
      }
      pageSettings.size = matched;
      if (matched === 'Custom') {
        pageSettings.customWidth = landscape ? longMm : shortMm;
        pageSettings.customHeight = landscape ? shortMm : longMm;
      }
      pageSettings.orientation = landscape ? 'landscape' : 'portrait';
    }
  }
  const pgMar = firstChild(sectPr, 'pgMar');
  if (pgMar) {
    const map: [string, keyof PageSettings['margins']][] = [
      ['top', 'top'],
      ['right', 'right'],
      ['bottom', 'bottom'],
      ['left', 'left'],
      ['header', 'header'],
      ['footer', 'footer'],
    ];
    for (const [attrName, key] of map) {
      const v = attr(pgMar, attrName);
      if (v !== null) {
        const n = Number(v);
        if (Number.isFinite(n)) pageSettings.margins[key] = Math.round(Math.max(key === 'header' || key === 'footer' ? 0 : 0, twipsToMm(Math.abs(n))) * 10) / 10;
      }
    }
  }
  const cols = firstChild(sectPr, 'cols');
  if (cols) {
    const num = Number(attr(cols, 'num') || 1);
    if (num > 1) {
      pageSettings.columns = Math.min(4, num);
      info.hasColumns = true;
    }
    const space = Number(attr(cols, 'space') || 0);
    if (space > 0) pageSettings.columnSpacing = Math.round(twipsToMm(space) * 10) / 10;
  }
  const pgBorders = firstChild(sectPr, 'pgBorders');
  if (pgBorders) {
    const top = firstChild(pgBorders, 'top') || firstChild(pgBorders, 'left') || firstChild(pgBorders, 'bottom') || firstChild(pgBorders, 'right');
    if (top && (attr(top, 'val') || 'single') !== 'nil' && (attr(top, 'val') || 'single') !== 'none') {
      info.hasPageBorders = true;
      const rawStyle = attr(top, 'val') || 'single';
      const col = attr(top, 'color');
      const sz = Number(attr(top, 'sz') || 6);
      pageSettings.pageBorder = {
        enabled: true,
        color: col && /^[0-9a-fA-F]{6}$/.test(col) ? `#${col.toUpperCase()}` : '#94a3b8',
        width: Math.max(0.5, Math.round((sz / 8) * 4) / 4),
        style: rawStyle === 'double' || rawStyle === 'doubleWave' ? 'double' : rawStyle === 'dotted' ? 'dotted' : rawStyle === 'dashed' ? 'dashed' : 'single',
      };
    }
  }
  const ln = firstChild(sectPr, 'lnNumType');
  if (ln && attr(ln, 'countBy')) {
    pageSettings.lineNumbers = true;
    info.hasLineNumbers = true;
  }
  const vAlign = attr(firstChild(sectPr, 'vAlign'), 'val');
  if (vAlign === 'center' || vAlign === 'bottom' || vAlign === 'top') {
    pageSettings.verticalAlign = vAlign;
    if (vAlign !== 'top') info.hasVAlign = true;
  }
  for (const ref of childrenBy(sectPr, 'headerReference')) {
    const type = attr(ref, 'type') || 'default';
    const rid = ref.getAttributeNS(R_NS, 'id') || ref.getAttribute('r:id');
    if (rid) info.headerRefs[type] = rid;
  }
  for (const ref of childrenBy(sectPr, 'footerReference')) {
    const type = attr(ref, 'type') || 'default';
    const rid = ref.getAttributeNS(R_NS, 'id') || ref.getAttribute('r:id');
    if (rid) info.footerRefs[type] = rid;
  }
  const titlePg = firstChild(sectPr, 'titlePg');
  if (titlePg && attr(titlePg, 'val') !== '0' && attr(titlePg, 'val') !== 'false') info.titlePg = true;
  return info;
}

function parseHeaderFooterXml(xml: string | null, ctx: PkgCtx): DocJSON | null {
  if (!xml) return null;
  try {
    const doc = parseXml(xml, 'koptekst/voettekst');
    const root = doc.documentElement;
    const hfCtx: PkgCtx = { ...ctx, isHeaderFooter: true };
    const blocks = parseBlocksFromContainer(root, hfCtx);
    // Strip leading/trailing empty paragraphs for clean editing.
    while (blocks.length && blocks[0].type === 'paragraph' && !blocks[0].content?.length) blocks.shift();
    while (blocks.length && blocks[blocks.length - 1].type === 'paragraph' && !blocks[blocks.length - 1].content?.length) blocks.pop();
    return rawDoc(blocks.length ? blocks : [{ type: 'paragraph' }]);
  } catch {
    return null;
  }
}

function detectWatermarkInXml(xml: string | null): { text: string; color: string; diagonal: boolean } | null {
  if (!xml) return null;
  try {
    const doc = parseXml(xml, 'header');
    const textPath = doc.getElementsByTagName('*');
    for (let i = 0; i < textPath.length; i++) {
      const el = textPath[i];
      if (localName(el) === 'textpath') {
        const text = el.getAttribute('string') || el.getAttribute('data-string') || el.textContent || '';
        if (text.trim()) {
          return { text: text.trim(), color: '#94a3b8', diagonal: true };
        }
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Footnotes, endnotes, comments, metadata                             */
/* ------------------------------------------------------------------ */

function parseNotes(xml: string | null, kind: 'footnote' | 'endnote', ctx: PkgCtx): NoteItem[] {
  if (!xml) return [];
  const out: NoteItem[] = [];
  try {
    const doc = parseXml(xml, kind === 'footnote' ? 'footnotes.xml' : 'endnotes.xml');
    const tag = kind === 'footnote' ? 'footnote' : 'endnote';
    for (const el of Array.from(doc.documentElement.getElementsByTagNameNS('*', tag))) {
      const rawId = attr(el, 'id');
      const type = attr(el, 'type');
      if (!rawId || Number(rawId) <= 0 || type === 'separator' || type === 'continuationSeparator' || type === 'continuationNotice') continue;
      const noteBlocks = parseBlocksFromContainer(el, { ...ctx, notes: [], footnoteIdToNote: {}, endnoteIdToNote: {} });
      const texts: string[] = [];
      const collect = (n: DocNode) => {
        if (n.type === 'text') texts.push(n.text || '');
        else if (n.type === 'hardBreak') texts.push('\n');
        else n.content?.forEach(collect);
      };
      noteBlocks.forEach(collect);
      const text = texts
        .join('')
        .replace(/\n{2,}/g, '\n')
        .trim();
      if (!text) continue;
      const noteId = `${kind === 'footnote' ? 'fn' : 'en'}-${rawId}`;
      out.push({ id: noteId, type: kind, text });
      if (kind === 'footnote') ctx.footnoteIdToNote[rawId] = noteId;
      else ctx.endnoteIdToNote[rawId] = noteId;
    }
  } catch {
    ctx.warnings.push(`Kon ${kind === 'footnote' ? 'voetnoten' : 'eindnoten'} niet volledig lezen.`);
  }
  return out;
}

function parseComments(xml: string | null, ctx: PkgCtx): { id: string; author: string; text: string; createdAt: string; resolved: boolean }[] {
  if (!xml) return [];
  const out: { id: string; author: string; text: string; createdAt: string; resolved: boolean }[] = [];
  try {
    const doc = parseXml(xml, 'comments.xml');
    for (const el of Array.from(doc.documentElement.getElementsByTagNameNS('*', 'comment'))) {
      const rawId = attr(el, 'id');
      if (!rawId) continue;
      const author = attr(el, 'author') || 'Auteur';
      const date = attr(el, 'date') || new Date().toISOString();
      const text = descendants(el, 't').map((t) => t.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const id = `c-${rawId}`;
      ctx.comments[rawId] = id;
      out.push({ id, author, text, createdAt: date, resolved: false });
    }
  } catch {
    ctx.warnings.push('Kon commentaren niet volledig lezen.');
  }
  return out;
}

function parseCoreProps(xml: string | null, appXml: string | null, fallbackName: string): Metadata {
  const now = new Date().toISOString();
  const meta: Metadata = {
    title: fallbackName.replace(/\.docx$/i, ''),
    author: '',
    subject: '',
    keywords: '',
    description: '',
    category: '',
    company: '',
    createdAt: now,
    modifiedAt: now,
    lastModifiedBy: '',
    revision: 1,
  };
  const readDc = (doc: Document, name: string): string => {
    const els = doc.getElementsByTagNameNS('*', name);
    return (els[0]?.textContent || '').trim();
  };
  if (xml) {
    try {
      const doc = parseXml(xml, 'core.xml');
      meta.title = readDc(doc, 'title') || meta.title;
      meta.author = readDc(doc, 'creator');
      meta.subject = readDc(doc, 'subject');
      meta.keywords = readDc(doc, 'keywords');
      meta.description = readDc(doc, 'description');
      meta.category = readDc(doc, 'category');
      meta.lastModifiedBy = readDc(doc, 'lastModifiedBy');
      const created = readDc(doc, 'created');
      const modified = readDc(doc, 'modified');
      if (created) meta.createdAt = created;
      if (modified) meta.modifiedAt = modified;
      const rev = readDc(doc, 'revision');
      if (rev && Number(rev)) meta.revision = Number(rev);
    } catch {
      /* ignore */
    }
  }
  if (appXml) {
    try {
      const doc = parseXml(appXml, 'app.xml');
      const company = doc.getElementsByTagNameNS('*', 'Company')[0]?.textContent;
      if (company) meta.company = company.trim();
    } catch {
      /* ignore */
    }
  }
  return meta;
}

/* ------------------------------------------------------------------ */
/* Main entry                                                          */
/* ------------------------------------------------------------------ */

async function readText(zip: JSZip, path: string): Promise<string | null> {
  const file = zip.file(path);
  if (!file) return null;
  try {
    return await file.async('string');
  } catch {
    return null;
  }
}

export async function validateDocxZip(bytes: Uint8Array, zip: JSZip): Promise<void> {
  if (!bytes || bytes.length < 4) throw new DocxError('Het bestand is leeg of te klein.');
  if (bytes.length > MAX_FILE_BYTES) throw new DocxError('Het bestand is groter dan 60 MB en kan niet worden geopend.');
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new DocxError('Dit is geen geldig DOCX-bestand (ZIP-container ontbreekt).');
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ENTRIES) throw new DocxError('Het DOCX-bestand bevat te veel onderdelen.');
  let total = 0;
  for (const entry of entries) {
    // Mapentries (bijv. "word/") zijn toegestaan; controleer het pad zonder afsluitende slash.
    const isDir = entry.dir || entry.name.endsWith('/');
    const safe = sanitizeZipPath(isDir ? entry.name.replace(/\/+$/, '') : entry.name);
    if (!safe) throw new DocxError('Het DOCX-bestand bevat een onveilig bestandspad.');
    if (isDir) continue;
    const data = (entry as any)._data;
    const size = Number(data?.uncompressedSize || 0);
    if (size > MAX_UNCOMPRESSED) throw new DocxError('Een onderdeel van het DOCX-bestand is te groot.');
    total += size;
    if (total > MAX_UNCOMPRESSED) throw new DocxError('Het uitgepakte DOCX-bestand is te groot (maximaal 180 MB).');
  }
  if (!zip.file('word/document.xml')) throw new DocxError('Het bestand mist word/document.xml en is geen geldig Word-document.');
  const contentTypes = await readText(zip, '[Content_Types].xml');
  if (!contentTypes || !/wordprocessingml/i.test(contentTypes)) throw new DocxError('Het bestand heeft geen Word-documentinhoud.');
}

export async function importDocx(input: { name: string; bytes: Uint8Array }): Promise<DocxImportResult> {
  const { name, bytes } = input;
  if (!/\.docx$/i.test(name)) {
    // Extension is not mandatory if the container is valid; keep a warning only.
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes, { checkCRC32: false });
  } catch {
    throw new DocxError('Het bestand kon niet als DOCX worden gelezen. Het is beschadigd of geen Office Open XML-bestand.');
  }
  await validateDocxZip(bytes, zip);

  const warnings: string[] = [];
  const stats = { paragraphs: 0, tables: 0, images: 0, notes: 0, sections: 0 };

  // Macros are never executed and are not part of the imported package.
  const hasMacros = !!zip.file('word/vbaProject.bin');
  if (hasMacros) warnings.push('Macro’s (vbaProject.bin) zijn gevonden en bewust niet geïmporteerd of uitgevoerd.');

  const [documentXml, stylesXml, numberingXml, settingsXml, coreXml, appXml, relsXml, commentsXml] = await Promise.all([
    readText(zip, 'word/document.xml'),
    readText(zip, 'word/styles.xml'),
    readText(zip, 'word/numbering.xml'),
    readText(zip, 'word/settings.xml'),
    readText(zip, 'docProps/core.xml'),
    readText(zip, 'docProps/app.xml'),
    readText(zip, 'word/_rels/document.xml.rels'),
    readText(zip, 'word/comments.xml'),
  ]);
  if (!documentXml) throw new DocxError('word/document.xml ontbreekt.');
  const docXml = parseXml(documentXml, 'document.xml');
  const body = firstChild(docXml.documentElement, 'body');
  if (!body) throw new DocxError('Het document bevat geen hoofdtekst.');

  const { styles, docDefaultsPPr, docDefaultsRPr } = parseStyles(stylesXml);
  const numbering = parseNumbering(numberingXml);
  const rels = parseRels(relsXml);

  // Preload media safely (validated paths only, reasonable limits).
  const media: Record<string, { dataUrl: string; bytes: number }> = {};
  const mediaFiles = Object.values(zip.files).filter((f) => !f.dir && /^word\/media\/[^/]+$/i.test(f.name));
  let mediaBytes = 0;
  for (const f of mediaFiles) {
    const ext = f.name.split('.').pop()?.toLowerCase() || '';
    const mimeMap: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      bmp: 'image/bmp',
      webp: 'image/webp',
      svg: 'image/svg+xml',
      emf: 'image/emf',
      wmf: 'image/wmf',
      tif: 'image/tiff',
      tiff: 'image/tiff',
    };
    const mime = mimeMap[ext];
    if (!mime) {
      warnings.push(`Mediaonderdeel ${f.name} heeft een niet-ondersteund formaat en is overgeslagen.`);
      continue;
    }
    const raw = (f as any)._data?.uncompressedSize || 0;
    mediaBytes += raw;
    if (mediaBytes > 60 * 1024 * 1024) {
      warnings.push('Media in het DOCX-bestand overschrijdt 60 MB; latere afbeeldingen zijn overgeslagen.');
      break;
    }
    try {
      const buf = await f.async('uint8array');
      media[f.name] = { dataUrl: bytesToDataUrl(buf, mime), bytes: buf.length };
    } catch {
      warnings.push(`Afbeelding ${f.name} kon niet worden gelezen.`);
    }
  }

  const ctx: PkgCtx = {
    styles,
    docDefaultsPPr,
    docDefaultsRPr,
    numbering,
    rels,
    media,
    notes: [],
    footnoteIdToNote: {},
    endnoteIdToNote: {},
    comments: {},
    warnings,
    stats,
  };

  // Notes & comments
  const footnotesXml = await readText(zip, 'word/footnotes.xml');
  const endnotesXml = await readText(zip, 'word/endnotes.xml');
  const footnotes = parseNotes(footnotesXml, 'footnote', ctx);
  const endnotes = parseNotes(endnotesXml, 'endnote', ctx);
  const notes = [...footnotes, ...endnotes];
  stats.notes = notes.length;
  // Populate maps before parsing body (parseNotes already filled them, but re-assign to be explicit).
  const comments = parseComments(commentsXml, ctx);

  // Section properties: final body sectPr
  const bodySectPr = childrenBy(body, 'sectPr').slice(-1)[0] || null;
  const finalSect = parseSectPr(bodySectPr);
  const sectionPrCount = descendants(body, 'sectPr').length;
  if (sectionPrCount > 1) warnings.push(`Het document bevat ${sectionPrCount} secties. Sectie-einden blijven behouden; pagina-instellingen van de laatste sectie worden gebruikt.`);

  // Body blocks (ignore final sectPr by copy? walk skips sectPr already)
  const bodyBlocks = parseBlocksFromContainer(body, ctx);
  if (!bodyBlocks.length) bodyBlocks.push({ type: 'paragraph' });
  const documentJson = rawDoc(bodyBlocks);

  // Even/odd headers setting
  let evenAndOdd = false;
  if (settingsXml) {
    try {
      const settingsDoc = parseXml(settingsXml, 'settings.xml');
      const eo = settingsDoc.getElementsByTagNameNS('*', 'evenAndOddHeaders')[0];
      if (eo) {
        const v = attr(eo, 'val');
        evenAndOdd = !(v === '0' || v === 'false' || v === 'off');
      }
    } catch {
      /* ignore */
    }
  }

  const loadHeaderFooter = async (rid: string | undefined, baseDir: string): Promise<{ json: DocJSON | null; xml: string | null }> => {
    const target = resolveTarget(ctx, rid, baseDir);
    if (!target.path || target.external) return { json: null, xml: null };
    const xml = await readText(zip, target.path);
    if (!xml) return { json: null, xml: null };
    // Part-specific relationships (images inside headers/footers)
    const relPath = target.path.replace(/([^/]+)$/, '_rels/$1.rels');
    const partRelsXml = await readText(zip, relPath);
    const partCtx: PkgCtx = { ...ctx, rels: { ...ctx.rels, ...parseRels(partRelsXml) } };
    return { json: parseHeaderFooterXml(xml, partCtx), xml };
  };

  const [hd, hf, he, fd, ff, fe] = await Promise.all([
    loadHeaderFooter(finalSect.headerRefs.default, 'word'),
    loadHeaderFooter(finalSect.headerRefs.first, 'word'),
    loadHeaderFooter(finalSect.headerRefs.even, 'word'),
    loadHeaderFooter(finalSect.footerRefs.default, 'word'),
    loadHeaderFooter(finalSect.footerRefs.first, 'word'),
    loadHeaderFooter(finalSect.footerRefs.even, 'word'),
  ]);

  const headersFooters: HeadersFooters = {
    differentFirstPage: finalSect.titlePg,
    differentOddEven: evenAndOdd,
    headerDefault: hd.json,
    headerFirst: hf.json,
    headerEven: he.json,
    footerDefault: fd.json,
    footerFirst: ff.json,
    footerEven: fe.json,
  };

  // Watermark detection in any header
  const rawHeaders = [await readText(zip, 'word/header1.xml'), await readText(zip, 'word/header2.xml'), await readText(zip, 'word/header3.xml')];
  for (const xml of rawHeaders) {
    const wm = detectWatermarkInXml(xml);
    if (wm) {
      finalSect.pageSettings.watermark = { enabled: true, text: wm.text, color: wm.color, opacity: 0.12, diagonal: true };
      break;
    }
  }

  // Background color on document element (w:background)
  const bgEl = firstChild(docXml.documentElement, 'background');
  if (bgEl) {
    const col = attr(bgEl, 'color');
    if (col && /^[0-9a-fA-F]{6}$/.test(col) && col.toUpperCase() !== 'FFFFFF') finalSect.pageSettings.pageBackground = `#${col.toUpperCase()}`;
  }

  // Preserve safe, unmodified package parts for round-trip fidelity.
  const preservedParts: PreservedParts = {};
  for (const part of ['word/theme/theme1.xml', 'word/fontTable.xml', 'word/webSettings.xml']) {
    const raw = await readText(zip, part);
    if (raw) preservedParts[part] = raw;
  }

  const meta = parseCoreProps(coreXml, appXml, name);
  if (!meta.title) meta.title = name.replace(/\.docx$/i, '');
  const pkgName = `${(meta.title || name.replace(/\.docx$/i, '') || 'Document').replace(/[\\/:*?"<>|]/g, '').trim() || 'Document'}.docx`;
  const base = createDefaultPackage(pkgName, documentJson);
  const pkg: DocPackage = {
    ...base,
    name: pkgName,
    metadata: meta,
    styles: DEFAULT_STYLES.map((s) => ({ ...s })),
    pageSettings: finalSect.pageSettings,
    headersFooters,
    notes,
    comments,
    sources: [],
    settings: { ...base.settings, language: detectDocumentLanguage(documentXml) },
    compatibility: undefined,
    preservedParts: Object.keys(preservedParts).length ? preservedParts : undefined,
  };

  const report = buildImportReport({
    hasMacros,
    stats,
    warnings: [...new Set(warnings)],
    sectionCount: sectionPrCount,
    hasColumns: finalSect.hasColumns,
    hasPageBorders: finalSect.hasPageBorders,
    hasWatermark: finalSect.pageSettings.watermark.enabled,
    hasVAlign: finalSect.hasVAlign,
    hasLineNumbers: finalSect.hasLineNumbers,
    sourceName: name,
    hasNotes: notes.length > 0,
    hasHeadersFooters: !!(hd.json || fd.json || hf.json || ff.json || he.json || fe.json),
  });

  pkg.compatibility = report;
  pkg.metadata.revision = Math.max(1, meta.revision);
  void countWords;

  return { pkg, report, warnings: report.warnings, stats };
}

function detectDocumentLanguage(xml: string): 'nl-NL' | 'en-US' {
  const m = xml.match(/w:lang[^>]*w:val="([a-zA-Z-]+)"/) || xml.match(/w:lang[^>]*w:eastAsia="([a-zA-Z-]+)"/);
  const val = (m?.[1] || '').toLowerCase();
  if (val.startsWith('en')) return 'en-US';
  if (val.startsWith('nl')) return 'nl-NL';
  return 'nl-NL';
}

function buildImportReport(info: {
  hasMacros: boolean;
  stats: { paragraphs: number; tables: number; images: number; notes: number; sections: number };
  warnings: string[];
  sectionCount: number;
  hasColumns: boolean;
  hasPageBorders: boolean;
  hasWatermark: boolean;
  hasVAlign: boolean;
  hasLineNumbers: boolean;
  sourceName: string;
  hasNotes: boolean;
  hasHeadersFooters: boolean;
}): CompatibilityReport {
  const items: CompatItem[] = [
    { feature: 'Alinea- en tekenopmaak', status: 'full', note: 'Lettertype, grootte, kleuren, vet, cursief, onderstrepen, doorhalen, super-/subscript, uitlijning, regelafstand, inspringing, arcering en alinea-randen worden gelezen uit document.xml en styles.xml.' },
    { feature: 'Stijlen (Kop 1–9, Titel, Ondertitel, Citaat, Bijschrift)', status: 'full', note: 'Stijlnamen en overgeërfde eigenschappen worden omgezet naar de stijlen van OpenWrite.' },
    { feature: 'Lijsten en nummering', status: 'full', note: 'Opsommingen, genummerde lijsten en geneste niveaus worden gelezen uit numbering.xml.' },
    { feature: 'Tabellen', status: 'partial', note: 'Rijen, kolommen, celbreedte, celachtergrond, randen en koprijen worden geïmporteerd. Verticale celsamenvoeging wordt vlak gemaakt.' },
    { feature: 'Afbeeldingen', status: 'partial', note: 'Inline- en verankerde afbeeldingen worden gelezen uit word/media, inclusief grootte, alternatieve tekst en eenvoudige tekstterugloop. Geavanceerde positionering en SVG/EMF worden niet omgezet.' },
    { feature: 'Hyperlinks', status: 'full', note: 'Externe en interne hyperlinks worden via de relaties van document.xml omgezet naar echte links.' },
    { feature: 'Kop- en voetteksten', status: 'partial', note: 'Standaard, eerste pagina en even pagina’s worden gelezen. Kop- en voetteksten van eerdere secties worden niet per sectie bewaard.' },
    { feature: 'Voetnoten en eindnoten', status: 'full', note: 'Noten worden gelezen uit footnotes.xml en endnotes.xml en als noten in het document bewaard.' },
    { feature: 'Secties en pagina-instellingen', status: 'partial', note: 'Papierformaat, oriëntatie, marges, kolommen, paginaranden en veldgegevens van de laatste sectie worden gebruikt. Sectie-einden blijven als pagina-einden behouden.' },
    { feature: 'Automatische inhoudsopgave', status: 'partial', note: 'Inhoudsopgave-paragrafen (TOC-stijlen) worden herkend als inhoudsopgaveblok. Paginanummers worden opnieuw berekend bij bijwerken.' },
    { feature: 'Velden (PAGE, NUMPAGES, AUTHOR, FILENAME, DATE)', status: 'partial', note: 'Veelvoorkomende velden worden omgezet naar automatische velden. Onbekende velden worden als tekst bewaard.' },
    { feature: 'Kolommen', status: 'partial', note: 'Kolommen worden gelezen en toegepast in webweergave, afdruk en PDF. De live paginawergave gebruikt één kolom.' },
    { feature: 'Watermerk', status: 'partial', note: 'Watermerken met een tekstpad in de koptekst worden herkend.' },
    { feature: 'Wijzigingen bijhouden', status: 'full', note: 'Invoegingen (w:ins) en verwijderingen (w:del) worden geïmporteerd en kunnen worden geaccepteerd of geweigerd.' },
    { feature: 'Commentaren', status: 'partial', note: 'Commentaarbereiken en tekst worden gelezen. Bij export worden ze als echte Word-commentaren geschreven.' },
    { feature: 'Macro’s', status: 'none', note: info.hasMacros ? 'vbaProject.bin is gevonden en definitief verwijderd. Macro’s worden nooit uitgevoerd.' : 'Geen macro’s aangetroffen.' },
    { feature: 'SmartArt, WordArt en native Word-grafieken', status: 'none', note: 'Deze complexe tekenelementen worden niet geconverteerd. Een fallback-afbeelding wordt geïmporteerd als die aanwezig is.' },
    { feature: 'Onbekende OOXML-onderdelen', status: 'partial', note: 'Thema (theme1.xml), lettertypentabel (fontTable.xml) en webSettings.xml worden ongewijzigd bewaard en bij DOCX-export teruggeplaatst.' },
  ];
  return { generatedAt: new Date().toISOString(), source: info.sourceName, items, warnings: info.warnings };
}

export { DocxError };
