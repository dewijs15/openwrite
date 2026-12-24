import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core';
import Paragraph from '@tiptap/extension-paragraph';
import Heading from '@tiptap/extension-heading';
import Table from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Image from '@tiptap/extension-image';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import katex from 'katex';
import type { GraphicData, OutlineItem } from '../types';
import { docFieldValue, formatCitation, mergeValue, noteNumber, runtime } from './runtime';

/* ------------------------------------------------------------------ */
/* Style parsers                                                       */
/* ------------------------------------------------------------------ */

function num(value: any): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = parseFloat(String(value));
  return Number.isFinite(n) ? n : null;
}

function styleString(a: Record<string, any>, extras: string[] = []): string {
  const out: string[] = [];
  if (a.textAlign) out.push(`text-align:${a.textAlign}`);
  if (a.lineHeight != null) out.push(`line-height:${a.lineHeight}`);
  if (a.spaceBefore != null) out.push(`padding-top:${a.spaceBefore}px`);
  if (a.spaceAfter != null) out.push(`padding-bottom:${a.spaceAfter}px`);
  if (a.indent != null && a.indent !== 0) out.push(`padding-left:${a.indent}px`);
  if (a.firstLineIndent != null && a.firstLineIndent !== 0) out.push(`text-indent:${a.firstLineIndent}px`);
  if (a.shading) out.push(`background-color:${a.shading}`);
  if (a.border) {
    out.push(`border:1px solid ${a.borderColor || '#cbd5e1'}`);
    out.push('border-radius:3px');
  }
  out.push(...extras);
  return out.join(';');
}

const blockStyleAttrs = {
  wrdStyle: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-style'),
    renderHTML: (attrs: Record<string, any>) => (attrs.wrdStyle ? { 'data-style': attrs.wrdStyle } : {}),
  },
  textAlign: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.textAlign || null,
    renderHTML: () => ({}),
  },
  lineHeight: {
    default: null,
    parseHTML: (el: HTMLElement) => num(el.style.lineHeight),
    renderHTML: () => ({}),
  },
  spaceBefore: {
    default: null,
    parseHTML: (el: HTMLElement) => num(el.style.paddingTop),
    renderHTML: () => ({}),
  },
  spaceAfter: {
    default: null,
    parseHTML: (el: HTMLElement) => num(el.style.paddingBottom),
    renderHTML: () => ({}),
  },
  indent: {
    default: null,
    parseHTML: (el: HTMLElement) => num(el.style.paddingLeft),
    renderHTML: () => ({}),
  },
  firstLineIndent: {
    default: null,
    parseHTML: (el: HTMLElement) => num(el.style.textIndent),
    renderHTML: () => ({}),
  },
  shading: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
    renderHTML: () => ({}),
  },
  border: {
    default: false,
    parseHTML: (el: HTMLElement) => !!el.style.borderStyle && el.style.borderStyle !== 'none',
    renderHTML: () => ({}),
  },
  borderColor: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.borderColor || null,
    renderHTML: () => ({}),
  },
  tabs: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      try {
        return el.dataset.tabs ? JSON.parse(el.dataset.tabs) : null;
      } catch {
        return null;
      }
    },
    renderHTML: (attrs: Record<string, any>) => (attrs.tabs ? { 'data-tabs': JSON.stringify(attrs.tabs) } : {}),
  },
};

export const StyledParagraph = Paragraph.extend({
  addAttributes() {
    return { ...this.parent?.(), ...blockStyleAttrs };
  },
  renderHTML({ node, HTMLAttributes }: any) {
    const attrs = node.attrs;
    const style = styleString(attrs);
    return ['p', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, style ? { style } : {}), 0];
  },
});

export const StyledHeading = Heading.extend({
  addAttributes() {
    return { ...this.parent?.(), ...blockStyleAttrs };
  },
  renderHTML({ node, HTMLAttributes }: any) {
    const level = node.attrs.level || 1;
    const attrs = node.attrs;
    const style = styleString(attrs);
    return [`h${level}`, mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, style ? { style } : {}), 0];
  },
});

/* ------------------------------------------------------------------ */
/* Page break, text box                                                 */
/* ------------------------------------------------------------------ */

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      type: {
        default: 'page',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-page-break') || 'page',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-page-break': attrs.type || 'page' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }, { tag: 'hr[data-page-break]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'page-break-node', 'aria-label': 'Pagina-einde' })];
  },
});

