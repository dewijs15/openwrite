import type { Editor } from '@tiptap/react';
import { getEditorOutline, refreshRuntimeLabels, applyParagraphStyle, updateStyleInDocument, findMatches, applySearchDecorations, scrollToSelection, replaceMatch, replaceAllMatches, deleteNoteRefs, removeMarkById, resolveTrackedChanges, insertCoverPage, insertImageFile, uniqId, selectedText } from './editorUtils';
import { runtime } from './runtime';
import { getPackage, packageFromState, useAppStore } from '../store/useAppStore';
import { getMarginsPx, getPageDimensionsPx, PAGE_GAP } from './defaults';
import type { CommentItem, DocNode, MarkJSON, NoteItem, OutlineItem, PageSettings, SourceItem, StyleDef } from '../types';

export function ed(): Editor | null {
  const e = runtime.currentEditor as Editor | null;
  return e && !e.isDestroyed ? e : null;
}

function toast(kind: 'info' | 'success' | 'error' | 'warning', message: string) {
  useAppStore.getState().pushToast(kind, message);
}

export function syncRuntimeFromStore() {
  const s = useAppStore.getState();
  runtime.notes = s.notes;
  runtime.sources = s.sources;
  runtime.recipients = s.recipients;
  runtime.mergePreview = s.mergePreview;
  runtime.mergeIndex = s.mergeIndex;
  runtime.fields = {
    fileName: s.name,
    author: s.metadata.author,
    date: new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }),
    pageCount: s.pageCount,
    words: s.stats.words,
    title: s.metadata.title,
  };
  runtime.commentResolved = Object.fromEntries(s.comments.map((c) => [c.id, c.resolved]));
}

export function refreshLabels(opts: { notes?: boolean; fields?: boolean; merge?: boolean } = { notes: true, fields: true, merge: true }) {
  syncRuntimeFromStore();
  refreshRuntimeLabels(ed(), opts);
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export function computeSearch(opts: { query?: string; matchCase?: boolean; keepIndex?: boolean } = {}) {
  const state = useAppStore.getState();
  const query = opts.query !== undefined ? opts.query : state.search.query;
  const matchCase = opts.matchCase !== undefined ? opts.matchCase : state.search.matchCase;
  const editor = ed();
  const matches = findMatches(editor, query, matchCase);
  const results = matches.map((m, i) => ({ from: m.from, to: m.to, text: m.text, context: m.context, index: i }));
  const activeIndex = opts.keepIndex ? Math.min(state.search.activeIndex, Math.max(0, results.length - 1)) : 0;
  useAppStore.getState().setSearch({ query, matchCase, results, activeIndex });
  applySearchDecorations(editor, matches, activeIndex);
  return results;
}

export function openFindBar(mode: 'find' | 'replace') {
  const state = useAppStore.getState();
  state.setSearch({ open: true, mode });
  if (!state.showLeft && state.viewMode !== 'focus' && state.viewMode !== 'read') state.setUI({ showLeft: true });
  computeSearch({ keepIndex: true });
  setTimeout(() => {
    const input = document.querySelector<HTMLInputElement>('[data-find-input]');
    input?.focus();
    input?.select();
  }, 60);
}

export function updateSearchQuery(query: string) {
  useAppStore.getState().setSearch({ query });
  computeSearch({ query, keepIndex: false });
}

export function toggleMatchCase() {
  const state = useAppStore.getState();
  const matchCase = !state.search.matchCase;
  state.setSearch({ matchCase });
  computeSearch({ matchCase, keepIndex: false });
}

export function gotoSearchResult(index: number) {
  const state = useAppStore.getState();
  const results = state.search.results;
  if (!results.length) return;
  const wrapped = ((index % results.length) + results.length) % results.length;
  state.setSearch({ activeIndex: wrapped });
  const editor = ed();
  const matches = findMatches(editor, state.search.query, state.search.matchCase);
  applySearchDecorations(editor, matches, wrapped);
  const r = results[wrapped];
  scrollToSelection(editor, r.from, r.to);
}

export function nextSearchResult(dir: 1 | -1) {
  const s = useAppStore.getState().search;
  if (!s.results.length) return;
  gotoSearchResult(s.activeIndex + dir);
}

export function replaceCurrentMatch() {
  const state = useAppStore.getState();
  const editor = ed();
  if (!editor) return;
  const { results, activeIndex, replace, query, matchCase } = state.search;
  if (!results.length) {
    toast('info', 'Geen zoekresultaten om te vervangen.');
    return;
  }
  const matches = findMatches(editor, query, matchCase);
  const m = matches[activeIndex] || matches[0];
  if (m) replaceMatch(editor, m, replace);
  const newResults = computeSearch({ query, matchCase, keepIndex: true });
  const nextIdx = Math.min(activeIndex, Math.max(0, newResults.length - 1));
  useAppStore.getState().setSearch({ activeIndex: nextIdx });
  const latest = findMatches(editor, query, matchCase);
  applySearchDecorations(editor, latest, nextIdx);
  if (latest[nextIdx]) scrollToSelection(editor, latest[nextIdx].from, latest[nextIdx].to);
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function replaceAllAction() {
  const state = useAppStore.getState();
  const editor = ed();
  if (!editor) return;
  const { query, replace, matchCase } = state.search;
  const matches = findMatches(editor, query, matchCase);
  if (!matches.length) {
    toast('info', 'Geen zoekresultaten om te vervangen.');
    return;
  }
  const count = replaceAllMatches(editor, matches, replace);
  computeSearch({ keepIndex: false });
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', `${count} ${count === 1 ? 'resultaat' : 'resultaten'} vervangen.`);
}

/* ------------------------------------------------------------------ */
/* Outline, TOC, index                                                 */
/* ------------------------------------------------------------------ */

export function currentPageForPos(pos: number): number {
  const editor = ed();
  if (!editor) return 1;
  const state = useAppStore.getState();
  const { height } = getPageDimensionsPx(state.pageSettings);
  const step = height + PAGE_GAP;
  try {
    const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
    const pm = editor.view.dom as HTMLElement;
    if (!dom) return 1;
    const pmRect = pm.getBoundingClientRect();
    const scale = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
    const y = (dom.getBoundingClientRect().top - pmRect.top) / scale;
    return Math.max(1, Math.min(state.pageCount, Math.floor((y + 8) / step) + 1));
  } catch {
    return 1;
  }
}

export function getHeadingsWithPages(editor: Editor): { level: number; text: string; pos: number; page: number }[] {
  const out: { level: number; text: string; pos: number; page: number }[] = [];
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name === 'heading') {
      const level = Number(node.attrs.level) || 1;
      const text = node.textContent.trim() || `Kop ${level}`;
      const page = (runtime.headingPages[String(offset)] ?? -1) + 1 || currentPageForPos(offset);
      out.push({ level, text, pos: offset, page: page || 1 });
    }
  });
  return out;
}

