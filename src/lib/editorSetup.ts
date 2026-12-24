import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import FontFamily from '@tiptap/extension-font-family';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import TableRow from '@tiptap/extension-table-row';
import CharacterCount from '@tiptap/extension-character-count';
import type { Extensions } from '@tiptap/core';
import {
  StyledParagraph,
  StyledHeading,
  StyledTable,
  StyledTableCell,
  StyledTableHeader,
  StyledImage,
  PageBreak,
  TextBox,
  Graphic,
  Equation,
  DocField,
  NoteRef,
  Citation,
  CrossRef,
  MergeField,
  IconNode,
  TocNode,
  IndexBlock,
  FontSize,
  TextEffect,
  CommentMark,
  IndexTermMark,
  InsertionMark,
  DeletionMark,
  Pagination,
  Overlays,
} from './editorExtensions';

export function sanitizeUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  return '';
}

export function buildExtensions(placeholder = 'Begin met typen…'): Extensions {
  return [
    StarterKit.configure({
      heading: false,
      paragraph: false,
      history: { depth: 250, newGroupDelay: 450 },
      codeBlock: { HTMLAttributes: { class: 'code-block' } },
    }),
    StyledParagraph,
    StyledHeading.configure({ levels: [1, 2, 3, 4, 5, 6, 7, 8, 9] as any }),
    Underline,
    Subscript,
    Superscript,
    TextStyle,
    Color,
    FontFamily,
    FontSize,
    TextEffect,
    Highlight.configure({ multicolor: true }),
    Link.configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      protocols: ['http', 'https', 'mailto', 'tel'],
      validate: (href: string) => !!sanitizeUrl(href) || href.startsWith('#'),
      HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    }),
    StyledTable.configure({ resizable: true, lastColumnResizable: true, allowTableNodeSelection: true, cellMinWidth: 40 }),
    TableRow,
    StyledTableHeader,
    StyledTableCell,
    StyledImage,
    PageBreak,
    TextBox,
    Graphic,
    Equation,
    DocField,
    NoteRef,
    Citation,
    CrossRef,
    MergeField,
    IconNode,
    TocNode,
    IndexBlock,
    CommentMark,
    IndexTermMark,
    InsertionMark,
    DeletionMark,
    Placeholder.configure({ placeholder, showOnlyWhenEditable: true }),
    CharacterCount,
    Pagination,
    Overlays,
  ];
}

export const TABLE_COMMANDS = {
  insert: 'insertTable',
  addRowAfter: 'addRowAfter',
  addRowBefore: 'addRowBefore',
  deleteRow: 'deleteRow',
  addColumnAfter: 'addColumnAfter',
  addColumnBefore: 'addColumnBefore',
  deleteColumn: 'deleteColumn',
  deleteTable: 'deleteTable',
  mergeCells: 'mergeCells',
  splitCell: 'splitCell',
  toggleHeaderRow: 'toggleHeaderRow',
  toggleHeaderCell: 'toggleHeaderCell',
  fixTables: 'fixTables',
} as const;
