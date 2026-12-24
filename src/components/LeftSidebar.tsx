import { useEffect } from 'react';
import { FileText, Hash, ListTree, Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ed, gotoSearchResult, insertTocAction, openFindBar } from '../lib/actions';
import { PAGE_GAP, getPageDimensionsPx } from '../lib/defaults';
import { FindBar } from './FindBar';
import { EmptyState } from './ui';

function scrollToPos(pos: number) {
  const editor = ed();
  if (!editor) return;
  try {
    editor.chain().focus().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).run();
    const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
    if (dom && typeof dom.scrollIntoView === 'function') {
      const reduced = document.documentElement.dataset.reduceMotion === 'true';
      setTimeout(() => dom.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }), 20);
    }
  } catch {
    /* ignore */
  }
}

function jumpToPage(pageNum: number) {
  const editor = ed();
  if (!editor) return;
  const st = useAppStore.getState();
  useAppStore.setState({ currentPage: pageNum });
  try {
    const pm = editor.view.dom as HTMLElement;
    const pmRect = pm.getBoundingClientRect();
    const sc = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
    const { height } = getPageDimensionsPx(st.pageSettings);
    const step = height + PAGE_GAP;
    const children = Array.from(pm.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('pg-spacer'));
    let chosen: HTMLElement | null = null;
    for (const el of children) {
      const top = (el.getBoundingClientRect().top - pmRect.top) / sc;
      const pg = Math.floor((top + 4) / step) + 1;
      if (pg >= pageNum) {
        chosen = el;
        break;
      }
    }
    if (chosen) {
      const pos = editor.view.posAtDOM(chosen, 0);
      editor.chain().focus().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).run();
      if (typeof chosen.scrollIntoView === 'function') {
        setTimeout(() => chosen!.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
      }
    }
  } catch {
    /* ignore */
  }
}

function HighlightedSnippet({ context, text }: { context: string; text: string }) {
  if (!text) return <span className="snippet">{context}</span>;
  const idx = context.toLowerCase().indexOf(text.toLowerCase());
  if (idx < 0) return <span className="snippet">{context}</span>;
  return (
    <span className="snippet">
      {context.slice(0, idx)}
      <mark>{context.slice(idx, idx + text.length)}</mark>
      {context.slice(idx + text.length)}
    </span>
  );
}

