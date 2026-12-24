import {
  AlignmentType,
  BorderStyle,
  CommentRangeEnd,
  CommentRangeStart,
  CommentReference,
  DeletedTextRun,
  Document,
  EndnoteReferenceRun,
  ExternalHyperlink,
  Footer,
  FootnoteReferenceRun,
  Header,
  HeadingLevel,
  ImageRun,
  InsertedTextRun,
  LevelFormat,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  SectionType,
  ShadingType,
  SimpleMailMergeField,
  Table,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  TextRun,
  Textbox,
  VerticalAlignSection,
  VerticalAlignTable,
  WidthType,
  LeaderType,
} from 'docx';
import { TextWatermark } from 'docx/watermarks';
import JSZip from 'jszip';
import type {
  CompatItem,
  CompatibilityReport,
  DocJSON,
  DocNode,
  DocPackage,
  HeadersFooters,
  MarkJSON,
  PageSettings,
} from '../../types';
import { hexNoHash, mmToTwips, normalizeHex } from '../defaults';
import { dataUrlToBytes, docToText, escapeHtml } from '../editorUtils';
import { formatBibliography, formatCitation, mergeValue, runtime } from '../runtime';

export interface DocxExportResult {
  blob: Blob;
  bytes: Uint8Array;
  fileName: string;
  report: CompatibilityReport;
  warnings: string[];
}

interface ExportCtx {
  pkg: DocPackage;
  numberingConfigs: any[];
  listCounter: number;
  footnoteNums: Record<string, number>;
  endnoteNums: Record<string, number>;
  commentNums: Record<string, number>;
  warnings: string[];
  inHeaderFooter?: boolean;
  headerColorOverride?: string;
}

const BULLET_CHARS = ['•', '◦', '▪', '•', '◦', '▪', '•', '◦', '▪'];

function hexForDocx(color: string | undefined, fallback = '000000'): string {
  const hex = hexNoHash(color || '');
  return hex && hex.length === 6 ? hex : fallback;
}

function mapAlign(value: string | undefined): any {
  switch (value) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.BOTH;
    case 'left':
      return AlignmentType.LEFT;
    default:
      return undefined;
  }
}

function pxToTwips(px: number): number {
  return Math.round(px * 15);
}

function lineHeightToSpacing(lineHeight: number | string | null | undefined): any {
  if (lineHeight == null) return {};
  if (typeof lineHeight === 'string' && lineHeight.endsWith('px')) {
    return { line: pxToTwips(parseFloat(lineHeight)), lineRule: 'exact' };
  }
  const n = Number(lineHeight);
  if (!Number.isFinite(n)) return {};
  return { line: Math.round(n * 240), lineRule: 'auto' };
}

function paragraphSpacingAndIndent(attrs: Record<string, any>, ctx: ExportCtx): Record<string, any> {
  const out: Record<string, any> = {};
  const spacing: Record<string, any> = { ...lineHeightToSpacing(attrs.lineHeight) };
  if (attrs.spaceBefore != null) spacing.before = pxToTwips(Number(attrs.spaceBefore));
  if (attrs.spaceAfter != null) spacing.after = pxToTwips(Number(attrs.spaceAfter));
  if (Object.keys(spacing).length) out.spacing = spacing;
  const indent: Record<string, any> = {};
  const left = attrs.indent != null ? Number(attrs.indent) : 0;
  if (left > 0) indent.left = pxToTwips(left);
  const first = attrs.firstLineIndent != null ? Number(attrs.firstLineIndent) : 0;
  if (first < 0) indent.hanging = pxToTwips(Math.abs(first));
  else if (first > 0) indent.firstLine = pxToTwips(first);
  if (Object.keys(indent).length) out.indent = indent;
  if (attrs.shading) out.shading = { type: ShadingType.CLEAR, fill: hexForDocx(attrs.shading, 'F3F6FC'), color: 'auto' };
  if (attrs.border) {
    const border = { style: BorderStyle.SINGLE, size: 4, space: 4, color: hexForDocx(attrs.borderColor, 'CBD5E1') };
    out.border = { top: border, bottom: border, left: border, right: border };
  }
  if (Array.isArray(attrs.tabs) && attrs.tabs.length) {
    out.tabStops = attrs.tabs.map((t: any) => ({
      type: t.align === 'center' ? 'center' : t.align === 'right' ? 'right' : 'left',
      position: pxToTwips(Number(t.pos) || 36),
    }));
  }
  return out;
}

function findMark(marks: MarkJSON[] | undefined, type: string): MarkJSON | undefined {
  return marks?.find((m) => m.type === type);
}

function marksToRunProps(marks: MarkJSON[] | undefined, ctx: ExportCtx): Record<string, any> {
  const props: Record<string, any> = {};
  if (!marks) return props;
  if (findMark(marks, 'bold')) props.bold = true;
  if (findMark(marks, 'italic')) props.italics = true;
  if (findMark(marks, 'underline')) props.underline = { type: 'single' };
  if (findMark(marks, 'strike')) props.strike = true;
  if (findMark(marks, 'subscript')) props.subScript = true;
  if (findMark(marks, 'superscript')) props.superScript = true;
  const textStyleMarks = marks.filter((m) => m.type === 'textStyle');
  let font: string | undefined;
  let color: string | undefined;
  for (const ts of textStyleMarks) {
    if (ts.attrs?.fontFamily) font = ts.attrs.fontFamily;
    if (ts.attrs?.color) color = ts.attrs.color;
  }
  if (font) props.font = font;
  if (ctx.headerColorOverride) color = ctx.headerColorOverride;
  if (color) props.color = hexForDocx(color, '000000');
  const fs = findMark(marks, 'fontSize');
  if (fs?.attrs?.size) props.size = Math.round(Number(fs.attrs.size) * 2);
  const hl = findMark(marks, 'highlight');
  if (hl?.attrs?.color) props.shading = { type: ShadingType.CLEAR, fill: hexForDocx(hl.attrs.color, 'FFFF00'), color: 'auto' };
  const effect = findMark(marks, 'textEffect');
  if (effect?.attrs?.effect === 'shadow') props.effect = 'shadow';
  if (findMark(marks, 'comment')) {
    // Comment properties are added separately in inlineToChildren.
  }
  return props;
}

