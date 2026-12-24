import type { Editor } from '@tiptap/react';
import type { PageSettings } from '../types';
import { PAGE_GAP, getMarginsPx, getPageDimensionsPx } from './defaults';
import { setPaginationSpacers } from './editorExtensions';
import { runtime } from './runtime';

export interface PaginationResult {
  pages: number;
  spacers: { pos: number; height: number }[];
  headingPages: Record<string, number>;
  notePages: Record<string, number>;
  oversized: number[];
}

/**
 * Pagination engine for the live editor.
 *
 * Every top-level ProseMirror block is measured against the A4 content area.
 * Blocks that do not fit are pushed to the next page with non-editable spacer
 * widgets. The white page sheets are drawn underneath the transparent editor,
 * so typing, selection and the caret stay native while the document is truly
 * paginated. Headings keep with the next block and explicit page/section
 * breaks are respected.
 */
export function paginateEditor(editor: Editor | null, settings: PageSettings): PaginationResult | null {
  if (!editor || editor.isDestroyed) return null;
  const view = editor.view;
  const pm = view.dom as HTMLElement;
  if (!pm || !pm.isConnected || typeof window === 'undefined') return null;

  // Reset spacers first so measurements reflect the natural flow.
  setPaginationSpacers(editor, []);

  const { width: pageW, height: pageH } = getPageDimensionsPx(settings);
  const m = getMarginsPx(settings);
  const step = pageH + PAGE_GAP;
  const fullH = Math.max(80, pageH - m.top - m.bottom);

  const pmRect = pm.getBoundingClientRect();
  const scale = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
  const children = Array.from(pm.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('pg-spacer'));
  const doc = editor.state.doc;

  const positions: number[] = [];
  let pos = 0;
  doc.forEach((node) => {
    positions.push(pos);
    pos += node.nodeSize;
  });

  const count = Math.min(children.length, doc.childCount);
  const tops: number[] = [];
  const heights: number[] = [];
  for (let i = 0; i < count; i++) {
    const el = children[i];
    const r = el.getBoundingClientRect();
    tops.push((r.top - pmRect.top) / scale);
    heights.push(r.height / scale);
  }

  const contentTop = (page: number) => page * step + m.top;
  const contentBottom = (page: number) => page * step + pageH - m.bottom;

  let page = 0;
  let extra = 0;
  let maxBottom = 0;
  let highestPage = 0;
  const spacers: { pos: number; height: number }[] = [];
  const headingPages: Record<string, number> = {};
  const oversized: number[] = [];

  const pushSpacer = (index: number, height: number) => {
    if (height <= 0.5) return;
    spacers.push({ pos: positions[index] ?? 0, height });
    extra += height;
  };

  let lastWasBreak = false;

  for (let i = 0; i < count; i++) {
    const node = doc.child(i);
    const type = node.type.name;
    let top = tops[i] + extra;
    const h = heights[i];

    if (type === 'pageBreak') {
      page += 1;
      highestPage = Math.max(highestPage, page);
      lastWasBreak = true;
      continue;
    }

    // If a previous oversized block or forced break moved us to a later page,
    // push this block down to that page's content start.
    const minTop = contentTop(page);
    if (top < minTop - 0.5) {
      pushSpacer(i, minTop - top);
      top = minTop;
    }

    // Move a block that does not fit to the next page (unless it is taller than a page).
    if (h > 0.5 && top + h > contentBottom(page) + 0.75) {
      if (h <= fullH + 1) {
        const target = contentTop(page + 1);
        pushSpacer(i, target - top);
        page += 1;
        top = target;
      } else if (top > contentTop(page) + 0.5) {
        const target = contentTop(page + 1);
        pushSpacer(i, target - top);
        page += 1;
        top = target;
      }
    }

    // Keep headings together with the following block.
    if (type === 'heading' && i + 1 < count) {
      const nextNode = doc.child(i + 1);
      const nextH = heights[i + 1] || 0;
      if (nextNode.type.name !== 'pageBreak' && nextH > 0.5 && nextH <= fullH) {
        const nextTop = tops[i + 1] + extra;
        if (top + h <= contentBottom(page) + 0.75 && nextTop + nextH > contentBottom(page) + 0.5 && h + nextH + 4 <= fullH) {
          const target = contentTop(page + 1);
          pushSpacer(i, target - top);
          page += 1;
          top = target;
        }
      }
    }

    const bottom = top + h;
    maxBottom = Math.max(maxBottom, bottom);
    lastWasBreak = false;

    if (type === 'heading') {
      headingPages[String(positions[i])] = page;
    }

    if (h > fullH + 1) {
      oversized.push(i);
      const pagesSpanned = Math.max(1, Math.ceil(h / fullH));
      const endPage = Math.floor((bottom + m.bottom - 0.5) / step);
      page = Math.max(page + pagesSpanned - 1, endPage);
      highestPage = Math.max(highestPage, page);
      // Next block must start on the page after the oversized block ends.
      page = Math.max(page, Math.ceil((bottom + m.bottom - 0.5) / step));
      highestPage = Math.max(highestPage, page);
    } else {
      highestPage = Math.max(highestPage, page);
    }
  }

  const pagesFromContent = maxBottom > 0 ? Math.floor((maxBottom + m.bottom - 0.1) / step) + 1 : 1;
  const pages = Math.max(1, pagesFromContent, highestPage + 1, lastWasBreak ? highestPage + 1 : 1);

  // Apply spacers and let ProseMirror update synchronously.
  setPaginationSpacers(editor, spacers);

  // Compute note pages from marker positions after spacers are applied.
  const notePages: Record<string, number> = {};
  const pmRectAfter = pm.getBoundingClientRect();
  const scaleAfter = pmRectAfter.width / Math.max(1, pm.offsetWidth) || 1;
  pm.querySelectorAll<HTMLElement>('.note-ref[data-note-id]').forEach((el) => {
    const r = el.getBoundingClientRect();
    const y = (r.top - pmRectAfter.top) / scaleAfter;
    let p = Math.floor((y + 8) / step);
    p = Math.max(0, Math.min(pages - 1, p));
    const id = el.dataset.noteId || '';
    if (id) notePages[id] = p;
  });

  runtime.headingPages = headingPages;
  runtime.totalPages = pages;

  return { pages, spacers, headingPages, notePages, oversized };
}

/** Page number (1-based) for a document position, using measured DOM coordinates. */
export function pageForPos(editor: Editor | null, pos: number, pageHeightPx: number, pageCount: number): number {
  if (!editor) return 1;
  try {
    const dom = editor.view.nodeDOM(pos);
    if (!dom) return 1;
    const pm = editor.view.dom as HTMLElement;
    const pmRect = pm.getBoundingClientRect();
    const scale = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
    const y = ((dom as HTMLElement).getBoundingClientRect().top - pmRect.top) / scale;
    const step = pageHeightPx + PAGE_GAP;
    return Math.max(1, Math.min(pageCount, Math.floor((y + 8) / step) + 1));
  } catch {
    return 1;
  }
}

/** Small helper for tests and print preview: A4 block heights based on rough metrics. */
export function estimateLines(text: string, charsPerLine: number): number {
  const paragraphs = text.split('\n');
  return paragraphs.reduce((sum, para) => sum + Math.max(1, Math.ceil(para.length / Math.max(10, charsPerLine))), 0);
}