export const TextBox = Node.create({
  name: 'textBox',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,
  addAttributes() {
    return {
      width: {
        default: '72%',
        parseHTML: (el: HTMLElement) => el.style.width || '72%',
        renderHTML: () => ({}),
      },
      background: {
        default: '#f8fafc',
        parseHTML: (el: HTMLElement) => el.style.backgroundColor || '#f8fafc',
        renderHTML: () => ({}),
      },
      borderColor: {
        default: '#cbd5e1',
        parseHTML: (el: HTMLElement) => el.style.borderColor || '#cbd5e1',
        renderHTML: () => ({}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-textbox]' }];
  },
  renderHTML({ node, HTMLAttributes }: any) {
    const a = node.attrs;
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-textbox': 'true',
        class: 'textbox-node',
        style: `width:${a.width || '72%'};background-color:${a.background || '#f8fafc'};border-color:${a.borderColor || '#cbd5e1'}`,
      }),
      0,
    ];
  },
});

/* ------------------------------------------------------------------ */
/* Tables                                                               */
/* ------------------------------------------------------------------ */

export const StyledTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      tableStyle: {
        default: 'grid',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-table-style') || 'grid',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-table-style': attrs.tableStyle || 'grid' }),
      },
      tableWidth: {
        default: '100%',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-table-width') || '100%',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-table-width': attrs.tableWidth || '100%' }),
      },
      layoutMode: {
        default: 'auto',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-table-layout') || 'auto',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-table-layout': attrs.layoutMode || 'auto' }),
      },
    };
  },
});

const cellExtraAttrs = {
  backgroundColor: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
    renderHTML: () => ({}),
  },
  borderColor: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.borderColor || null,
    renderHTML: () => ({}),
  },
  borderStyle: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.borderStyle || null,
    renderHTML: () => ({}),
  },
  verticalAlign: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.verticalAlign || null,
    renderHTML: () => ({}),
  },
  cellPadding: {
    default: null,
    parseHTML: (el: HTMLElement) => num(el.style.padding),
    renderHTML: () => ({}),
  },
};

function makeStyledCell(Base: any, tag: 'td' | 'th') {
  return Base.extend({
    addAttributes() {
      return { ...this.parent?.(), ...cellExtraAttrs };
    },
    renderHTML({ node, HTMLAttributes }: any) {
      const a = node.attrs;
      const style: string[] = [];
      if (a.backgroundColor) style.push(`background-color:${a.backgroundColor}`);
      if (a.borderColor) style.push(`border-color:${a.borderColor} !important`);
      if (a.borderStyle) style.push(`border-style:${a.borderStyle} !important`);
      if (a.verticalAlign) style.push(`vertical-align:${a.verticalAlign}`);
      if (a.cellPadding != null) style.push(`padding:${a.cellPadding}px`);
      return [tag, mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, style.length ? { style: style.join(';') } : {}), 0];
    },
  });
}

export const StyledTableCell = makeStyledCell(TableCell, 'td');
export const StyledTableHeader = makeStyledCell(TableHeader, 'th');

/* ------------------------------------------------------------------ */
/* Image                                                                */
/* ------------------------------------------------------------------ */

export const StyledImage = Image.extend({
  addOptions() {
    return { ...this.parent?.(), inline: true, allowBase64: true };
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('width') || (el.style.width ? parseFloat(el.style.width) : null),
        renderHTML: () => ({}),
      },
      height: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('height') || (el.style.height ? parseFloat(el.style.height) : null),
        renderHTML: () => ({}),
      },
      rotation: {
        default: 0,
        parseHTML: (el: HTMLElement) => {
          const m = (el.style.transform || '').match(/rotate\((-?[\d.]+)deg\)/);
          return m ? parseFloat(m[1]) : 0;
        },
        renderHTML: () => ({}),
      },
      opacity: {
        default: 1,
        parseHTML: (el: HTMLElement) => (el.style.opacity ? parseFloat(el.style.opacity) : 1),
        renderHTML: () => ({}),
      },
      wrap: {
        default: 'inline',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-wrap') || 'inline',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-wrap': attrs.wrap || 'inline' }),
      },
      cropTop: { default: 0, parseHTML: (el: HTMLElement) => num(el.getAttribute('data-crop-top')) ?? 0, renderHTML: (attrs: Record<string, any>) => ({ 'data-crop-top': attrs.cropTop || 0 }) },
      cropRight: { default: 0, parseHTML: (el: HTMLElement) => num(el.getAttribute('data-crop-right')) ?? 0, renderHTML: (attrs: Record<string, any>) => ({ 'data-crop-right': attrs.cropRight || 0 }) },
      cropBottom: { default: 0, parseHTML: (el: HTMLElement) => num(el.getAttribute('data-crop-bottom')) ?? 0, renderHTML: (attrs: Record<string, any>) => ({ 'data-crop-bottom': attrs.cropBottom || 0 }) },
      cropLeft: { default: 0, parseHTML: (el: HTMLElement) => num(el.getAttribute('data-crop-left')) ?? 0, renderHTML: (attrs: Record<string, any>) => ({ 'data-crop-left': attrs.cropLeft || 0 }) },
    };
  },
  renderHTML({ node, HTMLAttributes }: any) {
    const a = node.attrs;
    const style: string[] = [];
    if (a.width) style.push(`width:${typeof a.width === 'number' || /^\d+(\.\d+)?$/.test(String(a.width)) ? `${a.width}px` : a.width}`);
    if (a.height) style.push(`height:${typeof a.height === 'number' || /^\d+(\.\d+)?$/.test(String(a.height)) ? `${a.height}px` : a.height}`);
    if (!a.height && a.width) style.push('height:auto');
    if (a.rotation) style.push(`transform:rotate(${a.rotation}deg)`);
    if (a.opacity != null && a.opacity !== 1) style.push(`opacity:${a.opacity}`);
    const crop = [a.cropTop || 0, a.cropRight || 0, a.cropBottom || 0, a.cropLeft || 0];
    if (crop.some((n) => n > 0)) style.push(`clip-path:inset(${crop[0]}% ${crop[1]}% ${crop[2]}% ${crop[3]}%)`);
    const cls = `doc-image img-wrap-${a.wrap || 'inline'}`;
    return [
      'img',
      mergeAttributes(HTMLAttributes, {
        class: cls,
        alt: a.alt || '',
        draggable: 'true',
        ...(style.length ? { style: style.join(';') } : {}),
      }),
    ];
  },
});

