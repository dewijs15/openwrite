import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowLeft, Clock, Download, FilePlus2, FileText, FolderOpen, Home, LayoutTemplate, Monitor, Search, ShieldCheck,
  Smartphone, Trash2,
} from 'lucide-react';
import { useAppStore, normalizePackage } from '../store/useAppStore';
import {
  applyTemplateAction, createNewFileAction, deleteLibraryDocument, openFileAction, openFromLibrary, refreshLibrary,
} from '../lib/fileActions';
import { TEMPLATES, buildTemplate } from '../lib/templates';
import { countWords } from '../lib/editorUtils';
import { isTauri } from '../lib/fileIO';
import { TemplateGallery } from './TemplateGallery';
import { Brand } from './TopBar';
import { fmtDate } from './ui';

const QUICK_TEMPLATES = TEMPLATES.filter((t) => t.id !== 'leeg').slice(0, 8);

/** Downloadlinks naar de native apps; de bestanden staan in public/downloads/ en worden door de Worker als download geserveerd. */
const DOWNLOADS = [
  {
    key: 'windows-exe',
    href: '/downloads/OpenWrite_1.0.0_x64-setup.exe',
    label: 'Windows',
    sub: 'Installer (.exe)',
    icon: Monitor,
    primary: true,
  },
  {
    key: 'windows-msi',
    href: '/downloads/OpenWrite_1.0.0_x64_en-US.msi',
    label: 'Windows',
    sub: 'Installer (.msi)',
    icon: Monitor,
    primary: false,
  },
  {
    key: 'android-apk',
    href: '/downloads/OpenWrite_1.0.0_arm64.apk',
    label: 'Android',
    sub: 'APK · arm64',
    icon: Smartphone,
    primary: false,
  },
] as const;

/**
 * Startscherm in de stijl van een moderne tekstverwerker: recente bestanden,
 * knoppen voor een nieuw leeg document of een bestaand bestand, en een
 * sjabloongalerij. Wordt bij het opstarten getoond en kan altijd heropend
 * worden via het merk, Bestand → Startscherm of de mobiele knop Startscherm.
 */