/** Updates TOC node attributes in place. Safe to call after pagination; skips unchanged nodes. */
export function syncTocEntries(editor: Editor | null): number {
  if (!editor || editor.isDestroyed) return 0;
  const headings = getHeadingsWithPages(editor);
  const entries = headings.map((h) => ({ level: h.level, text: h.text, page: h.page, pos: h.pos }));
  if (!entries.length) return 0;
  const { tr } = editor.state;
  let changed = false;
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name !== 'toc') return;
    const current = JSON.stringify(node.attrs.entries || []);
    if (current === JSON.stringify(entries)) return;
    tr.setNodeMarkup(offset, undefined, { ...node.attrs, entries });
    changed = true;
  });
  if (changed) {
    tr.setMeta('addToHistory', false);
    editor.view.dispatch(tr);
  }
  return changed ? 1 : 0;
}

export function insertTocAction() {
  const editor = ed();
  if (!editor) return;
  syncTocEntries(editor);
  const headings = getHeadingsWithPages(editor);
  if (!headings.length) {
    toast('warning', 'Voeg eerst koppen (Kop 1, Kop 2, …) toe voordat je een inhoudsopgave maakt.');
    return;
  }
  editor.chain().focus().insertContent([{ type: 'toc', attrs: { title: 'Inhoudsopgave', entries: headings.map((h) => ({ level: h.level, text: h.text, page: h.page, pos: h.pos })) } }, { type: 'paragraph' }]).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', 'Inhoudsopgave ingevoegd.');
}

export function updateTocAction(silent = false) {
  const editor = ed();
  if (!editor) return;
  let found = false;
  editor.state.doc.forEach((n) => {
    if (n.type.name === 'toc') found = true;
  });
  if (!found) {
    if (!silent) toast('info', 'Er staat nog geen inhoudsopgave in het document.');
    return;
  }
  const changed = syncTocEntries(editor);
  if (!silent) {
    useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
    toast(changed ? 'success' : 'info', changed ? 'Inhoudsopgave bijgewerkt.' : 'Inhoudsopgave is al actueel.');
  }
}

