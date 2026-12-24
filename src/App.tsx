import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { TopBar } from './components/TopBar';
import { Ribbon } from './components/Ribbon';
import { FileMenu } from './components/FileMenu';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { EditorCanvas } from './components/EditorCanvas';
import { StatusBar } from './components/StatusBar';
import { MobileApp } from './components/MobileApp';
import { StartScreen } from './components/StartScreen';
import { ModalHost } from './components/ModalHost';
import { closeFindBar } from './components/FindBar';
import {
  ed, insertPageBreak, openFindBar,
} from './lib/actions';
import {
  bootstrapApp, createNewFileAction, openFileAction, saveAsFile, saveCurrent, writeRecoverySnapshot,
} from './lib/fileActions';
import { parseOpenedFile } from './lib/fileService';
import { saveRecovery } from './lib/storage';
import { packageFromState } from './store/useAppStore';

const DOC_EXT = /\.(wrdpro|docx|rtf|txt)$/i;

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 820px)').matches : false));
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 820px)');
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return mobile;
}

function Toasts() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
          <span className="toast-icon" aria-hidden="true">
            {t.kind === 'success' ? <CheckCircle2 size={16} /> : t.kind === 'error' ? <XCircle size={16} /> : t.kind === 'warning' ? <TriangleAlert size={16} /> : <Info size={16} />}
          </span>
          <span className="toast-msg">{t.message}</span>
          <button type="button" className="toast-close" aria-label="Melding sluiten" onClick={() => removeToast(t.id)}><XCircle size={14} /></button>
        </div>
      ))}
    </div>
  );
}

function DesktopApp() {
  const viewMode = useAppStore((s) => s.viewMode);
  const activeTab = useAppStore((s) => s.activeTab);
  const fileMenuOpen = useAppStore((s) => s.fileMenuOpen);
  const showLeft = useAppStore((s) => s.showLeft);
  const showRight = useAppStore((s) => s.showRight);
  const themed = useAppStore((s) => s.theme);
  const viewLayout = useAppStore((s) => s.viewLayout);
  const minimal = viewMode === 'focus' || viewMode === 'read';

  return (
    <div className="app-shell">
      <TopBar />
      {!minimal && <Ribbon />}
      <div className="workspace">
        {!minimal && showLeft && <LeftSidebar />}
        <EditorCanvas />
        {!minimal && showRight && <RightSidebar />}
      </div>
      {viewMode !== 'focus' && <StatusBar />}
      {fileMenuOpen && <FileMenu />}
      {/* Houd thema-gerelateerde attributen in de DOM-boom voor debugging en tests. */}
      <span hidden data-active-tab={activeTab} data-theme={themed} data-view-layout={viewLayout} />
    </div>
  );
}