export function StartScreen() {
  const open = useAppStore((s) => s.startScreenOpen);
  const section = useAppStore((s) => s.startScreenSection);
  const recentDocs = useAppStore((s) => s.recentDocs);
  const currentName = useAppStore((s) => s.name);
  const setSection = useAppStore((s) => s.setStartScreenSection);
  const closeStartScreen = useAppStore((s) => s.closeStartScreen);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) refreshLibrary().catch(() => {});
  }, [open]);

  // Zoekveld leegmaken zodra het startscherm opnieuw opengaat.
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const files = useMemo(
    () =>
      recentDocs.map((d) => ({
        id: d.id,
        name: d.name,
        displayName: d.name.replace(/\.wrdpro$/i, ''),
        updatedAt: d.updatedAt,
        words: countWords(normalizePackage(d.data, d.name).doc),
      })),
    [recentDocs],
  );

  const q = query.trim().toLowerCase();
  const filtered = q ? files.filter((f) => f.displayName.toLowerCase().includes(q) || f.name.toLowerCase().includes(q)) : files;

  if (!open) return null;

  const useTemplate = (id: string) => {
    const pkg = buildTemplate(id);
    const def = TEMPLATES.find((t) => t.id === id);
    if (pkg && def) applyTemplateAction(pkg, def.name);
  };

  const currentDisplay = currentName.replace(/\.(wrdpro|docx)$/i, '');

  return (
    <div className="start-screen" role="region" aria-label="Startscherm van OpenWrite">
      <header className="ss-header">
        <Brand />
        <button
          type="button"
          className="btn btn-sm ss-continue"
          onClick={closeStartScreen}
          title="Startscherm sluiten en verdergaan met het huidige document"
        >
          <ArrowLeft size={14} />
          <span>Verder met “{currentDisplay}”</span>
        </button>
      </header>

      <div className="ss-body">
        <aside className="ss-nav" aria-label="Startschermonderdelen">
          <div className="ss-nav-title">Startscherm</div>
          <button
            type="button"
            className={`backstage-navbtn${section === 'home' ? ' is-active' : ''}`}
            aria-current={section === 'home' ? 'page' : undefined}
            onClick={() => setSection('home')}
          >
            <Home size={16} /> Start
          </button>
          <button
            type="button"
            className={`backstage-navbtn${section === 'templates' ? ' is-active' : ''}`}
            aria-current={section === 'templates' ? 'page' : undefined}
            onClick={() => setSection('templates')}
          >
            <LayoutTemplate size={16} /> Sjablonen
          </button>
          <div className="ss-nav-note">
            <ShieldCheck size={16} />
            <span>Je bestanden en sjablonen staan lokaal in deze browser. Er is geen account nodig.</span>
          </div>
        </aside>

        <main className="ss-main">
          {section === 'home' ? (
            <>
              <section className="ss-hero">
                <h1>{files.length ? 'Welkom terug' : 'Begin met schrijven'}</h1>
                <p>Kies een bestaand bestand, maak een nieuw leeg document of start vanuit een sjabloon. Alles wordt lokaal in deze browser bewaard.</p>
              </section>

              <div className="ss-actions">
                <button type="button" className="btn btn-primary ss-big-btn" onClick={() => void createNewFileAction()}>
                  <FilePlus2 size={17} /> Nieuw leeg document
                </button>
                <button type="button" className="btn ss-big-btn" onClick={() => void openFileAction()}>
                  <FolderOpen size={17} /> Bestand openen
                </button>
                <button type="button" className="btn ss-big-btn" onClick={() => setSection('templates')}>
                  <LayoutTemplate size={17} /> Sjablonen kiezen
                </button>
              </div>

              {!isTauri() && (
                <section className="ss-download" aria-labelledby="ss-download-title">
                  <div className="ss-download-info">
                    <span className="ss-download-icon" aria-hidden="true">
                      <Download size={18} />
                    </span>
                    <div>
                      <h2 id="ss-download-title">Download OpenWrite voor je apparaat</h2>
                      <p>Versie 1.0.0 voor Windows 10/11 (64-bit) en Android 7+ (arm64). De Windows-apps zijn niet ondertekend; Windows kan een waarschuwing tonen.</p>
                    </div>
                  </div>
                  <div className="ss-download-btns">
                    {DOWNLOADS.map((d) => {
                      const Icon = d.icon;
                      return (
                        <a
                          key={d.key}
                          className={`ss-dl-btn${d.primary ? ' ss-dl-primary' : ''}`}
                          href={d.href}
                          download
                          title={`${d.label} — ${d.sub} downloaden`}
                        >
                          <Icon size={15} aria-hidden="true" />
                          <span>
                            {d.label}
                            <small>{d.sub}</small>
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </section>
              )}

              <div className="ss-section-head">
                <h2>
                  <Clock size={16} /> Recente bestanden
                  {files.length > 0 && (
                    <span className="ss-count">{filtered.length === files.length ? files.length : `${filtered.length} van ${files.length}`}</span>
                  )}
                </h2>
                {files.length > 0 && (
                  <div className="ss-search">
                    <Search size={14} aria-hidden="true" />
                    <input
                      className="input"
                      type="search"
                      placeholder="Bestanden zoeken…"
                      aria-label="Bestanden zoeken"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {files.length === 0 ? (
                <div className="ss-empty">
                  <FileText size={24} aria-hidden="true" />
                  <strong>Nog geen bestanden</strong>
                  <span>Maak een nieuw leeg document of kies een sjabloon. Je opgeslagen bestanden verschijnen hier vanzelf.</span>
                </div>
              ) : filtered.length === 0 ? (
                <div className="ss-empty">
                  <Search size={22} aria-hidden="true" />
                  <strong>Geen bestanden gevonden</strong>
                  <span>Er is geen bestand met “{query.trim()}” in de naam. Probeer een andere zoekterm.</span>
                </div>
              ) : (
                <div className="ss-files">
                  {filtered.map((f) => (
                    <div key={f.id} className="ss-doc-card">
                      <button
                        type="button"
                        className="ss-doc-open"
                        title={`${f.name} openen`}
                        onClick={() => void openFromLibrary(f.id)}
                      >
                        <span className="ss-doc-icon" aria-hidden="true">
                          <FileText size={19} />
                        </span>
                        <span className="ss-doc-body">
                          <span className="ss-doc-name">{f.displayName}</span>
                          <span className="ss-doc-meta">
                            Bewerkt {fmtDate(f.updatedAt)} · {f.words.toLocaleString('nl-NL')} woorden
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn ss-doc-del"
                        title={`${f.name} verwijderen`}
                        aria-label={`${f.name} verwijderen`}
                        onClick={() => void deleteLibraryDocument(f.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="ss-section-head">
                <h2>
                  <LayoutTemplate size={16} /> Sjablonen
                </h2>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSection('templates')}>
                  Alle sjablonen →
                </button>
              </div>
              <div className="ss-tpl-grid">
                {QUICK_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="ss-tpl-card"
                    title={`Sjabloon ${t.name} gebruiken`}
                    onClick={() => useTemplate(t.id)}
                  >
                    <span className="ss-tpl-swatch" style={{ '--tpl-accent': t.accent } as CSSProperties} aria-hidden="true" />
                    <span className="ss-tpl-body">
                      <span className="ss-tpl-name">{t.name}</span>
                      <span className="ss-tpl-cat">{t.category}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <section className="ss-hero">
                <h1>Sjablonen</h1>
                <p>Kies een sjabloon als begin voor je nieuwe document. Pas de tekst daarna vrij aan en sla het op als eigen bestand.</p>
              </section>
              <TemplateGallery />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