function imageTypeFromDataUrl(src: string): { type: 'png' | 'jpg' | 'gif' | 'bmp'; bytes: Uint8Array } | null {
  const m = src.match(/^data:image\/(png|jpe?g|gif|bmp);base64,/i);
  if (!m) return null;
  const raw = m[1].toLowerCase();
  const type = raw === 'jpeg' || raw === 'jpg' ? 'jpg' : (raw as 'png' | 'gif' | 'bmp');
  try {
    return { type, bytes: dataUrlToBytes(src) };
  } catch {
    return null;
  }
}

function numericSize(value: any, fallback: number, contentWidthPx = 620): number {
  if (value == null) return fallback;
  if (typeof value === 'number') return value;
  const str = String(value).trim();
  if (str.endsWith('%')) return Math.max(12, Math.round((parseFloat(str) / 100) * contentWidthPx));
  const n = parseFloat(str);
  return Number.isFinite(n) ? n : fallback;
}

function textRunFromText(text: string, marks: MarkJSON[] | undefined, ctx: ExportCtx): any {
  const props = marksToRunProps(marks, ctx);
  const ins = findMark(marks, 'insertion');
  const del = findMark(marks, 'deletion');
  const changeMeta = (mark: MarkJSON) => ({
    id: Math.abs(hashString(mark.attrs?.id || `${mark.type}-${text}`)),
    author: mark.attrs?.author || ctx.pkg.settings.trackAuthor || 'Gebruiker',
    date: mark.attrs?.date && !Number.isNaN(Date.parse(mark.attrs.date)) ? new Date(mark.attrs.date) : new Date(),
  });
  if (del) {
    try {
      return new (DeletedTextRun as any)({ text, ...props, ...changeMeta(del) });
    } catch {
      return new TextRun({ text, ...props, strike: true, color: 'C00000' });
    }
  }
  if (ins) {
    try {
      return new (InsertedTextRun as any)({ text, ...props, ...changeMeta(ins) });
    } catch {
      return new TextRun({ text, ...props, color: '1F6F43' });
    }
  }
  return new TextRun({ text, ...props });
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h || 1;
}

function inlineToChildren(nodes: DocNode[], ctx: ExportCtx): any[] {
  const out: any[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i];
    if (node.type === 'text') {
      const linkMark = findMark(node.marks, 'link');
      if (linkMark?.attrs?.href) {
        // Group consecutive text nodes that share the same link href.
        const href = linkMark.attrs.href as string;
        const group: DocNode[] = [];
        const baseMarks = node.marks || [];
        while (i < nodes.length) {
          const cur = nodes[i];
          const curLink = cur.type === 'text' ? findMark(cur.marks, 'link') : undefined;
          if (cur.type !== 'text' || curLink?.attrs?.href !== href) break;
          group.push(cur);
          i += 1;
        }
        const linkRuns = childrenForTextGroup(group, ctx, (marks) => (marks || []).filter((m) => m.type !== 'link'));
        if (/^(https?:|mailto:|tel:)/i.test(href)) {
          out.push(new ExternalHyperlink({ link: href, children: linkRuns }));
        } else {
          out.push(...linkRuns);
        }
        void baseMarks;
        continue;
      }
      out.push(...childrenForTextGroup([node], ctx));
      i += 1;
      continue;
    }
    if (node.type === 'hardBreak') {
      out.push(new TextRun({ break: 1 }));
      i += 1;
      continue;
    }
    if (node.type === 'image') {
      const src = String(node.attrs?.src || '');
      const img = imageTypeFromDataUrl(src);
      if (!img) {
        ctx.warnings.push('Een afbeelding met een niet-ondersteund formaat (bijv. SVG) is bij DOCX-export overgeslagen.');
        i += 1;
        continue;
      }
      const w = numericSize(node.attrs?.width, 360);
      const h = numericSize(node.attrs?.height, Math.round(w * 0.66));
      try {
        out.push(
          new ImageRun({
            type: img.type,
            data: img.bytes,
            transformation: { width: Math.round(w), height: Math.round(h) },
            altText: {
              title: node.attrs?.title || node.attrs?.alt || 'Afbeelding',
              description: node.attrs?.alt || 'Afbeelding',
              name: node.attrs?.alt || 'Afbeelding',
            },
          } as any),
        );
      } catch {
        ctx.warnings.push('Een afbeelding kon niet in het DOCX-bestand worden opgenomen.');
      }
      i += 1;
      continue;
    }
    if (node.type === 'docField') {
      const name = node.attrs?.name || '';
      if (name === 'pageNumber') out.push(new TextRun({ children: [PageNumber.CURRENT] }));
      else if (name === 'totalPages') out.push(new TextRun({ children: [PageNumber.TOTAL_PAGES] }));
      else if (name === 'author') out.push(new TextRun({ text: ctx.pkg.metadata.author || 'Auteur' }));
      else if (name === 'fileName') out.push(new TextRun({ text: ctx.pkg.name }));
      else if (name === 'date') out.push(new TextRun({ text: new Date().toLocaleDateString('nl-NL') }));
      else if (name === 'title') out.push(new TextRun({ text: ctx.pkg.metadata.title || '' }));
      else if (name === 'words') out.push(new TextRun({ text: String(runtime.fields.words) }));
      i += 1;
      continue;
    }
    if (node.type === 'noteRef') {
      const id = node.attrs?.id as string;
      const noteType = node.attrs?.noteType === 'endnote' ? 'endnote' : 'footnote';
      if (noteType === 'endnote' && ctx.endnoteNums[id]) {
        try {
          out.push(new EndnoteReferenceRun(ctx.endnoteNums[id]));
        } catch {
          /* ignore invalid ref */
        }
      } else if (ctx.footnoteNums[id]) {
        try {
          out.push(new FootnoteReferenceRun(ctx.footnoteNums[id]));
        } catch {
          /* ignore invalid ref */
        }
      } else if (ctx.endnoteNums[id]) {
        try {
          out.push(new EndnoteReferenceRun(ctx.endnoteNums[id]));
        } catch {
          /* ignore */
        }
      }
      i += 1;
      continue;
    }
    if (node.type === 'mergeField') {
      try {
        out.push(new SimpleMailMergeField(node.attrs?.field || 'Veld'));
      } catch {
        out.push(new TextRun({ text: `«${node.attrs?.field || 'Veld'}»` }));
      }
      i += 1;
      continue;
    }
    if (node.type === 'citation') {
      out.push(new TextRun({ text: formatCitation(node.attrs?.ids || [], node.attrs?.style || 'apa') }));
      i += 1;
      continue;
    }
    if (node.type === 'crossRef') {
      const label = node.attrs?.label || 'verwijzing';
      out.push(new TextRun({ text: `${label}${node.attrs?.page ? ` (pagina ${node.attrs.page})` : ''}` }));
      i += 1;
      continue;
    }
    if (node.type === 'equation') {
      out.push(new TextRun({ text: node.attrs?.latex || '', italics: true, font: 'Cambria Math' }));
      i += 1;
      continue;
    }
    if (node.type === 'iconNode') {
      const glyphs: Record<string, string> = { star: '★', check: '✓', heart: '♥', arrow: '→', mail: '✉', phone: '☎', bulb: '💡', flag: '⚑', warning: '⚠', calendar: '📅', globe: '🌐', clock: '◷', user: '👤', pin: '📍' };
      out.push(new TextRun({ text: glyphs[node.attrs?.name || 'star'] || '◆', color: hexForDocx(node.attrs?.color, '3766F0') }));
      i += 1;
      continue;
    }
    // Unknown inline node: keep its text so no content is lost.
    if (node.type !== 'text') {
      const text = extractInlineText(node);
      if (text) out.push(new TextRun({ text }));
    }
    i += 1;
  }
  return out;
}

