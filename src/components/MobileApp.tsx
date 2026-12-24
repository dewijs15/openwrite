import { useEffect, useState } from 'react';
import {
  BookOpen, Check, Eye, FilePlus2, FileText, Home, Menu as MenuIcon, Plus, Search, Settings, X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { EditorCanvas } from './EditorCanvas';
import { RibbonTabContent } from './RibbonContent';
import { LeftSidebar } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { MobileStatusStrip } from './StatusBar';
import { openFindBar } from '../lib/actions';
import { createNewFileAction } from '../lib/fileActions';
import type { RibbonTab } from '../types';

const SHEET_TITLES: Partial<Record<RibbonTab, string>> = {
  home: 'Start',
  insert: 'Invoegen',
  layout: 'Indeling',
  references: 'Verwijzingen',
  mailings: 'Verzendlijsten',
  review: 'Controleren',
  view: 'Beeld',
  design: 'Ontwerpen',
  draw: 'Tekenen',
  help: 'Help',
};

const NAV: { id: string; label: string; icon: React.ReactNode; tab?: RibbonTab }[] = [
  { id: 'home', label: 'Start', icon: <Home size={20} />, tab: 'home' },
  { id: 'insert', label: 'Invoegen', icon: <Plus size={20} />, tab: 'insert' },
  { id: 'review', label: 'Controleren', icon: <Check size={20} />, tab: 'review' },
  { id: 'view', label: 'Beeld', icon: <Eye size={20} />, tab: 'view' },
];

const MORE_TABS: RibbonTab[] = ['layout', 'references', 'mailings', 'design', 'draw', 'help'];

export function MobileApp() {
  const name = useAppStore((s) => s.name);
  const saveStatus = useAppStore((s) => s.saveStatus);
  const viewMode = useAppStore((s) => s.viewMode);
  const showLeft = useAppStore((s) => s.showLeft);
  const showRight = useAppStore((s) => s.showRight);
  const themed = useAppStore((s) => s.theme);
  const setUI = useAppStore((s) => s.setUI);
  const openFileMenu = useAppStore((s) => s.openFileMenu);
  const openModal = useAppStore((s) => s.openModal);
  const [sheetTab, setSheetTab] = useState<RibbonTab | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  // Op mobiel starten de zijpanelen gesloten: het canvas krijgt alle ruimte.
  useEffect(() => {
    const st = useAppStore.getState();
    if (st.showLeft || st.showRight) st.setUI({ showLeft: false, showRight: false });
  }, []);

  // Sluiten van een lade of blad bij moduswissel of wanneer een modaal opengaat.
  const modal = useAppStore((s) => s.modal);
  useEffect(() => {
    if (modal) {
      setSheetTab(null);
      setMoreOpen(false);
    }
  }, [modal]);

  const statusLabel = saveStatus === 'dirty' ? 'Niet opgeslagen wijzigingen' : saveStatus === 'saving' ? 'Opslaan…' : saveStatus === 'auto' ? 'Automatisch bewaard' : saveStatus === 'error' ? 'Opslaan mislukt' : 'Opgeslagen';

  return (
    <div className="mobile-shell">
      <header className="mobile-topbar">
        <button
          type="button"
          className="brand brand-btn"
          style={{ paddingRight: 0 }}
          title="Startscherm openen"
          aria-label="Startscherm openen"
          onClick={() => { setSheetTab(null); setMoreOpen(false); useAppStore.getState().openStartScreen('home'); }}
        >
          <div className="brand-mark" aria-hidden="true" style={{ width: 28, height: 28, fontSize: 16, borderRadius: 8, fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800 }}>O</div>
        </button>
        <div className="mobile-doc-pill">
          <span className="mobile-doc-name">{name.replace(/\.(wrdpro|docx)$/i, '')}</span>
          <span className="mobile-doc-status">{statusLabel}</span>
        </div>
        <button type="button" className="icon-btn" title="Nieuw bestand" aria-label="Nieuw bestand aanmaken" onClick={() => { setSheetTab(null); setMoreOpen(false); void createNewFileAction(); }}><FilePlus2 size={18} /></button>
        <button type="button" className="icon-btn" title="Zoeken" aria-label="Zoeken in document" onClick={() => openFindBar('find')}><Search size={18} /></button>
        <button type="button" className="icon-btn" title="Thema wisselen" aria-label="Thema wisselen" onClick={() => useAppStore.getState().setTheme(themed === 'dark' ? 'light' : 'dark')}>{themed === 'dark' ? '☀' : '☾'}</button>
        <button type="button" className="icon-btn" title="Instellingen" aria-label="Instellingen" onClick={() => openModal('settings')}><Settings size={18} /></button>
        <button type="button" className="icon-btn" title="Bestand" aria-label="Bestandsmenu openen" onClick={() => openFileMenu()}><FileText size={18} /></button>
      </header>

      <EditorCanvas mobile />

      {showLeft && viewMode !== 'focus' && viewMode !== 'read' && (
        <div className="mobile-sheet" style={{ maxHeight: '72vh', zIndex: 45 }}>
          <div className="mobile-sheet-handle" />
          <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <LeftSidebar onClose={() => setUI({ showLeft: false })} />
          </div>
        </div>
      )}
      {showRight && viewMode !== 'focus' && viewMode !== 'read' && (
        <div className="mobile-sheet" style={{ maxHeight: '72vh', zIndex: 45 }}>
          <div className="mobile-sheet-handle" />
          <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <RightSidebar onClose={() => setUI({ showRight: false })} />
          </div>
        </div>
      )}
      {(showLeft || showRight) && viewMode !== 'focus' && viewMode !== 'read' && (
        <button type="button" aria-label="Zijpaneel sluiten" onClick={() => setUI({ showLeft: false, showRight: false })} style={{ position: 'fixed', inset: 0, zIndex: 44, background: 'rgba(15,23,42,0.32)', border: 'none' }} />
      )}

      {sheetTab && (
        <div className="mobile-sheet" role="dialog" aria-label={`${SHEET_TITLES[sheetTab] || sheetTab}-lint`}>
          <div className="mobile-sheet-handle" />
          <div className="mobile-sheet-head">
            <span className="mobile-sheet-title">{SHEET_TITLES[sheetTab] || sheetTab}</span>
            <button type="button" className="icon-btn" title="Sluiten" aria-label="Lint sluiten" onClick={() => setSheetTab(null)}><X size={17} /></button>
          </div>
          <div className="mobile-sheet-body">
            <RibbonTabContent tab={sheetTab} mobile />
          </div>
        </div>
      )}

      {moreOpen && !sheetTab && (
        <div className="mobile-sheet" role="dialog" aria-label="Meer linttabbladen">
          <div className="mobile-sheet-handle" />
          <div className="mobile-sheet-head">
            <span className="mobile-sheet-title">Meer</span>
            <button type="button" className="icon-btn" title="Sluiten" aria-label="Meer sluiten" onClick={() => setMoreOpen(false)}><X size={17} /></button>
          </div>
          <div className="mobile-sheet-body">
            <div className="mobile-ribbon-group">
              <div className="mobile-ribbon-label">Linttabbladen</div>
              <div className="mobile-ribbon-items">
                {MORE_TABS.map((t) => (
                  <button key={t} type="button" className="rb" onClick={() => { setMoreOpen(false); setSheetTab(t); }}>{SHEET_TITLES[t]}</button>
                ))}
              </div>
            </div>
            <div className="mobile-ribbon-group">
              <div className="mobile-ribbon-label">Weergave</div>
              <div className="mobile-ribbon-items">
                <button type="button" className="rb" onClick={() => { useAppStore.getState().setViewMode(viewMode === 'web' ? 'print' : 'web'); setMoreOpen(false); }}><BookOpen size={15} /> {viewMode === 'web' ? 'Afdrukweergave' : 'Webweergave'}</button>
                <button type="button" className="rb" onClick={() => { useAppStore.getState().setViewMode(viewMode === 'focus' ? 'print' : 'focus'); setMoreOpen(false); }}>{viewMode === 'focus' ? 'Focusmodus sluiten' : 'Focusmodus'}</button>
                <button type="button" className={`rb${showLeft ? ' is-active' : ''}`} onClick={() => { setMoreOpen(false); setUI({ showLeft: true, showRight: false }); }}>Navigatie</button>
                <button type="button" className={`rb${showRight ? ' is-active' : ''}`} onClick={() => { setMoreOpen(false); setUI({ showRight: true, showLeft: false }); }}>Opmaak</button>
              </div>
            </div>
            <div className="mobile-ribbon-group">
              <div className="mobile-ribbon-label">Bestand</div>
              <div className="mobile-ribbon-items">
                <button type="button" className="rb" onClick={() => { setMoreOpen(false); setSheetTab(null); useAppStore.getState().openStartScreen('home'); }}><Home size={15} /> Startscherm</button>
                <button type="button" className="rb" onClick={() => { setMoreOpen(false); setSheetTab(null); void createNewFileAction(); }}><FilePlus2 size={15} /> Nieuw bestand</button>
                <button type="button" className="rb" onClick={() => { setMoreOpen(false); openFileMenu(); }}><FileText size={15} /> Bestandsmenu openen</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode !== 'focus' && <MobileStatusStrip />}

      <nav className="mobile-bottom-nav" aria-label="Hoofdnavigatie">
        <button type="button" className="mobile-nav-btn file" onClick={() => { setSheetTab(null); setMoreOpen(false); openFileMenu(); }}>
          <span><FileText size={15} /></span>
          <span>Bestand</span>
        </button>
        {NAV.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`mobile-nav-btn${sheetTab === n.tab ? ' is-active' : ''}`}
            aria-pressed={sheetTab === n.tab}
            onClick={() => { setMoreOpen(false); setSheetTab(sheetTab === n.tab ? null : (n.tab || null)); }}
          >
            {n.icon}
            <span>{n.label}</span>
          </button>
        ))}
        <button type="button" className={`mobile-nav-btn${moreOpen ? ' is-active' : ''}`} aria-pressed={moreOpen} onClick={() => { if (sheetTab && MORE_TABS.includes(sheetTab)) { setMoreOpen(false); setSheetTab(null); return; } setMoreOpen((v) => !v); }}>
          <MenuIcon size={20} />
          <span>Meer</span>
        </button>
      </nav>
    </div>
  );
}