/* ------------------------------------------------------------------ */
/* Shapes, charts, signatures (graphic block)                           */
/* ------------------------------------------------------------------ */

const SHAPES = ['rectangle', 'rounded', 'ellipse', 'triangle', 'diamond', 'star', 'arrow', 'line', 'cloud'];

function shapeMarkup(shape: string, color: string): string {
  const fill = color || '#3766f0';
  const common = `fill="${fill}" xmlns="http://www.w3.org/2000/svg"`;
  switch (shape) {
    case 'ellipse':
      return `<ellipse cx="110" cy="55" rx="92" ry="44" ${common}/>`;
    case 'rounded':
      return `<rect x="12" y="12" width="196" height="86" rx="18" ${common}/>`;
    case 'triangle':
      return `<polygon points="110,10 204,100 16,100" ${common}/>`;
    case 'diamond':
      return `<polygon points="110,10 204,55 110,100 16,55" ${common}/>`;
    case 'star': {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 48 : 21;
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        pts.push(`${110 + r * Math.cos(ang)},${55 + r * Math.sin(ang)}`);
      }
      return `<polygon points="${pts.join(' ')}" ${common}/>`;
    }
    case 'arrow':
      return `<polygon points="10,38 130,38 130,14 206,55 130,96 130,72 10,72" ${common}/>`;
    case 'line':
      return `<line x1="14" y1="82" x2="206" y2="28" stroke="${fill}" stroke-width="7" stroke-linecap="round"/>`;
    case 'cloud':
      return `<path d="M48 84c-22 0-36-14-36-30 0-14 10-25 25-28 5-15 20-24 37-24 18 0 33 9 39 24 18 1 33 12 33 29 0 17-14 29-36 29z" ${common}/>`;
    default:
      return `<rect x="12" y="12" width="196" height="86" rx="4" ${common}/>`;
  }
}