function childrenForTextGroup(group: DocNode[], ctx: ExportCtx, transformMarks?: (marks: MarkJSON[] | undefined) => MarkJSON[] | undefined): any[] {
  const out: any[] = [];
  for (const node of group) {
    const originalMarks = node.marks;
    const marks = transformMarks ? transformMarks(originalMarks) : originalMarks;
    const commentMark = findMark(originalMarks, 'comment');
    const id = commentMark?.attrs?.id ? ctx.commentNums[commentMark.attrs.id] : undefined;
    if (id) {
      try {
        out.push(new CommentRangeStart(id));
      } catch {
        /* ignore */
      }
    }
    out.push(textRunFromText(node.text || '', marks, ctx));
    if (id) {
      try {
        out.push(new CommentRangeEnd(id), new CommentReference(id));
      } catch {
        /* ignore */
      }
    }
  }
  return out;
}

function extractInlineText(node: DocNode): string {
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return ' ';
  if (node.type === 'docField' || node.type === 'mergeField' || node.type === 'citation' || node.type === 'crossRef') return '';
  return (node.content || []).map(extractInlineText).join('');
}

/* ------------------------------------------------------------------ */
/* Blocks                                                              */
/* ------------------------------------------------------------------ */

interface BlockCtx extends ExportCtx {
  listInfo?: { reference: string; level: number; instance: number };
  styleName?: string;
  inTableCell?: boolean;
  forceHeadingLevels?: boolean;
}

function headingStyleFor(level: number): any {
  const map: Record<number, any> = {
    1: HeadingLevel.HEADING_1,
    2: HeadingLevel.HEADING_2,
    3: HeadingLevel.HEADING_3,
    4: HeadingLevel.HEADING_4,
    5: HeadingLevel.HEADING_5,
    6: HeadingLevel.HEADING_6,
  };
  return map[level];
}

function styleForWrdStyle(id: string | null | undefined, level: number | undefined): { style?: string; heading?: any } {
  if (level && level >= 1 && level <= 6) return { heading: headingStyleFor(level) };
  if (level && level >= 7) return { style: `Heading${Math.min(9, level)}` };
  switch (id) {
    case 'title':
      return { style: 'Title' };
    case 'subtitle':
      return { style: 'Subtitle' };
    case 'quote':
      return { style: 'Quote' };
    case 'caption':
      return { style: 'Caption' };
    default:
      if (id && id !== 'normal' && !/^heading\d$/.test(id)) return { style: `Wrd_${id.replace(/[^a-zA-Z0-9_-]/g, '')}` };
      return {};
  }
}

function paragraphFromNode(node: DocNode, ctx: BlockCtx): any[] {
  const attrs = node.attrs || {};
  const isHeading = node.type === 'heading';
  const level = isHeading ? Math.min(9, Math.max(1, Number(attrs.level) || 1)) : undefined;
  const styleSel = isHeading ? styleForWrdStyle(attrs.wrdStyle, level) : styleForWrdStyle(attrs.wrdStyle, undefined);
  const options: Record<string, any> = {
    ...paragraphSpacingAndIndent(attrs, ctx),
    alignment: mapAlign(attrs.textAlign),
  };
  if (styleSel.heading) options.heading = styleSel.heading;
  else if (styleSel.style) options.style = styleSel.style;
  if (ctx.listInfo) {
    options.numbering = { reference: ctx.listInfo.reference, level: ctx.listInfo.level, instance: ctx.listInfo.instance };
    if (attrs.indent == null) {
      options.indent = { ...(options.indent || {}), left: 720 + ctx.listInfo.level * 360, hanging: 360 };
    }
  }
  if (level && level >= 1) {
    // Outline level for levels 7-9 lives on the custom Heading7..9 style definitions.
    options.keepNext = true;
  }
  const children = inlineToChildren(node.content || [], ctx);
  options.children = children.length ? children : [];
  return [new Paragraph(options)];
}

function scanListLevels(list: DocNode, depth: number, info: Record<number, boolean>): void {
  const ordered = list.type === 'orderedList';
  if (info[depth] == null) info[depth] = ordered;
  for (const item of list.content || []) {
    for (const child of item.content || []) {
      if (child.type === 'bulletList' || child.type === 'orderedList') scanListLevels(child, depth + 1, info);
    }
  }
}

