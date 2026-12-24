import type { DocNode, NoteItem, Recipient, SourceItem } from '../types';

/**
 * Small module-level runtime bridges. Tiptap node views cannot subscribe to Zustand
 * directly, so the editor shell keeps these values in sync and refreshes the DOM labels.
 */
export const runtime = {
  notes: [] as NoteItem[],
  sources: [] as SourceItem[],
  recipients: [] as Recipient[],
  mergePreview: false,
  mergeIndex: 0,
  fields: {
    fileName: 'Document',
    author: '',
    date: new Date().toLocaleDateString('nl-NL'),
    pageCount: 1,
    words: 0,
    title: '',
  },
  headingPages: {} as Record<string, number>,
  commentResolved: {} as Record<string, boolean>,
  totalPages: 1,
  currentEditor: null as any,
};

export function noteNumber(id: string, type?: 'footnote' | 'endnote'): number {
  const list = runtime.notes.filter((n) => (type ? n.type === type : true));
  const idx = list.findIndex((n) => n.id === id);
  return idx >= 0 ? idx + 1 : 1;
}

export function noteById(id: string): NoteItem | undefined {
  return runtime.notes.find((n) => n.id === id);
}

export function formatCitation(sourceIds: string[], style = 'apa'): string {
  const items = sourceIds.map((id) => runtime.sources.find((s) => s.id === id)).filter(Boolean) as SourceItem[];
  if (!items.length) return '(bron)';
  const authorLast = (s: SourceItem) => {
    if (!s.author) return 'Anoniem';
    const parts = s.author.split(/[,\s]+/).filter(Boolean);
    if (s.author.includes(',')) return parts[0];
    return parts[parts.length - 1] || s.author;
  };
  if (style === 'ieee') return `[${items.map((s) => runtime.sources.findIndex((x) => x.id === s.id) + 1).join(', ')}]`;
  const names = items.map((s) => `${authorLast(s)}${style === 'mla' ? '' : `, ${s.year || 'z.d.'}`}`).join('; ');
  return `(${names})`;
}

export function formatBibliography(source: SourceItem, index: number, style = 'apa'): string {
  const author = source.author || 'Anoniem';
  if (style === 'ieee') return `[${index + 1}] ${author}, “${source.title},” ${source.publisher ? `${source.publisher}, ` : ''}${source.year || 'z.d.'}${source.url ? `, [Online]. Beschikbaar: ${source.url}` : ''}.`;
  if (style === 'mla') return `${author}. “${source.title}.” ${source.publisher ? `${source.publisher}, ` : ''}${source.year || 'z.d.'}${source.url ? `, ${source.url}` : ''}.`;
  if (style === 'chicago') return `${author}. ${source.title}. ${source.city ? `${source.city}: ` : ''}${source.publisher ? `${source.publisher}, ` : ''}${source.year || 'z.d.'}.`;
  return `${author} (${source.year || 'z.d.'}). ${source.title}. ${source.publisher ? `${source.publisher}. ` : ''}${source.url ? source.url : ''}`.trim();
}

export function mergeValue(field: string): string {
  const recipient = runtime.recipients[runtime.mergeIndex] ?? runtime.recipients[0];
  if (!recipient) return `«${field}»`;
  const key = field.toLowerCase();
  const exact = recipient[field] ?? recipient[key];
  if (exact !== undefined) return exact;
  const found = Object.entries(recipient).find(([k]) => k.toLowerCase() === key);
  return found ? found[1] : `«${field}»`;
}

export function docFieldValue(name: string): string {
  switch (name) {
    case 'pageNumber':
      return '1';
    case 'totalPages':
      return String(runtime.fields.pageCount);
    case 'fileName':
      return runtime.fields.fileName;
    case 'author':
      return runtime.fields.author || 'Auteur';
    case 'date':
      return runtime.fields.date;
    case 'words':
      return String(runtime.fields.words);
    case 'title':
      return runtime.fields.title;
    default:
      return '';
  }
}

export function resolveDocFieldsInJson(doc: { content?: DocNode[] } | null, pageNumber = 1): { content?: DocNode[] } | null {
  if (!doc) return doc;
  const walk = (node: DocNode): DocNode => {
    if (node.type === 'docField') {
      const name = node.attrs?.name || '';
      if (name === 'pageNumber') return { type: 'text', text: String(pageNumber) };
      if (name === 'totalPages') return { type: 'text', text: String(runtime.fields.pageCount) };
      return { type: 'text', text: docFieldValue(name) };
    }
    if (node.type === 'mergeField') return { type: 'text', text: mergeValue(node.attrs?.field || '') };
    return { ...node, content: node.content?.map(walk) };
  };
  return { ...doc, content: doc.content?.map(walk) };
}