function chartMarkup(data: GraphicData, color: string, width = 420, height = 220): string {
  const labels = data.labels?.length ? data.labels : ['Q1', 'Q2', 'Q3', 'Q4'];
  const values = data.values?.length ? data.values : [12, 19, 15, 24];
  const max = Math.max(...values.map((v) => Number(v) || 0), 1);
  const left = 36;
  const bottom = height - 30;
  const top = 16;
  const chartW = width - left - 20;
  const chartH = bottom - top;
  const step = chartW / labels.length;
  const barW = Math.min(46, step * 0.55);
  const bars = values
    .map((raw, i) => {
      const v = Number(raw) || 0;
      const h = (v / max) * chartH;
      const x = left + i * step + (step - barW) / 2;
      const y = bottom - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="4" fill="${color || '#3766f0'}"/><text x="${(left + i * step + step / 2).toFixed(1)}" y="${bottom + 18}" font-size="11" text-anchor="middle" fill="#475569">${escapeXml(String(labels[i] ?? ''))}</text><text x="${(left + i * step + step / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" font-size="10" text-anchor="middle" fill="#334155">${v}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Staafgrafiek"><line x1="${left}" y1="${bottom}" x2="${width - 12}" y2="${bottom}" stroke="#cbd5e1"/><line x1="${left}" y1="${top}" x2="${left}" y2="${bottom}" stroke="#cbd5e1"/>${bars}</svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c] as string));
}

function graphicMarkup(attrs: any): string {
  const kind = attrs.kind || 'shape';
  if (kind === 'chart') {
    let data: GraphicData = { labels: [], values: [] };
    try {
      data = typeof attrs.data === 'string' ? JSON.parse(attrs.data) : attrs.data || data;
    } catch {
      /* ignore */
    }
    return chartMarkup(data, attrs.color || '#3766f0');
  }
  if (kind === 'signature') {
    return `<div class="sig-line"></div><div class="sig-name">${escapeXml(attrs.text || 'Handtekening')}</div><div class="sig-sub">Datum: ${new Date().toLocaleDateString('nl-NL')}</div>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110" width="${attrs.width || 220}" height="${attrs.height || 110}" role="img" aria-label="${escapeXml(attrs.text || 'Vorm')}">${shapeMarkup(attrs.shape || 'rectangle', attrs.color)}</svg>${attrs.text ? `<div class="graphic-caption">${escapeXml(attrs.text)}</div>` : ''}`;
}

export const Graphic = Node.create({
  name: 'graphic',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      kind: {
        default: 'shape',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-kind') || 'shape',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-kind': attrs.kind || 'shape' }),
      },
      shape: {
        default: 'rectangle',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-shape') || 'rectangle',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-shape': attrs.shape || 'rectangle' }),
      },
      color: {
        default: '#3766f0',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-color') || '#3766f0',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-color': attrs.color || '#3766f0' }),
      },
      text: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-text') || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-text': attrs.text || '' }),
      },
      width: {
        default: 220,
        parseHTML: (el: HTMLElement) => num(el.getAttribute('data-width')) ?? 220,
        renderHTML: (attrs: Record<string, any>) => ({ 'data-width': attrs.width || 220 }),
      },
      height: {
        default: 110,
        parseHTML: (el: HTMLElement) => num(el.getAttribute('data-height')) ?? 110,
        renderHTML: (attrs: Record<string, any>) => ({ 'data-height': attrs.height || 110 }),
      },
      data: {
        default: { labels: [], values: [] },
        parseHTML: (el: HTMLElement) => {
          try {
            return JSON.parse(el.getAttribute('data-config') || '{}');
          } catch {
            return { labels: [], values: [] };
          }
        },
        renderHTML: (attrs: Record<string, any>) => ({ 'data-config': JSON.stringify(attrs.data || {}) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-graphic]' }];
  },
  renderHTML({ node, HTMLAttributes }: any) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-graphic': 'true', class: 'graphic-node' }),
      ['div', { class: 'graphic-inner', style: 'pointer-events:none' }],
    ];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('div');
      dom.className = 'graphic-node';
      dom.setAttribute('data-graphic', 'true');
      dom.setAttribute('data-kind', current.attrs.kind || 'shape');
      const render = () => {
        dom.setAttribute('data-kind', current.attrs.kind || 'shape');
        dom.innerHTML = `<div class="graphic-inner">${graphicMarkup(current.attrs)}</div>`;
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'graphic') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

export { SHAPES };

/* ------------------------------------------------------------------ */
/* Inline atom nodes                                                    */
/* ------------------------------------------------------------------ */

function atomLabelNodeView(className: string, tag: string, dataAttr: string, compute: (attrs: any) => string, dataValue?: (attrs: any) => string) {
  return ({ node }: any) => {
    let current = node;
    const dom = document.createElement(tag);
    dom.className = className;
    dom.setAttribute('contenteditable', 'false');
    const render = () => {
      const value = dataValue ? dataValue(current.attrs) : String(current.attrs[dataAttr] ?? '');
      dom.setAttribute(dataAttr, value);
      dom.textContent = compute(current.attrs);
    };
    render();
    return {
      dom,
      update(updated: any) {
        if (updated.type.name !== node.type.name) return false;
        current = updated;
        render();
        return true;
      },
      ignoreMutation: () => true,
    };
  };
}

const htmlLabel = (className: string, tag: string, dataKey: string, compute: (attrs: any) => string, dataValue?: (attrs: any) => string) => ({
  parseHTML() {
    return [{ tag: `${tag}.${className}` }];
  },
  renderHTML({ node }: any) {
    const attrs: Record<string, any> = { class: className, contenteditable: 'false' };
    attrs[dataKey] = dataValue ? dataValue(node.attrs) : String(node.attrs?.[dataKey] ?? '');
    return [tag, attrs, compute(node.attrs)];
  },
});

