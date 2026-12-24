import { BookOpen, Check, Cloud, CloudOff, FilePlus2, Focus, HelpCircle, Info, Monitor, Moon, PenLine, Printer, Redo2, Save, Search, Settings, Sun, Undo2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ed, openFindBar } from '../lib/actions';
import { createNewFileAction, printDocument, saveCurrent } from '../lib/fileActions';
import { Menu, MenuItem, fmtDate } from './ui';

function initials(name: string) {
  const clean = name.trim();
  if (!clean) return 'G';
  const parts = clean.split(/\s+/);
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export function SavePill() {
  const saveStatus = useAppStore((s) => s.saveStatus);
  const lastSavedAt = useAppStore((s) => s.lastSavedAt);
  const lastAutoSavedAt = useAppStore((s) => s.lastAutoSavedAt);
  const saveError = useAppStore((s) => s.saveError);
  const autoSaveEnabled = useAppStore((s) => s.appSettings.autoSaveEnabled);

  let label = 'Opgeslagen';
  let icon = <Check size={12} />;
  if (saveStatus === 'dirty') {
    label = autoSaveEnabled ? 'Wordt automatisch bewaard' : 'Niet opgeslagen';
    icon = <CloudOff size={12} />;
  } else if (saveStatus === 'saving') {
    label = 'Opslaan…';
    icon = <Cloud size={12} />;
  } else if (saveStatus === 'auto') {
    label = 'Automatisch bewaard';
    icon = <Check size={12} />;
  } else if (saveStatus === 'error') {
    label = 'Opslaan mislukt';
    icon = <CloudOff size={12} />;
  }
  const title =
    saveStatus === 'error'
      ? saveError || 'Opslaan mislukt'
      : saveStatus === 'auto'
        ? `Automatisch herstelpunt: ${fmtDate(lastAutoSavedAt ?? undefined)}`
        : lastSavedAt
          ? `Laatst opgeslagen: ${fmtDate(lastSavedAt ?? undefined)}`
          : 'Nog niet handmatig opgeslagen';

  return (
    <button type="button" className={`save-pill is-${saveStatus}`} title={title} onClick={() => saveCurrent()} style={{ background: 'transparent', border: 'none', padding: '0 4px', borderRadius: 6 }}>
      <span className="save-pill-icon" aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

export function Brand({ compact = false, onClick }: { compact?: boolean; onClick?: () => void }) {
  const inner = (
    <>
      <div className="brand-mark" aria-hidden="true">
        O
      </div>
      {!compact && (
        <div>
          <div className="brand-name">OpenWrite</div>
          <div className="brand-sub">Pro Edition</div>
        </div>
      )}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="brand brand-btn" onClick={onClick} title="Startscherm openen" aria-label="Startscherm openen">
        {inner}
      </button>
    );
  }
  return <div className="brand">{inner}</div>;
}

export function TopBar() {
  const name = useAppStore((s) => s.name);
  const viewMode = useAppStore((s) => s.viewMode);
  const lastPrintView = useAppStore((s) => s.lastPrintView);
  const theme = useAppStore((s) => s.theme);
  const metadata = useAppStore((s) => s.metadata);
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const editor = ed();
  void docTick;
  void selectionText;
  const canUndo = editor?.can().undo() ?? false;
  const canRedo = editor?.can().redo() ?? false;
  const st = useAppStore.getState();

  if (viewMode === 'focus' || viewMode === 'read') {
    return (
      <header className="topbar" style={{ height: 46 }}>
        <Brand onClick={() => st.openStartScreen('home')} />
        <div className="doc-title-wrap">
          <div style={{ fontSize: 13, fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
            {name.replace(/\.wrdpro$/i, '')}
          </div>
        </div>
        <span className={`badge ${viewMode === 'focus' ? 'badge-accent' : 'badge-success'}`}>
          {viewMode === 'focus' ? <Focus size={12} /> : <BookOpen size={12} />}
          {viewMode === 'focus' ? 'Focusmodus' : 'Leesmodus'}
        </span>
        <button type="button" className="btn btn-sm" onClick={() => st.setViewMode(lastPrintView)}>
          <X size={14} /> {viewMode === 'focus' ? 'Focus sluiten' : 'Bewerken'}
        </button>
      </header>
    );
  }

  const cycleTheme = () => {
    const order = ['light', 'dark', 'system'] as const;
    const next = order[(order.indexOf(theme) + 1) % order.length];
    st.setTheme(next);
    st.pushToast('info', `Thema: ${next === 'light' ? 'Licht' : next === 'dark' ? 'Donker' : 'Systeem'}`);
  };

  return (
    <header className="topbar">
      <Brand onClick={() => st.openStartScreen('home')} />
      <div className="quick-access" role="toolbar" aria-label="Snelle toegang">
        <button type="button" className="icon-btn" title="Nieuw bestand (Ctrl+N)" aria-label="Nieuw bestand aanmaken" onClick={() => void createNewFileAction()}>
          <FilePlus2 size={17} />
        </button>
        <button type="button" className="icon-btn" title="Opslaan (Ctrl+S)" aria-label="Opslaan" onClick={() => saveCurrent()}>
          <Save size={17} />
        </button>
        <button type="button" className="icon-btn" title="Ongedaan maken (Ctrl+Z)" aria-label="Ongedaan maken" disabled={!canUndo} onClick={() => editor?.chain().focus().undo().run()}>
          <Undo2 size={17} />
        </button>
        <button type="button" className="icon-btn" title="Opnieuw uitvoeren (Ctrl+Y)" aria-label="Opnieuw uitvoeren" disabled={!canRedo} onClick={() => editor?.chain().focus().redo().run()}>
          <Redo2 size={17} />
        </button>
        <button type="button" className="icon-btn" title="Afdrukken (Ctrl+P)" aria-label="Afdrukken" onClick={() => st.openModal('printPreview')}>
          <Printer size={17} />
        </button>
      </div>

      <div className="doc-title-wrap">
        <input
          className="doc-title-input"
          value={name}
          aria-label="Documentnaam"
          spellCheck={false}
          onChange={(e) => st.updatePackage({ name: e.target.value })}
          onBlur={(e) => {
            if (!e.target.value.trim()) st.updatePackage({ name: 'Document.wrdpro' });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
        <SavePill />
      </div>

      <button type="button" className="topbar-search" onClick={() => openFindBar('find')} title="Zoeken (Ctrl+F)" aria-label="Zoeken in document">
        <Search size={15} />
        <span>Zoeken in document</span>
        <kbd>Ctrl F</kbd>
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 'none' }}>
        <button type="button" className="icon-btn" title={`Thema: ${theme === 'light' ? 'licht' : theme === 'dark' ? 'donker' : 'systeem'} (klik om te wisselen)`} aria-label="Thema wisselen" onClick={cycleTheme}>
          {theme === 'dark' ? <Moon size={17} /> : theme === 'light' ? <Sun size={17} /> : <Monitor size={17} />}
        </button>
        <button type="button" className="icon-btn" title="Instellingen" aria-label="Instellingen" onClick={() => st.openModal('settings')}>
          <Settings size={17} />
        </button>
        <span style={{ width: 1, height: 22, background: 'var(--border)', margin: '0 4px' }} />
        <Menu
          buttonClass=""
          width={236}
          align="right"
          title="Account en menu"
          ariaLabel="Account- en instellingenmenu"
          trigger={
            <span className="avatar" style={{ border: 'none' }} aria-hidden="true">
              {initials(metadata.author || useAppStore.getState().appSettings.userName)}
            </span>
          }
        >
          {(close) => (
            <>
              <div style={{ padding: '7px 9px 9px' }}>
                <div style={{ fontSize: 12.5, fontWeight: 650 }}>{metadata.author || useAppStore.getState().appSettings.userName || 'Lokale gebruiker'}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Lokale modus · geen account nodig</div>
              </div>
              <div className="popover-sep" />
              <MenuItem icon={<Info size={15} />} label="Documenteigenschappen" onClick={() => { close(); st.openModal('docProperties'); }} />
              <MenuItem icon={<Settings size={15} />} label="Instellingen" onClick={() => { close(); st.openModal('settings'); }} />
              <MenuItem icon={<PenLine size={15} />} label="Sjablonen" onClick={() => { close(); st.openModal('templates'); }} />
              <MenuItem icon={<HelpCircle size={15} />} label="Sneltoetsen" hint="Ctrl+/" onClick={() => { close(); st.openModal('shortcuts'); }} />
              <div className="popover-sep" />
              <MenuItem icon={<Info size={15} />} label="Over OpenWrite" onClick={() => { close(); st.openModal('about'); }} />
            </>
          )}
        </Menu>
      </div>
    </header>
  );
}
