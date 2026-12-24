import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Code2,
  Download,
  FileCheck2,
  FileDown,
  FileInput,
  FileOutput,
  FilePlus2,
  FileText,
  FileX2,
  FolderOpen,
  HardDriveDownload,
  History,
  Home,
  Info,
  Lock,
  Mail,
  Palette,
  Printer,
  Save,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  checkForRecoveryNow,
  deleteLibraryDocument,
  discardRecoveryAction,
  downloadCompatibilityReport,
  exportDocxAction,
  exportPdfAction,
  exportRtfAction,
  exportTxtAction,
  loadVersionsForCurrent,
  createNewFileAction,
  openFileAction,
  openFromLibrary,
  refreshLibrary,
  restoreRecoveryAction,
  saveAsFile,
  saveCopy,
  saveCurrent,
  writeRecoverySnapshot,
} from '../lib/fileActions';
import { packageFromState, normalizePackage } from '../store/useAppStore';
import { serializeWrdpro, withExtension } from '../lib/fileService';
import { saveFileNative, shareBytesOrText } from '../lib/fileIO';
import { exportPdf } from '../lib/pdf';
import { countWords } from '../lib/editorUtils';
import { Brand } from './TopBar';
import { TemplateGallery } from './TemplateGallery';
import { EmptyState, fmtDate } from './ui';

type Section = 'info' | 'new' | 'open' | 'recent' | 'export' | 'import' | 'print' | 'share' | 'protect' | 'recover' | 'templates' | 'settings' | 'close';

const NAV: { id: Section | 'save' | 'saveAs' | 'saveCopy' | 'props' | 'versions' | 'closeAction' | 'start'; label: string; icon: React.ReactNode; sep?: boolean }[] = [
  { id: 'start', label: 'Startscherm', icon: <Home size={16} /> },
  { id: 'info', label: 'Info', icon: <Home size={16} /> },
  { id: 'new', label: 'Nieuw', icon: <FilePlus2 size={16} /> },
  { id: 'open', label: 'Openen', icon: <FolderOpen size={16} /> },
  { id: 'recent', label: 'Recent geopend', icon: <History size={16} /> },
  { id: 'save', label: 'Opslaan', icon: <Save size={16} />, sep: true },
  { id: 'saveAs', label: 'Opslaan als', icon: <FileDown size={16} /> },
  { id: 'saveCopy', label: 'Kopie opslaan', icon: <FileCheck2 size={16} /> },
  { id: 'export', label: 'Exporteren', icon: <Download size={16} />, sep: true },
  { id: 'import', label: 'Importeren', icon: <Upload size={16} /> },
  { id: 'print', label: 'Afdrukken', icon: <Printer size={16} /> },
  { id: 'share', label: 'Delen', icon: <Share2 size={16} /> },
  { id: 'props', label: 'Documenteigenschappen', icon: <Info size={16} />, sep: true },
  { id: 'protect', label: 'Beveiligen', icon: <Lock size={16} /> },
  { id: 'recover', label: 'Herstelbeheer', icon: <ShieldCheck size={16} /> },
  { id: 'versions', label: 'Versies', icon: <History size={16} /> },
  { id: 'templates', label: 'Sjablonen', icon: <FileText size={16} />, sep: true },
  { id: 'settings', label: 'Instellingen', icon: <Settings size={16} /> },
  { id: 'closeAction', label: 'Afsluiten', icon: <X size={16} />, sep: true },
];

const TITLES: Record<Section, string> = {
  info: 'Info',
  new: 'Nieuw document',
  open: 'Openen',
  recent: 'Recent geopend',
  export: 'Exporteren',
  import: 'Importeren',
  print: 'Afdrukken',
  share: 'Delen',
  protect: 'Document beveiligen',
  recover: 'Herstelbeheer',
  templates: 'Sjablonen',
  settings: 'Instellingen',
  close: 'Afsluiten',
};