export const Equation = Node.create({
  name: 'equation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-latex') || el.textContent || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-latex': attrs.latex || '' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-equation]' }];
  },
  renderHTML({ node, HTMLAttributes }: any) {
    let html = escapeXml(node.attrs.latex || '');
    try {
      html = katex.renderToString(node.attrs.latex || '', { throwOnError: false, output: 'html' });
    } catch {
      /* keep escaped */
    }
    return ['span', mergeAttributes(HTMLAttributes, { 'data-equation': 'true', class: 'equation-node' }), html];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('span');
      dom.className = 'equation-node';
      dom.setAttribute('contenteditable', 'false');
      dom.setAttribute('data-equation', 'true');
      const render = () => {
        try {
          katex.render(current.attrs.latex || '', dom, { throwOnError: false });
        } catch {
          dom.textContent = current.attrs.latex || '';
        }
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'equation') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

export const DocField = Node.create({
  name: 'docField',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      name: {
        default: 'fileName',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-doc-field') || 'fileName',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-doc-field': attrs.name || 'fileName' }),
      },
    };
  },
  ...(htmlLabel('doc-field', 'span', 'data-doc-field', (attrs) => docFieldValue(attrs.name || 'fileName'), (attrs) => attrs.name || 'fileName') as any),
  addNodeView() {
    return atomLabelNodeView('doc-field', 'span', 'data-doc-field', (attrs) => docFieldValue(attrs.name || 'fileName'), (attrs) => attrs.name || 'fileName');
  },
});

export const NoteRef = Node.create({
  name: 'noteRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-note-id') || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-note-id': attrs.id || '' }),
      },
      noteType: {
        default: 'footnote',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-note-type') || 'footnote',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-note-type': attrs.noteType || 'footnote' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'sup[data-note-id]' }];
  },
  renderHTML({ node }: any) {
    return ['sup', { class: 'note-ref', 'data-note-id': node.attrs.id || '', 'data-note-type': node.attrs.noteType || 'footnote' }, String(noteNumber(node.attrs.id, node.attrs.noteType))];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('sup');
      dom.className = 'note-ref';
      dom.setAttribute('contenteditable', 'false');
      dom.dataset.noteId = current.attrs.id || '';
      dom.dataset.noteType = current.attrs.noteType || 'footnote';
      dom.textContent = String(noteNumber(current.attrs.id, current.attrs.noteType));
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'noteRef') return false;
          current = updated;
          dom.dataset.noteId = current.attrs.id || '';
          dom.dataset.noteType = current.attrs.noteType || 'footnote';
          dom.textContent = String(noteNumber(current.attrs.id, current.attrs.noteType));
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

export const Citation = Node.create({
  name: 'citation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      ids: {
        default: [],
        parseHTML: (el: HTMLElement) => {
          try {
            return JSON.parse(el.getAttribute('data-citation-ids') || '[]');
          } catch {
            return [];
          }
        },
        renderHTML: (attrs: Record<string, any>) => ({ 'data-citation-ids': JSON.stringify(attrs.ids || []) }),
      },
      style: {
        default: 'apa',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-citation-style') || 'apa',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-citation-style': attrs.style || 'apa' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-citation-ids]' }];
  },
  renderHTML({ node }: any) {
    return ['span', { class: 'citation-node', 'data-citation-ids': JSON.stringify(node.attrs.ids || []), 'data-citation-style': node.attrs.style || 'apa' }, formatCitation(node.attrs.ids || [], node.attrs.style || 'apa')];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('span');
      dom.className = 'citation-node';
      dom.setAttribute('contenteditable', 'false');
      const render = () => {
        dom.dataset.citationIds = JSON.stringify(current.attrs.ids || []);
        dom.dataset.citationStyle = current.attrs.style || 'apa';
        dom.textContent = formatCitation(current.attrs.ids || [], current.attrs.style || 'apa');
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'citation') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

export const CrossRef = Node.create({
  name: 'crossRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-crossref-label') || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-crossref-label': attrs.label || '' }),
      },
      page: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-crossref-page') || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-crossref-page': attrs.page || '' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-crossref-label]' }];
  },
  renderHTML({ node }: any) {
    const label = node.attrs.label || 'verwijzing';
    return ['span', { class: 'crossref-node', 'data-crossref-label': label, 'data-crossref-page': node.attrs.page || '' }, `${label}${node.attrs.page ? ` (pagina ${node.attrs.page})` : ''}`];
  },
  addNodeView() {
    return atomLabelNodeView('crossref-node', 'span', 'data-crossref-label', (attrs) => `${attrs.label || 'verwijzing'}${attrs.page ? ` (pagina ${attrs.page})` : ''}`, (attrs) => attrs.label || '');
  },
});

