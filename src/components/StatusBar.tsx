import { useEffect, useState } from 'react';
import { BookOpen, Check, FilePenLine, Focus, Globe, LayoutPanelLeft, Maximize, Minimize, Minus, PenLine, Plus, Printer, ShieldCheck, SpellCheck2, Square, X, ZoomIn } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getPageDimensionsPx } from '../lib/defaults';
import { setTrackChanges } from '../lib/actions';
import { openFindBar } from '../lib/actions';

export function StatusBar() {
  const currentPage = useAppStore((s) => s.currentPage);
  const pageCount = useAppStore((s) => s.pageCount);
  const stats = useAppStore((s) => s.stats);
  const language = useAppStore((s) => s.settings.language);
  const spell = useAppStore((s) => s.spell);
  const trackChanges = useAppStore((s) => s.settings.trackChanges);
  const viewMode = useAppStore((s) => s.viewMode);
  const viewLayout = useAppStore((s) => s.viewLayout);
  const zoom = useAppStore((s) => s.zoom);
  const protection = useAppStore((s) => s.protection);
  const setUI = useAppStore((s) => s.setUI);
  const setZoom = useAppStore((s) => s.setZoom);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const openModal = useAppStore((s) => s.openModal);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      useAppStore.getState().pushToast('info', 'Volledig scherm wordt niet ondersteund in deze omgeving.');
    }
  };

  const fitWidth = () => {
    const s = useAppStore.getState();
    if (s.viewMode === 'web' || s.viewMode === 'draft') {
      useAppStore.setState({ zoomTouched: false });
      s.setZoom(100, false);
      return;
    }
    const pane = document.querySelector<HTMLElement>('.canvas-pane');
    const { width } = getPageDimensionsPx(s.pageSettings);
    const avail = (pane?.clientWidth || 900) - 86;
    const fit = Math.max(40, Math.min(100, Math.floor((avail / width) * 100)));
    useAppStore.setState({ zoomTouched: false });
    s.setZoom(fit, false);
  };

  const langLabel = language === 'nl-NL' ? 'Nederlands (NL)' : language === 'en-GB' ? 'English (UK)' : 'English (US)';
  const spellLabel = spell.status === 'loading' ? 'Spelling laden…' : spell.status === 'error' ? 'Woordenlijst niet geladen' : spell.status === 'ready' ? (spell.issues.length ? `${spell.issues.length} spelling${spell.issues.length === 1 ? '' : 's'}` : 'Geen spelfouten') : 'Spelling';

  const modeButtons: { id: 'print' | 'web' | 'draft' | 'read' | 'focus'; icon: React.ReactNode; label: string }[] = [
    { id: 'print', icon: <Printer size={14} />, label: 'Afdrukweergave' },
    { id: 'web', icon: <Globe size={14} />, label: 'Webweergave' },
    { id: 'draft', icon: <PenLine size={14} />, label: 'Conceptweergave' },
    { id: 'read', icon: <BookOpen size={14} />, label: 'Leesmodus' },
    { id: 'focus', icon: <Focus size={14} />, label: 'Focusmodus' },
  ];

  return (
    <footer className="statusbar" role="status" aria-label="Documentstatus">
      <button
        type="button"
        className="status-item"
        title="Pagina's en overzicht"
        onClick={() => setUI({ showLeft: true, leftTab: 'pages' })}
      >
        Pagina {Math.max(1, Math.min(pageCount, currentPage))} van {pageCount}
      </button>
      <span className="status-sep" />
      <button type="button" className="status-item" title="Woordentelling (Ctrl+Shift+G)" onClick={() => openModal('wordCount')}>
        {stats.words.toLocaleString('nl-NL')} woorden
      </button>
      <span className="status-sep" />
      <button type="button" className="status-item" title="Taal en controle-instellingen" onClick={() => openModal('language')}>
        {langLabel}
      </button>
      <button
        type="button"
        className="status-item"
        title="Spellingscontrole openen"
        onClick={() => {
          if (spell.status === 'error') openModal('language');
          else openModal('spell');
        }}
      >
        {spell.status === 'ready' && spell.issues.length === 0 ? <Check size={13} style={{ color: 'var(--success)' }} /> : <SpellCheck2 size={13} style={{ color: spell.status === 'error' ? 'var(--warning)' : spell.status === 'ready' && spell.issues.length ? 'var(--danger)' : undefined }} />}
        {spellLabel}
      </button>
      <button type="button" className={`status-item${trackChanges ? ' is-active' : ''}`} title="Wijzigingen bijhouden aan/uit" onClick={() => setTrackChanges(!trackChanges)}>
        {trackChanges ? 'Bijhouden aan' : 'Bijhouden uit'}
      </button>
      {protection.enabled && (
        <span className="badge badge-warning" style={{ marginLeft: 4 }}>
          <ShieldCheck size={11} /> {protection.readOnly ? 'Beveiligd' : 'Beveiliging actief'}
        </span>
      )}
      <span className="status-spacer" />
      <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {modeButtons.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`status-item${viewMode === b.id ? ' is-active' : ''}`}
            title={b.label}
            aria-label={b.label}
            aria-pressed={viewMode === b.id}
            onClick={() => setViewMode(b.id)}
          >
            {b.icon}
          </button>
        ))}
      </div>
      {(viewMode === 'print' || viewMode === 'focus') && (
        <>
          <span className="status-sep" />
          <button
            type="button"
            className={`status-item${viewLayout === 'single' ? ' is-active' : ''}`}
            title="Eén pagina"
            aria-label="Eén pagina"
            onClick={() => setUI({ viewLayout: 'single' })}
          >
            <Square size={13} />
          </button>
          <button
            type="button"
            className={`status-item${viewLayout === 'multi' ? ' is-active' : ''}`}
            title="Meerdere pagina's (doorlopend)"
            aria-label="Meerdere pagina's"
            onClick={() => setUI({ viewLayout: 'multi' })}
          >
            <LayoutPanelLeft size={13} />
          </button>
        </>
      )}
      <span className="status-sep" />
      <button type="button" className="status-item" title="Uitzoomen" aria-label="Uitzoomen" onClick={() => setZoom(zoom - 10)}>
        <Minus size={13} />
      </button>
      <input
        type="range"
        className="status-zoom-slider"
        min={30}
        max={200}
        step={5}
        value={zoom}
        onChange={(e) => setZoom(Number(e.target.value))}
        aria-label="Zoomniveau"
        title={`Zoom ${zoom}%`}
      />
      <button type="button" className="status-item" title="Inzoomen" aria-label="Inzoomen" onClick={() => setZoom(zoom + 10)}>
        <Plus size={13} />
      </button>
      <button type="button" className="status-item" title="Zoompercentage (klik voor 100%)" onClick={() => setZoom(100)} style={{ minWidth: 44, justifyContent: 'center' }}>
        {zoom}%
      </button>
      <button type="button" className="status-item" title="Passend maken aan vensterbreedte" aria-label="Passend maken" onClick={fitWidth}>
        <ZoomIn size={13} />
      </button>
      <button type="button" className="status-item" title={fullscreen ? 'Volledig scherm sluiten' : 'Volledig scherm'} aria-label="Volledig scherm" onClick={toggleFullscreen}>
        {fullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
      </button>
    </footer>
  );
}

