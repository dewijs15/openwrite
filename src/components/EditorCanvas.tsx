import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { buildExtensions } from '../lib/editorSetup';
import { docJsonToHtml, getEditorOutline, insertImageFile, refreshRuntimeLabels, selectedText } from '../lib/editorUtils';
import { paginateEditor } from '../lib/pagination';
import { setPaginationSpacers } from '../lib/editorExtensions';
import { getMarginsPx, getPageDimensionsPx, PAGE_GAP, rawDoc } from '../lib/defaults';
import { runtime, resolveDocFieldsInJson, noteNumber } from '../lib/runtime';
import { computeSearch, syncRuntimeFromStore, syncTocEntries } from '../lib/actions';
import { loadDictionary, findSpellingIssues, applySpellDecorations } from '../lib/spellcheck';
import type { DocJSON, HeadersFooters, SpellIssue } from '../types';
import { FindBar } from './FindBar';
import { uniqId } from '../lib/editorUtils';

function sanitizePastedHtml(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,iframe,frame,object,embed,link,meta,base,form,input,button,textarea,select').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();
        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' || name === 'http-equiv') el.removeAttribute(attr.name);
        else if ((name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action') && /^(javascript|vbscript|data:text\/html)/i.test(val)) el.removeAttribute(attr.name);
        else if (name === 'style' && /expression\s*\(|javascript:|url\s*\(\s*['"]?\s*(javascript|data:text\/html)/i.test(val)) el.removeAttribute(attr.name);
      });
    });
    return doc.body.innerHTML;
  } catch {
    return html.replace(/<[^>]*>/g, '');
  }
}

function pickHeaderFooter(hf: HeadersFooters, kind: 'header' | 'footer', pageNum: number): DocJSON | null {
  if (kind === 'header') {
    if (hf.differentFirstPage && pageNum === 1) return hf.headerFirst;
    if (hf.differentOddEven && pageNum % 2 === 0) return hf.headerEven;
    return hf.headerDefault;
  }
  if (hf.differentFirstPage && pageNum === 1) return hf.footerFirst;
  if (hf.differentOddEven && pageNum % 2 === 0) return hf.footerEven;
  return hf.footerDefault;
}

function resolveHfHtml(doc: DocJSON | null, pageNum: number): string {
  if (!doc) return '';
  try {
    const resolved = resolveDocFieldsInJson(doc, pageNum) as DocJSON;
    return docJsonToHtml(resolved);
  } catch {
    return '';
  }
}

function cursorPage(editor: any, maxPages: number, step: number): number {
  try {
    const pm = editor.view.dom as HTMLElement;
    const pmRect = pm.getBoundingClientRect();
    const scale = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
    const coords = editor.view.coordsAtPos(editor.state.selection.from);
    const y = (coords.top - pmRect.top) / scale;
    const p = Math.floor((y + 6) / step) + 1;
    return Math.max(1, Math.min(Math.max(1, maxPages), p));
  } catch {
    return 1;
  }
}

export function EditorCanvas({ mobile = false }: { mobile?: boolean }) {
  const epoch = useAppStore((s) => s.epoch);
  const pageSettings = useAppStore((s) => s.pageSettings);
  const headersFooters = useAppStore((s) => s.headersFooters);
  const viewMode = useAppStore((s) => s.viewMode);
  const viewLayout = useAppStore((s) => s.viewLayout);
  const zoom = useAppStore((s) => s.zoom);
  const zoomTouched = useAppStore((s) => s.zoomTouched);
  const showRuler = useAppStore((s) => s.showRuler);
  const showGrid = useAppStore((s) => s.showGrid);
  const notes = useAppStore((s) => s.notes);
  const sources = useAppStore((s) => s.sources);
  const recipients = useAppStore((s) => s.recipients);
  const mergePreview = useAppStore((s) => s.mergePreview);
  const mergeIndex = useAppStore((s) => s.mergeIndex);
  const comments = useAppStore((s) => s.comments);
  const metadata = useAppStore((s) => s.metadata);
  const docName = useAppStore((s) => s.name);
  const language = useAppStore((s) => s.settings.language);
  const protection = useAppStore((s) => s.protection);
  const currentPage = useAppStore((s) => s.currentPage);
  const userName = useAppStore((s) => s.appSettings.userName);
  const spellWords = useAppStore((s) => s.spell.customWords);
  const spellIgnored = useAppStore((s) => s.spell.ignored);
  const searchOpen = useAppStore((s) => s.search.open);
  const searchQuery = useAppStore((s) => s.search.query);
  const searchMatchCase = useAppStore((s) => s.search.matchCase);

  const scrollRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const scheduleRef = useRef<number | null>(null);
  const pagesRef = useRef(1);
  const currentPageRef = useRef(1);
  const [layoutTick, setLayoutTick] = useState(0);
  const [pages, setPages] = useState(1);
  const [notePages, setNotePages] = useState<Record<string, number>>({});
  const spellTimer = useRef<number | null>(null);
  const spellRun = useRef(0);

  const simple = viewMode === 'web' || viewMode === 'draft';
  const readable = viewMode === 'read';
  currentPageRef.current = currentPage;

  const scheduleLayout = useCallback((delay = 45) => {
    if (scheduleRef.current) window.clearTimeout(scheduleRef.current);
    scheduleRef.current = window.setTimeout(() => {
      scheduleRef.current = null;
      setLayoutTick((t) => t + 1);
    }, delay);
  }, []);

  const editor = useEditor(
    {
      extensions: buildExtensions('Begin met typen…'),
      content: useAppStore.getState().doc,
      editable: true,
      editorProps: {
        attributes: {
          class: 'prose-editor',
          spellcheck: 'false',
          autocapitalize: 'sentences',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': 'Documenttekst',
        },
        transformPastedHTML: (html) => sanitizePastedHtml(html),
        handleDrop: (view, event) => {
          const files = Array.from(event.dataTransfer?.files || []);
          const images = files.filter((f) => f.type.startsWith('image/'));
          if (!images.length) return false;
          event.preventDefault();
          const ed = runtime.currentEditor;
          if (!ed) return true;
          (async () => {
            for (const file of images) {
              if (file.size > 25 * 1024 * 1024) continue;
              await insertImageFile(ed, file);
            }
            const st = useAppStore.getState();
            st.updateFromEditor(ed.getJSON() as any, { outline: getEditorOutline(ed) });
            st.pushToast('success', `${images.length} afbeelding${images.length === 1 ? '' : 'en'} via slepen en neerzetten ingevoegd.`);
          })();
          void view;
          return true;
        },
        handlePaste: (_view, event) => {
          const items = Array.from(event.clipboardData?.items || []);
          const files = items.filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean) as File[];
          if (!files.length) return false;
          event.preventDefault();
          const ed = runtime.currentEditor;
          if (!ed) return true;
          (async () => {
            for (const file of files) {
              if (file.size > 25 * 1024 * 1024) continue;
              await insertImageFile(ed, file);
            }
            const st = useAppStore.getState();
            st.updateFromEditor(ed.getJSON() as any, { outline: getEditorOutline(ed) });
            st.pushToast('success', 'Afbeelding uit het klembord ingevoegd.');
          })();
          return true;
        },
      },
      onUpdate: ({ editor: ed }) => {
        const st = useAppStore.getState();
        st.updateFromEditor(ed.getJSON() as any, { outline: getEditorOutline(ed) });
        scheduleLayout(50);
        if (st.search.open && st.search.query.trim()) {
          window.setTimeout(() => computeSearch({ keepIndex: true }), 80);
        }
      },
      onSelectionUpdate: ({ editor: ed }) => {
        const st = useAppStore.getState();
        const sel = selectedText(ed);
        let page = currentPageRef.current;
        try {
          const { height } = getPageDimensionsPx(st.pageSettings);
          page = cursorPage(ed, pagesRef.current, height + PAGE_GAP);
        } catch {
          /* ignore */
        }
        const patch: Record<string, any> = { selectionText: sel, currentPage: page };
        try {
          const styleId = ed.getAttributes('paragraph').wrdStyle || (ed.isActive('heading') ? `heading${ed.getAttributes('heading').level || 1}` : null);
          if (styleId && st.styles.some((x) => x.id === styleId) && styleId !== st.selectedStyleId) patch.selectedStyleId = styleId;
        } catch {
          /* ignore */
        }
        useAppStore.setState(patch);
      },
    },
    [epoch],
  );

  /* Keep latest editor in the runtime bridge. */
  useEffect(() => {
    if (!editor) return;
    runtime.currentEditor = editor;
    syncRuntimeFromStore();
    refreshRuntimeLabels(editor, { notes: true, fields: true, merge: true });
    scheduleLayout(0);
    return () => {
      if (runtime.currentEditor === editor) runtime.currentEditor = null;
      if (scheduleRef.current) window.clearTimeout(scheduleRef.current);
    };
  }, [editor, scheduleLayout]);

  /* Editable state follows read mode and document protection. */
  const locked = protection.enabled && protection.readOnly;
  const editable = !locked && !readable;
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    try {
      editor.setEditable(editable, false);
    } catch {
      /* ignore */
    }
  }, [editor, editable, epoch]);

  /* Refresh runtime labels when package data changes. */
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    runtime.currentEditor = editor;
    syncRuntimeFromStore();
    refreshRuntimeLabels(editor, { notes: true, fields: true, merge: true });
    scheduleLayout(70);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, epoch, notes, sources, recipients, mergePreview, mergeIndex, comments, metadata, docName, userName]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    scheduleLayout(60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, pageSettings, viewMode]);

  /* Main pagination + view layout pass. */
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const st = useAppStore.getState();
    const pm = editor.view.dom as HTMLElement;
    const { width: pageW, height: pageH } = getPageDimensionsPx(st.pageSettings);
    const m = getMarginsPx(st.pageSettings);
    const step = pageH + PAGE_GAP;

    if (simple) {
      setPaginationSpacers(editor, []);
      pm.style.padding = viewMode === 'web' ? '56px 64px 72px' : '36px 42px 60px';
      pm.style.width = '100%';
      pm.style.minHeight = viewMode === 'web' ? '600px' : '540px';
      pm.removeAttribute('data-columns');
      if (st.pageSettings.columns > 1) pm.setAttribute('data-columns', String(st.pageSettings.columns));
      const contentH = Math.max(200, pageH - m.top - m.bottom);
      const approx = Math.max(1, Math.ceil((pm.scrollHeight - 120) / contentH));
      pagesRef.current = approx;
      runtime.totalPages = approx;
      setPages(approx);
      setNotePages({});
      const outline = getEditorOutline(editor).map((o) => ({ ...o }));
      const page = 1;
      useAppStore.setState({ currentPage: page });
      st.setPageInfo(approx, page, outline);
      return;
    }

    const result = paginateEditor(editor, st.pageSettings);
    if (!result) return;
    const stageH = result.pages * pageH + Math.max(0, result.pages - 1) * PAGE_GAP;
    pm.style.padding = `${m.top}px ${m.right}px ${m.bottom}px ${m.left}px`;
    pm.style.width = `${pageW}px`;
    pm.style.minHeight = `${stageH}px`;
    pm.removeAttribute('data-columns');

    pagesRef.current = result.pages;
    setPages(result.pages);
    setNotePages(result.notePages);

    // TOC entries follow measured heading pages. Updating TOC nodes may shift positions, so re-run once.
    const tocChanged = syncTocEntries(editor);
    const outline = getEditorOutline(editor).map((o) => ({
      ...o,
      page: runtime.headingPages[String(o.pos)] !== undefined ? runtime.headingPages[String(o.pos)] + 1 : undefined,
    }));
    const page = cursorPage(editor, result.pages, step);
    useAppStore.setState({ currentPage: page });
    useAppStore.getState().setPageInfo(result.pages, page, outline);

    if (tocChanged) scheduleLayout(30);

    // Auto-fit zoom when the user hasn't chosen a zoom level.
    const s = useAppStore.getState();
    if (!s.zoomTouched && scrollRef.current) {
      const avail = scrollRef.current.clientWidth - (mobile ? 18 : 86);
      const fit = Math.max(40, Math.min(100, Math.floor((avail / pageW) * 100)));
      if (Math.abs(fit - s.zoom) >= 1) s.setZoom(fit, false);
    }
  }, [editor, layoutTick, pageSettings, viewMode, epoch, scheduleLayout, simple, mobile, viewMode === 'web' ? 'web' : 'draft']);

  /* Re-fit on container resize while zoom is automatic. */
  useEffect(() => {
    if (simple || !scrollRef.current) return;
    const el = scrollRef.current;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const s = useAppStore.getState();
        if (s.zoomTouched) return;
        const { width: pageW } = getPageDimensionsPx(s.pageSettings);
        const avail = el.clientWidth - (mobile ? 18 : 86);
        const fit = Math.max(40, Math.min(100, Math.floor((avail / pageW) * 100)));
        if (Math.abs(fit - s.zoom) >= 1) s.setZoom(fit, false);
      });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [simple, mobile, editor]);

  /* Auto spell check (debounced), with real Hunspell dictionaries. */
  useEffect(() => {
    if (!editor || editor.isDestroyed || simple) return;
    if (spellTimer.current) window.clearTimeout(spellTimer.current);
    const runId = ++spellRun.current;
    const st = useAppStore.getState();
    st.setSpell({ status: st.spell.status === 'ready' ? 'ready' : 'loading' });
    spellTimer.current = window.setTimeout(async () => {
      try {
        const { spell } = await loadDictionary(language);
        if (runId !== spellRun.current || editor.isDestroyed) return;
        const cur = useAppStore.getState();
        const issues: SpellIssue[] = findSpellingIssues(editor, spell, { customWords: cur.spell.customWords, ignored: cur.spell.ignored });
        applySpellDecorations(editor, issues);
        useAppStore.getState().setSpell({ status: 'ready', issues, language });
      } catch (err) {
        if (runId !== spellRun.current) return;
        useAppStore.getState().setSpell({ status: 'error', issues: [] });
      }
    }, 750);
    return () => {
      if (spellTimer.current) window.clearTimeout(spellTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, layoutTick, language, spellWords, spellIgnored, epoch, simple]);

  /* Re-apply search highlights when the document changes. */
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (searchOpen && searchQuery.trim()) computeSearch({ keepIndex: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, layoutTick]);

  // Clear leftover spell decorations when switching to simple view.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (simple) applySpellDecorations(editor, []);
  }, [editor, simple]);

  const scale = zoom / 100;
  const { width: pageW, height: pageH } = getPageDimensionsPx(pageSettings);
  const m = getMarginsPx(pageSettings);
  const step = pageH + PAGE_GAP;
  const stageH = pages * pageH + Math.max(0, pages - 1) * PAGE_GAP;
  const stageW = pageW;
  const single = viewLayout === 'single' && !simple;

  /* Pre-render header/footer HTML for every page. */
  const hfHtml = useMemo(() => {
    const out: { header: string; footer: string }[] = [];
    for (let i = 0; i < pages; i++) {
      const num = i + 1;
      out.push({
        header: resolveHfHtml(pickHeaderFooter(headersFooters, 'header', num), num),
        footer: resolveHfHtml(pickHeaderFooter(headersFooters, 'footer', num), num),
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, headersFooters, metadata, docName, mergePreview, mergeIndex, recipients, userName]);

  const focusPage = (target: number) => {
    if (!editor) return;
    const p = Math.max(1, Math.min(pages, target));
    try {
      const pm = editor.view.dom as HTMLElement;
      const pmRect = pm.getBoundingClientRect();
      const sc = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
      const children = Array.from(pm.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('pg-spacer'));
      let chosen: HTMLElement | null = null;
      for (const el of children) {
        const top = (el.getBoundingClientRect().top - pmRect.top) / sc;
        const pg = Math.floor((top + 4) / step) + 1;
        if (pg === p && !el.classList.contains('page-break-node')) {
          chosen = el;
          break;
        }
        if (pg >= p) {
          chosen = el;
          break;
        }
      }
      if (chosen) {
        const pos = editor.view.posAtDOM(chosen, 0);
        editor.chain().focus().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).run();
      }
    } catch {
      /* ignore */
    }
    useAppStore.setState({ currentPage: p });
  };

  const canvasPaneClass = mobile ? 'mobile-canvas' : `canvas-pane${showGrid ? ' show-grid' : ''}${viewMode === 'web' ? ' view-web' : viewMode === 'draft' ? ' view-draft' : ''}`;

  const inner = (
    <div
      className={`${mobile ? 'mobile-canvas-inner' : 'canvas-inner'}${simple ? ' view-simple' : ''}${viewMode === 'focus' ? ' focus-view' : ''}`}
      style={simple ? { justifyContent: 'center' } : undefined}
    >
      <div
        ref={wrapperRef}
        className={simple ? (viewMode === 'web' ? 'web-paper' : 'draft-paper') : 'paper-column'}
        style={simple ? { zoom: scale !== 1 ? scale : undefined } : undefined}
      >
        {!simple && !mobile && showRuler && (
          <div className="ruler-h-wrap" aria-hidden="true">
            <div className="ruler-h-margin" style={{ left: 0, width: m.left * scale }} />
            <div className="ruler-h-margin" style={{ right: 0, width: m.right * scale }} />
            <div className="ruler-h" />
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className="ruler-h-label" style={{ left: (m.left + i * ((pageW - m.left - m.right) / 8)) * scale }}>
                {i * 2}
              </span>
            ))}
          </div>
        )}
        <div
          className={simple ? '' : single ? 'stage-frame' : 'stage-frame'}
          style={
            simple
              ? { position: 'relative', width: 'auto', height: 'auto' }
              : single
                ? { width: stageW * scale, height: pageH * scale + 2, overflow: 'hidden', borderRadius: 3, position: 'relative', flex: 'none' }
                : { width: stageW * scale, height: stageH * scale, position: 'relative', flex: 'none' }
          }
          data-testid="page-stage-frame"
        >
          {!simple && !mobile && showRuler && (
            <div className="ruler-v" aria-hidden="true" style={{ top: 30, height: Math.min(stageH * scale, 4000) }} />
          )}
          {!simple && (
            <div className="page-sheets" aria-hidden="true">
              {Array.from({ length: pages }).map((_, i) => {
                const num = i + 1;
                const top = i * step;
                const footnotes = notes.filter((n) => n.type === 'footnote' && notePages[n.id] === i);
                const endnotes = i === pages - 1 ? notes.filter((n) => n.type === 'endnote') : [];
                const pageNotes = [...footnotes, ...endnotes];
                const wm = pageSettings.watermark;
                const border = pageSettings.pageBorder;
                const lineCount = pageSettings.lineNumbers ? Math.max(1, Math.floor((pageH - m.top - m.bottom) / 34)) : 0;
                return (
                  <div
                    key={i}
                    className="page-sheet"
                    data-page={num}
                    style={{
                      left: 0,
                      top,
                      width: pageW,
                      height: pageH,
                      background: pageSettings.pageBackground || '#ffffff',
                    }}
                  >
                    <div style={{ position: 'absolute', top: 6, right: 9, fontSize: 10, color: '#9aa7ba', fontFamily: 'Calibri, sans-serif' }}>{num}</div>
                    {wm.enabled && wm.text.trim() && (
                      <div
                        className="sheet-watermark"
                        style={{
                          color: wm.color,
                          opacity: wm.opacity,
                          transform: `translate(-50%, -50%) rotate(${wm.diagonal ? -32 : 0}deg)`,
                          left: '50%',
                          top: '50%',
                          right: 'auto',
                          bottom: 'auto',
                          fontSize: Math.min(92, pageW * 0.13, Math.max(36, (pageW - m.left - m.right) / Math.max(4, wm.text.length) * 1.75)),
                        }}
                      >
                        {wm.text}
                      </div>
                    )}
                    {border.enabled && (
                      <div
                        className="sheet-border"
                        style={{
                          border: `${Math.max(1, border.width)}px ${border.style} ${border.color}`,
                          inset: 12,
                        }}
                      />
                    )}
                    {lineCount > 0 && (
                      <div
                        className="sheet-line-numbers"
                        style={{
                          left: Math.max(4, m.left - 30),
                          top: m.top,
                          lineHeight: '34px',
                          height: lineCount * 34,
                          overflow: 'hidden',
                          whiteSpace: 'pre',
                          background: 'transparent',
                          color: '#9aa7ba',
                        }}
                      >
                        {Array.from({ length: lineCount })
                          .map((_, n) => String(n + 1 + (i === 0 ? 0 : 0)))
                          .join('\n')}
                      </div>
                    )}
                    {hfHtml[i]?.header && (
                      <div
                        className="sheet-header"
                        style={{ top: Math.max(8, m.header), left: m.left, right: m.right }}
                        dangerouslySetInnerHTML={{ __html: hfHtml[i].header }}
                      />
                    )}
                    {hfHtml[i]?.footer && (
                      <div
                        className="sheet-footer"
                        style={{ bottom: Math.max(8, m.footer), left: m.left, right: m.right }}
                        dangerouslySetInnerHTML={{ __html: hfHtml[i].footer }}
                      />
                    )}
                    {pageNotes.length > 0 && (
                      <div
                        className="sheet-notes"
                        style={{
                          position: 'absolute',
                          left: m.left,
                          right: m.right,
                          bottom: Math.max(46, m.footer + 20),
                          zIndex: 3,
                          background: pageSettings.pageBackground || '#fff',
                          borderTop: '1px solid #94a3b8',
                          paddingTop: 3,
                          fontFamily: 'Calibri, Segoe UI, sans-serif',
                          fontSize: 8.6,
                          lineHeight: 1.3,
                          color: '#334155',
                          maxHeight: Math.max(24, m.bottom - m.footer - 8),
                          overflow: 'hidden',
                        }}
                      >
                        {pageNotes.map((n) => (
                          <div key={n.id} style={{ display: 'flex', gap: 4, marginBottom: 1 }}>
                            <span style={{ fontWeight: 700, color: '#1e3a8a', minWidth: 10, textAlign: 'right' }}>{noteNumber(n.id, n.type)}</span>
                            <span>{n.type === 'endnote' ? `Eindnoot: ${n.text}` : n.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div
            className="page-stage"
            style={
              simple
                ? { position: 'static', transform: 'none', width: '100%' }
                : {
                    transform: `scale(${scale})`,
                    width: stageW,
                    height: single ? pageH : stageH,
                    top: single ? -(Math.max(1, Math.min(pages, currentPage)) - 1) * step * scale : 0,
                  }
            }
          >
            <div className="prose-wrap" style={{ position: 'relative', zIndex: 2 }}>
              <EditorContent editor={editor} />
            </div>
          </div>
        </div>
      </div>

      {single && pages > 1 && (
        <div
          style={{
            position: 'fixed',
            bottom: mobile ? 92 : 46,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 99,
            padding: '3px 5px',
            boxShadow: 'var(--shadow-lg)',
            zIndex: 28,
          }}
        >
          <button type="button" className="icon-btn" onClick={() => focusPage(currentPage - 1)} disabled={currentPage <= 1} aria-label="Vorige pagina" title="Vorige pagina">
            <ChevronLeft size={17} />
          </button>
          <span style={{ fontSize: 11.5, fontWeight: 600, padding: '0 6px', color: 'var(--text-muted)' }}>
            Pagina {currentPage} van {pages}
          </span>
          <button type="button" className="icon-btn" onClick={() => focusPage(currentPage + 1)} disabled={currentPage >= pages} aria-label="Volgende pagina" title="Volgende pagina">
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        position: 'relative',
        display: 'flex',
        overflow: 'hidden',
      }}
    >
      <div ref={scrollRef} className={canvasPaneClass} style={mobile ? { flex: 1 } : { position: 'relative' }}>
        {inner}
      </div>
      <FindBar />
      {readable && (
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 99,
            padding: '5px 12px',
            fontSize: 11.5,
            color: 'var(--text-muted)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            whiteSpace: 'nowrap',
          }}
        >
          <span className="badge badge-accent">Leesmodus</span>
          <span>Alleen-lezen weergave</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => useAppStore.getState().setViewMode(useAppStore.getState().lastPrintView)}>
            Bewerken
          </button>
        </div>
      )}
    </div>
  );
}