export const MergeField = Node.create({
  name: 'mergeField',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      field: {
        default: 'naam',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-merge-field') || 'naam',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-merge-field': attrs.field || 'naam' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-merge-field]' }];
  },
  renderHTML({ node }: any) {
    return ['span', { class: 'merge-field', 'data-merge-field': node.attrs.field || 'naam' }, `«${node.attrs.field || 'naam'}»`];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('span');
      dom.className = 'merge-field';
      dom.setAttribute('contenteditable', 'false');
      const render = () => {
        const field = current.attrs.field || 'naam';
        dom.dataset.mergeField = field;
        dom.textContent = runtime.mergePreview ? mergeValue(field) : `«${field}»`;
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'mergeField') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

const ICON_PATHS: Record<string, string> = {
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  check: 'M20 6L9 17l-5-5',
  heart: 'M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 000-7.8z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  mail: 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6',
  phone: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 2 .7 2.9a2 2 0 01-.5 2.1L8 10a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.5c.9.3 1.9.6 2.9.7a2 2 0 011.7 2z',
  bulb: 'M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0012 2z',
  flag: 'M4 22V4M4 4h13l-2 5 2 5H4',
  warning: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
  globe: 'M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z',
  clock: 'M12 2a10 10 0 100 20 10 10 0 000-20zM12 6v6l4 2',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  pin: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0zM12 13a3 3 0 100-6 3 3 0 000 6z',
};

export const ICON_NAMES = Object.keys(ICON_PATHS);

export const IconNode = Node.create({
  name: 'iconNode',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      name: {
        default: 'star',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-icon') || 'star',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-icon': attrs.name || 'star' }),
      },
      color: {
        default: '#3766f0',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-color') || '#3766f0',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-color': attrs.color || '#3766f0' }),
      },
      size: {
        default: 20,
        parseHTML: (el: HTMLElement) => num(el.getAttribute('data-size')) ?? 20,
        renderHTML: (attrs: Record<string, any>) => ({ 'data-size': attrs.size || 20 }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-icon]' }];
  },
  renderHTML({ node }: any) {
    return ['span', { class: 'icon-node', 'data-icon': node.attrs.name || 'star', 'data-color': node.attrs.color || '#3766f0', 'data-size': node.attrs.size || 20, 'aria-label': node.attrs.name || 'pictogram', role: 'img' }, '◆'];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('span');
      dom.className = 'icon-node';
      dom.setAttribute('contenteditable', 'false');
      dom.setAttribute('role', 'img');
      const render = () => {
        const name = current.attrs.name || 'star';
        const size = Number(current.attrs.size) || 20;
        dom.dataset.icon = name;
        dom.setAttribute('aria-label', name);
        dom.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${escapeXml(current.attrs.color || '#3766f0')}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[name] || ICON_PATHS.star}"/></svg>`;
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'iconNode') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

/* ------------------------------------------------------------------ */
/* Table of contents + index block                                      */
/* ------------------------------------------------------------------ */

export interface TocEntry {
  level: number;
  text: string;
  page?: number;
  pos?: number;
}

export const TocNode = Node.create({
  name: 'toc',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      entries: {
        default: [],
        parseHTML: (el: HTMLElement) => {
          try {
            return JSON.parse(el.getAttribute('data-toc-entries') || '[]');
          } catch {
            return [];
          }
        },
        renderHTML: (attrs: Record<string, any>) => ({ 'data-toc-entries': JSON.stringify(attrs.entries || []) }),
      },
      title: {
        default: 'Inhoudsopgave',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-toc-title') || 'Inhoudsopgave',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-toc-title': attrs.title || 'Inhoudsopgave' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-toc]' }];
  },
  renderHTML({ node }: any) {
    const entries: TocEntry[] = node.attrs.entries || [];
    const rows = entries.length
      ? entries.map((e) => ['p', { class: `toc-entry toc-level-${e.level}`, style: `margin-left:${(Math.max(1, e.level) - 1) * 18}px` }, `${e.text}${e.page ? `\t${e.page}` : ''}`])
      : [['p', { class: 'toc-empty' }, 'Rechterklik of gebruik Verwijzingen → Inhoudsopgave bijwerken']];
    return ['div', { class: 'toc-node', 'data-toc': 'true', 'data-toc-entries': JSON.stringify(entries), 'data-toc-title': node.attrs.title || 'Inhoudsopgave' }, ['div', { class: 'toc-title' }, node.attrs.title || 'Inhoudsopgave'], ...rows];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('div');
      dom.className = 'toc-node';
      dom.dataset.toc = 'true';
      const render = () => {
        const entries: TocEntry[] = current.attrs.entries || [];
        dom.innerHTML = '';
        const title = document.createElement('div');
        title.className = 'toc-title';
        title.textContent = current.attrs.title || 'Inhoudsopgave';
        dom.appendChild(title);
        if (!entries.length) {
          const empty = document.createElement('div');
          empty.className = 'toc-empty';
          empty.textContent = 'Nog geen inhoudsopgave. Gebruik Verwijzingen → Inhoudsopgave bijwerken.';
          dom.appendChild(empty);
        }
        entries.forEach((entry, i) => {
          const row = document.createElement('div');
          row.className = `toc-row toc-level-${entry.level}`;
          row.style.paddingLeft = `${(Math.max(1, entry.level) - 1) * 18}px`;
          const label = document.createElement('span');
          label.textContent = entry.text;
          const dots = document.createElement('span');
          dots.className = 'toc-dots';
          const page = document.createElement('span');
          page.className = 'toc-page';
          page.textContent = entry.page ? String(entry.page) : '';
          row.append(label, dots, page);
          row.dataset.tocIndex = String(i);
          row.title = 'Klik om naar deze kop te gaan';
          row.addEventListener('click', (ev) => {
            ev.preventDefault();
            const ed = runtime.currentEditor;
            if (!ed || !entry.pos) return;
            try {
              const target = ed.view.nodeDOM(entry.pos) as HTMLElement | null;
              target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch {
              /* position can be stale until the next TOC update */
            }
          });
          dom.appendChild(row);
        });
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'toc') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
        stopEvent: (event: Event) => event.type === 'click',
      };
    };
  },
});