export function markIndexTerm(term: string) {
  const editor = ed();
  if (!editor) return;
  if (editor.state.selection.empty) {
    toast('warning', 'Selecteer eerst een woord of begrip in de tekst.');
    return;
  }
  const clean = term.trim();
  if (!clean) return;
  editor.chain().focus().setMark('indexTerm', { term: clean }).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', `“${clean}” gemarkeerd voor de index.`);
}

export function buildIndexEntries(editor: Editor): { term: string; pages: number[] }[] {
  const map = new Map<string, Set<number>>();
  const collect = (node: DocNode, basePos: number) => {};
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const mark of node.marks) {
      if (mark.type.name === 'indexTerm' && mark.attrs.term) {
        const page = currentPageForPos(pos);
        const term = String(mark.attrs.term);
        if (!map.has(term)) map.set(term, new Set());
        map.get(term)!.add(page);
      }
    }
  });
  void collect;
  return Array.from(map.entries())
    .map(([term, pages]) => ({ term, pages: Array.from(pages).sort((a, b) => a - b) }))
    .sort((a, b) => a.term.localeCompare(b.term, 'nl'));
}

export function updateIndexBlock(createIfMissing: boolean) {
  const editor = ed();
  if (!editor) return;
  const entries = buildIndexEntries(editor);
  if (!entries.length && createIfMissing) {
    toast('warning', 'Markeer eerst trefwoorden in de tekst via Verwijzingen → Indexitem markeren.');
    return;
  }
  let found = false;
  const { tr } = editor.state;
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name === 'indexBlock') {
      found = true;
      tr.setNodeMarkup(offset, undefined, { ...node.attrs, entries });
    }
  });
  if (found) {
    tr.setMeta('addToHistory', false);
    editor.view.dispatch(tr);
    toast('success', 'Index bijgewerkt.');
  } else if (createIfMissing) {
    editor.chain().focus().insertContent({ type: 'indexBlock', attrs: { title: 'Index', entries } }).run();
    toast('success', 'Index ingevoegd.');
  }
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertListOfCaptions(kind: 'figures' | 'tables') {
  const editor = ed();
  if (!editor) return;
  const prefix = kind === 'figures' ? /^(afbeelding|figuur|figure)\s/i : /^(tabel|table)\s/i;
  const items: string[] = [];
  editor.state.doc.forEach((node) => {
    if (node.type.name === 'paragraph') {
      const t = node.textContent.trim();
      if (prefix.test(t)) items.push(t);
    }
  });
  if (!items.length) {
    toast('info', `Geen ${kind === 'figures' ? 'afbeeldingsbijschriften' : 'tabelbijschriften'} gevonden. Voeg eerst een bijschrift toe.`);
    return;
  }
  const title = kind === 'figures' ? 'Lijst van afbeeldingen' : 'Lijst van tabellen';
  const content = [
    { type: 'paragraph', attrs: { wrdStyle: 'heading2', spaceBefore: 12, spaceAfter: 6 }, content: [{ type: 'text', text: title, marks: [{ type: 'bold' }, { type: 'fontSize', attrs: { size: 15.5 } }, { type: 'textStyle', attrs: { color: '#1f3f99' } }] }] },
    ...items.map((item) => ({ type: 'paragraph', attrs: { spaceAfter: 3 }, content: [{ type: 'text', text: item }] })),
    { type: 'paragraph' },
  ];
  editor.chain().focus().insertContent(content).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', `${title} ingevoegd.`);
}

/* ------------------------------------------------------------------ */
/* Notes                                                               */
/* ------------------------------------------------------------------ */

export function addNote(type: 'footnote' | 'endnote', text: string) {
  const editor = ed();
  if (!editor) return;
  const clean = text.trim();
  if (!clean) {
    toast('warning', 'Vul eerst de tekst van de noot in.');
    return;
  }
  const id = uniqId(type === 'footnote' ? 'fn' : 'en');
  const note: NoteItem = { id, type, text: clean };
  useAppStore.getState().updatePackage({ notes: [...useAppStore.getState().notes, note] });
  editor.chain().focus().insertContent({ type: 'noteRef', attrs: { id, noteType: type } }).run();
  refreshLabels({ notes: true });
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', type === 'footnote' ? 'Voetnoot ingevoegd.' : 'Eindnoot ingevoegd.');
}

export function updateNoteText(id: string, text: string) {
  const notes = useAppStore.getState().notes.map((n) => (n.id === id ? { ...n, text } : n));
  useAppStore.getState().updatePackage({ notes });
}