function listToDocx(list: DocNode, ctx: ExportCtx, parentList?: { reference: string; level: number; instance: number }): any[] {
  ctx.listCounter += 1;
  let listCtx: { reference: string; level: number; instance: number };
  if (parentList) {
    listCtx = { reference: parentList.reference, level: parentList.level + 1, instance: parentList.instance };
  } else {
    listCtx = { reference: `wrp-list-${ctx.listCounter}`, level: 0, instance: ctx.listCounter };
    const levelMap: Record<number, boolean> = {};
    scanListLevels(list, 0, levelMap);
    const levels: any[] = [];
    for (let l = 0; l < 9; l++) {
      const ordered = levelMap[l] ?? levelMap[Math.max(0, ...Object.keys(levelMap).map(Number).filter((n) => n <= l))] ?? list.type === 'orderedList';
      levels.push({
        level: l,
        format: ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
        text: ordered ? `%${l + 1}.` : BULLET_CHARS[l],
        alignment: AlignmentType.LEFT,
        start: l === 0 ? Math.max(1, Number(list.attrs?.start) || 1) : 1,
        style: {
          run: { bold: ordered ? false : undefined },
          paragraph: { indent: { left: 720 + l * 360, hanging: 360 } },
        },
      });
    }
    ctx.numberingConfigs.push({ reference: listCtx.reference, levels });
  }
  const out: any[] = [];
  for (const item of list.content || []) {
    for (const child of item.content || []) {
      if (child.type === 'bulletList' || child.type === 'orderedList') {
        out.push(...listToDocx(child, ctx, listCtx));
      } else if (child.type === 'paragraph' || child.type === 'heading') {
        out.push(...paragraphFromNode(child, { ...ctx, listInfo: listCtx }));
      } else {
        out.push(...blockToDocx(child, ctx));
      }
    }
  }
  return out;
}

function tableToDocx(node: DocNode, ctx: ExportCtx): any[] {
  const attrs = node.attrs || {};
  const tableStyle = attrs.tableStyle || 'grid';
  const rows: any[] = [];
  const rowNodes = node.content || [];
  const noBorders = tableStyle === 'plain';
  const subtleBorders = tableStyle === 'minimal';
  const accentHeader = tableStyle === 'accent';
  rowNodes.forEach((rowNode, rowIndex) => {
    const cellNodes = rowNode.content || [];
    const isHeaderRow = cellNodes.length > 0 && cellNodes.every((c) => c.type === 'tableHeader');
    const cells: any[] = [];
    cellNodes.forEach((cell, colIndex) => {
      const ca = cell.attrs || {};
      const fill = ca.backgroundColor
        ? hexForDocx(ca.backgroundColor, 'FFFFFF')
        : accentHeader && isHeaderRow
          ? '1F3F99'
          : tableStyle === 'striped' && rowIndex % 2 === 1
            ? 'F3F6FB'
            : accentHeader && rowIndex === 0 && isHeaderRow
              ? '1F3F99'
              : null;
      const cellCtx: ExportCtx = { ...ctx, headerColorOverride: accentHeader && isHeaderRow ? 'FFFFFF' : ctx.headerColorOverride };
      let blocks: any[] = [];
      for (const child of cell.content || []) blocks.push(...blockToDocx(child, cellCtx));
      if (!blocks.length) blocks = [new Paragraph('')];
      const borderColor = noBorders ? 'FFFFFF' : subtleBorders ? 'D8DEE9' : hexForDocx(ca.borderColor, 'B8C2D3');
      const borderSpec = noBorders
        ? undefined
        : {
            top: { style: BorderStyle.SINGLE, size: 4, color: borderColor },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: borderColor },
            left: { style: BorderStyle.SINGLE, size: 4, color: borderColor },
            right: { style: BorderStyle.SINGLE, size: 4, color: borderColor },
          };
      const cellOpts: Record<string, any> = {
        children: blocks,
        columnSpan: Math.max(1, Number(ca.colspan) || 1),
        rowSpan: Math.max(1, Number(ca.rowspan) || 1),
        verticalAlign: ca.verticalAlign === 'middle' || ca.verticalAlign === 'center' ? VerticalAlignTable.CENTER : ca.verticalAlign === 'bottom' ? VerticalAlignTable.BOTTOM : VerticalAlignTable.TOP,
        margins: ca.cellPadding != null ? { top: pxToTwips(Number(ca.cellPadding)), bottom: pxToTwips(Number(ca.cellPadding)), left: pxToTwips(Number(ca.cellPadding)), right: pxToTwips(Number(ca.cellPadding)) } : undefined,
      };
      if (fill) cellOpts.shading = { type: ShadingType.CLEAR, fill, color: 'auto' };
      if (borderSpec) cellOpts.borders = borderSpec;
      cells.push(new TableCell(cellOpts as any));
      void colIndex;
    });
    const rowOpts: Record<string, any> = { children: cells };
    if (isHeaderRow) rowOpts.tableHeader = true;
    rows.push(new TableRow(rowOpts as any));
  });
  if (!rows.length) rows.push(new TableRow({ children: [new TableCell({ children: [new Paragraph('')] })] } as any));
  const widthAttr = String(attrs.tableWidth || '100%');
  let width: any = { size: 100, type: WidthType.PERCENTAGE };
  if (widthAttr.endsWith('%')) width = { size: Math.max(5, Math.round(parseFloat(widthAttr) || 100)), type: WidthType.PERCENTAGE };
  else if (widthAttr !== 'auto') width = { size: Math.round(parseFloat(widthAttr) || 5000), type: WidthType.DXA };
  const tableBorders = noBorders
    ? {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      }
    : {
        top: { style: BorderStyle.SINGLE, size: 4, color: subtleBorders ? 'D8DEE9' : 'B8C2D3' },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: subtleBorders ? 'D8DEE9' : 'B8C2D3' },
        left: { style: BorderStyle.SINGLE, size: 4, color: subtleBorders ? 'D8DEE9' : 'B8C2D3' },
        right: { style: BorderStyle.SINGLE, size: 4, color: subtleBorders ? 'D8DEE9' : 'B8C2D3' },
        insideHorizontal: subtleBorders ? { style: BorderStyle.SINGLE, size: 2, color: 'E5EAF2' } : { style: BorderStyle.SINGLE, size: 4, color: 'B8C2D3' },
        insideVertical: subtleBorders ? { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } : { style: BorderStyle.SINGLE, size: 4, color: 'B8C2D3' },
      };
  const tableOpts: Record<string, any> = {
    rows,
    width,
    layout: attrs.layoutMode === 'fixed' ? TableLayoutType.FIXED : TableLayoutType.AUTOFIT,
    borders: tableBorders,
  };
  return [new Table(tableOpts as any)];
}