export const IndexBlock = Node.create({
  name: 'indexBlock',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      entries: {
        default: [],
        parseHTML: (el: HTMLElement) => {
          try {
            return JSON.parse(el.getAttribute('data-index-entries') || '[]');
          } catch {
            return [];
          }
        },
        renderHTML: (attrs: Record<string, any>) => ({ 'data-index-entries': JSON.stringify(attrs.entries || []) }),
      },
      title: {
        default: 'Index',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-index-title') || 'Index',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-index-title': attrs.title || 'Index' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-index-block]' }];
  },
  renderHTML({ node }: any) {
    const entries: { term: string; pages: number[] }[] = node.attrs.entries || [];
    return [
      'div',
      { class: 'index-node', 'data-index-block': 'true' },
      ['div', { class: 'toc-title' }, node.attrs.title || 'Index'],
      ...(entries.length
        ? entries.map((e) => ['p', { class: 'index-entry' }, `${e.term}, ${e.pages.join(', ')}`])
        : [['p', { class: 'toc-empty' }, 'Nog geen index. Gebruik Verwijzingen → Index bijwerken.']]),
    ];
  },
  addNodeView() {
    return ({ node }: any) => {
      let current = node;
      const dom = document.createElement('div');
      dom.className = 'index-node';
      dom.dataset.indexBlock = 'true';
      const render = () => {
        const entries: { term: string; pages: number[] }[] = current.attrs.entries || [];
        dom.innerHTML = '';
        const title = document.createElement('div');
        title.className = 'toc-title';
        title.textContent = current.attrs.title || 'Index';
        dom.appendChild(title);
        if (!entries.length) {
          const empty = document.createElement('div');
          empty.className = 'toc-empty';
          empty.textContent = 'Nog geen index. Gebruik Verwijzingen → Index bijwerken.';
          dom.appendChild(empty);
        }
        entries.forEach((e) => {
          const row = document.createElement('div');
          row.className = 'index-entry';
          row.textContent = `${e.term}, ${e.pages.join(', ')}`;
          dom.appendChild(row);
        });
      };
      render();
      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== 'indexBlock') return false;
          current = updated;
          render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

/* ------------------------------------------------------------------ */
/* Marks                                                                */
/* ------------------------------------------------------------------ */

export const FontSize = Mark.create({
  name: 'fontSize',
  addAttributes() {
    return {
      size: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const raw = el.style.fontSize;
          if (!raw) return null;
          const n = parseFloat(raw);
          if (raw.endsWith('px')) return Math.round((n * 0.75) * 10) / 10;
          return n;
        },
        renderHTML: (attrs: Record<string, any>) => (attrs.size ? { style: `font-size:${attrs.size}pt` } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[style*="font-size"]' }, { tag: 'span[data-font-size]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});

export const TextEffect = Mark.create({
  name: 'textEffect',
  addAttributes() {
    return {
      effect: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-text-effect'),
        renderHTML: (attrs: Record<string, any>) => (attrs.effect ? { 'data-text-effect': attrs.effect, class: `text-effect-${attrs.effect}` } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-text-effect]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});

export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-comment-id') || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-comment-id': attrs.id || '' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'comment-mark' }), 0];
  },
});