export function deleteNote(id: string) {
  const editor = ed();
  if (editor) deleteNoteRefs(editor, id);
  useAppStore.getState().updatePackage({ notes: useAppStore.getState().notes.filter((n) => n.id !== id) });
  refreshLabels({ notes: true });
  if (editor) useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

export function applyStyleById(id: string) {
  const editor = ed();
  const state = useAppStore.getState();
  const style = state.styles.find((s) => s.id === id);
  if (!editor || !style) return;
  applyParagraphStyle(editor, style);
  state.setUI({ selectedStyleId: id });
  state.updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function saveStyleDefinition(style: StyleDef, previousId?: string) {
  const state = useAppStore.getState();
  const editor = ed();
  let styles = [...state.styles];
  const existingIdx = styles.findIndex((s) => s.id === (previousId || style.id));
  if (existingIdx >= 0) styles[existingIdx] = style;
  else styles.push(style);
  state.updatePackage({ styles });
  if (editor) {
    if (previousId && previousId !== style.id) {
      // Rename references in document attrs
      const { tr } = editor.state;
      editor.state.doc.descendants((node, pos) => {
        if (node.attrs?.wrdStyle === previousId) tr.setNodeMarkup(pos, undefined, { ...node.attrs, wrdStyle: style.id });
      });
      if (tr.docChanged) editor.view.dispatch(tr);
    }
    updateStyleInDocument(editor, style);
  }
  if (editor) state.updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  state.setUI({ selectedStyleId: style.id });
  toast('success', `Stijl “${style.name}” opgeslagen.`);
}

/* ------------------------------------------------------------------ */
/* Comments                                                            */
/* ------------------------------------------------------------------ */

export function addComment(text: string) {
  const editor = ed();
  if (!editor) return;
  const quote = selectedText(editor);
  if (!quote) {
    toast('warning', 'Selecteer eerst tekst waarop je commentaar wilt plaatsen.');
    return;
  }
  const state = useAppStore.getState();
  const author = state.appSettings.userName || state.metadata.author || state.settings.trackAuthor || 'Gebruiker';
  const comment: CommentItem = { id: uniqId('c'), author, text: text.trim(), createdAt: new Date().toISOString(), resolved: false, quote: quote.slice(0, 200) };
  if (!comment.text) {
    toast('warning', 'Schrijf eerst een opmerking.');
    return;
  }
  state.updatePackage({ comments: [...state.comments, comment] });
  editor.chain().focus().setMark('comment', { id: comment.id }).run();
  syncRuntimeFromStore();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  useAppStore.getState().setUI({ rightTab: 'review', showRight: true });
  toast('success', 'Commentaar toegevoegd.');
}

export function toggleCommentResolved(id: string) {
  const comments = useAppStore.getState().comments.map((c) => (c.id === id ? { ...c, resolved: !c.resolved } : c));
  useAppStore.getState().updatePackage({ comments });
  refreshLabels({});
}

export function deleteComment(id: string) {
  const editor = ed();
  if (editor) removeMarkById(editor, 'comment', id);
  useAppStore.getState().updatePackage({ comments: useAppStore.getState().comments.filter((c) => c.id !== id) });
  refreshLabels({});
  if (editor) useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

/* ------------------------------------------------------------------ */
/* Tracked changes                                                     */
/* ------------------------------------------------------------------ */

export function setTrackChanges(enabled: boolean) {
  useAppStore.getState().updatePackage({ settings: { ...useAppStore.getState().settings, trackChanges: enabled } });
  toast(enabled ? 'info' : 'info', enabled ? 'Wijzigingen bijhouden is ingeschakeld. Nieuwe invoer en verwijderingen worden gemarkeerd.' : 'Wijzigingen bijhouden is uitgeschakeld.');
}

export function acceptOrRejectChanges(action: 'accept' | 'reject', onlyId?: string) {
  const editor = ed();
  if (!editor) return;
  const before = editor.state.doc.content.size;
  resolveTrackedChanges(editor, action, onlyId);
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', onlyId ? 'Wijziging verwerkt.' : action === 'accept' ? 'Alle wijzigingen geaccepteerd.' : 'Alle wijzigingen geweigerd.');
  void before;
}

/* ------------------------------------------------------------------ */
/* Tables, fields, images, covers                                      */
/* ------------------------------------------------------------------ */

export function tableAction(command: string) {
  const editor = ed();
  if (!editor) return;
  const chain = (editor.chain().focus() as any)[command];
  if (typeof chain !== 'function') return;
  const ok = chain().run();
  if (!ok && !['insertTable', 'fixTables'].includes(command)) toast('info', 'Plaats eerst de cursor in een tabel.');
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertTable(rows: number, cols: number, withHeaderRow: boolean) {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertTable({ rows: Math.max(1, Math.min(30, rows)), cols: Math.max(1, Math.min(12, cols)), withHeaderRow }).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertField(name: string) {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent({ type: 'docField', attrs: { name } }).run();
  refreshLabels({ fields: true });
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertPageNumberFooter() {
  const state = useAppStore.getState();
  const hf = state.headersFooters;
  const footer = hf.footerDefault || {
    type: 'doc' as const,
    content: [{ type: 'paragraph', attrs: { textAlign: 'center' }, content: [] }],
  };
  const hasField = JSON.stringify(footer).includes('"pageNumber"');
  if (!hasField) {
    const doc = JSON.parse(JSON.stringify(footer));
    if (!doc.content?.length) doc.content = [{ type: 'paragraph', attrs: { textAlign: 'center' } }];
    const para = doc.content[0];
    para.attrs = { ...(para.attrs || {}), textAlign: 'center' };
    para.content = [...(para.content || []), { type: 'text', text: 'Pagina ' }, { type: 'docField', attrs: { name: 'pageNumber' } }, { type: 'text', text: ' van ' }, { type: 'docField', attrs: { name: 'totalPages' } }];
    state.updatePackage({ headersFooters: { ...hf, footerDefault: doc } });
    toast('success', 'Paginanummering in de voettekst ingevoegd.');
  } else {
    state.openModal('headerFooter', { section: 'footer', variant: 'default' });
  }
}

export function insertCover(title: string, subtitle: string, author: string) {
  const editor = ed();
  if (!editor) return;
  insertCoverPage(editor, title, subtitle, author);
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
  toast('success', 'Voorblad ingevoegd.');
}

export function insertEmptyPage() {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent([{ type: 'pageBreak', attrs: { type: 'page' } }, { type: 'paragraph' }, { type: 'pageBreak', attrs: { type: 'page' } }]).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertPageBreak(type: 'page' | 'section' = 'page') {
  const editor = ed();
  if (!editor) return;
  // In één transactie invoegen: een tweede insertContent in dezelfde chain zou het zojuist
  // ingevoegde pagina-einde kunnen vervangen doordat dat element geselecteerd raakt.
  editor.chain().focus().insertContent([{ type: 'pageBreak', attrs: { type } }, { type: 'paragraph' }]).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export async function insertImageFromDevice(attrs: Record<string, any> = {}) {
  const editor = ed();
  if (!editor) return;
  const { pickFileBrowser } = await import('./fileIO');
  const files = await pickFileBrowser('image/png,image/jpeg,image/gif,image/webp,image/bmp,image/svg+xml', true);
  let count = 0;
  for (const file of files) {
    if (file.size > 25 * 1024 * 1024) {
      toast('error', `${file.name} is groter dan 25 MB en is overgeslagen.`);
      continue;
    }
    if (file.type === 'image/svg+xml') {
      // SVGs are accepted for the editor preview; export support is reported by the compatibility report.
      const dataUrl = await fileToDataURL(file);
      const size = await imageSize(dataUrl);
      editor.chain().focus().setImage({ src: dataUrl, alt: file.name.replace(/\.svg$/i, ''), width: Math.min(420, size.width || 420), height: Math.round(Math.min(420, size.width || 420) * ((size.height || 300) / (size.width || 420))), wrap: 'inline', ...attrs } as any).run();
    } else {
      await insertImageFile(editor, file, attrs);
    }
    count += 1;
  }
  if (count) {
    useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
    toast('success', `${count} afbeelding${count === 1 ? '' : 'en'} ingevoegd.`);
  }
}

function fileToDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('lezen mislukt'));
    r.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 420, height: 300 });
    img.src = src;
  });
}

export function insertHtmlContent(html: string) {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent(html).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertText(text: string) {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent(text).run();
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

export function insertPageFieldFromRibbon(name: string) {
  insertField(name);
}

export function setPageSettings(patch: Partial<PageSettings>) {
  useAppStore.getState().updatePackage({ pageSettings: { ...useAppStore.getState().pageSettings, ...patch } });
}

export function setOutlineFromEditor(editor: Editor | null) {
  if (!editor) return;
  const outline: OutlineItem[] = getEditorOutline(editor).map((o) => ({ ...o, page: (runtime.headingPages[String(o.pos)] ?? 0) + 1 || undefined }));
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline });
}

export { applySearchDecorations, getEditorOutline, packageFromState, getPackage };