export default function App() {
  const isMobile = useIsMobile();
  const theme = useAppStore((s) => s.theme);
  const uiScale = useAppStore((s) => s.appSettings.uiScale);
  const reduceMotion = useAppStore((s) => s.appSettings.reduceMotion);
  const autoSaveEnabled = useAppStore((s) => s.appSettings.autoSaveEnabled);
  const autosaveSeconds = useAppStore((s) => s.appSettings.autosaveSeconds);
  const name = useAppStore((s) => s.name);
  const modal = useAppStore((s) => s.modal);
  const booted = useRef(false);

  /* Thema toepassen */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.setAttribute('data-theme', resolved);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0f1420' : '#2549d8');
    };
    apply();
    if (theme === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  /* UI-schaal en bewegingsvoorkeur */
  useEffect(() => {
    const root = document.documentElement;
    (root.style as any).zoom = uiScale && uiScale !== 100 ? String(uiScale / 100) : '';
    root.setAttribute('data-reduce-motion', reduceMotion ? 'true' : 'false');
  }, [uiScale, reduceMotion]);

  /* Documenttitel */
  useEffect(() => {
    const base = name.replace(/\.(wrdpro|docx)$/i, '').replace(/\s+—\s+OpenWrite$/i, '');
    document.title = `${base} — OpenWrite`;
  }, [name]);

  /* Opstarten: bibliotheek, herstelpunt, laatst geopende document */
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    bootstrapApp().then(() => {
      // Bij het opstarten altijd het startscherm tonen (met bestanden en sjablonen).
      // Snelkoppelingen uit het PWA-manifest: /?action=new, /?action=templates en /?action=home.
      try {
        const params = new URLSearchParams(window.location.search);
        const action = params.get('action');
        const st = useAppStore.getState();
        if (action === 'new') {
          if (!st.modal) void createNewFileAction();
        } else {
          st.openStartScreen(action === 'templates' ? 'templates' : 'home');
        }
        if (action) window.history.replaceState(null, '', window.location.pathname);
      } catch { /* ignore */ }
    });
  }, []);

  /* Service worker (alleen productiebuild) */
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Service worker registratie mislukt', err));
    }
  }, []);

  /* Online/offline meldingen */
  useEffect(() => {
    const onOnline = () => useAppStore.getState().pushToast('success', 'Verbinding hersteld. De app werkt hoe dan ook offline.');
    const onOffline = () => useAppStore.getState().pushToast('info', 'Geen internetverbinding. OpenWrite blijft lokaal werken.');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  /* Automatisch opslaan + herstelpunt */
  useEffect(() => {
    if (!autoSaveEnabled) return;
    const seconds = Math.max(5, Math.min(600, Number(autosaveSeconds) || 15));
    const timer = window.setInterval(async () => {
      const st = useAppStore.getState();
      if (st.modal === 'recovery' || st.saveStatus === 'saving') return;
      if (st.dirty) {
        try {
          await writeRecoverySnapshot('auto');
        } catch { /* stil: herstelpunt is een vangnet */ }
        const cur = useAppStore.getState();
        if (cur.docId && cur.dirty && cur.saveStatus !== 'saving' && cur.docId) {
          await saveCurrent({ silent: true });
        }
      }
    }, seconds * 1000);
    return () => window.clearInterval(timer);
  }, [autoSaveEnabled, autosaveSeconds]);

  /* Bij sluiten: laatste herstelpunt wegschrijven */
  useEffect(() => {
    const onUnload = () => {
      const st = useAppStore.getState();
      if (st.dirty) {
        try { saveRecovery({ id: 'current', docId: st.docId, name: st.name, data: packageFromState(st), savedAt: Date.now(), dirty: true }); } catch { /* ignore */ }
      }
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  /* Bestanden naar het venster slepen */
  const onDrop = useCallback(async (e: DragEvent) => {
    const files = Array.from(e.dataTransfer?.files || []);
    if (!files.length) return;
    const file = files.find((f) => DOC_EXT.test(f.name) || f.type === 'application/json');
    if (!file) return; // afbeeldingen en media worden door de editor zelf afgehandeld
    e.preventDefault();
    const st = useAppStore.getState();
    if (st.dirty && st.doc) {
      const ok = window.confirm('Er zijn niet-opgeslagen wijzigingen. Wil je het gesleepte bestand toch openen?');
      if (!ok) return;
    }
    try {
      if (file.size > 80 * 1024 * 1024) throw new Error('Het bestand is groter dan 80 MB en kan niet worden geopend.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = await parseOpenedFile({ name: file.name, bytes, mime: file.type || 'application/octet-stream' });
      useAppStore.getState().loadPackage(res.pkg, { docId: null, dirty: true, saveStatus: 'dirty' });
      useAppStore.getState().pushToast(res.warnings.length ? 'warning' : 'success', `“${file.name}” geopend als ${res.sourceType.toUpperCase()}-document${res.warnings.length ? ` met ${res.warnings.length} waarschuwing(en)` : ''}.`);
      if (res.sourceType === 'wrdpro' && res.pkg.protection?.enabled) useAppStore.getState().openModal('unlock');
    } catch (err: any) {
      useAppStore.getState().pushToast('error', err?.message || 'Het gesleepte bestand kon niet worden geopend.');
    }
  }, []);

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    const handler = (e: DragEvent) => { void onDrop(e); };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', handler);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', handler);
    };
  }, [onDrop]);

  /* Wereldwijde sneltoetsen */
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      const st = useAppStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const editorEl = ed()?.view.dom as HTMLElement | undefined;
      const inEditor = !!target && !!editorEl && (target === editorEl || editorEl.contains(target));

      // Startscherm: alleen Escape (sluiten), Ctrl+N (nieuw bestand) en Ctrl+O (openen).
      if (st.startScreenOpen && !st.modal) {
        if (key === 'escape') { e.preventDefault(); st.closeStartScreen(); return; }
        if (mod && !e.altKey && key === 'n') { e.preventDefault(); void createNewFileAction(); return; }
        if (mod && !e.altKey && key === 'o') { e.preventDefault(); void openFileAction(); return; }
        return;
      }

      // Sneltoetsen die ook tijdens typen werken
      if (mod && !e.altKey) {
        if (key === 's') {
          e.preventDefault();
          if (e.shiftKey) void saveAsFile();
          else void saveCurrent();
          return;
        }
        if (key === 'o') { e.preventDefault(); void openFileAction(); return; }
        if (key === 'n') { e.preventDefault(); void createNewFileAction(); return; }
        if (key === 'p') { e.preventDefault(); st.openModal('printPreview'); return; }
        if (key === 'f') { e.preventDefault(); openFindBar('find'); return; }
        if (key === 'h') { e.preventDefault(); openFindBar('replace'); return; }
        if (key === 'k' && !e.shiftKey) { e.preventDefault(); st.openModal('hyperlink'); return; }
        if (key === 'g' && e.shiftKey) { e.preventDefault(); st.openModal('wordCount'); return; }
        if (key === 'v' && e.shiftKey) {
          e.preventDefault();
          try {
            const text = await navigator.clipboard.readText();
            if (text) {
              const editor = ed();
              if (editor) {
                const blocks = text.split(/\r?\n/).map((line) => (line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' }));
                editor.chain().focus().insertContent(blocks).run();
              }
            }
          } catch { st.pushToast('warning', 'Plakken zonder opmaak is geblokkeerd door de browser. Gebruik Ctrl+V.'); }
          return;
        }
        if (e.code === 'Slash' && !typing) { e.preventDefault(); st.openModal('shortcuts'); return; }
        if (!typing) {
          if (key === '0') { e.preventDefault(); st.setZoom(100, true); return; }
          if (key === '=' || key === '+') { e.preventDefault(); st.setZoom(Math.min(250, st.zoom + 10), true); return; }
          if (key === '-') { e.preventDefault(); st.setZoom(Math.max(40, st.zoom - 10), true); return; }
        }
      }

      if (e.altKey && !mod && key === 'f') { e.preventDefault(); st.openFileMenu(); return; }

      if (key === 'f7') { e.preventDefault(); st.openModal('spell'); return; }
      if (key === 'f1' && !typing) { e.preventDefault(); st.openModal('shortcuts'); return; }

      if (key === 'enter' && mod && inEditor) { e.preventDefault(); insertPageBreak('page'); return; }

      // Sneltoetsen die NIET tijdens typen mogen werken
      if (typing && !inEditor) return;

      if (key === 'escape') {
        if (st.modal) return; // modaal handelt Escape zelf af
        if (st.fileMenuOpen) { st.closeFileMenu(); return; }
        if (st.search.open) { closeFindBar(); return; }
        if (st.viewMode === 'focus' || st.viewMode === 'read') { st.setViewMode(st.lastPrintView === 'focus' || st.lastPrintView === 'read' ? 'print' : st.lastPrintView); return; }
        if (st.formatPainter?.active) { st.setUI({ formatPainter: null }); return; }
        if (document.querySelector('.popover')) return;
        closeFindBar();
        return;
      }

      if (!typing && (inEditor || mod) && e.key === 'a' && mod) {
        // Laat de editor alles selecteren; browser fallback als de focus niet in de editor zit.
        if (!inEditor && editorEl) { e.preventDefault(); editorEl.focus(); ed()?.commands.selectAll(); }
        return;
      }
      void modal;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  return (
    <>
      {isMobile ? <MobileApp /> : <DesktopApp />}
      <StartScreen />
      <ModalHost />
      <Toasts />
    </>
  );
}