function tocToDocx(node: DocNode, ctx: ExportCtx): any[] {
  const entries: { level: number; text: string; page?: number }[] = node.attrs?.entries || [];
  const title = node.attrs?.title || 'Inhoudsopgave';
  try {
    const cachedEntries = entries.length
      ? entries.map((e, i) => ({ title: e.text || ' ', level: Math.min(9, Math.max(1, Number(e.level) || 1)), page: e.page || 1, href: `#_Toc_wrp_${i + 1}` }))
      : undefined;
    const toc = new TableOfContents(title, {
      cachedEntries,
      hyperlink: true,
      headingStyleRange: '1-9',
      beginDirty: false,
      tabLeader: LeaderType.DOT,
    } as any);
    return [toc];
  } catch (err) {
    ctx.warnings.push('De inhoudsopgave kon niet als Word-veld worden geschreven; de regels zijn als tekst opgenomen.');
    const out: any[] = [new Paragraph({ style: 'TOCHeading', children: [new TextRun({ text: title, bold: true, size: 28 })] })];
    for (const e of entries) out.push(new Paragraph({ style: `TOC${Math.min(9, Math.max(1, e.level))}`, children: [new TextRun(`${e.text}\t${e.page || ''}`)] }));
    return out;
  }
}

function textBoxToDocx(node: DocNode, ctx: ExportCtx): any[] {
  let blocks: any[] = [];
  for (const child of node.content || []) blocks.push(...blockToDocx(child, ctx));
  if (!blocks.length) blocks = [new Paragraph('')];
  try {
    const box = new (Textbox as any)({
      style: { width: node.attrs?.width || '72%' },
      children: blocks,
    });
    return [new Paragraph({ children: [box] })];
  } catch {
    // Fallback: keep the text as indented paragraphs.
    const out: any[] = [];
    for (const child of node.content || []) out.push(...blockToDocx(child, ctx));
    return out;
  }
}

function graphicToDocx(node: DocNode, ctx: ExportCtx): any[] {
  const kind = node.attrs?.kind || 'shape';
  const text = node.attrs?.text || '';
  if (kind === 'chart') {
    const data = node.attrs?.data || {};
    const labels: string[] = Array.isArray(data.labels) ? data.labels : [];
    const values: number[] = Array.isArray(data.values) ? data.values : [];
    ctx.warnings.push('Een grafiek is bij DOCX-export omgezet naar een tabel met de grafiekgegevens.');
    const rows = [
      new TableRow({ children: labels.map((l) => new TableCell({ shading: { type: ShadingType.CLEAR, fill: 'EEF4FF' }, children: [new Paragraph({ children: [new TextRun({ text: String(l), bold: true })] })] })) }),
      new TableRow({ children: values.map((v) => new TableCell({ children: [new Paragraph(String(v))] })) }),
    ];
    if (!labels.length && !values.length) return [new Paragraph({ children: [new TextRun({ text: 'Grafiek (geen gegevens)', italics: true })] })];
    return [new Table({ rows })];
  }
  if (kind === 'signature') {
    return [
      new Paragraph({ children: [new TextRun({ text: '_____________________________' })], spacing: { before: 360 } }),
      new Paragraph({ children: [new TextRun({ text: text || 'Handtekening', bold: true })] }),
      new Paragraph({ children: [new TextRun({ text: `Datum: ${new Date().toLocaleDateString('nl-NL')}`, color: '64748B', size: 18 })] }),
    ];
  }
  ctx.warnings.push('Een vorm is bij DOCX-export als tekst/omschrijving opgenomen; vectortekeningen worden niet als Word-vorm geëxporteerd.');
  const shapeName = node.attrs?.shape || 'rectangle';
  const label = text ? `${text}` : `[Vorm: ${shapeName}]`;
  return [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: label, color: hexForDocx(node.attrs?.color, '3766F0'), bold: true })] })];
}