export function MobileStatusStrip() {
  const currentPage = useAppStore((s) => s.currentPage);
  const pageCount = useAppStore((s) => s.pageCount);
  const stats = useAppStore((s) => s.stats);
  const spell = useAppStore((s) => s.spell);
  const zoom = useAppStore((s) => s.zoom);
  const openModal = useAppStore((s) => s.openModal);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const viewMode = useAppStore((s) => s.viewMode);
  return (
    <div className="mobile-status-strip">
      <button type="button" style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, fontSize: 'inherit' }} onClick={() => openModal('wordCount')}>
        {stats.words.toLocaleString('nl-NL')} woorden
      </button>
      <span>·</span>
      <span>
        Pagina {currentPage}/{pageCount}
      </span>
      <span>·</span>
      <button type="button" style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, fontSize: 'inherit' }} onClick={() => openModal('spell')}>
        {spell.status === 'ready' && spell.issues.length === 0 ? 'Spelling ok' : spell.status === 'ready' ? `${spell.issues.length} spelfout${spell.issues.length === 1 ? '' : 'en'}` : 'Spelling'}
      </button>
      <span style={{ marginLeft: 'auto' }}>{zoom}%</span>
      {viewMode === 'read' && (
        <button type="button" className="btn btn-sm btn-primary" style={{ height: 20, fontSize: 10 }} onClick={() => setViewMode('print')}>
          Bewerken
        </button>
      )}
    </div>
  );
}