export function FileMenu() {
  const open = useAppStore((s) => s.fileMenuOpen);
  const close = useAppStore((s) => s.closeFileMenu);
  const [section, setSection] = useState<Section>('info');
  const name = useAppStore((s) => s.name);
  const docId = useAppStore((s) => s.docId);
  const metadata = useAppStore((s) => s.metadata);
  const stats = useAppStore((s) => s.stats);
  const pageCount = useAppStore((s) => s.pageCount);
  const recentDocs = useAppStore((s) => s.recentDocs);
  const recovery = useAppStore((s) => s.recovery);
  const protection = useAppStore((s) => s.protection);
  const compatibility = useAppStore((s) => s.compatibility);
  const settings = useAppStore((s) => s.settings);
  const appSettings = useAppStore((s) => s.appSettings);
  const theme = useAppStore((s) => s.theme);
  const viewMode = useAppStore((s) => s.viewMode);
  const dirty = useAppStore((s) => s.dirty);

  useEffect(() => {
    if (open) {
      setSection('info');
      refreshLibrary().catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!open) return null;

  const st = useAppStore.getState();

  const handleNav = async (id: (typeof NAV)[number]['id']) => {
    if (id === 'start') {
      close();
      st.openStartScreen('home');
      return;
    }
    if (id === 'save') {
      const ok = await saveCurrent();
      if (ok) close();
      return;
    }
    if (id === 'saveAs') {
      await saveAsFile();
      return;
    }
    if (id === 'saveCopy') {
      await saveCopy();
      return;
    }
    if (id === 'props') {
      close();
      st.openModal('docProperties');
      return;
    }
    if (id === 'versions') {
      close();
      st.openModal('versions');
      loadVersionsForCurrent();
      return;
    }
    if (id === 'closeAction') {
      setSection('close');
      return;
    }
    if (id === 'print') {
      close();
      st.openModal('printPreview');
      return;
    }
    setSection(id as Section);
  };

  const shareFile = async (kind: 'wrdpro' | 'pdf') => {
    const pkg = packageFromState(st);
    try {
      if (kind === 'wrdpro') {
        const out = serializeWrdpro(pkg);
        const res = await shareBytesOrText({ title: pkg.name, text: 'Document gedeeld vanuit OpenWrite', fileName: withExtension(pkg.name, 'wrdpro'), bytes: out.bytes, mime: 'application/json' });
        if (res === 'shared') st.pushToast('success', 'Bestand gedeeld via het systeem.');
        else if (res === 'downloaded') st.pushToast('success', 'Delen is niet beschikbaar; het bestand is gedownload zodat je het zelf kunt versturen.');
      } else {
        const pdf = await exportPdf(pkg);
        const res = await shareBytesOrText({ title: pkg.name, text: 'PDF gedeeld vanuit OpenWrite', fileName: pdf.fileName, bytes: pdf.bytes, mime: 'application/pdf' });
        if (res === 'shared') st.pushToast('success', 'PDF gedeeld via het systeem.');
        else if (res === 'downloaded') st.pushToast('success', 'Delen is niet beschikbaar; de PDF is gedownload.');
      }
    } catch (err: any) {
      st.pushToast('error', `Delen mislukt: ${err?.message || 'onbekende fout'}`);
    }
  };

  const saveCustom = () => {
    st.openModal('customTemplate');
  };

  const attemptClose = async () => {
    if (dirty) {
      const ok = await saveCurrent({ silent: true });
      if (!ok) return;
    }
    try {
      window.close();
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      st.pushToast('info', 'Je document is opgeslagen. Je kunt dit tabblad of venster nu sluiten.');
    }, 250);
  };

  const openRecent = recentDocs;

  return (
    <div className="backstage" role="dialog" aria-modal="true" aria-label="Bestandsmenu">
      <nav className="backstage-nav" aria-label="Bestandsopdrachten">
        <div className="backstage-brand">
          <div className="brand-mark" aria-hidden="true" style={{ background: 'rgba(255,255,255,.15)' }}>
            O
          </div>
          OpenWrite
        </div>
        {NAV.map((item) => (
          <div key={item.id}>
            {item.sep && <div className="backstage-nav-sep" />}
            <button type="button" className={`backstage-navbtn${section === item.id ? ' is-active' : ''}${item.id === 'closeAction' ? ' danger' : ''}`} onClick={() => handleNav(item.id)}>
              {item.icon}
              {item.label}
            </button>
          </div>
        ))}
      </nav>

      <div className="backstage-main">
        <div className="backstage-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2>{TITLES[section]}</h2>
            {section !== 'info' && (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSection('info')}>
                <ArrowLeft size={14} /> Info
              </button>
            )}
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Bestandsmenu sluiten" title="Terug naar document (Esc)" style={{ width: 34, height: 34 }}>
            <X size={20} />
          </button>
        </div>

        <div className="backstage-content">
          {section === 'info' && (
            <>
              <div className="bs-info-grid">
                <div className="bs-panel">
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    <div className="bs-card-icon" style={{ width: 46, height: 46, borderRadius: 13 }}>
                      <FileText size={24} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.015em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={name}>
                        {name.replace(/\.wrdpro$/i, '')}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                        {docId ? 'Opgeslagen in de lokale bibliotheek' : 'Nog niet in de bibliotheek opgeslagen'} · {pageCount} pagina{pageCount === 1 ? '' : '’s'} · {stats.words.toLocaleString('nl-NL')} woorden
                      </div>
                    </div>
                  </div>
                  <div style={{ height: 1, background: 'var(--border)', margin: '15px 0' }} />
                  <dl className="kv">
                    <dt>Auteur</dt>
                    <dd>{metadata.author || '—'}</dd>
                    <dt>Onderwerp</dt>
                    <dd>{metadata.subject || '—'}</dd>
                    <dt>Gemaakt op</dt>
                    <dd>{fmtDate(metadata.createdAt)}</dd>
                    <dt>Laatst gewijzigd</dt>
                    <dd>{fmtDate(metadata.modifiedAt)}</dd>
                    <dt>Revisie</dt>
                    <dd>{metadata.revision || 1}</dd>
                    <dt>Beveiliging</dt>
                    <dd>{protection.enabled ? (protection.readOnly ? 'Beveiligd tegen bewerken' : 'Beveiliging ingesteld') : 'Niet beveiligd'}</dd>
                  </dl>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
                    <button type="button" className="btn btn-primary" onClick={async () => { const ok = await saveCurrent(); if (ok) close(); }}>
                      <Save size={14} /> Opslaan
                    </button>
                    <button type="button" className="btn" onClick={() => handleNav('saveAs')}>
                      <FileDown size={14} /> Opslaan als
                    </button>
                    <button type="button" className="btn" onClick={() => openFileAction()}>
                      <FolderOpen size={14} /> Openen
                    </button>
                    <button type="button" className="btn" onClick={() => { close(); st.openModal('printPreview'); }}>
                      <Printer size={14} /> Afdrukken
                    </button>
                    <button type="button" className="btn" onClick={() => { close(); st.openModal('docProperties'); }}>
                      <Info size={14} /> Eigenschappen
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="bs-panel">
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Sparkles size={15} style={{ color: 'var(--accent)' }} /> Snel aan de slag
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      <button type="button" className="bs-card" onClick={() => setSection('new')}>
                        <div className="bs-card-icon"><FilePlus2 size={18} /></div>
                        <div>
                          <div className="bs-card-title">Nieuw document of sjabloon</div>
                          <div className="bs-card-desc">Kies een leeg document of een van de 19 professionele sjablonen.</div>
                        </div>
                      </button>
                      <button type="button" className="bs-card" onClick={() => handleNav('export')}>
                        <div className="bs-card-icon"><Download size={18} /></div>
                        <div>
                          <div className="bs-card-title">Exporteren naar DOCX of PDF</div>
                          <div className="bs-card-desc">Echte OOXML-bestanden en vector-PDF’s, klaar voor Word en andere tekstverwerkers.</div>
                        </div>
                      </button>
                    </div>
                  </div>
                  <div className="bs-panel">
                    <h3 style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Recent geopend</span>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSection('recent')}>Alles</button>
                    </h3>
                    {recentDocs.length === 0 ? (
                      <p className="hint">Nog geen documenten in je lokale bibliotheek. Sla een document op om het hier terug te vinden.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {recentDocs.slice(0, 4).map((d) => (
                          <button key={d.id} type="button" className="popover-item" onClick={() => openFromLibrary(d.id)}>
                            <FileText size={15} style={{ color: 'var(--accent)' }} />
                            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name}</span>
                            <span className="hint" style={{ fontSize: 10.5 }}>{fmtDate(d.updatedAt)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="bs-panel" style={{ background: 'var(--surface-2)' }}>
                    <div style={{ display: 'flex', gap: 9, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      <ShieldCheck size={17} style={{ color: 'var(--success)', flex: 'none', marginTop: 1 }} />
                      <span>Alles gebeurt lokaal. Documenten worden in IndexedDB in deze browser bewaard en alleen naar een externe AI-dienst gestuurd als je dat zelf expliciet toestaat.</span>
                    </div>
                  </div>
                </div>
              </div>

              {recentDocs.length > 0 && (
                <div className="bs-section" style={{ marginTop: 20 }}>
                  <div className="bs-section-title">Recente documenten</div>
                  <div className="doc-list">
                    {recentDocs.slice(0, 6).map((d) => (
                      <div key={d.id} className="doc-row">
                        <div className="doc-row-icon"><FileText size={17} /></div>
                        <button type="button" className="doc-row-main" onClick={() => openFromLibrary(d.id)}>
                          <div className="doc-row-name">{d.name}</div>
                          <div className="doc-row-meta">Bewerkt {fmtDate(d.updatedAt)} · {countWords(normalizePackage(d.data, d.name).doc).toLocaleString('nl-NL')} woorden</div>
                        </button>
                        <button type="button" className="icon-btn" title="Document verwijderen" aria-label={`${d.name} verwijderen`} onClick={() => deleteLibraryDocument(d.id)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {section === 'new' && (
            <div className="bs-section">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                <button type="button" className="btn btn-primary" onClick={() => void createNewFileAction()}>
                  <FilePlus2 size={15} /> Nieuw bestand
                </button>
                <button type="button" className="btn" onClick={saveCustom}>
                  <Save size={15} /> Huidig document als sjabloon opslaan
                </button>
              </div>
              <p className="hint" style={{ marginBottom: 14 }}>
                <strong>Nieuw bestand</strong> maakt altijd een nieuw, leeg bestand met een eigen naam in je bibliotheek (Nieuw document 1, Nieuw document 2, enz.). Je huidige document blijft bewaard: niet-opgeslagen wijzigingen worden eerst opgeslagen.
              </p>
              <TemplateGallery onSaveCurrent={saveCustom} />
            </div>
          )}

          {section === 'open' && (
            <>
              <div className="bs-grid" style={{ marginBottom: 22 }}>
                <button type="button" className="bs-card" onClick={() => openFileAction()}>
                  <div className="bs-card-icon"><FolderOpen size={19} /></div>
                  <div>
                    <div className="bs-card-title">Bestand openen</div>
                    <div className="bs-card-desc">Kies een .docx, .wrdpro, .rtf of .txt-bestand vanaf je apparaat.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => setSection('recent')}>
                  <div className="bs-card-icon"><History size={19} /></div>
                  <div>
                    <div className="bs-card-title">Recente documenten</div>
                    <div className="bs-card-desc">Verder werken aan een document uit je lokale bibliotheek.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => setSection('templates')}>
                  <div className="bs-card-icon"><FileText size={19} /></div>
                  <div>
                    <div className="bs-card-title">Nieuw vanuit sjabloon</div>
                    <div className="bs-card-desc">Begin met een voorbeeld voor brief, rapport, cv, factuur en meer.</div>
                  </div>
                </button>
              </div>
              <div className="bs-section-title">Lokale bibliotheek</div>
              {openRecent.length === 0 ? (
                <div className="bs-panel">
                  <EmptyState icon={<LibraryIcon />} title="Je bibliotheek is nog leeg" text="Sla een document op met Ctrl+S. Daarna vind je het hier terug, ook na het sluiten van de browser." />
                </div>
              ) : (
                <div className="doc-list">
                  {openRecent.map((d) => (
                    <div key={d.id} className="doc-row">
                      <div className="doc-row-icon"><FileText size={17} /></div>
                      <button type="button" className="doc-row-main" onClick={() => openFromLibrary(d.id)}>
                        <div className="doc-row-name">{d.name}{d.id === docId ? ' (huidig)' : ''}</div>
                        <div className="doc-row-meta">Bijgewerkt {fmtDate(d.updatedAt)} · {countWords(normalizePackage(d.data, d.name).doc).toLocaleString('nl-NL')} woorden</div>
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => openFromLibrary(d.id)}>Openen</button>
                      <button type="button" className="icon-btn" title="Verwijderen" aria-label={`${d.name} verwijderen`} onClick={() => deleteLibraryDocument(d.id)}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="notice" style={{ marginTop: 18, maxWidth: 1040 }}>
                <ShieldCheck size={16} />
                <span>
                  <strong>Veilige bestandsverwerking.</strong> DOCX-bestanden worden gevalideerd als OOXML-ZIP (maximaal 60 MB, 180 MB uitgepakt, 2500 bestanden, geen paden buiten het pakket). Macrotaken worden nooit uitgevoerd; HTML wordt gesaneerd. Bij een DOCX met VBA-projecten krijg je een waarschuwing en worden macro’s niet overgenomen.
                </span>
              </div>
            </>
          )}

          {section === 'recent' && (
            <div className="bs-section">
              {openRecent.length === 0 ? (
                <div className="bs-panel">
                  <EmptyState icon={<History size={22} />} title="Nog geen recente documenten" text="Sla een document op of open een bestaand document. Het verschijnt dan automatisch in deze lijst." />
                </div>
              ) : (
                <div className="doc-list">
                  {openRecent.map((d) => {
                    const pkg = normalizePackage(d.data, d.name);
                    return (
                      <div key={d.id} className="doc-row">
                        <div className="doc-row-icon"><FileText size={17} /></div>
                        <button type="button" className="doc-row-main" onClick={() => openFromLibrary(d.id)}>
                          <div className="doc-row-name">{d.name}{d.id === docId ? ' (huidig)' : ''}</div>
                          <div className="doc-row-meta">Laatst opgeslagen {fmtDate(d.updatedAt)} · {countWords(pkg.doc).toLocaleString('nl-NL')} woorden · {pkg.notes.length} noten · {pkg.comments.length} opmerkingen</div>
                        </button>
                        {d.id === docId && <span className="badge badge-accent">Actief</span>}
                        <button type="button" className="btn btn-sm" onClick={() => openFromLibrary(d.id)}>Openen</button>
                        <button type="button" className="icon-btn" title="Verwijderen" aria-label={`${d.name} verwijderen`} onClick={() => deleteLibraryDocument(d.id)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'export' && (
            <>
              <div className="bs-grid">
                <button type="button" className="bs-card" onClick={() => exportDocxAction()}>
                  <div className="bs-card-icon"><FileOutput size={19} /></div>
                  <div>
                    <div className="bs-card-title">DOCX exporteren <span className="badge badge-accent">OOXML</span></div>
                    <div className="bs-card-desc">Echt Word-document met stijlen, koppen, lijsten, tabellen, afbeeldingen, voet- en eindnoten, kop- en voetteksten en sectie-instellingen.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => exportPdfAction()}>
                  <div className="bs-card-icon"><FileText size={19} /></div>
                  <div>
                    <div className="bs-card-title">PDF exporteren</div>
                    <div className="bs-card-desc">Vector-PDF met echte A4-pagina’s, paginanummers, inhoudsopgave, tabellen en noten. Geschikt voor afdrukken en delen.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => exportRtfAction()}>
                  <div className="bs-card-icon"><FileText size={19} /></div>
                  <div>
                    <div className="bs-card-title">RTF exporteren</div>
                    <div className="bs-card-desc">Uitwisselformaat voor oudere tekstverwerkers. Opmaak en tabellen worden meegenomen; afbeeldingen en objecten niet.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => exportTxtAction()}>
                  <div className="bs-card-icon"><FileText size={19} /></div>
                  <div>
                    <div className="bs-card-title">TXT exporteren</div>
                    <div className="bs-card-desc">Alleen de platte tekst, zonder opmaak. Handig voor snelle uitwisseling of import in andere systemen.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => shareFile('wrdpro')}>
                  <div className="bs-card-icon"><Share2 size={19} /></div>
                  <div>
                    <div className="bs-card-title">Delen als .wrdpro</div>
                    <div className="bs-card-desc">Bewaar het volledige document met alle gegevens en deel het via het deelmenu van je apparaat of als download.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => downloadCompatibilityReport()}>
                  <div className="bs-card-icon"><Code2 size={19} /></div>
                  <div>
                    <div className="bs-card-title">DOCX-compatibiliteitsrapport</div>
                    <div className="bs-card-desc">Download een rapport met welke onderdelen volledig, gedeeltelijk of niet worden ondersteund.</div>
                  </div>
                </button>
              </div>
              <div className="notice" style={{ marginTop: 18, maxWidth: 1040 }}>
                <Info size={16} />
                <span>
                  De export gebruikt de huidige documentinhoud en pagina-instellingen. Bij DOCX-export worden SVG-afbeeldingen, voetteksten met velden buiten de standaardvelden en enkele geavanceerde tekenobjecten omgezet of overgeslagen; het compatibiliteitsrapport noemt elke beperking. {compatibility ? 'Er is al een rapport beschikbaar via Help → Compatibiliteitsrapport.' : ''}
                </span>
              </div>
            </>
          )}

          {section === 'import' && (
            <div className="bs-section">
              <div className="bs-grid">
                <button type="button" className="bs-card" onClick={() => openFileAction()}>
                  <div className="bs-card-icon"><FileInput size={19} /></div>
                  <div>
                    <div className="bs-card-title">DOCX importeren</div>
                    <div className="bs-card-desc">Opent een Word-document als bewerkbaar document. Stijlen, nummering, tabellen, afbeeldingen, hyperlinks, noten, commentaar, kop- en voetteksten en paginamarges worden uitgelezen.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => openFileAction()}>
                  <div className="bs-card-icon"><FileInput size={19} /></div>
                  <div>
                    <div className="bs-card-title">RTF of TXT importeren</div>
                    <div className="bs-card-desc">Converteert RTF-opmaak en platte tekst naar het documentmodel van OpenWrite.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => openFileAction()}>
                  <div className="bs-card-icon"><FileInput size={19} /></div>
                  <div>
                    <div className="bs-card-title">OpenWrite-bestand openen</div>
                    <div className="bs-card-desc">Open een .wrdpro-bestand met alle documentgegevens, inclusief bronnen, noten, commentaar en beveiliging.</div>
                  </div>
                </button>
              </div>
              <div className="notice" style={{ marginTop: 18, maxWidth: 1040 }}>
                <ShieldCheck size={16} />
                <span>
                  Onbekende OOXML-onderdelen zoals thema’s, lettertypetabellen en webinstellingen worden waar mogelijk bewaard en bij DOCX-export opnieuw ingesloten. Na het importeren kun je het compatibiliteitsrapport bekijken via Help → Compatibiliteitsrapport.
                </span>
              </div>
            </div>
          )}

          {section === 'print' && (
            <div className="bs-grid">
              <button type="button" className="bs-card" onClick={() => { close(); st.openModal('printPreview'); }}>
                <div className="bs-card-icon"><FileText size={19} /></div>
                <div>
                  <div className="bs-card-title">Afdrukvoorbeeld</div>
                  <div className="bs-card-desc">Bekijk de pagina-indeling vóór het afdrukken en print of bewaar als PDF.</div>
                </div>
              </button>
              <button type="button" className="bs-card" onClick={() => { close(); st.openModal('pageSetup'); }}>
                <div className="bs-card-icon"><Settings size={19} /></div>
                <div>
                  <div className="bs-card-title">Pagina-instellingen</div>
                  <div className="bs-card-desc">Pas papierformaat, oriëntatie, marges en kolommen aan.</div>
                </div>
              </button>
            </div>
          )}

          {section === 'share' && (
            <>
              <div className="bs-grid">
                <button type="button" className="bs-card" onClick={() => shareFile('wrdpro')}>
                  <div className="bs-card-icon"><Share2 size={19} /></div>
                  <div>
                    <div className="bs-card-title">Deel het volledige document</div>
                    <div className="bs-card-desc">Gebruikt het deelmenu van Android of Windows waar beschikbaar en downloadt anders het .wrdpro-bestand.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => shareFile('pdf')}>
                  <div className="bs-card-icon"><FileText size={19} /></div>
                  <div>
                    <div className="bs-card-title">Deel als PDF</div>
                    <div className="bs-card-desc">Maakt een PDF en deelt die via het systeem, of downloadt de PDF als delen niet wordt ondersteund.</div>
                  </div>
                </button>
                <button type="button" className="bs-card" onClick={() => exportDocxAction()}>
                  <div className="bs-card-icon"><FileOutput size={19} /></div>
                  <div>
                    <div className="bs-card-title">Deel als DOCX</div>
                    <div className="bs-card-desc">Exporteert een Word-document dat je zelf kunt mailen of delen.</div>
                  </div>
                </button>
              </div>
              <div className="bs-panel" style={{ marginTop: 18, maxWidth: 1040 }}>
                <h3>Optionele cloudopslag</h3>
                <p className="hint" style={{ fontSize: 12.5 }}>
                  OpenWrite bewaart standaard lokaal. De opslaglaag is opgezet rond een providerabstractie (IndexedDB, lokaal bestand en bestandssysteemtoegang). Een ingebouwde cloudprovider is nog niet geleverd; delen verloopt daarom via het systeemdeelmenu of een exportbestand.
                </p>
              </div>
            </>
          )}

          {section === 'protect' && (
            <div className="bs-section" style={{ maxWidth: 760 }}>
              <div className="bs-panel">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <ShieldCheck size={22} style={{ color: protection.enabled ? 'var(--warning)' : 'var(--success)' }} />
                  <h3 style={{ margin: 0 }}>{protection.enabled ? (protection.readOnly ? 'Document is beveiligd tegen bewerken' : 'Beveiliging is ingesteld') : 'Dit document is niet beveiligd'}</h3>
                </div>
                <p className="hint" style={{ fontSize: 12.5, marginBottom: 14 }}>
                  Met documentbeveiliging stel je een wachtwoord in. Bij ‘alleen-lezen’ kan de tekst niet worden bewerkt totdat het wachtwoord wordt ingevoerd. Het wachtwoord wordt als SHA-256-hash met zout in het document opgeslagen en kan niet worden hersteld als je het vergeet. Documentbeveiliging is geen versleuteling van het bestand zelf.
                </p>
                <button type="button" className="btn btn-primary" onClick={() => { close(); st.openModal(protection.enabled && protection.readOnly ? 'unlock' : 'protect'); }}>
                  <Lock size={15} /> {protection.enabled ? 'Beveiliging beheren' : 'Document beveiligen'}
                </button>
              </div>
            </div>
          )}

          {section === 'recover' && (
            <div className="bs-section" style={{ maxWidth: 820 }}>
              <div className="bs-panel" style={{ marginBottom: 14 }}>
                <h3>Automatisch herstellen</h3>
                <p className="hint" style={{ fontSize: 12.5, marginBottom: 12 }}>
                  Tijdens het bewerken maakt OpenWrite periodiek een herstelpunt in IndexedDB. Na een onverwachte afsluiting krijg je bij het opstarten de keuze om het herstelpunt te openen. Automatische opslag in de bibliotheek gebeurt elke {appSettings.autosaveSeconds} seconden wanneer er wijzigingen zijn.
                </p>
                <div className="form-row" style={{ flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={async () => { await writeRecoverySnapshot('manual'); st.pushToast('success', 'Herstelpunt aangemaakt.'); }}>
                    <ShieldCheck size={15} /> Nu herstelpunt maken
                  </button>
                  <button type="button" className="btn" onClick={async () => { close(); await checkForRecoveryNow(); }}>
                    <History size={15} /> Herstelpunten bekijken
                  </button>
                  {recovery?.dirty && (
                    <button type="button" className="btn" onClick={async () => { close(); await restoreRecoveryAction(); }}>
                      Herstelpunt van {fmtDate(recovery.savedAt)} herstellen
                    </button>
                  )}
                  {recovery?.dirty && (
                    <button type="button" className="btn btn-danger" onClick={() => discardRecoveryAction()}>
                      Herstelpunt negeren
                    </button>
                  )}
                </div>
              </div>
              <div className="bs-panel">
                <h3>Automatisch opslaan</h3>
                <div className="form-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                  <span style={{ fontSize: 12.5 }}>Documenten automatisch in de lokale bibliotheek bewaren</span>
                  <button type="button" role="switch" aria-checked={appSettings.autoSaveEnabled} className={`switch${appSettings.autoSaveEnabled ? ' is-on' : ''}`} onClick={() => st.setAppSettings({ autoSaveEnabled: !appSettings.autoSaveEnabled })} aria-label="Automatisch opslaan" />
                </div>
                <label className="field" style={{ maxWidth: 240 }}>
                  <span className="label">Interval automatisch opslaan</span>
                  <select className="select" value={appSettings.autosaveSeconds} onChange={(e) => st.setAppSettings({ autosaveSeconds: Number(e.target.value) })}>
                    <option value={5}>Elke 5 seconden</option>
                    <option value={15}>Elke 15 seconden</option>
                    <option value={30}>Elke 30 seconden</option>
                    <option value={60}>Elke minuut</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {section === 'templates' && (
            <div className="bs-section">
              <TemplateGallery onSaveCurrent={saveCustom} />
            </div>
          )}

          {section === 'settings' && (
            <div className="bs-section" style={{ maxWidth: 760 }}>
              <div className="bs-panel" style={{ marginBottom: 14 }}>
                <h3>Weergave</h3>
                <div className="form-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  {(['light', 'dark', 'system'] as const).map((t) => (
                    <button key={t} type="button" className={`btn${theme === t ? ' btn-primary' : ''}`} onClick={() => st.setTheme(t)}>
                      {t === 'light' ? 'Licht' : t === 'dark' ? 'Donker' : 'Systeem'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="bs-panel">
                <h3>Meer instellingen</h3>
                <p className="hint" style={{ fontSize: 12.5, marginBottom: 12 }}>Interfacegrootte, automatisch opslaan, standaardtaal en de optionele AI-provider stel je in het volledige instellingenvenster in.</p>
                <button type="button" className="btn btn-primary" onClick={() => { close(); st.openModal('settings'); }}>
                  <Settings size={15} /> Alle instellingen openen
                </button>
              </div>
            </div>
          )}

          {section === 'close' && (
            <div className="bs-section" style={{ maxWidth: 640 }}>
              <div className="bs-panel" style={{ textAlign: 'center', padding: '30px 24px' }}>
                <div style={{ width: 54, height: 54, borderRadius: 16, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
                  <Brand compact />
                </div>
                <h3 style={{ fontSize: 18 }}>Klaar om af te sluiten?</h3>
                <p className="hint" style={{ fontSize: 12.5, maxWidth: 440, margin: '0 auto 18px' }}>
                  {dirty ? 'Je hebt wijzigingen die nog niet in de bibliotheek zijn opgeslagen. Bij afsluiten wordt eerst automatisch opgeslagen.' : 'Al je wijzigingen zijn opgeslagen. Je kunt dit venster of tabblad veilig sluiten.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={attemptClose}>
                    <X size={15} /> App afsluiten
                  </button>
                  <button type="button" className="btn" onClick={() => setSection('info')}>
                    Terug naar document
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LibraryIcon() {
  return <HardDriveDownload size={22} />;
}

void FileCheck2;
void Mail;
void Palette;
void FileX2;
void saveFileNative;