export function LeftSidebar({ onClose }: { onClose?: () => void }) {
  const leftTab = useAppStore((s) => s.leftTab);
  const outline = useAppStore((s) => s.outline);
  const search = useAppStore((s) => s.search);
  const pageCount = useAppStore((s) => s.pageCount);
  const currentPage = useAppStore((s) => s.currentPage);
  const setUI = useAppStore((s) => s.setUI);

  useEffect(() => {
    if (leftTab === 'search' && !search.open) openFindBar('find');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftTab]);

  const close = () => {
    if (onClose) onClose();
    else setUI({ showLeft: false });
  };

  const maxLevel = outline.length ? Math.min(9, Math.max(...outline.map((o) => o.level || 1))) : 1;

  return (
    <aside className="sidebar sidebar-left" aria-label="Linkerzijbalk" style={onClose ? { width: '100%', borderRight: 'none', flex: 1 } : undefined}>
      <div className="side-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={leftTab === 'nav'} className={`side-tab${leftTab === 'nav' ? ' is-active' : ''}`} onClick={() => setUI({ leftTab: 'nav' })}>
          <ListTree size={14} /> Navigatie
        </button>
        <button type="button" role="tab" aria-selected={leftTab === 'search'} className={`side-tab${leftTab === 'search' ? ' is-active' : ''}`} onClick={() => setUI({ leftTab: 'search' })}>
          <Search size={14} /> Zoeken
        </button>
        <button type="button" role="tab" aria-selected={leftTab === 'pages'} className={`side-tab${leftTab === 'pages' ? ' is-active' : ''}`} onClick={() => setUI({ leftTab: 'pages' })}>
          <FileText size={14} /> Pagina's
        </button>
        <button type="button" className="icon-btn" style={{ marginLeft: 'auto', width: 26, height: 26 }} onClick={close} aria-label="Zijbalk sluiten" title="Zijbalk sluiten">
          <X size={15} />
        </button>
      </div>

      <div className="side-body">
        {leftTab === 'nav' && (
          <div>
            <div className="side-heading">
              <span>Koppenstructuur</span>
              <span className="badge">{outline.length}</span>
            </div>
            {outline.length === 0 ? (
              <EmptyState
                icon={<ListTree size={20} />}
                title="Nog geen koppen"
                text="Pas een stijl zoals Kop 1 of Kop 2 toe om structuur aan te brengen. Koppen verschijnen hier automatisch."
              />
            ) : (
              outline.map((item, i) => {
                const level = Math.max(1, Math.min(9, item.level || 1));
                return (
                  <button
                    key={`${item.id}-${i}`}
                    type="button"
                    className="outline-item"
                    style={{ paddingLeft: 8 + (level - 1) * Math.min(12, 24 / Math.max(1, maxLevel - 1)) }}
                    onClick={() => scrollToPos(item.pos)}
                    title={item.text}
                  >
                    <Hash size={11} style={{ color: 'var(--accent)', opacity: 0.65, flex: 'none' }} />
                    <span className="outline-text">{item.text}</span>
                    {item.page !== undefined && <span className="page-num">{item.page}</span>}
                  </button>
                );
              })
            )}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn btn-sm" style={{ width: '100%' }} onClick={() => insertTocAction()}>
                Inhoudsopgave invoegen
              </button>
            </div>
          </div>
        )}

        {leftTab === 'search' && (
          <div>
            {search.open ? (
              <FindBar floating={false} />
            ) : (
              <button type="button" className="btn btn-sm" style={{ width: '100%' }} onClick={() => openFindBar('find')}>
                <Search size={14} /> Zoeken openen (Ctrl+F)
              </button>
            )}
            <div className="side-heading" style={{ marginTop: 12 }}>
              <span>Zoekresultaten</span>
              {search.query.trim() && <span className="badge">{search.results.length}</span>}
            </div>
            {!search.query.trim() ? (
              <EmptyState icon={<Search size={20} />} title="Zoek in het document" text="Typ een woord of zin. Alle vindplaatsen verschijnen hier en worden in de tekst gemarkeerd." />
            ) : search.results.length === 0 ? (
              <EmptyState icon={<Search size={20} />} title="Geen resultaten" text={`“${search.query}” komt niet voor in dit document.`} />
            ) : (
              search.results.map((r, i) => (
                <button key={`${r.from}-${i}`} type="button" className={`result-item${i === search.activeIndex ? ' is-active' : ''}`} onClick={() => gotoSearchResult(i)}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--accent)', marginBottom: 2 }}>Resultaat {i + 1}</div>
                  <HighlightedSnippet context={r.context} text={r.text} />
                </button>
              ))
            )}
          </div>
        )}

        {leftTab === 'pages' && (
          <div>
            <div className="side-heading">
              <span>Paginaoverzicht</span>
              <span className="badge">{pageCount}</span>
            </div>
            <div className="page-thumb-list">
              {Array.from({ length: Math.max(1, pageCount) }).map((_, i) => {
                const n = i + 1;
                return (
                  <button key={n} type="button" className={`page-thumb${currentPage === n ? ' is-current' : ''}`} onClick={() => jumpToPage(n)} title={`Ga naar pagina ${n}`}>
                    <div className="page-thumb-preview" aria-hidden="true">
                      {Array.from({ length: 7 }).map((__, k) => (
                        <span key={k} />
                      ))}
                    </div>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 650 }}>Pagina {n}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{n === currentPage ? 'Huidige pagina' : 'Klik om te openen'}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="hint" style={{ marginTop: 12 }}>
              Klik op een pagina om ernaartoe te springen. Het aantal pagina's volgt automatisch uit de paginering.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