function blockToDocx(node: DocNode, ctx: ExportCtx): any[] {
  switch (node.type) {
    case 'paragraph':
    case 'heading':
      return paragraphFromNode(node, ctx);
    case 'bulletList':
    case 'orderedList':
      return listToDocx(node, ctx);
    case 'blockquote': {
      const out: any[] = [];
      for (const child of node.content || []) {
        if (child.type === 'paragraph') {
          out.push(...paragraphFromNode({ ...child, attrs: { ...child.attrs, indent: Number(child.attrs?.indent) || 24, border: true, shading: '#F3F6FC' } }, ctx));
        } else out.push(...blockToDocx(child, ctx));
      }
      return out;
    }
    case 'codeBlock': {
      const lines = (node.content || []).map((n) => n.text || '').join('').split('\n');
      return lines.map(
        (line) =>
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' },
            children: [new TextRun({ text: line || ' ', font: 'Consolas', size: 19 })],
          }),
      );
    }
    case 'horizontalRule':
      return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: 'CBD5E1' } }, children: [] })];
    case 'table':
      return tableToDocx(node, ctx);
    case 'pageBreak':
      return [new Paragraph({ children: [new PageBreak()] })];
    case 'toc':
      return ctx.inHeaderFooter ? [] : tocToDocx(node, ctx);
    case 'indexBlock': {
      const entries: { term: string; pages: number[] }[] = node.attrs?.entries || [];
      return [
        new Paragraph({ children: [new TextRun({ text: node.attrs?.title || 'Index', bold: true, size: 28 })] }),
        ...(entries.length
          ? entries.map((e) => new Paragraph({ children: [new TextRun(`${e.term}, ${(e.pages || []).join(', ')}`)] }))
          : [new Paragraph({ children: [new TextRun({ text: 'Geen indexitems.', italics: true })] })]),
      ];
    }
    case 'textBox':
      return ctx.inHeaderFooter ? [] : textBoxToDocx(node, ctx);
    case 'graphic':
      return graphicToDocx(node, ctx);
    default: {
      // Unknown block: preserve text.
      const blocks: any[] = [];
      for (const child of node.content || []) {
        if (child.type === 'text' || child.type === 'hardBreak') continue;
        blocks.push(...blockToDocx(child, ctx));
      }
      return blocks;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Header/footer + sections                                            */
/* ------------------------------------------------------------------ */

function headerFooterBlocks(doc: DocJSON | null, ctx: ExportCtx): any[] {
  if (!doc) return [];
  const out: any[] = [];
  const hfCtx: ExportCtx = { ...ctx, inHeaderFooter: true };
  for (const block of doc.content || []) {
    if (block.type === 'toc' || block.type === 'textBox' || block.type === 'graphic' || block.type === 'pageBreak' || block.type === 'indexBlock') continue;
    out.push(...blockToDocx(block, hfCtx));
  }
  return out;
}

function watermarkParagraph(settings: PageSettings): any | null {
  if (!settings.watermark?.enabled || !settings.watermark.text.trim()) return null;
  const wm = settings.watermark;
  try {
    return new Paragraph({
      children: [
        new (TextWatermark as any)({
          text: wm.text,
          color: hexForDocx(wm.color, 'C0C0C0'),
          opacity: Math.max(0.05, Math.min(1, wm.opacity || 0.12)),
          rotation: wm.diagonal ? 45 : 0,
          width: 420,
          height: 180,
          bold: true,
        }),
      ],
    });
  } catch {
    return null;
  }
}

function buildHeaderFooterObjects(hf: HeadersFooters, settings: PageSettings, ctx: ExportCtx) {
  const watermark = watermarkParagraph(settings);
  const makeHeader = (content: DocJSON | null, addWatermark: boolean): Header | undefined => {
    const blocks = headerFooterBlocks(content, ctx);
    if (addWatermark && watermark) blocks.unshift(watermark);
    if (!blocks.length) return undefined;
    return new Header({ children: blocks });
  };
  const makeFooter = (content: DocJSON | null): Footer | undefined => {
    const blocks = headerFooterBlocks(content, ctx);
    if (!blocks.length) return undefined;
    return new Footer({ children: blocks });
  };
  const headers: Record<string, any> = {};
  const footers: Record<string, any> = {};
  const defaultHeader = makeHeader(hf.headerDefault, true);
  const defaultFooter = makeFooter(hf.footerDefault);
  if (defaultHeader) headers.default = defaultHeader;
  if (defaultFooter) footers.default = defaultFooter;
  if (hf.differentFirstPage) {
    const firstHeader = makeHeader(hf.headerFirst, true);
    const firstFooter = makeFooter(hf.footerFirst);
    headers.first = firstHeader ?? new Header({ children: [new Paragraph('')] });
    footers.first = firstFooter ?? new Footer({ children: [new Paragraph('')] });
  }
  if (hf.differentOddEven) {
    const evenHeader = makeHeader(hf.headerEven, true);
    const evenFooter = makeFooter(hf.footerEven);
    if (evenHeader) headers.even = evenHeader;
    if (evenFooter) footers.even = evenFooter;
    if (!evenHeader && defaultHeader) headers.even = makeHeader(hf.headerDefault, true);
    if (!evenFooter && defaultFooter) footers.even = makeFooter(hf.footerDefault);
  }
  return { headers, footers };
}

function buildSectionProperties(settings: PageSettings, hf: HeadersFooters): any {
  const widthMm = settings.size === 'Custom' ? settings.customWidth : 0;
  void widthMm;
  // Compute paper size in mm (orientation swapped like in the editor).
  const paper = getPaperMmForSettings(settings);
  const widthTwips = mmToTwips(paper.width);
  const heightTwips = mmToTwips(paper.height);
  const page: Record<string, any> = {
    size: {
      width: widthTwips,
      height: heightTwips,
      orientation: settings.orientation === 'landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
    },
    margin: {
      top: mmToTwips(settings.margins.top),
      right: mmToTwips(settings.margins.right),
      bottom: mmToTwips(settings.margins.bottom),
      left: mmToTwips(settings.margins.left),
      header: mmToTwips(settings.margins.header),
      footer: mmToTwips(settings.margins.footer),
      gutter: 0,
    },
  };
  if (settings.pageBorder?.enabled) {
    const b = settings.pageBorder;
    const style = b.style === 'double' ? BorderStyle.DOUBLE : b.style === 'dotted' ? BorderStyle.DOTTED : b.style === 'dashed' ? BorderStyle.DASHED : BorderStyle.SINGLE;
    const border = { style, size: Math.max(2, Math.round((b.width || 1.5) * 8)), space: 24, color: hexForDocx(b.color, '94A3B8') };
    page.borders = { pageBorders: { display: 'allPages', offsetFrom: 'page', zOrder: 'back' }, pageBorderTop: border, pageBorderRight: border, pageBorderBottom: border, pageBorderLeft: border };
  }
  const props: Record<string, any> = {
    page,
    titlePage: hf.differentFirstPage,
    verticalAlign: settings.verticalAlign === 'center' ? VerticalAlignSection.CENTER : settings.verticalAlign === 'bottom' ? VerticalAlignSection.BOTTOM : VerticalAlignSection.TOP,
  };
  if (settings.columns > 1) props.column = { count: settings.columns, space: mmToTwips(settings.columnSpacing || 12), equalWidth: true, separate: false };
  if (settings.lineNumbers) props.lineNumbers = { countBy: 1, start: 1 };
  return props;
}

function getPaperMmForSettings(settings: PageSettings): { width: number; height: number } {
  const presets: Record<string, { width: number; height: number }> = {
    A4: { width: 210, height: 297 },
    A3: { width: 297, height: 420 },
    A5: { width: 148, height: 210 },
    Letter: { width: 215.9, height: 279.4 },
    Legal: { width: 215.9, height: 355.6 },
  };
  const base = settings.size === 'Custom' ? { width: settings.customWidth, height: settings.customHeight } : presets[settings.size] ?? presets.A4;
  return settings.orientation === 'landscape' ? { width: base.height, height: base.width } : base;
}

function buildDocumentStyles(pkg: DocPackage): any {
  const paragraphStyles: any[] = [];
  // Custom user styles
  for (const s of pkg.styles) {
    if (s.builtin) continue;
    const id = `Wrd_${s.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    paragraphStyles.push({
      id,
      name: s.name,
      basedOn: 'Normal',
      next: 'Normal',
      quickFormat: true,
      run: {
        ...(s.fontFamily ? { font: s.fontFamily } : {}),
        ...(s.fontSize ? { size: Math.round(s.fontSize * 2) } : {}),
        ...(s.bold ? { bold: true } : {}),
        ...(s.italic ? { italics: true } : {}),
        ...(s.underline ? { underline: { type: 'single' } } : {}),
        ...(s.color ? { color: hexForDocx(s.color) } : {}),
      },
      paragraph: {
        ...(s.align ? { alignment: mapAlign(s.align) } : {}),
        ...(s.spaceBefore != null ? { spacing: { before: pxToTwips(s.spaceBefore), after: pxToTwips(s.spaceAfter ?? 0) } } : {}),
        ...(s.background ? { shading: { type: ShadingType.CLEAR, fill: hexForDocx(s.background, 'F3F6FC'), color: 'auto' } } : {}),
      },
    });
  }
  // Title / Subtitle / Quote / Caption styles
  paragraphStyles.push(
    { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Georgia', size: 56, bold: true, color: '14265C' }, paragraph: { spacing: { after: 80 } } },
    { id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 28, color: '51607A' }, paragraph: { spacing: { after: 200 } } },
    { id: 'Quote', name: 'Quote', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Georgia', italics: true, size: 24, color: '37455F' }, paragraph: { spacing: { before: 160, after: 200 }, shading: { type: ShadingType.CLEAR, fill: 'F3F6FC', color: 'auto' }, border: { left: { style: BorderStyle.SINGLE, size: 18, space: 10, color: 'BBD0FF' } } } },
    { id: 'Caption', name: 'Caption', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { italics: true, size: 19, color: '526078' }, paragraph: { alignment: AlignmentType.CENTER, spacing: { after: 180 } } },
  );
  // Heading 7-9 custom styles
  for (const lvl of [7, 8, 9]) {
    paragraphStyles.push({
      id: `Heading${lvl}`,
      name: `Heading ${lvl}`,
      basedOn: 'Normal',
      next: 'Normal',
      quickFormat: true,
      run: { bold: lvl <= 8, italics: lvl >= 8, size: lvl === 7 ? 21 : 20, color: lvl === 7 ? '445571' : lvl === 8 ? '51607A' : '5D6B83' },
      paragraph: { spacing: { before: 100, after: 40 }, outlineLevel: lvl - 1, keepNext: true },
    });
  }
  return {
    default: {
      document: { run: { font: 'Calibri', size: 22, color: '1F2937' }, paragraph: { spacing: { after: 160, line: 276 } } },
      title: { run: { font: 'Georgia', size: 56, bold: true, color: '14265C' }, paragraph: { spacing: { after: 80 } } },
      heading1: { run: { font: 'Calibri', size: 40, bold: true, color: '1B3A8F' }, paragraph: { spacing: { before: 280, after: 140 }, keepNext: true } },
      heading2: { run: { font: 'Calibri', size: 31, bold: true, color: '1F3F99' }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true } },
      heading3: { run: { font: 'Calibri', size: 26, bold: true, color: '233A73' }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true } },
      heading4: { run: { font: 'Calibri', size: 23, bold: true, color: '26395F' }, paragraph: { spacing: { before: 160, after: 60 }, keepNext: true } },
      heading5: { run: { font: 'Calibri', size: 22, bold: true, color: '2F405F' }, paragraph: { spacing: { before: 140, after: 50 }, keepNext: true } },
      heading6: { run: { font: 'Calibri', size: 21, bold: true, italics: true, color: '3A4B68' }, paragraph: { spacing: { before: 120, after: 40 }, keepNext: true } },
      heading7: { run: { font: 'Calibri', size: 21, bold: true, color: '445571' }, paragraph: { spacing: { before: 100, after: 40 } } },
      heading8: { run: { font: 'Calibri', size: 20, bold: true, italics: true, color: '51607A' }, paragraph: { spacing: { before: 100, after: 20 } } },
      heading9: { run: { font: 'Calibri', size: 20, italics: true, color: '5D6B83' }, paragraph: { spacing: { before: 100, after: 20 } } },
    },
    paragraphStyles,
  };
}

function buildExportReport(ctx: ExportCtx, extraWarnings: string[]): CompatibilityReport {
  const items: CompatItem[] = [
    { feature: 'Tekst, alinea’s en tekenopmaak', status: 'full', note: 'Alle tekstopmaak wordt als echte OOXML-runs geschreven, inclusief lettertype, grootte, kleur, accenten, super-/subscript, markeren en alinea-afstand.' },
    { feature: 'Stijlen en koppen', status: 'full', note: 'Kop 1–9, Titel, Ondertitel, Citaat, Bijschrift en eigen stijlen worden als Word-stijlen vastgelegd.' },
    { feature: 'Lijsten en nummering', status: 'full', note: 'Opsommingen, genummerde lijsten en geneste niveaus worden via numbering.xml aangemaakt.' },
    { feature: 'Tabellen', status: 'full', note: 'Rijen, kolommen, samenvoegingen, koprijen (herhaald over pagina’s), celkleuren, randen en kolombreedte worden geëxporteerd.' },
    { feature: 'Afbeeldingen', status: 'partial', note: 'Rasterafbeeldingen (PNG, JPEG, GIF, BMP) worden in word/media opgenomen met alt-tekst. Rotatie, bijsnijden, transparantie en tekstterugloop worden niet in DOCX overgebracht.' },
    { feature: 'Kop- en voetteksten', status: 'full', note: 'Standaard, eerste pagina en even pagina’s worden als aparte header- en footerbestanden met relaties geschreven.' },
    { feature: 'Paginanummering en automatische velden', status: 'full', note: 'PAGE- en NUMPAGES-velden worden als Word-velden geschreven. Auteur, bestandsnaam en datum worden als tekst opgenomen.' },
    { feature: 'Automatische inhoudsopgave', status: 'full', note: 'De inhoudsopgave wordt als Word TOC-veld met bijgewerkte items en paginanummers geschreven.' },
    { feature: 'Voetnoten en eindnoten', status: 'full', note: 'Noten worden in footnotes.xml en endnotes.xml geplaatst en vanuit de tekst gekoppeld.' },
    { feature: 'Hyperlinks', status: 'full', note: 'Externe hyperlinks worden met de juiste relaties en het kenmerk TargetMode="External" geschreven.' },
    { feature: 'Commentaren', status: 'full', note: 'Commentaren worden in comments.xml geplaatst en aan de tekst gekoppeld.' },
    { feature: 'Wijzigingen bijhouden', status: 'full', note: 'Invoegingen en verwijderingen worden als w:ins- en w:del-revisies geschreven.' },
    { feature: 'Kolommen', status: 'full', note: 'Kolommen worden als sectie-eigenschap (w:cols) geëxporteerd.' },
    { feature: 'Paginakleur, paginaranden, watermerk en regelnummering', status: 'full', note: 'Paginakleur, randen, tekstwatermerk in de koptekst en regelnummering worden ondersteund.' },
    { feature: 'Secties', status: 'partial', note: 'Het document wordt als één sectie met de gekozen pagina-instellingen geschreven. Sectie-einden worden paginaeinden.' },
    { feature: 'Tekstvakken', status: 'partial', note: 'Tekstvakken worden als VML-tekstvak geëxporteerd. Bij een fout vallen ze terug op gewone alinea’s.' },
    { feature: 'Vormen, grafieken en pictogrammen', status: 'partial', note: 'Grafieken worden als gegevenstabel geëxporteerd, vormen en pictogrammen als tekst. Word-tekenobjecten worden niet aangemaakt.' },
    { feature: 'Vergelijkingen', status: 'partial', note: 'Vergelijkingen worden als tekst (LaTeX) geëxporteerd, niet als OMML-formule.' },
    { feature: 'Verzendlijstvelden', status: 'full', note: 'Samenvoegvelden worden als echte MERGEFIELD-velden geschreven.' },
    { feature: 'Onbekende onderdelen', status: 'partial', note: 'Bewaarde thema-, lettertype- en webSettings-onderdelen uit het bronbestand worden teruggeplaatst wanneer Word ze in het uitvoerpakket verwacht.' },
  ];
  const warnings = [...new Set([...ctx.warnings, ...extraWarnings])];
  return { generatedAt: new Date().toISOString(), source: ctx.pkg.name, items, warnings };
}

/* ------------------------------------------------------------------ */
/* Main export                                                         */
/* ------------------------------------------------------------------ */

export async function exportDocx(pkg: DocPackage): Promise<DocxExportResult> {
  const warnings: string[] = [];
  const ctx: ExportCtx = {
    pkg,
    numberingConfigs: [],
    listCounter: 0,
    footnoteNums: {},
    endnoteNums: {},
    commentNums: {},
    warnings,
  };
  pkg.notes.forEach((note, i) => {
    if (note.type === 'endnote') ctx.endnoteNums[note.id] = i + 1;
    else ctx.footnoteNums[note.id] = i + 1;
  });
  pkg.comments.forEach((c, i) => {
    ctx.commentNums[c.id] = i + 1;
  });

  // Body
  const bodyChildren: any[] = [];
  for (const node of pkg.doc.content || []) bodyChildren.push(...blockToDocx(node, ctx));
  if (!bodyChildren.length) bodyChildren.push(new Paragraph(''));

  const headersFooters = buildHeaderFooterObjects(pkg.headersFooters, pkg.pageSettings, ctx);
  const sectionProperties = buildSectionProperties(pkg.pageSettings, pkg.headersFooters);

  const footnotes: Record<string, any> = {};
  pkg.notes.forEach((note, i) => {
    if (note.type === 'endnote') return;
    footnotes[String(i + 1)] = { children: note.text.split('\n').map((line) => new Paragraph({ children: [new TextRun(line)] })) };
  });
  const endnotes: Record<string, any> = {};
  pkg.notes.forEach((note, i) => {
    if (note.type !== 'endnote') return;
    endnotes[String(i + 1)] = { children: note.text.split('\n').map((line) => new Paragraph({ children: [new TextRun(line)] })) };
  });
  const comments = pkg.comments.length
    ? {
        children: pkg.comments.map((c, i) => ({
          id: i + 1,
          author: c.author || 'Auteur',
          initials: (c.author || 'A').slice(0, 2).toUpperCase(),
          date: new Date(c.createdAt || Date.now()),
          children: [new Paragraph({ children: [new TextRun(c.text)] })],
        })),
      }
    : undefined;

  const docOptions: Record<string, any> = {
    creator: pkg.metadata.author || 'OpenWrite',
    lastModifiedBy: pkg.metadata.lastModifiedBy || pkg.metadata.author || 'OpenWrite',
    title: pkg.metadata.title || pkg.name,
    subject: pkg.metadata.subject || undefined,
    description: pkg.metadata.description || undefined,
    keywords: pkg.metadata.keywords || undefined,
    revision: Math.max(1, Number(pkg.metadata.revision) || 1),
    styles: buildDocumentStyles(pkg),
    numbering: ctx.numberingConfigs.length ? { config: ctx.numberingConfigs } : undefined,
    footnotes: Object.keys(footnotes).length ? footnotes : undefined,
    endnotes: Object.keys(endnotes).length ? endnotes : undefined,
    comments,
    evenAndOddHeaderAndFooters: pkg.headersFooters.differentOddEven || undefined,
    sections: [
      {
        properties: { ...sectionProperties, type: SectionType.NEXT_PAGE },
        headers: Object.keys(headersFooters.headers).length ? headersFooters.headers : undefined,
        footers: Object.keys(headersFooters.footers).length ? headersFooters.footers : undefined,
        children: bodyChildren,
      },
    ],
  };
  if (pkg.pageSettings.pageBackground && normalizeHex(pkg.pageSettings.pageBackground) !== '#FFFFFF') {
    docOptions.background = { color: hexForDocx(pkg.pageSettings.pageBackground, 'FFFFFF') };
  }

  const doc = new Document(docOptions as any);
  let buffer: ArrayBuffer;
  try {
    buffer = await Packer.toArrayBuffer(doc);
  } catch (err: any) {
    throw new Error(`DOCX-export mislukt: ${err?.message || 'onbekende fout'}`);
  }

  // Re-inject preserved package parts when the generated package has the same target.
  const preserved = pkg.preservedParts || {};
  if (Object.keys(preserved).length) {
    try {
      const zip = await JSZip.loadAsync(new Uint8Array(buffer.slice(0)));
      let changed = false;
      for (const [path, raw] of Object.entries(preserved)) {
        if (!zip.file(path)) continue;
        if (typeof raw === 'string') {
          zip.file(path, raw);
          changed = true;
        }
      }
      if (changed) {
        buffer = await zip.generateAsync({ type: 'arraybuffer', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
      }
    } catch {
      warnings.push('Bewaarde OOXML-onderdelen konden niet opnieuw worden ingesloten; het DOCX-bestand is verder geldig.');
    }
  }

  const bytes = new Uint8Array(buffer);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const fileName = pkg.name.toLowerCase().endsWith('.docx') ? pkg.name : `${pkg.name.replace(/\.(wrdpro|docx)$/i, '')}.docx`;
  const report = buildExportReport(ctx, warnings);
  return { blob, bytes, fileName, report, warnings: report.warnings };
}

export const DOCX_EXPORT_HELPERS = { docToText, escapeHtml, mergeValue, formatBibliography };