export const IndexTermMark = Mark.create({
  name: 'indexTerm',
  inclusive: false,
  addAttributes() {
    return {
      term: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-index-term') || '',
        renderHTML: (attrs: Record<string, any>) => ({ 'data-index-term': attrs.term || '' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-index-term]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'index-term-mark' }), 0];
  },
});

export const InsertionMark = Mark.create({
  name: 'insertion',
  inclusive: false,
  excludes: 'deletion',
  addAttributes() {
    return {
      id: { default: '', parseHTML: (el) => el.getAttribute('data-track-id') || '', renderHTML: (a) => ({ 'data-track-id': a.id || '' }) },
      author: { default: '', parseHTML: (el) => el.getAttribute('data-track-author') || '', renderHTML: (a) => ({ 'data-track-author': a.author || '' }) },
      date: { default: '', parseHTML: (el) => el.getAttribute('data-track-date') || '', renderHTML: (a) => ({ 'data-track-date': a.date || '' }) },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-track-type="insertion"]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'track-insert', 'data-track-type': 'insertion' }), 0];
  },
});

export const DeletionMark = Mark.create({
  name: 'deletion',
  inclusive: false,
  excludes: 'insertion',
  addAttributes() {
    return {
      id: { default: '', parseHTML: (el) => el.getAttribute('data-track-id') || '', renderHTML: (a) => ({ 'data-track-id': a.id || '' }) },
      author: { default: '', parseHTML: (el) => el.getAttribute('data-track-author') || '', renderHTML: (a) => ({ 'data-track-author': a.author || '' }) },
      date: { default: '', parseHTML: (el) => el.getAttribute('data-track-date') || '', renderHTML: (a) => ({ 'data-track-date': a.date || '' }) },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-track-type="deletion"]' }];
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'track-delete', 'data-track-type': 'deletion' }), 0];
  },
});

/* ------------------------------------------------------------------ */
/* ProseMirror plugins: pagination, overlays (search / spelling)        */
/* ------------------------------------------------------------------ */

export const paginationKey = new PluginKey<{ spacers: { pos: number; height: number }[] }>('pagination');
export const searchKey = new PluginKey<DecorationSet>('searchHighlight');
export const spellKey = new PluginKey<DecorationSet>('spellHighlight');

export const Pagination = Extension.create({
  name: 'pagination',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: paginationKey,
        state: {
          init: () => ({ spacers: [] }),
          apply(tr, prev) {
            const meta = tr.getMeta(paginationKey);
            if (meta) return meta;
            if (tr.docChanged) return { spacers: [] };
            return prev;
          },
        },
        props: {
          decorations(state) {
            const plug = paginationKey.getState(state);
            if (!plug || !plug.spacers.length) return DecorationSet.empty;
            const size = state.doc.content.size;
            const decos: Decoration[] = [];
            for (const s of plug.spacers) {
              const pos = Math.max(0, Math.min(s.pos, size));
              if (!Number.isFinite(s.height) || s.height <= 0.5) continue;
              const key = `pg-${pos}-${Math.round(s.height * 10)}`;
              decos.push(
                Decoration.widget(
                  pos,
                  () => {
                    const el = document.createElement('div');
                    el.className = 'pg-spacer';
                    el.style.height = `${s.height.toFixed(2)}px`;
                    el.setAttribute('aria-hidden', 'true');
                    return el;
                  },
                  { side: -1, key, ignoreSelection: true },
                ),
              );
            }
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

export function setPaginationSpacers(editor: any, spacers: { pos: number; height: number }[]) {
  if (!editor || editor.isDestroyed) return;
  const tr = editor.state.tr.setMeta(paginationKey, { spacers }).setMeta('addToHistory', false);
  editor.view.dispatch(tr);
}

function overlayPlugin(key: PluginKey<DecorationSet>) {
  return new Plugin({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, prev) {
        const meta = tr.getMeta(key);
        if (meta) return meta as DecorationSet;
        if (tr.docChanged) return DecorationSet.empty;
        return prev;
      },
    },
    props: {
      decorations(state) {
        return key.getState(state) || DecorationSet.empty;
      },
    },
  });
}

export const Overlays = Extension.create({
  name: 'overlays',
  addProseMirrorPlugins() {
    return [overlayPlugin(searchKey), overlayPlugin(spellKey)];
  },
});

export function setSearchDecorations(editor: any, decos: DecorationSet) {
  if (!editor || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, decos).setMeta('addToHistory', false));
}

export function setSpellDecorations(editor: any, decos: DecorationSet) {
  if (!editor || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(spellKey, decos).setMeta('addToHistory', false));
}

export const SIMPLE_SEARCH_PLUGIN_KEY = searchKey;

export type { OutlineItem };
export const TOC_EXPORT_HELPERS = { chartMarkup, graphicMarkup, shapeMarkup };
