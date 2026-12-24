import { jsPDF } from 'jspdf';
import type { DocJSON, DocNode, DocPackage, StyleDef } from '../types';
import { MM_TO_PX, getMarginsPx, getPaperMm } from './defaults';
import { docFieldValue, mergeValue, noteNumber, runtime } from './runtime';

const PT_PER_MM = 72 / 25.4;
type RGB = [number, number, number];
type FontFam = 'helvetica' | 'times' | 'courier';

interface TStyle {
  family: FontFam;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color: RGB;
  size: number;
  highlight?: RGB;
  sup?: boolean;
  sub?: boolean;
}

interface Tok {
  kind: 'text' | 'space' | 'break' | 'image';
  text?: string;
  width: number;
  height?: number;
  style: TStyle;
  image?: { src: string; format: string; w: number; h: number };
  noteId?: string;
  spaceFlex?: number;
}

interface PLine {
  tokens: Tok[];
  width: number;
  height: number;
  maxSize: number;
}

interface Bounds {
  left: number;
  right: number;
}

interface PdfResult {
  bytes: Uint8Array;
  fileName: string;
  pages: number;
}

function hexToRgb(color: string | undefined, fallback: RGB = [31, 41, 55]): RGB {
  if (!color) return fallback;
  const c = color.trim();
  const m = c.match(/^#?([0-9a-fA-F]{6})$/);
  if (m) {
    const v = m[1];
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  const rgb = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return fallback;
}

function familyFromName(name: string | undefined): FontFam {
  const n = (name || '').toLowerCase();
  if (/times|georgia|cambria|garamond|serif/.test(n) && !/sans/.test(n)) return 'times';
  if (/courier|consolas|mono/.test(n)) return 'courier';
  return 'helvetica';
}

function pdfFontStyle(s: TStyle): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  if (s.bold && s.italic) return 'bolditalic';
  if (s.bold) return 'bold';
  if (s.italic) return 'italic';
  return 'normal';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export async function exportPdf(pkg: DocPackage): Promise<PdfResult> {
  const paper = getPaperMm(pkg.pageSettings);
  const pageW = paper.width * PT_PER_MM;
  const pageH = paper.height * PT_PER_MM;
  const marginsPx = getMarginsPx(pkg.pageSettings);
  const margin = {
    top: pkg.pageSettings.margins.top * PT_PER_MM,
    right: pkg.pageSettings.margins.right * PT_PER_MM,
    bottom: pkg.pageSettings.margins.bottom * PT_PER_MM,
    left: pkg.pageSettings.margins.left * PT_PER_MM,
    header: (pkg.pageSettings.margins.header ?? 12.7) * PT_PER_MM,
    footer: (pkg.pageSettings.margins.footer ?? 12.7) * PT_PER_MM,
  };
  const contentW = pageW - margin.left - margin.right;
  const pxToPt = 0.75;

  const doc = new jsPDF({ unit: 'pt', format: [pageW, pageH], orientation: 'portrait', compress: true });
  doc.setProperties({
    title: pkg.metadata.title || pkg.name,
    author: pkg.metadata.author || 'OpenWrite',
    subject: pkg.metadata.subject || '',
    keywords: pkg.metadata.keywords || '',
    creator: 'OpenWrite',
  } as any);

  const footnoteNotes = pkg.notes.filter((n) => n.type === 'footnote');
  const endnoteNotes = pkg.notes.filter((n) => n.type === 'endnote');
  const footnoteReserve = footnoteNotes.length ? Math.min(130, 22 + footnoteNotes.reduce((s, n) => s + Math.ceil(n.text.length / 92), 0) * 10.5) : 0;

  let currentPage = 1;
  let y = margin.top;
  const pageNotes: Record<number, string[]> = {};
  let lineNumberCount = 1;
  let fieldPageOverride: number | null = null;
  const headerFooterMode = { active: false };
  const bounds: Bounds = { left: margin.left, right: pageW - margin.right };

  const getContentBottom = () => pageH - margin.bottom - (bounds.left === margin.left ? footnoteReserve : 0);

  const drawPageChrome = () => {
    // background
    const bg = hexToRgb(pkg.pageSettings.pageBackground, [255, 255, 255]);
    doc.setFillColor(bg[0], bg[1], bg[2]);
    doc.rect(0, 0, pageW, pageH, 'F');
    // watermark
    const wm = pkg.pageSettings.watermark;
    if (wm.enabled && wm.text.trim()) {
      const c = hexToRgb(wm.color, [148, 163, 184]);
      doc.saveGraphicsState();
      try {
        doc.setGState(new (doc as any).GState({ opacity: clamp(wm.opacity || 0.12, 0.03, 1) }));
      } catch {
        /* opacity is optional */
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.min(72, pageW * 0.11));
      doc.setTextColor(c[0], c[1], c[2]);
      doc.text(wm.text, pageW / 2, pageH / 2, { align: 'center', angle: wm.diagonal ? 45 : 0 });
      doc.restoreGraphicsState();
    }
    // page border
    const pb = pkg.pageSettings.pageBorder;
    if (pb.enabled) {
      const c = hexToRgb(pb.color, [148, 163, 184]);
      doc.setDrawColor(c[0], c[1], c[2]);
      doc.setLineWidth(Math.max(0.5, pb.width));
      const inset = 16;
      if (pb.style === 'dotted') doc.setLineDashPattern([1.5, 2.5], 0);
      else if (pb.style === 'dashed') doc.setLineDashPattern([5, 3], 0);
      else doc.setLineDashPattern([], 0);
      if (pb.style === 'double') {
        doc.rect(inset, inset, pageW - inset * 2, pageH - inset * 2, 'S');
        doc.rect(inset + 3.5, inset + 3.5, pageW - (inset + 3.5) * 2, pageH - (inset + 3.5) * 2, 'S');
      } else {
        doc.rect(inset, inset, pageW - inset * 2, pageH - inset * 2, 'S');
      }
      doc.setLineDashPattern([], 0);
      doc.setLineWidth(0.7);
    }
  };

  const newPage = () => {
    doc.addPage([pageW, pageH], 'portrait');
    currentPage += 1;
    lineNumberCount = 1;
    y = margin.top;
    bounds.left = margin.left;
    bounds.right = pageW - margin.right;
    drawPageChrome();
  };

  drawPageChrome();

  const ensureSpace = (height: number) => {
    if (y + height > getContentBottom() + 0.5 && y > margin.top + 1) {
      newPage();
    }
  };

  /* ----------------------- style helpers ----------------------- */

  const DEFAULT_HEADING_STYLES: Record<string, Partial<StyleDef>> = {
    heading1: { fontSize: 20, bold: true, color: '#1b3a8f', fontFamily: 'Calibri', spaceBefore: 16, spaceAfter: 8 },
    heading2: { fontSize: 15.5, bold: true, color: '#1f3f99', fontFamily: 'Calibri', spaceBefore: 14, spaceAfter: 6 },
    heading3: { fontSize: 13, bold: true, color: '#233a73', fontFamily: 'Calibri', spaceBefore: 12, spaceAfter: 4 },
    heading4: { fontSize: 11.5, bold: true, color: '#26395f', fontFamily: 'Calibri', spaceBefore: 10, spaceAfter: 3 },
    heading5: { fontSize: 11, bold: true, color: '#2f405f', fontFamily: 'Calibri', spaceBefore: 8, spaceAfter: 2 },
    heading6: { fontSize: 10.5, bold: true, italic: true, color: '#3a4b68', fontFamily: 'Calibri', spaceBefore: 8, spaceAfter: 2 },
    heading7: { fontSize: 10.5, bold: true, color: '#445571', fontFamily: 'Calibri', spaceBefore: 6, spaceAfter: 2 },
    heading8: { fontSize: 10, bold: true, italic: true, color: '#51607a', fontFamily: 'Calibri', spaceBefore: 6, spaceAfter: 1 },
    heading9: { fontSize: 10, italic: true, color: '#5d6b83', fontFamily: 'Calibri', spaceBefore: 6, spaceAfter: 1 },
    title: { fontSize: 28, bold: true, color: '#14265c', fontFamily: 'Georgia', spaceAfter: 4 },
    subtitle: { fontSize: 14, color: '#51607a', fontFamily: 'Calibri', spaceAfter: 14 },
    quote: { fontSize: 12, italic: true, color: '#37455f', fontFamily: 'Georgia', spaceBefore: 8, spaceAfter: 10 },
    caption: { fontSize: 9.5, italic: true, color: '#526078', fontFamily: 'Calibri', align: 'center', spaceAfter: 10 },
    normal: { fontSize: 11, color: '#1f2937', fontFamily: 'Calibri', spaceAfter: 8 },
  };

  const styleDefFor = (node: DocNode): Partial<StyleDef> & { lineHeight?: number } => {
    const attrs = node.attrs || {};
    let id: string | undefined = attrs.wrdStyle;
    if (!id && node.type === 'heading') id = `heading${clamp(Number(attrs.level) || 1, 1, 9)}`;
    if (!id) id = 'normal';
    const def = pkg.styles.find((s) => s.id === id) || { ...(DEFAULT_HEADING_STYLES[id] || DEFAULT_HEADING_STYLES.normal), id, name: id, kind: 'paragraph' };
    return def as any;
  };

  const baseStyleForBlock = (node: DocNode, overrideColor?: RGB): TStyle => {
    const def = styleDefFor(node);
    return {
      family: familyFromName(def.fontFamily || 'Calibri'),
      bold: !!def.bold || node.type === 'heading' && Number(node.attrs?.level) <= 3 && def.bold == null,
      italic: !!def.italic,
      underline: !!def.underline,
      strike: false,
      color: overrideColor || hexToRgb(def.color, [31, 41, 55]),
      size: Number(def.fontSize) || 11,
    };
  };

  const applyMarks = (base: TStyle, marks: DocNode['marks']): TStyle => {
    const s: TStyle = { ...base };
    if (!marks) return s;
    for (const m of marks) {
      switch (m.type) {
        case 'bold':
          s.bold = true;
          break;
        case 'italic':
          s.italic = true;
          break;
        case 'underline':
          s.underline = true;
          break;
        case 'strike':
          s.strike = true;
          break;
        case 'link':
          s.underline = true;
          s.color = [37, 99, 235];
          break;
        case 'superscript':
          s.sup = true;
          break;
        case 'subscript':
          s.sub = true;
          break;
        case 'deletion':
          s.strike = true;
          s.color = [185, 28, 28];
          break;
        case 'insertion':
          s.color = [22, 101, 52];
          break;
        case 'fontSize':
          if (m.attrs?.size) s.size = Number(m.attrs.size);
          break;
        case 'textStyle':
          if (m.attrs?.fontFamily) s.family = familyFromName(m.attrs.fontFamily);
          if (m.attrs?.color) s.color = hexToRgb(m.attrs.color, s.color);
          break;
        case 'highlight':
          if (m.attrs?.color) s.highlight = hexToRgb(m.attrs.color, [255, 255, 0]);
          break;
        default:
          break;
      }
    }
    return s;
  };

  const fontKey = (s: TStyle, scale = 1) => ({ family: s.family, style: pdfFontStyle(s), size: Math.max(4, s.size * scale) });

  const measure = (text: string, s: TStyle, scale = 1): number => {
    const f = fontKey(s, scale);
    doc.setFont(f.family, f.style);
    doc.setFontSize(f.size);
    return doc.getTextWidth(text);
  };

  const fieldText = (name: string): string => {
    if (name === 'pageNumber') return String(fieldPageOverride ?? currentPage);
    if (name === 'totalPages') {
      if (fieldPageOverride != null) return String(totalPagesKnown || currentPage);
      return String(Math.max(runtime.totalPages || 1, currentPage));
    }
    if (name === 'words') return String(runtime.fields.words || '');
    return docFieldValue(name);
  };

  /* ----------------------- tokenization ----------------------- */

  function tokensFromInline(nodes: DocNode[], base: TStyle): Tok[] {
    const tokens: Tok[] = [];
    const pushText = (raw: string, st: TStyle, extra: Partial<Tok> = {}) => {
      const value = raw.replace(/\u00a0/g, ' ');
      if (!value) return;
      const parts = value.split(/(\n)/);
      for (const part of parts) {
        if (part === '\n') {
          tokens.push({ kind: 'break', width: 0, style: st });
          continue;
        }
        if (!part) continue;
        const scale = st.sup || st.sub ? 0.72 : 1;
        const pieces = part.match(/\s+|[^\s]+/g) || [];
        for (const piece of pieces) {
          if (/^\s+$/.test(piece)) {
            const width = (piece.length > 1 ? piece.length * 0.3 : 1) * measure(' ', st, scale);
            tokens.push({ kind: 'space', text: ' ', width, style: st, spaceFlex: 1 });
          } else {
            const width = measure(piece, st, scale);
            tokens.push({ kind: 'text', text: piece, width, style: st, ...extra });
          }
        }
      }
    };

    for (const node of nodes) {
      if (node.type === 'text') {
        let st = applyMarks(base, node.marks);
        let raw = node.text || '';
        const del = node.marks?.some((m) => m.type === 'deletion');
        if (del) raw = raw;
        // Tab characters become a fixed-width gap.
        const tabW = st.size * 2.2;
        const chunks = raw.split('\t');
        chunks.forEach((chunk, i) => {
          if (i > 0) {
            tokens.push({ kind: 'space', text: ' ', width: tabW, style: st, spaceFlex: 0 });
          }
          pushText(chunk, st);
        });
        void st;
      } else if (node.type === 'hardBreak') {
        tokens.push({ kind: 'break', width: 0, style: base });
      } else if (node.type === 'image') {
        const src = String(node.attrs?.src || '');
        const m = src.match(/^data:image\/(png|jpe?g|gif|bmp|webp);base64,/i);
        const ia = node.attrs || {};
        let w = typeof ia.width === 'number' ? ia.width : parseFloat(String(ia.width || '')) || 320;
        if (String(ia.width || '').endsWith('%')) w = (parseFloat(String(ia.width)) / 100) * (contentW / pxToPt);
        let h = typeof ia.height === 'number' ? ia.height : parseFloat(String(ia.height || '')) || w * 0.66;
        if (String(ia.height || '').endsWith('%')) h = (parseFloat(String(ia.height)) / 100) * (contentHGuess / pxToPt);
        w *= pxToPt;
        h *= pxToPt;
        if (m) {
          const fmt = m[1].toLowerCase() === 'jpeg' ? 'JPEG' : m[1].toUpperCase();
          tokens.push({ kind: 'image', width: w, height: h, style: base, image: { src, format: fmt, w, h } });
        } else {
          const alt = node.attrs?.alt || 'Afbeelding';
          const st = { ...base, italic: true, color: [100, 116, 139] as RGB };
          pushText(`[${alt}]`, st);
        }
      } else if (node.type === 'docField') {
        const val = fieldText(node.attrs?.name || '');
        const styled = { ...base, color: [55, 65, 81] as RGB };
        pushText(val, styled, { noteId: undefined });
      } else if (node.type === 'noteRef') {
        const id = node.attrs?.id || '';
        const label = String(noteNumber(id, node.attrs?.noteType === 'endnote' ? 'endnote' : 'footnote'));
        const st = { ...base, sup: true };
        tokens.push({ kind: 'text', text: label, width: measure(label, st, 0.72), style: st, noteId: id });
      } else if (node.type === 'mergeField') {
        const field = node.attrs?.field || '';
        pushText(runtime.mergePreview ? mergeValue(field) : `«${field}»`, base);
      } else if (node.type === 'citation') {
        const ids: string[] = node.attrs?.ids || [];
        const parts = ids.map((id) => runtime.sources.find((s) => s.id === id)).filter(Boolean) as any[];
        const authorLast = (s: any) => {
          if (!s.author) return 'Anoniem';
          const parts = s.author.split(/[,\s]+/).filter(Boolean);
          return s.author.includes(',') ? parts[0] : parts[parts.length - 1] || s.author;
        };
        const style = node.attrs?.style || 'apa';
        const txt = style === 'ieee' ? `[${ids.map((id) => runtime.sources.findIndex((x) => x.id === id) + 1).join(', ')}]` : `(${parts.map((s) => `${authorLast(s)}, ${s.year || 'z.d.'}`).join('; ')})`;
        pushText(txt, base);
      } else if (node.type === 'crossRef') {
        pushText(`${node.attrs?.label || 'verwijzing'}${node.attrs?.page ? ` (pagina ${node.attrs.page})` : ''}`, base);
      } else if (node.type === 'equation') {
        pushText(node.attrs?.latex || '', { ...base, italic: true, family: 'times' });
      } else if (node.type === 'iconNode') {
        const glyphs: Record<string, string> = { star: '★', check: '✓', heart: '♥', arrow: '→', mail: '✉', phone: '☎', bulb: '●', flag: '⚑', warning: '⚠', calendar: '▣', globe: '◍', clock: '◷', user: '●', pin: '◆' };
        const ch = glyphs[node.attrs?.name || 'star'] || '◆';
        pushText(ch, { ...base, color: hexToRgb(node.attrs?.color, [55, 102, 240]) });
      } else if (node.content) {
        tokens.push(...tokensFromInline(node.content, base));
      }
    }
    return tokens;
  }

  const contentHGuess = pageH - margin.top - margin.bottom;

  /* ----------------------- paragraph layout ----------------------- */

  interface LayoutOpts {
    left: number;
    right: number;
    align?: string;
    firstLinePx?: number;
    lineHeightMult?: number;
  }

  function layoutTokens(tokens: Tok[], opts: LayoutOpts): PLine[] {
    const baseLeft = opts.left;
    const firstIndent = (opts.firstLinePx || 0) * pxToPt;
    const lines: PLine[] = [];
    let cur: Tok[] = [];
    let curW = 0;
    let firstLine = true;
    const availFor = () => Math.max(30, opts.right - baseLeft - (firstLine ? firstIndent : 0));
    const lineHeightMult = opts.lineHeightMult || 1.42;

    const makeLine = (tokens: Tok[], width: number): PLine => {
      let maxSize = 0;
      let height = 0;
      for (const t of tokens) {
        if (t.kind === 'image') {
          height = Math.max(height, (t.height || 0) + 4);
        } else if (t.kind !== 'break') {
          const eff = t.style.size * (t.style.sup || t.style.sub ? 0.72 : 1);
          maxSize = Math.max(maxSize, eff);
        }
      }
      if (!maxSize) maxSize = tokens.find((t) => t.kind !== 'image')?.style.size || 11;
      height = Math.max(height, maxSize * lineHeightMult + 3);
      return { tokens, width, height, maxSize };
    };

    const flush = (force = false) => {
      while (cur.length && cur[cur.length - 1].kind === 'space') {
        const sp = cur.pop()!;
        curW -= sp.width;
      }
      if (cur.length || force) {
        lines.push(makeLine(cur, curW));
      } else if (lines.length === 0) {
        // empty line for an empty paragraph
        lines.push(makeLine([], 0));
      }
      cur = [];
      curW = 0;
      firstLine = false;
    };

    for (const token of tokens) {
      if (token.kind === 'break') {
        flush(true);
        continue;
      }
      if (token.kind === 'space') {
        if (!cur.length) continue;
        cur.push(token);
        curW += token.width;
        continue;
      }
      const avail = availFor();
      if (token.kind === 'image') {
        let img = token;
        if (img.width > avail) {
          const scale = avail / img.width;
          img = { ...img, width: avail, height: (img.height || 0) * scale, image: img.image ? { ...img.image, w: img.width * scale, h: (img.height || 0) * scale } : undefined };
        }
        if (curW + img.width > avail + 0.5 && cur.some((t) => t.kind !== 'space')) {
          flush();
        }
        cur.push(img);
        curW += img.width;
        continue;
      }
      // text token; split words that are longer than a full line
      let text = token.text || '';
      let style = token.style;
      let remaining = text;
      while (remaining) {
        const w = measure(remaining, style, style.sup || style.sub ? 0.72 : 1);
        const curAvail = availFor() - curW;
        if (w <= curAvail + 0.5) {
          cur.push({ ...token, text: remaining, width: w, style });
          curW += w;
          break;
        }
        if (cur.some((t) => t.kind !== 'space')) {
          flush();
          continue; // retry on fresh line
        }
        // single word too long: split by characters
        let fit = 1;
        while (fit < remaining.length && measure(remaining.slice(0, fit + 1), style, style.sup || style.sub ? 0.72 : 1) <= curAvail - 0.5) fit += 1;
        const head = remaining.slice(0, fit);
        const hw = measure(head, style, style.sup || style.sub ? 0.72 : 1);
        cur.push({ ...token, text: head, width: hw, style });
        curW += hw;
        remaining = remaining.slice(fit);
        flush();
      }
    }
    if (cur.length || lines.length === 0) flush();
    else if (cur.length) flush();
    return lines;
  }

  function paintTokens(line: PLine, startX: number, topY: number, align: string, availWidth: number, extraPerSpace: number) {
    let x = startX;
    const lineH = line.height;
    const baseLineTop = topY;
    // Compute vertical baseline from the largest text size in this line.
    const maxTextSize = line.tokens.reduce((m, t) => (t.kind === 'text' || t.kind === 'space' ? Math.max(m, t.style.size * (t.style.sup || t.style.sub ? 0.72 : 1)) : m), line.maxSize || 11);
    const baseline = baseLineTop + Math.max(9, lineH * 0.72);
    for (const tok of line.tokens) {
      if (tok.kind === 'space') {
        x += tok.width + (tok.spaceFlex ? extraPerSpace : 0);
        continue;
      }
      if (tok.kind === 'image' && tok.image) {
        const imgH = tok.height || tok.image.h;
        try {
          doc.addImage(tok.image.src, tok.image.format, x + 1, baseLineTop + 1, tok.width - 2, imgH, undefined, 'FAST');
        } catch {
          /* skip unsupported image */
        }
        x += tok.width;
        continue;
      }
      if (tok.kind !== 'text') continue;
      if (!tok.text) {
        x += tok.width || 0;
        continue;
      }
      const st = tok.style;
      const scale = st.sup || st.sub ? 0.72 : 1;
      const f = fontKey(st, scale);
      doc.setFont(f.family, f.style);
      doc.setFontSize(f.size);
      doc.setTextColor(st.color[0], st.color[1], st.color[2]);
      if (st.highlight) {
        doc.setFillColor(st.highlight[0], st.highlight[1], st.highlight[2]);
        doc.rect(x - 0.5, baseLineTop + 2, tok.width + 1, lineH - 4, 'F');
        doc.setTextColor(st.color[0], st.color[1], st.color[2]);
      }
      const dy = st.sup ? -maxTextSize * 0.34 : st.sub ? maxTextSize * 0.18 : 0;
      doc.text(tok.text, x, baseline + dy);
      if (st.underline) {
        doc.setDrawColor(st.color[0], st.color[1], st.color[2]);
        doc.setLineWidth(Math.max(0.5, f.size * 0.055));
        doc.line(x, baseline + dy + f.size * 0.13, x + tok.width, baseline + dy + f.size * 0.13);
      }
      if (st.strike) {
        doc.setDrawColor(st.color[0], st.color[1], st.color[2]);
        doc.setLineWidth(Math.max(0.5, f.size * 0.055));
        doc.line(x, baseline + dy - f.size * 0.28, x + tok.width, baseline + dy - f.size * 0.28);
      }
      if (tok.noteId) {
        if (!pageNotes[currentPage]) pageNotes[currentPage] = [];
        if (holder.currentPageCapture != null) pageNotes[holder.currentPageCapture].push(tok.noteId);
        else if (!pageNotes[currentPage].includes(tok.noteId)) pageNotes[currentPage].push(tok.noteId);
      }
      x += tok.width + (extraPerSpace && tok.kind === 'text' ? 0 : 0);
    }
  }

  // Helper object so paintTokens can attribute notes to the page that is active at paint time.
  const holder: { currentPageCapture: number | null } = { currentPageCapture: null };

  function renderLinesAt(lines: PLine[], opts: { left: number; right: number; align: string; firstIndentPx?: number; shading?: string; border?: boolean; borderColor?: string; lineNumbered?: boolean; paintOnly?: boolean; startY?: number; maxBottom?: number }) {
    const left = opts.left;
    const right = opts.right;
    const firstIndent = (opts.firstIndentPx || 0) * pxToPt;
    const bg = opts.shading ? hexToRgb(opts.shading, [243, 246, 252]) : null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!opts.paintOnly) {
        const limit = opts.maxBottom ?? getContentBottom();
        if (y + line.height > limit + 0.5 && y > margin.top + 1) {
          newPage();
        }
      }
      const lineTop = opts.paintOnly ? (opts.startY || 0) + 0 : y;
      void lineTop;
      const topY = opts.paintOnly ? y : y;
      const lineLeft = left + (i === 0 ? firstIndent : 0);
      const avail = right - lineLeft;
      if (bg) {
        doc.setFillColor(bg[0], bg[1], bg[2]);
        doc.rect(left, topY, (opts.border ? left + 0 : 0) + (right - left), line.height, 'F');
      }
      if (opts.border) {
        const c = hexToRgb(opts.borderColor || '#cbd5e1', [203, 213, 225]);
        doc.setDrawColor(c[0], c[1], c[2]);
        doc.setLineWidth(0.6);
        doc.rect(left, topY, right - left, line.height, 'S');
      }
      const lineWidth = line.tokens.reduce((s, t) => s + t.width, 0);
      let startX = lineLeft;
      if (opts.align === 'center') startX = lineLeft + Math.max(0, (avail - lineWidth) / 2);
      else if (opts.align === 'right') startX = lineLeft + Math.max(0, avail - lineWidth);
      let extra = 0;
      if (opts.align === 'justify' && i < lines.length - 1) {
        const spaces = line.tokens.filter((t) => t.kind === 'space' && t.spaceFlex).length;
        if (spaces > 0) extra = Math.max(0, (avail - lineWidth) / spaces);
      }
      if (opts.lineNumbered && !headerFooterMode.active) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(120, 130, 148);
        doc.text(String(lineNumberCount), margin.left - 26, topY + line.height * 0.68);
        lineNumberCount += 1;
      }
      paintTokens(line, startX, topY, opts.align, avail, extra);
      if (!opts.paintOnly) y += line.height;
    }
  }

  /* ----------------------- block renderers ----------------------- */

  function spacingPx(node: DocNode): { before: number; after: number; indent: number; first: number; lhMult: number; align: string; shading?: string; border: boolean; borderColor?: string } {
    const a = node.attrs || {};
    const def = styleDefFor(node);
    const defaultAfter = node.type === 'heading' ? undefined : def.spaceAfter != null ? def.spaceAfter : 8;
    const before = a.spaceBefore != null ? Number(a.spaceBefore) : def.spaceBefore != null ? def.spaceBefore : 0;
    const after = a.spaceAfter != null ? Number(a.spaceAfter) : defaultAfter != null ? defaultAfter : 8;
    let lh = 1.42;
    const rawLh = a.lineHeight ?? def.lineHeight;
    if (typeof rawLh === 'number') lh = rawLh;
    else if (typeof rawLh === 'string' && rawLh.endsWith('px')) lh = parseFloat(rawLh) / 16 || 1.3;
    return {
      before,
      after,
      indent: a.indent != null ? Number(a.indent) : 0,
      first: a.firstLineIndent != null ? Number(a.firstLineIndent) : 0,
      lhMult: lh,
      align: a.textAlign || def.align || 'left',
      shading: a.shading || undefined,
      border: !!a.border,
      borderColor: a.borderColor || undefined,
    };
  }

  function renderParagraph(node: DocNode, opts: { bounds?: Bounds; prefix?: string; prefixWidthPx?: number; skipSpacing?: boolean; baseColor?: RGB; alignOverride?: string; firstIndentOverridePx?: number; listLevel?: number } = {}) {
    const b = opts.bounds || bounds;
    const sp = spacingPx(node);
    const base = baseStyleForBlock(node, opts.baseColor);
    const tokens = tokensFromInline(node.content || [], base);
    if (opts.prefix) {
      const pt = typeof opts.prefix === 'string' ? opts.prefix : '';
      const st = { ...base, bold: false, color: base.color };
      const pw = measure(pt + ' ', st);
      const prefTok: Tok = { kind: 'text', text: pt, width: pw - measure(' ', st), style: st };
      const spaceTok: Tok = { kind: 'space', text: ' ', width: measure(' ', st), style: st, spaceFlex: 0 };
      tokens.unshift(prefTok, spaceTok);
    }
    // Optional explicit first-line indent override for hanging lists: the prefix sits in the hanging area.
    let firstLinePx = sp.first;
    if (opts.firstIndentOverridePx != null) firstLinePx = opts.firstIndentOverridePx;
    const left = b.left + sp.indent * pxToPt + (opts.skipSpacing ? 0 : 0);
    const lines = layoutTokens(tokens, { left, right: b.right, align: opts.alignOverride || sp.align, firstLinePx, lineHeightMult: sp.lhMult });
    // Lists: prefix is part of the first line, so start first line further left by hanging width.
    let firstIndentPx = firstLinePx;
    if (opts.prefix && opts.firstIndentOverridePx != null && opts.firstIndentOverridePx < 0) {
      firstIndentPx = opts.firstIndentOverridePx;
    }
    if (!opts.skipSpacing) {
      const beforePt = sp.before * pxToPt;
      if (beforePt > 0 && y > margin.top + 1) ensureSpace(beforePt + 6);
      if (y > margin.top + 1) y += beforePt;
    }
    renderLinesAt(lines, {
      left,
      right: b.right,
      align: opts.alignOverride || sp.align,
      firstIndentPx,
      shading: sp.shading,
      border: sp.border,
      borderColor: sp.borderColor,
      lineNumbered: pkg.pageSettings.lineNumbers,
    });
    if (!opts.skipSpacing) {
      y += sp.after * pxToPt;
    }
  }

  function renderList(list: DocNode, level: number, b: Bounds) {
    let n = Number(list.attrs?.start) || 1;
    const ordered = list.type === 'orderedList';
    for (const item of list.content || []) {
      let firstPara = true;
      for (const child of item.content || []) {
        if (child.type === 'paragraph' || child.type === 'heading') {
          const indentPx = 18 + level * 22;
          let prefix: string | undefined;
          if (firstPara) {
            prefix = ordered ? `${n}.` : ['•', '◦', '▪'][level % 3];
            n += 1;
          }
          const tokens = tokensFromInline(child.content || [], baseStyleForBlock(child));
          if (prefix) tokens.unshift({ kind: 'text', text: prefix, width: measure(prefix, baseStyleForBlock(child)), style: baseStyleForBlock(child) }, { kind: 'space', text: ' ', width: measure(' ', baseStyleForBlock(child)), style: baseStyleForBlock(child), spaceFlex: 0 });
          const lines = layoutTokens(tokens, { left: b.left + indentPx * pxToPt, right: b.right, align: 'left', firstLinePx: -18, lineHeightMult: 1.38 });
          // Prefix hangs at b.left + (indentPx - 18) * pxToPt; text begins on the same first line.
          renderLinesAt(lines, { left: b.left + indentPx * pxToPt, right: b.right, align: 'left', firstIndentPx: -18, lineNumbered: false });
          y += 3.5;
          firstPara = false;
        } else if (child.type === 'bulletList' || child.type === 'orderedList') {
          renderList(child, level + 1, b);
        } else {
          renderBlock(child, b);
        }
      }
      y += 2;
    }
  }

  function cellLines(cell: DocNode, width: number, overrideColor?: RGB): { lines: PLine[]; height: number } {
    const all: { line: PLine; left: number }[] = [];
    let total = 0;
    const baseStyle = () => baseStyleForBlock(cell.content?.[0] || { type: 'paragraph' }, overrideColor);
    for (const block of cell.content || []) {
      if (block.type === 'paragraph' || block.type === 'heading') {
        const base = baseStyleForBlock(block, overrideColor);
        const tokens = tokensFromInline(block.content || [], base);
        const align = block.attrs?.textAlign || (block.type === 'heading' ? 'left' : 'left');
        const lines = layoutTokens(tokens, { left: 0, right: width, align, lineHeightMult: 1.34 });
        for (const line of lines) {
          all.push({ line, left: 0 });
          total += line.height;
        }
        total += 3;
      } else if (block.type === 'bulletList' || block.type === 'orderedList') {
        let n = Number(block.attrs?.start) || 1;
        for (const item of block.content || []) {
          const para = (item.content || []).find((c) => c.type === 'paragraph');
          if (!para) continue;
          const base = baseStyleForBlock(para, overrideColor);
          const prefix = block.type === 'orderedList' ? `${n}. ` : '• ';
          n += 1;
          const tokens: Tok[] = [
            { kind: 'text', text: prefix.trim(), width: measure(prefix.trim(), base), style: base },
            { kind: 'space', text: ' ', width: measure(' ', base), style: base },
            ...tokensFromInline(para.content || [], base),
          ];
          const lines = layoutTokens(tokens, { left: 10, right: width, align: 'left', lineHeightMult: 1.34 });
          for (const line of lines) {
            all.push({ line, left: 10 });
            total += line.height;
          }
          total += 2;
        }
      } else {
        const txt = paragraphPlainText(block);
        if (txt) {
          const base = baseStyleForBlock({ type: 'paragraph' }, overrideColor);
          const lines = layoutTokens(tokensFromInline([{ type: 'text', text: txt }], base), { left: 0, right: width, align: 'left', lineHeightMult: 1.34 });
          for (const line of lines) {
            all.push({ line, left: 0 });
            total += line.height;
          }
        }
      }
    }
    if (!all.length) {
      const base = baseStyleForBlock({ type: 'paragraph' }, overrideColor);
      const line = layoutTokens([], { left: 0, right: width, lineHeightMult: 1.34 })[0];
      all.push({ line, left: 0 });
      total += line.height;
      void base;
    }
    // Store left offsets on lines via temporary map keyed by index: return sequential with left attached.
    return { lines: all.map((a) => ({ ...a.line, _left: a.left } as any)), height: total };
  }

  function paintCell(cell: DocNode, x: number, top: number, width: number, height: number, overrideColor: RGB | undefined, pad: number, borderColor: string, borders: boolean) {
    const ca = cell.attrs || {};
    const fill = ca.backgroundColor ? hexToRgb(ca.backgroundColor) : null;
    if (fill) {
      doc.setFillColor(fill[0], fill[1], fill[2]);
      doc.rect(x, top, width, height, 'F');
    }
    if (borders) {
      const bc = hexToRgb(ca.borderColor || borderColor, [184, 194, 211]);
      doc.setDrawColor(bc[0], bc[1], bc[2]);
      doc.setLineWidth(0.6);
      doc.rect(x, top, width, height, 'S');
    }
    const innerW = width - pad * 2;
    const { lines } = cellLines(cell, innerW, overrideColor);
    let innerY = top + pad;
    // Vertical alignment
    const valign = ca.verticalAlign || 'top';
    if (valign === 'middle' || valign === 'center') innerY = top + Math.max(pad, (height - lines.reduce((s, l) => s + l.height, 0)) / 2);
    else if (valign === 'bottom') innerY = top + Math.max(pad, height - lines.reduce((s, l) => s + l.height, 0) - pad);
    for (const line of lines as any[]) {
      const lx = x + pad + (line._left || 0);
      const lw = innerW - (line._left || 0);
      paintTokens(line, lx, innerY, 'left', lw, 0);
      innerY += line.height;
    }
  }

  function renderTable(node: DocNode, b: Bounds) {
    const tableStyle = node.attrs?.tableStyle || 'grid';
    const rows = (node.content || []).filter((r) => r.type === 'tableRow');
    if (!rows.length) return;
    const colCount = Math.max(1, ...rows.map((r) => (r.content || []).reduce((s, c) => s + Math.max(1, Number(c.attrs?.colspan) || 1), 0)));
    const totalW = b.right - b.left;
    const colW = totalW / colCount;
    const pad = 5;
    const borders = tableStyle !== 'plain';
    const borderColor = tableStyle === 'minimal' ? '#d8dee9' : '#b8c2d3';
    let headerRow: DocNode | null = null;
    if (rows[0].content?.every((c) => c.type === 'tableHeader')) headerRow = rows[0];

    const measureRow = (row: DocNode, header: boolean) => {
      const cells = row.content || [];
      let colIndex = 0;
      let rowH = 12;
      for (const cell of cells) {
        const span = Math.max(1, Number(cell.attrs?.colspan) || 1);
        const w = colW * span - pad * 2;
        const override = tableStyle === 'accent' && header ? ([255, 255, 255] as RGB) : undefined;
        const { height } = cellLines(cell, w, override);
        rowH = Math.max(rowH, height + pad * 2);
        colIndex += span;
      }
      return rowH;
    };

    const drawRow = (row: DocNode, header: boolean, isFirstBodyRow: boolean, rowIndex: number) => {
      const cells = row.content || [];
      const h = measureRow(row, header);
      y += 2;
      let col = 0;
      for (const cell of cells) {
        const span = Math.max(1, Number(cell.attrs?.colspan) || 1);
        const w = colW * span;
        const x = b.left + col * colW;
        const styleFill = tableStyle === 'accent' && header ? '#1f3f99' : tableStyle === 'striped' && !header && rowIndex % 2 === 1 ? '#f3f6fb' : null;
        if (styleFill && !cell.attrs?.backgroundColor) {
          const c = hexToRgb(styleFill);
          doc.setFillColor(c[0], c[1], c[2]);
          doc.rect(x, y, w, h, 'F');
        }
        const override = tableStyle === 'accent' && header ? ([255, 255, 255] as RGB) : undefined;
        paintCell(cell, x, y, w, h, override, pad, borderColor, borders);
        col += span;
      }
      y += h;
      // Header bottom border accent
      if (tableStyle === 'accent' && header) {
        doc.setDrawColor(31, 63, 153);
        doc.setLineWidth(1.5);
        doc.line(b.left, y, b.right, y);
      }
      void isFirstBodyRow;
    };

    // Header top spacing
    y += 4;
    const firstIsHeader = !!headerRow;
    const headerH = headerRow ? measureRow(headerRow, true) : 0;
    ensureSpace(headerH + 24);
    if (headerRow) drawRow(headerRow, true, false, 0);

    let bodyIndex = 0;
    for (let ri = firstIsHeader ? 1 : 0; ri < rows.length; ri++) {
      const row = rows[ri];
      const rh = measureRow(row, false);
      if (y + rh + 4 > getContentBottom() && y > margin.top + 1) {
        newPage();
        if (headerRow) drawRow(headerRow, true, true, 0);
      }
      drawRow(row, false, bodyIndex === 0, bodyIndex);
      bodyIndex += 1;
    }
    y += 8;
  }

  function paragraphPlainText(node: DocNode): string {
    const out: string[] = [];
    const walk = (n: DocNode) => {
      if (n.type === 'text') out.push(n.text || '');
      else if (n.type === 'hardBreak') out.push('\n');
      else if (n.type === 'docField') out.push(fieldText(n.attrs?.name || ''));
      else if (n.type === 'mergeField') out.push(runtime.mergePreview ? mergeValue(n.attrs?.field || '') : `«${n.attrs?.field || ''}»`);
      else if (n.type === 'noteRef') out.push(String(noteNumber(n.attrs?.id || '')));
      else if (n.type === 'citation' || n.type === 'crossRef') {
        const tmp = tokensFromInline([n], baseStyleForBlock({ type: 'paragraph' }));
        tmp.forEach((t) => out.push(t.text || ''));
      } else if (n.type === 'image') out.push(n.attrs?.alt ? `[${n.attrs.alt}]` : '[Afbeelding]');
      else if (n.type === 'equation') out.push(n.attrs?.latex || '');
      else if (n.type === 'iconNode') out.push('◆');
      else n.content?.forEach(walk);
    };
    (node.content || []).forEach(walk);
    return out.join('');
  }

  function renderToc(node: DocNode) {
    const entries: { level: number; text: string; page?: number }[] = node.attrs?.entries || [];
    const titleBase: TStyle = { family: 'helvetica', bold: true, italic: false, underline: false, strike: false, color: [27, 58, 143], size: 18 };
    const titleTok = tokensFromInline([{ type: 'text', text: node.attrs?.title || 'Inhoudsopgave' }], titleBase);
    const titleLines = layoutTokens(titleTok, { left: bounds.left, right: bounds.right, lineHeightMult: 1.25 });
    ensureSpace(20);
    renderLinesAt(titleLines, { left: bounds.left, right: bounds.right, align: 'left' });
    y += 10;
    if (!entries.length) {
      const st: TStyle = { family: 'helvetica', bold: false, italic: true, underline: false, strike: false, color: [100, 116, 139], size: 10.5 };
      renderLinesAt(layoutTokens(tokensFromInline([{ type: 'text', text: 'Geen inhoudsopgave-items. Werk de inhoudsopgave bij in het tabblad Verwijzingen.' }], st), { left: bounds.left, right: bounds.right }), { left: bounds.left, right: bounds.right, align: 'left' });
      y += 10;
      return;
    }
    for (const entry of entries) {
      const level = Math.max(1, Math.min(9, Number(entry.level) || 1));
      const indent = (level - 1) * 14;
      const st: TStyle = {
        family: 'helvetica',
        bold: level === 1,
        italic: false,
        underline: false,
        strike: false,
        color: level === 1 ? [30, 41, 59] : [55, 65, 81],
        size: 12 - Math.min(2, (level - 1) * 0.5),
      };
      const pageStr = entry.page != null ? String(entry.page) : '';
      const pageW = measure(pageStr, st);
      const titleTok = tokensFromInline([{ type: 'text', text: entry.text || '' }], st);
      const lines = layoutTokens(titleTok, { left: bounds.left + indent, right: bounds.right - pageW - 22, lineHeightMult: 1.4 });
      const lineH = Math.max(16, st.size * 1.55);
      ensureSpace(lineH * lines.length);
      lines.forEach((line, li) => {
        renderLinesAt([line], { left: bounds.left + indent, right: bounds.right - pageW - 22, align: 'left' });
        if (li === lines.length - 1) {
          // dot leader + page number on the last line
          const lineEnd = bounds.left + indent + line.width + 6;
          const pageX = bounds.right - pageW;
          const dotW = measure('.', st);
          const startDot = lineEnd;
          const endDot = pageX - 4;
          if (endDot > startDot) {
            const count = Math.max(0, Math.floor((endDot - startDot) / dotW));
            // reposition the already drawn last line's y to draw dots and page number
            const baseline = y - (line.height - Math.max(9, line.height * 0.72));
            doc.setFont('helvetica', pdfFontStyle(st) === 'bold' ? 'bold' : 'normal');
            doc.setFontSize(st.size);
            doc.setTextColor(130, 140, 156);
            doc.text('.'.repeat(count), startDot, baseline);
            doc.setTextColor(st.color[0], st.color[1], st.color[2]);
            doc.setFont('helvetica', pdfFontStyle(st));
            doc.text(pageStr, pageX, baseline);
          } else {
            const baseline = y - (line.height - Math.max(9, line.height * 0.72));
            doc.setFont('helvetica', pdfFontStyle(st));
            doc.setFontSize(st.size);
            doc.setTextColor(st.color[0], st.color[1], st.color[2]);
            doc.text(pageStr, pageX, baseline);
          }
        }
      });
    }
    y += 10;
  }

  function colorWithOpacity(hex: string, opacity: number): RGB {
    const c = hexToRgb(hex, [55, 102, 240]);
    const mix = (v: number) => Math.round(255 - (255 - v) * Math.max(0.08, Math.min(1, opacity)));
    return [mix(c[0]), mix(c[1]), mix(c[2])];
  }

  function renderGraphic(node: DocNode) {
    const kind = node.attrs?.kind || 'shape';
    const color = hexToRgb(node.attrs?.color || '#3766f0');
    if (kind === 'chart') {
      const data = node.attrs?.data || {};
      const labels: string[] = Array.isArray(data.labels) ? data.labels : [];
      const values: number[] = Array.isArray(data.values) ? data.values : [];
      const w = Math.min(contentW, 380);
      const h = 190;
      ensureSpace(h + 20);
      const x0 = bounds.left + (bounds.right - bounds.left - w) / 2;
      const max = Math.max(1, ...values.map((v) => Number(v) || 0));
      const barAreaH = h - 40;
      const step = w / Math.max(1, labels.length || values.length);
      const barW = Math.min(44, step * 0.55);
      const baselineY = y + 12 + barAreaH;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.7);
      doc.line(x0 + 24, y + 10, x0 + 24, baselineY);
      doc.line(x0 + 24, baselineY, x0 + w - 8, baselineY);
      (values.length ? values : [0]).forEach((raw, i) => {
        const v = Number(raw) || 0;
        const bh = (v / max) * barAreaH;
        const bx = x0 + 30 + i * ((w - 40) / Math.max(1, values.length));
        doc.setFillColor(color[0], color[1], color[2]);
        doc.roundedRect(bx + 2, baselineY - bh, barW, bh, 2, 2, 'F');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        const label = labels[i] ?? String(i + 1);
        doc.text(String(v), bx + 2 + barW / 2, baselineY - bh - 4, { align: 'center' });
        doc.text(label.slice(0, 12), bx + 2 + barW / 2, baselineY + 13, { align: 'center' });
      });
      y += h + 16;
      return;
    }
    if (kind === 'signature') {
      const w = Math.min(260, contentW * 0.5);
      ensureSpace(60);
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.8);
      doc.line(bounds.left, y + 22, bounds.left + w, y + 22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(31, 41, 55);
      doc.text(node.attrs?.text || 'Handtekening', bounds.left, y + 38);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Datum: ${new Date().toLocaleDateString('nl-NL')}`, bounds.left, y + 51);
      y += 66;
      return;
    }
    const shape = node.attrs?.shape || 'rectangle';
    const w = Math.min(200, contentW * 0.5);
    const h = Math.round(w * 0.48);
    ensureSpace(h + 34);
    const x = bounds.left + (bounds.right - bounds.left - w) / 2;
    doc.setFillColor(color[0], color[1], color[2]);
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(1);
    const midX = x + w / 2;
    const topY = y + 6;
    if (shape === 'ellipse') doc.ellipse(midX, topY + h / 2, w / 2, h / 2, 'F');
    else if (shape === 'rounded') doc.roundedRect(x, topY, w, h, 12, 12, 'F');
    else if (shape === 'triangle') doc.triangle(midX, topY, x + w, topY + h, x, topY + h, 'F');
    else if (shape === 'diamond') {
      doc.lines([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], midX, topY, [1, 1], 'F', true);
    } else if (shape === 'star') {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? Math.min(w, h) / 2 : Math.min(w, h) / 4.5;
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        pts.push([midX + r * Math.cos(ang), topY + h / 2 + r * Math.sin(ang)]);
      }
      doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]] as [number, number]), pts[0][0], pts[0][1], [1, 1], 'F', true);
    } else if (shape === 'arrow') {
      doc.lines([[w * 0.55, 0], [0, -h * 0.22], [w * 0.35, -h * 0.36 - h * 0.22], [0, h * 0.58], [0, -h * 0.22], [-w * 0.9, 0]], x, topY + h * 0.36, [1, 1], 'F', true);
    } else if (shape === 'line') {
      doc.setLineWidth(3);
      doc.line(x, topY + h, x + w, topY);
    } else {
      doc.rect(x, topY, w, h, 'F');
    }
    if (node.attrs?.text) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(String(node.attrs.text), midX, topY + h + 16, { align: 'center' });
      y += h + 30;
    } else {
      y += h + 14;
    }
  }

  function renderTextbox(node: DocNode) {
    const saved = { left: bounds.left, right: bounds.right };
    const boxW = Math.min(contentW * 0.82, contentW * (parseFloat(String(node.attrs?.width || '72%')) / 100 || 0.72));
    bounds.left = saved.left + 14;
    bounds.right = saved.left + boxW;
    y += 6;
    for (const child of node.content || []) renderBlock(child, bounds);
    bounds.left = saved.left;
    bounds.right = saved.right;
    y += 8;
  }

  function renderBlock(node: DocNode, b: Bounds) {
    switch (node.type) {
      case 'paragraph':
      case 'heading':
        renderParagraph(node, { bounds: b });
        break;
      case 'bulletList':
      case 'orderedList':
        renderList(node, 0, b);
        break;
      case 'blockquote': {
        for (const child of node.content || []) {
          renderParagraph(child, { bounds: { left: b.left + 20, right: b.right - 10 }, baseColor: [55, 69, 95] });
        }
        break;
      }
      case 'codeBlock': {
        const text = (node.content || []).map((n) => n.text || '').join('');
        const st: TStyle = { family: 'courier', bold: false, italic: false, underline: false, strike: false, color: [30, 41, 59], size: 9.5 };
        const lines = layoutTokens(tokensFromInline([{ type: 'text', text }], st), { left: b.left + 8, right: b.right - 8 });
        renderLinesAt(lines, { left: b.left + 8, right: b.right - 8, align: 'left', shading: '#f1f5f9' });
        y += 8;
        break;
      }
      case 'horizontalRule': {
        ensureSpace(14);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.8);
        doc.line(b.left, y + 6, b.right, y + 6);
        y += 16;
        break;
      }
      case 'table':
        renderTable(node, b);
        break;
      case 'pageBreak':
        newPage();
        break;
      case 'toc':
        renderToc(node);
        break;
      case 'indexBlock': {
        const entries: { term: string; pages: number[] }[] = node.attrs?.entries || [];
        const base = { ...baseStyleForBlock({ type: 'heading', attrs: { level: 2 } }) } as TStyle;
        renderLinesAt(layoutTokens(tokensFromInline([{ type: 'text', text: node.attrs?.title || 'Index' }], base), { left: b.left, right: b.right }), { left: b.left, right: b.right, align: 'left' });
        y += 4;
        const bodyStyle: TStyle = { family: 'helvetica', bold: false, italic: false, underline: false, strike: false, color: [31, 41, 55], size: 11 };
        for (const e of entries) {
          renderLinesAt(layoutTokens(tokensFromInline([{ type: 'text', text: `${e.term}, ${(e.pages || []).join(', ')}` }], bodyStyle), { left: b.left, right: b.right }), { left: b.left, right: b.right, align: 'left' });
          y += 2;
        }
        y += 8;
        break;
      }
      case 'textBox':
        renderTextbox(node);
        break;
      case 'graphic':
        renderGraphic(node);
        break;
      default:
        for (const child of node.content || []) {
          if (child.type === 'paragraph' || child.type === 'heading' || child.type === 'table' || child.type === 'bulletList' || child.type === 'orderedList' || child.type === 'blockquote' || child.type === 'pageBreak' || child.type === 'graphic' || child.type === 'textBox' || child.type === 'codeBlock' || child.type === 'toc' || child.type === 'indexBlock') {
            renderBlock(child, b);
          }
        }
    }
  }

  /* ----------------------- footnotes & endnotes ----------------------- */

  const drawFootnotes = () => {
    for (let p = 1; p <= doc.getNumberOfPages(); p++) {
      const ids = pageNotes[p];
      if (!ids?.length) continue;
      doc.setPage(p);
      const notes = ids.map((id) => pkg.notes.find((n) => n.id === id)).filter(Boolean) as { id: string; text: string; type: string }[];
      const st: TStyle = { family: 'helvetica', bold: false, italic: false, underline: false, strike: false, color: [71, 85, 105], size: 8.6 };
      const wrapped: { num: string; lines: PLine[] }[] = [];
      let totalH = 8;
      for (const note of notes) {
        const num = `${noteNumber(note.id, 'footnote')}. `;
        const tokens: Tok[] = [{ kind: 'text', text: num, width: measure(num, { ...st, sup: true }, 0.76), style: { ...st, sup: true } }, ...tokensFromInline([{ type: 'text', text: note.text }], st)];
        const lines = layoutTokens(tokens, { left: margin.left, right: pageW - margin.right, firstLinePx: 0, lineHeightMult: 1.3 });
        wrapped.push({ num, lines });
        totalH += lines.reduce((s, l) => s + l.height, 0) + 2;
      }
      let fy = Math.max(margin.top + 10, pageH - margin.bottom - totalH);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.5);
      doc.line(margin.left, fy, margin.left + 110, fy);
      fy += 6;
      holder.currentPageCapture = p;
      for (const w of wrapped) {
        for (const line of w.lines) {
          const lw = line.tokens.reduce((s, t) => s + t.width, 0);
          paintTokens(line, margin.left, fy, 'left', contentW, 0);
          void lw;
          fy += line.height;
        }
        fy += 2;
      }
      holder.currentPageCapture = null;
    }
  };

  const renderEndnotes = () => {
    if (!endnoteNotes.length) return;
    newPage();
    const st: TStyle = { family: 'helvetica', bold: true, italic: false, underline: false, strike: false, color: [27, 58, 143], size: 16 };
    renderLinesAt(layoutTokens(tokensFromInline([{ type: 'text', text: 'Eindnoten' }], st), { left: margin.left, right: pageW - margin.right }), { left: margin.left, right: pageW - margin.right, align: 'left' });
    y += 8;
    const bodySt: TStyle = { family: 'helvetica', bold: false, italic: false, underline: false, strike: false, color: [31, 41, 55], size: 10.5 };
    for (const note of endnoteNotes) {
      const num = `${noteNumber(note.id, 'endnote')}. `;
      const tokens: Tok[] = [{ kind: 'text', text: num, width: measure(num, bodySt), style: bodySt }, ...tokensFromInline([{ type: 'text', text: note.text }], bodySt)];
      const lines = layoutTokens(tokens, { left: margin.left + 8, right: pageW - margin.right, firstLinePx: -8, lineHeightMult: 1.38 });
      renderLinesAt(lines, { left: margin.left + 8, right: pageW - margin.right, align: 'left', firstIndentPx: -8 });
      y += 5;
    }
    y += 10;
  };

  /* ----------------------- headers / footers ----------------------- */

  let totalPagesKnown = 0;

  const headerFooterDocFor = (which: 'header' | 'footer', pageNum: number): DocJSON | null => {
    const hf = pkg.headersFooters;
    if (which === 'header') {
      if (hf.differentFirstPage && pageNum === 1) return hf.headerFirst;
      if (hf.differentOddEven && pageNum % 2 === 0) return hf.headerEven ?? hf.headerDefault;
      return hf.headerDefault;
    }
    if (hf.differentFirstPage && pageNum === 1) return hf.footerFirst;
    if (hf.differentOddEven && pageNum % 2 === 0) return hf.footerEven ?? hf.footerDefault;
    return hf.footerDefault;
  };

  const drawHeaderFooter = () => {
    const total = doc.getNumberOfPages();
    totalPagesKnown = total;
    headerFooterMode.active = true;
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      fieldPageOverride = p;
      const drawDocAt = (json: DocJSON | null, isHeader: boolean) => {
        if (!json) return;
        const innerBounds: Bounds = { left: margin.left, right: pageW - margin.right };
        const blocks = (json.content || []).filter((n) => n.type === 'paragraph' || n.type === 'heading' || n.type === 'table');
        if (!blocks.length) return;
        const rendered: { lines: PLine[]; align: string; indent?: number; table?: DocNode }[] = [];
        let totalH = 0;
        for (const block of blocks) {
          if (block.type === 'table') {
            rendered.push({ lines: [], align: 'left', table: block });
            const rows = block.content || [];
            totalH += rows.length * 18;
            continue;
          }
          const base = baseStyleForBlock(block);
          base.size = Math.min(base.size, 10.5);
          const tokens = tokensFromInline(block.content || [], base);
          const sp = spacingPx(block);
          const lines = layoutTokens(tokens, { left: innerBounds.left, right: innerBounds.right, align: sp.align, lineHeightMult: 1.3 });
          rendered.push({ lines, align: sp.align });
          totalH += lines.reduce((s, l) => s + l.height, 0);
        }
        let fy = isHeader ? margin.header : pageH - margin.footer - totalH;
        if (!isHeader) fy = Math.max(margin.top * 0.5, pageH - margin.footer - totalH + 2);
        const savedY = y;
        for (const r of rendered) {
          if (r.table) continue;
          // paint without page breaking
          for (const line of r.lines) {
            const lw = line.tokens.reduce((s, t) => s + t.width, 0);
            let sx = innerBounds.left;
            if (r.align === 'center') sx = innerBounds.left + (innerBounds.right - innerBounds.left - lw) / 2;
            else if (r.align === 'right') sx = innerBounds.right - lw;
            paintTokens(line, sx, fy, r.align, innerBounds.right - innerBounds.left, 0);
            fy += line.height;
          }
        }
        y = savedY;
      };
      drawDocAt(headerFooterDocFor('header', p), true);
      drawDocAt(headerFooterDocFor('footer', p), false);
    }
    fieldPageOverride = null;
    headerFooterMode.active = false;
  };

  /* ----------------------- render document ----------------------- */

  for (const node of pkg.doc.content || []) {
    renderBlock(node, bounds);
  }
  if (doc.getNumberOfPages() === 1 && y <= margin.top + 1) {
    // completely empty doc: show cursor-like blank line; nothing else required.
  }
  drawFootnotes();
  renderEndnotes();
  drawHeaderFooter();

  const buffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(buffer);
  const fileName = pkg.name.toLowerCase().endsWith('.pdf') ? pkg.name : `${pkg.name.replace(/\.(wrdpro|docx)$/i, '')}.pdf`;
  return { bytes, fileName, pages: doc.getNumberOfPages() };
}
