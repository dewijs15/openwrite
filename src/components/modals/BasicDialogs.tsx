import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  Check,
  Code2,
  Download,
  FileCheck2,
  FileText,
  Hash,
  History,
  Info,
  Keyboard,
  LayoutTemplate,
  Lock,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useAppStore, packageFromState } from '../../store/useAppStore';
import { Modal, Tabs, Field, Switch, Segmented, fmtDate, EmptyState, Row } from '../ui';
import { TemplateGallery } from '../TemplateGallery';
import { restoreRecoveryAction, discardRecoveryAction, writeRecoverySnapshot, restoreVersionAction, removeVersionAction, loadVersionsForCurrent, downloadCompatibilityReport } from '../../lib/fileActions';
import { exportDocx } from '../../lib/docx/export';
import { validateAiConfig } from '../../lib/ai';
import { APP_NAME, APP_VERSION } from '../../lib/defaults';
import { countWordsInText } from '../../lib/editorUtils';
import type { CompatibilityReport, ThemeMode } from '../../types';

const close = () => useAppStore.getState().closeModal();

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

export function TemplatesDialog() {
  const openModal = useAppStore((s) => s.openModal);
  return (
    <Modal
      title="Sjablonen"
      subtitle="Kies een leeg document of een professioneel sjabloon. Eigen sjablonen worden lokaal bewaard."
      icon={<LayoutTemplate size={17} />}
      size="2xl"
      onClose={close}
      footer={
        <>
          <span className="hint left">Sjablonen zijn volledig bewerkbaar en kunnen direct als DOCX of PDF worden geëxporteerd.</span>
          <button type="button" className="btn" onClick={close}>Sluiten</button>
        </>
      }
    >
      <TemplateGallery onSaveCurrent={() => openModal('customTemplate')} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export function SettingsDialog() {
  const appSettings = useAppStore((s) => s.appSettings);
  const theme = useAppStore((s) => s.theme);
  const aiStore = useAppStore((s) => s.ai);
  const setAppSettings = useAppStore((s) => s.setAppSettings);
  const setTheme = useAppStore((s) => s.setTheme);
  const setAI = useAppStore((s) => s.setAI);
  const pushToast = useAppStore((s) => s.pushToast);
  const [tab, setTab] = useState('general');
  const [ai, setAiDraft] = useState(aiStore);
  const [showKey, setShowKey] = useState(false);

  const saveAi = () => {
    if (ai.enabled) {
      const err = validateAiConfig({ ...ai, enabled: true, consent: ai.consent });
      if (err) {
        pushToast('warning', err);
        setTab('ai');
        return;
      }
      if (!ai.consent) {
        pushToast('warning', 'Geef eerst expliciet toestemming voor het versturen van tekst naar de AI-provider.');
        setTab('ai');
        return;
      }
    }
    setAI(ai);
    pushToast('success', ai.enabled ? 'AI-instellingen opgeslagen. De AI-assistent is ingeschakeld.' : 'AI-instellingen opgeslagen. De AI-assistent is uitgeschakeld.');
    close();
  };

  return (
    <Modal
      title="Instellingen"
      subtitle="Pas OpenWrite aan naar jouw voorkeuren. Instellingen worden lokaal op dit apparaat bewaard."
      icon={<Settings size={17} />}
      size="lg"
      onClose={close}
      bodyClass="no-pad"
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={saveAi}><Check size={15} /> Opslaan</button>
        </>
      }
    >
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'general', label: 'Algemeen' },
          { id: 'appearance', label: 'Weergave' },
          { id: 'save', label: 'Opslaan & herstel' },
          { id: 'ai', label: 'AI-provider', icon: <Sparkles size={13} /> },
          { id: 'privacy', label: 'Privacy & beveiliging' },
        ]}
      />
      <div style={{ padding: 18, overflowY: 'auto' }}>
        {tab === 'general' && (
          <div className="form-stack">
            <Field label="Naam voor commentaar en wijzigingen bijhouden" hint="Deze naam wordt gebruikt als auteur van nieuw commentaar en bijgehouden wijzigingen.">
              <input className="input" value={appSettings.userName} placeholder="Bijvoorbeeld: Jan Jansen" onChange={(e) => setAppSettings({ userName: e.target.value })} />
            </Field>
            <Field label="Standaardtaal voor nieuwe documenten">
              <select className="select" value={appSettings.defaultLanguage} onChange={(e) => setAppSettings({ defaultLanguage: e.target.value as any })}>
                <option value="nl-NL">Nederlands (Nederland)</option>
                <option value="en-US">English (United States)</option>
                <option value="en-GB">English (United Kingdom)</option>
              </select>
            </Field>
            <div className="notice">
              <Info size={15} />
              <span>De taal van het huidige document stel je apart in via Controleren → Taal of door op de taal in de statusbalk te klikken.</span>
            </div>
          </div>
        )}

        {tab === 'appearance' && (
          <div className="form-stack">
            <div>
              <div className="label">Thema</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {(
                  [
                    ['light', 'Licht', <Sun size={16} key="s" />],
                    ['dark', 'Donker', <Moon size={16} key="m" />],
                    ['system', 'Systeem', <Monitor size={16} key="y" />],
                  ] as [ThemeMode, string, React.ReactNode][]
                ).map(([id, label, icon]) => (
                  <button key={id} type="button" className={`bs-card${theme === id ? ' is-active' : ''}`} style={{ flex: '1 1 140px', padding: '12px', borderColor: theme === id ? 'var(--accent)' : undefined, boxShadow: theme === id ? '0 0 0 2px var(--accent-soft)' : undefined }} onClick={() => setTheme(id)}>
                    <div className="bs-card-icon" style={{ width: 30, height: 30 }}>{icon}</div>
                    <div>
                      <div className="bs-card-title">{label}</div>
                      <div className="bs-card-desc">{id === 'light' ? 'Rustige lichte werkruimte' : id === 'dark' ? 'Donkere interface, witte pagina’s' : 'Volgt de systeeminstelling'}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="label">Interfacegrootte</div>
              <Segmented
                value={String(appSettings.uiScale)}
                onChange={(v) => setAppSettings({ uiScale: Number(v) })}
                options={[
                  { value: '90', label: 'Kompact (90%)' },
                  { value: '100', label: 'Normaal (100%)' },
                  { value: '110', label: 'Groot (110%)' },
                  { value: '125', label: 'Extra groot (125%)' },
                ]}
              />
              <p className="hint" style={{ marginTop: 6 }}>Schaalt de volledige interface, handig bij kleine schermen of verminderd zicht.</p>
            </div>
            <div className="form-row" style={{ justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>Bewegingen verminderen</div>
                <div className="hint">Schakelt animaties en vloeiend scrollen uit.</div>
              </div>
              <Switch checked={appSettings.reduceMotion} onChange={(v) => setAppSettings({ reduceMotion: v })} label="Bewegingen verminderen" />
            </div>
          </div>
        )}

        {tab === 'save' && (
          <div className="form-stack">
            <div className="form-row" style={{ justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>Automatisch opslaan in de lokale bibliotheek</div>
                <div className="hint">Bewaart wijzigingen automatisch in IndexedDB. Handmatig opslaan met Ctrl+S blijft altijd mogelijk.</div>
              </div>
              <Switch checked={appSettings.autoSaveEnabled} onChange={(v) => setAppSettings({ autoSaveEnabled: v })} label="Automatisch opslaan" />
            </div>
            <Field label="Interval voor automatisch opslaan">
              <select className="select" value={appSettings.autosaveSeconds} onChange={(e) => setAppSettings({ autosaveSeconds: Number(e.target.value) })}>
                <option value={5}>Elke 5 seconden</option>
                <option value={15}>Elke 15 seconden</option>
                <option value={30}>Elke 30 seconden</option>
                <option value={60}>Elke minuut</option>
              </select>
            </Field>
            <div className="notice">
              <ShieldCheck size={15} />
              <span>Herstelpunten worden naast de bibliotheek bewaard. Bij een onverwachte afsluiting biedt OpenWrite het laatste herstelpunt aan. Beheer je herstelpunten via Bestand → Herstelbeheer.</span>
            </div>
          </div>
        )}

        {tab === 'ai' && (
          <div className="form-stack">
            <div className="notice notice-warning">
              <TriangleAlert size={15} />
              <span><strong>Optioneel en standaard uit.</strong> Alleen als je AI inschakelt én toestemming geeft, wordt de geselecteerde tekst of het document naar de hieronder ingestelde provider gestuurd. Zonder toestemming verlaat er niets je apparaat.</span>
            </div>
            <div className="form-row" style={{ justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>AI-assistent inschakelen</div>
                <div className="hint">Toont de AI-knop in het lint en maakt verzoeken mogelijk.</div>
              </div>
              <Switch checked={ai.enabled} onChange={(v) => setAiDraft({ ...ai, enabled: v })} label="AI-assistent inschakelen" />
            </div>
            <div className="form-grid">
              <Field label="API-basis-URL" hint="OpenAI-compatibel, bijvoorbeeld https://api.openai.com/v1" className="span-2">
                <input className="input" value={ai.baseUrl} placeholder="https://api.openai.com/v1" onChange={(e) => setAiDraft({ ...ai, baseUrl: e.target.value })} spellCheck={false} />
              </Field>
              <Field label="Model">
                <input className="input" value={ai.model} placeholder="gpt-4o-mini" onChange={(e) => setAiDraft({ ...ai, model: e.target.value })} spellCheck={false} />
              </Field>
              <Field label="API-sleutel" hint="Alleen lokaal in deze browser opgeslagen (localStorage).">
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="input" type={showKey ? 'text' : 'password'} value={ai.apiKey} placeholder="sk-…" onChange={(e) => setAiDraft({ ...ai, apiKey: e.target.value })} autoComplete="off" spellCheck={false} />
                  <button type="button" className="btn btn-sm" onClick={() => setShowKey(!showKey)}>{showKey ? 'Verberg' : 'Toon'}</button>
                </div>
              </Field>
            </div>
            <label className="check-row" style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <input type="checkbox" checked={ai.consent} onChange={(e) => setAiDraft({ ...ai, consent: e.target.checked })} />
              <span>
                Ik geef expliciet toestemming om tekst uit dit document naar de ingestelde AI-provider te sturen wanneer ik een AI-actie start. Ik begrijp dat de provider deze tekst verwerkt volgens zijn eigen voorwaarden.
              </span>
            </label>
            <p className="hint">De AI-functies gebruiken een eenvoudige OpenAI-compatibele chat-completions-aanroep rechtstreeks vanuit de app. Er is geen tussenliggende server van OpenWrite. Zonder geldige sleutel of internetverbinding verschijnt een duidelijke foutmelding en wordt er niets aangepast.</p>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="form-stack">
            {[
              ['Lokale opslag als standaard', 'Documenten, versies, herstelpunten, sjablonen en instellingen staan in IndexedDB en localStorage op dit apparaat. Er is geen account en er worden geen documenten naar een server van OpenWrite gestuurd.'],
              ['Veilige bestandsverwerking', 'DOCX-import controleert bestandsgrootte, ZIP-uitpaklimieten en paden. HTML wordt gesaneerd, scripts en gebeurtenisattributen worden verwijderd. Macro’s in DOCX worden nooit uitgevoerd en niet overgenomen.'],
              ['Externe diensten', 'De enige optionele externe dienst is de AI-provider die jij zelf configureert. Verzoeken worden alleen verstuurd na expliciete toestemming bij Instellingen → AI-provider én een bewuste actie in het AI-venster.'],
              ['Documentbeveiliging', 'Beveiliging gebruikt een SHA-256-hash met zout en is bedoeld als schrijfrechtbeperking, niet als versleuteling. Deel echte gevoelige documenten alleen via een versleutelde schijf of kanaal.'],
              ['Geen tracking', 'OpenWrite bevat geen analytics, advertentienetwerken of telemetrie.'],
            ].map(([title, text]) => (
              <div key={title} style={{ padding: '12px 14px', borderRadius: 11, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 650, fontSize: 12.5, marginBottom: 4 }}>
                  <ShieldCheck size={15} style={{ color: 'var(--success)' }} /> {title}
                </div>
                <div className="hint" style={{ fontSize: 12 }}>{text}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Document properties                                                 */
/* ------------------------------------------------------------------ */

export function DocPropertiesDialog() {
  const metadata = useAppStore((s) => s.metadata);
  const stats = useAppStore((s) => s.stats);
  const pageCount = useAppStore((s) => s.pageCount);
  const docName = useAppStore((s) => s.name);
  const stylesCount = useAppStore((s) => s.styles.length);
  const notes = useAppStore((s) => s.notes.length);
  const comments = useAppStore((s) => s.comments.length);
  const sources = useAppStore((s) => s.sources.length);
  const [form, setForm] = useState({
    title: metadata.title,
    subject: metadata.subject,
    author: metadata.author,
    keywords: metadata.keywords,
    category: metadata.category,
    company: metadata.company,
    description: metadata.description,
    lastModifiedBy: metadata.lastModifiedBy,
  });
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = () => {
    const st = useAppStore.getState();
    st.updatePackage({ metadata: { ...metadata, ...form } });
    st.pushToast('success', 'Documenteigenschappen opgeslagen.');
    close();
  };
  return (
    <Modal
      title="Documenteigenschappen"
      subtitle={docName}
      icon={<Info size={17} />}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={save}><Check size={15} /> Opslaan</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Titel" className="span-2"><input className="input" data-autofocus value={form.title} onChange={(e) => set('title', e.target.value)} /></Field>
        <Field label="Auteur"><input className="input" value={form.author} onChange={(e) => set('author', e.target.value)} /></Field>
        <Field label="Laatst gewijzigd door"><input className="input" value={form.lastModifiedBy} onChange={(e) => set('lastModifiedBy', e.target.value)} /></Field>
        <Field label="Onderwerp" className="span-2"><input className="input" value={form.subject} onChange={(e) => set('subject', e.target.value)} /></Field>
        <Field label="Trefwoorden" className="span-2" hint="Scheid trefwoorden met puntkomma’s."><input className="input" value={form.keywords} onChange={(e) => set('keywords', e.target.value)} /></Field>
        <Field label="Categorie"><input className="input" value={form.category} onChange={(e) => set('category', e.target.value)} /></Field>
        <Field label="Bedrijf / organisatie"><input className="input" value={form.company} onChange={(e) => set('company', e.target.value)} /></Field>
        <Field label="Opmerkingen" className="span-2"><textarea className="textarea" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
      </div>
      <div style={{ height: 1, background: 'var(--border)', margin: '16px 0' }} />
      <div className="form-grid-3" style={{ gap: 8 }}>
        {[
          ['Aangemaakt', fmtDate(metadata.createdAt)],
          ['Gewijzigd', fmtDate(metadata.modifiedAt)],
          ['Revisie', String(metadata.revision || 1)],
          ['Pagina’s', String(pageCount)],
          ['Woorden', stats.words.toLocaleString('nl-NL')],
          ['Tekens', stats.characters.toLocaleString('nl-NL')],
          ['Stijlen', String(stylesCount)],
          ['Noten', String(notes)],
          ['Opmerkingen', String(comments)],
          ['Bronnen', String(sources)],
        ].map(([k, v]) => (
          <div key={k} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 9, padding: '7px 10px' }}>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 600 }}>{k}</div>
            <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 1 }}>{v}</div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Recovery                                                            */
/* ------------------------------------------------------------------ */

export function RecoveryDialog() {
  const recovery = useAppStore((s) => s.recovery);
  const payload = useAppStore((s) => s.modalPayload);
  const pushToast = useAppStore((s) => s.pushToast);
  const [busy, setBusy] = useState(false);
  const dirty = !!recovery?.dirty;
  return (
    <Modal
      title="Herstelbeheer"
      subtitle={payload?.startup ? 'Er is een niet-opgeslagen herstelpunt gevonden van je vorige sessie.' : 'Herstelpunten en automatisch opslaan'}
      icon={<ShieldCheck size={17} />}
      size="md"
      onClose={close}
      footer={
        dirty ? (
          <>
            <button type="button" className="btn btn-ghost left" onClick={close}>Later beslissen</button>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={async () => { setBusy(true); await discardRecoveryAction(); setBusy(false); }}>
              <Trash2 size={14} /> Negeren
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => { setBusy(true); await restoreRecoveryAction(); setBusy(false); }}>
              <RotateCcw size={14} /> Herstelpunt openen
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost left" onClick={async () => { await writeRecoverySnapshot('manual'); pushToast('success', 'Nieuw herstelpunt gemaakt.'); }}><Save size={14} /> Nu herstelpunt maken</button>
            <button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>
          </>
        )
      }
    >
      {dirty && recovery ? (
        <>
          <div className="notice notice-warning" style={{ marginBottom: 14 }}>
            <TriangleAlert size={16} />
            <span>OpenWrite is de vorige keer niet netjes afgesloten of er waren wijzigingen die nog niet waren opgeslagen. Het herstelpunt hieronder bevat de laatst bekende versie.</span>
          </div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--surface-2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="bs-card-icon"><FileText size={18} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 650, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{recovery.name || 'Document.wrdpro'}</div>
                <div className="hint">Herstelpunt van {fmtDate(recovery.savedAt)}</div>
              </div>
              <span className="badge badge-warning">Niet opgeslagen</span>
            </div>
            <dl className="kv" style={{ marginTop: 12, gridTemplateColumns: '130px 1fr' }}>
              <dt>Woorden</dt>
              <dd>{countWordsInText(recovery.data?.doc ? (recovery.data.doc.content || []).map((n) => (n.type === 'text' ? n.text : '')).join(' ') : '').toLocaleString('nl-NL')} (indicatie)</dd>
              <dt>Documentnaam</dt>
              <dd>{recovery.name}</dd>
              <dt>Bevat noten</dt>
              <dd>{recovery.data?.notes?.length || 0}</dd>
              <dt>Bevat opmerkingen</dt>
              <dd>{recovery.data?.comments?.length || 0}</dd>
            </dl>
          </div>
          <p className="hint" style={{ marginTop: 12 }}>
            Openen laadt het herstelpunt in de editor. Het document blijft gemarkeerd als niet opgeslagen totdat je het opslaat (Ctrl+S). Negeren verwijdert het herstelpunt en opent indien mogelijk het laatst opgeslagen bibliotheekdocument.
          </p>
        </>
      ) : (
        <>
          <EmptyState icon={<ShieldCheck size={22} />} title="Geen openstaand herstelpunt" text="Alle wijzigingen zijn opgeslagen. Je kunt hier handmatig een extra herstelpunt maken of het interval voor automatisch opslaan aanpassen via Bestand → Herstelbeheer." />
          <div className="notice">
            <Info size={15} />
            <span>Herstelpunten worden lokaal in IndexedDB bewaard en worden niet met anderen gedeeld.</span>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Versions                                                            */
/* ------------------------------------------------------------------ */

export function VersionsDialog() {
  const versions = useAppStore((s) => s.versions);
  const docId = useAppStore((s) => s.docId);
  const docName = useAppStore((s) => s.name);
  useEffect(() => {
    loadVersionsForCurrent();
  }, []);
  return (
    <Modal
      title="Versies en geschiedenis"
      subtitle={`Eerder opgeslagen versies van ${docName}`}
      icon={<History size={17} />}
      size="lg"
      onClose={close}
      footer={<button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>}
    >
      {!docId ? (
        <EmptyState icon={<History size={22} />} title="Nog geen versies" text="Sla dit document eerst op (Ctrl+S). Daarna wordt bij elke handmatige opslag een versie in de lokale bibliotheek bewaard." />
      ) : versions.length === 0 ? (
        <EmptyState icon={<History size={22} />} title="Nog geen versies" text="Er zijn nog geen eerdere versies van dit document. Sla het nogmaals op om een nieuw versiegeschiedenis-item aan te maken." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {versions.map((v, i) => (
            <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 11, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
              <div className="bs-card-icon" style={{ width: 32, height: 32 }}><FileText size={16} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 650 }}>{v.reason || 'Opgeslagen versie'} {i === 0 && <span className="badge badge-accent" style={{ marginLeft: 5 }}>Nieuwste</span>}</div>
                <div className="hint">{fmtDate(v.savedAt)} · {v.name} · {v.data?.notes?.length || 0} noten · {v.data?.comments?.length || 0} opmerkingen</div>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => restoreVersionAction(v)}><RotateCcw size={13} /> Herstellen</button>
              <button type="button" className="icon-btn" title="Versie verwijderen" aria-label="Versie verwijderen" onClick={() => removeVersionAction(v.id)}><Trash2 size={15} /></button>
            </div>
          ))}
          <p className="hint" style={{ marginTop: 6 }}>Bij het herstellen wordt de huidige inhoud vervangen door de gekozen versie en als niet-opgeslagen gemarkeerd. Bestaande versies blijven bewaard.</p>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Compatibility report                                                */
/* ------------------------------------------------------------------ */

export function CompatDialog() {
  const compatibility = useAppStore((s) => s.compatibility);
  const [report, setReport] = useState<CompatibilityReport | null>(compatibility);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'full' | 'partial' | 'none'>('all');
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const pkg = packageFromState(useAppStore.getState());
      const out = await exportDocx(pkg);
      setReport(out.report);
    } catch (err: any) {
      setError(err?.message || 'Rapport genereren mislukt.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!compatibility) generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    const items = report?.items || [];
    return { full: items.filter((i) => i.status === 'full').length, partial: items.filter((i) => i.status === 'partial').length, none: items.filter((i) => i.status === 'none').length };
  }, [report]);

  const items = (report?.items || []).filter((i) => filter === 'all' || i.status === filter);

  return (
    <Modal
      title="DOCX-compatibiliteitsrapport"
      subtitle={report ? `Bron: ${report.source} · gegenereerd ${fmtDate(report.generatedAt)}` : 'Rapport wordt opgesteld…'}
      icon={<Code2 size={17} />}
      size="xl"
      onClose={close}
      bodyClass="no-pad"
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={generate} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Opnieuw bepalen</button>
          <button type="button" className="btn" onClick={() => downloadCompatibilityReport()} disabled={!report}><Download size={14} /> Rapport downloaden</button>
          <button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>
        </>
      }
    >
      <div style={{ padding: '14px 18px 4px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
          {[
            ['full', 'Volledig ondersteund', counts.full, 'badge-success'],
            ['partial', 'Gedeeltelijk ondersteund', counts.partial, 'badge-warning'],
            ['none', 'Niet ondersteund', counts.none, 'badge-danger'],
          ].map(([id, label, count, badge]) => (
            <button key={String(id)} type="button" onClick={() => setFilter(filter === id ? 'all' : (id as any))} style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 11, border: `1px solid ${filter === id ? 'var(--accent)' : 'var(--border)'}`, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`badge ${badge}`} style={{ fontSize: 15, padding: '3px 9px' }}>{count as number}</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{label}</span>
            </button>
          ))}
        </div>
        {filter !== 'all' && (
          <div style={{ marginBottom: 8 }}>
            <button type="button" className="btn btn-sm" onClick={() => setFilter('all')}><X size={13} /> Filter wissen: alleen {filter === 'full' ? 'volledig' : filter === 'partial' ? 'gedeeltelijk' : 'niet'} ondersteunde onderdelen</button>
          </div>
        )}
      </div>
      <div style={{ padding: '4px 18px 18px', overflowY: 'auto' }}>
        {loading && !report && <div className="hint" style={{ padding: 20 }}>Het DOCX-compatibiliteitsrapport wordt opgesteld…</div>}
        {error && <div className="notice notice-danger"><TriangleAlert size={15} /><span>{error}</span></div>}
        {report && (
          <>
            {report.warnings.length > 0 && (
              <div className="notice notice-warning" style={{ marginBottom: 12 }}>
                <TriangleAlert size={16} />
                <div>
                  <strong>Waarschuwingen ({report.warnings.length})</strong>
                  <ul style={{ margin: '5px 0 0', paddingLeft: 18 }}>
                    {report.warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              </div>
            )}
            <div>
              {items.map((item, i) => (
                <div key={i} className="compat-row">
                  <span className={`badge ${item.status === 'full' ? 'badge-success' : item.status === 'partial' ? 'badge-warning' : 'badge-danger'}`} style={{ alignSelf: 'flex-start', marginTop: 2, minWidth: 82, justifyContent: 'center' }}>
                    {item.status === 'full' ? 'Volledig' : item.status === 'partial' ? 'Gedeeltelijk' : 'Niet'}
                  </span>
                  <div className="compat-main">
                    <div className="compat-feature">{item.feature}</div>
                    <div className="compat-note">{item.note}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="notice" style={{ marginTop: 14 }}>
              <Info size={15} />
              <span>
                Dit rapport beschrijft de ondersteuning van de import- en exportlaag van OpenWrite. Onbekende OOXML-onderdelen worden waar mogelijk bewaard; niet-ondersteunde onderdelen worden bij export overgeslagen of omgezet. De geautomatiseerde tests gebruiken synthetische OOXML-testbestanden en round-trips. Er is in de bouwomgeving niet met de echte Microsoft Word- of LibreOffice-binary getest; open het geëxporteerde bestand in Word of LibreOffice om de weergave op jouw systeem te controleren.
              </span>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Shortcuts                                                           */
/* ------------------------------------------------------------------ */

const SHORTCUT_GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'Bestand',
    items: [
      ['Ctrl + N', 'Nieuw bestand aanmaken (altijd een apart bestand)'],
      ['Ctrl + O', 'Openen'],
      ['Ctrl + S', 'Opslaan in lokale bibliotheek'],
      ['Ctrl + Shift + S', 'Opslaan als bestand'],
      ['Ctrl + P', 'Afdrukvoorbeeld en afdrukken'],
      ['Alt + F', 'Bestandsmenu openen'],
    ],
  },
  {
    title: 'Bewerken',
    items: [
      ['Ctrl + Z', 'Ongedaan maken'],
      ['Ctrl + Y / Ctrl + Shift + Z', 'Opnieuw uitvoeren'],
      ['Ctrl + X / C / V', 'Knippen, kopiëren, plakken'],
      ['Ctrl + Shift + V', 'Plakken zonder opmaak'],
      ['Ctrl + F', 'Zoeken'],
      ['Ctrl + H', 'Vervangen'],
      ['Ctrl + A', 'Alles selecteren'],
    ],
  },
  {
    title: 'Opmaak',
    items: [
      ['Ctrl + B', 'Vet'],
      ['Ctrl + I', 'Cursief'],
      ['Ctrl + U', 'Onderstrepen'],
      ['Ctrl + K', 'Hyperlink invoegen'],
      ['Ctrl + Enter', 'Pagina-einde invoegen'],
      ['Ctrl + Spatie', 'Opmaak van selectie wissen (in editor)'],
    ],
  },
  {
    title: 'Beeld en controle',
    items: [
      ['Ctrl + + / Ctrl + −', 'In- en uitzoomen'],
      ['Ctrl + 0', 'Zoom 100%'],
      ['F7', 'Spellingscontrole openen'],
      ['Ctrl + Shift + G', 'Woordentelling'],
      ['Esc', 'Popover, zoekbalk of venster sluiten'],
      ['Ctrl + /', 'Dit sneltoetsenoverzicht'],
    ],
  },
];

export function ShortcutsDialog() {
  return (
    <Modal title="Sneltoetsen" subtitle="Op macOS gebruik je Cmd (⌘) in plaats van Ctrl." icon={<Keyboard size={17} />} size="xl" onClose={close} footer={<button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>}>
      <div className="form-grid" style={{ gap: 16 }}>
        {SHORTCUT_GROUPS.map((g) => (
          <div key={g.title} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px' }}>
            <div className="section-title" style={{ marginBottom: 8 }}>{g.title}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {g.items.map(([keys, desc]) => (
                <div key={keys} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="kbd" style={{ minWidth: 128, justifyContent: 'flex-start' }}>{keys}</span>
                  <span style={{ fontSize: 12.5 }}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 14 }}>
        Sneltoetsen werken ook in de Android-app en in de PWA, ook met een extern toetsenbord. Op Android is Ctrl+Enter een pagina-einde en Ctrl+S een handmatige opslag. Functies die conflicteren met browserhoofdletters worden waar mogelijk onderschept; als de browser een toetscombinatie niet doorgeeft, gebruik je het lint.
      </p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* About                                                               */
/* ------------------------------------------------------------------ */

export function AboutDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const [tab, setTab] = useState<'about' | 'features'>(payload?.tab === 'features' ? 'features' : 'about');
  const locked = useAppStore((s) => s.protection.enabled && s.protection.readOnly);
  return (
    <Modal
      title="Over OpenWrite"
      subtitle={`Versie ${APP_VERSION} · cross-platform tekstverwerker`}
      icon={<BadgeCheck size={17} />}
      size="lg"
      onClose={close}
      bodyClass="no-pad"
      footer={<button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>}
    >
      <Tabs value={tab} onChange={(v) => setTab(v as any)} tabs={[{ id: 'about', label: 'Over de app' }, { id: 'features', label: 'Functieoverzicht & status' }]} />
      <div style={{ padding: 18, overflowY: 'auto' }}>
        {tab === 'about' && (
          <div>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
              <div className="brand-mark" style={{ width: 52, height: 52, borderRadius: 15, fontSize: 30 }}>W</div>
              <div>
                <div style={{ fontSize: 20, fontWeight: 750, letterSpacing: '-0.02em' }}>{APP_NAME}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Een professionele, lokale tekstverwerker voor Windows, Android en moderne browsers.</div>
              </div>
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.65, marginBottom: 12 }}>
              OpenWrite is een complete tekstverwerker met een vertrouwde lintinterface, echte A4-pagina’s, Office Open XML (DOCX) import en export, PDF-export, professionele sjablonen, automatische inhoudsopgaven, voet- en eindnoten, bronvermeldingen, samenvoegingen, spellingcontrole met Hunspell-woordenlijsten en een optionele AI-assistent. Alle documenten worden standaard lokaal bewaard.
            </p>
            <div className="form-grid" style={{ gap: 10 }}>
              {[
                ['Techniek', 'React 18, TypeScript, Vite, Tailwind CSS, Zustand, Tiptap/ProseMirror, docx.js, JSZip, jsPDF, nspell, KaTeX, SheetJS.'],
                ['Windows & Android', 'Tauri 2 broncode en configuratie zijn meegeleverd (native dialogs, bestandsopslag, bestandsassociatie). De kant-en-klare installatiepakketten moeten met de Tauri- en Android-toolchain worden gebouwd; in de bouwomgeving waren geen Rust- of Android-SDK’s beschikbaar.'],
                ['Browser & PWA', 'Werkt in moderne browsers, installeerbaar als PWA met service worker, manifest, IndexedDB en offline werking.'],
                ['Open source componenten', 'Tiptap (MIT), docx.js (MIT), JSZip (MIT), jsPDF (MIT), nspell (MIT), KaTeX (MIT), Lucide (ISC), Hunspell-woordenlijsten (LGPL/MPL/CC-BY, zie licenties in public/dictionaries).'],
              ].map(([t, d]) => (
                <div key={t} style={{ padding: '11px 13px', border: '1px solid var(--border)', borderRadius: 11, background: 'var(--surface-2)' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 650, marginBottom: 3 }}>{t}</div>
                  <div className="hint" style={{ fontSize: 12 }}>{d}</div>
                </div>
              ))}
            </div>
            {locked && <div className="notice notice-warning" style={{ marginTop: 12 }}><Lock size={15} /><span>Dit document is vergrendeld voor bewerken. Ontgrendel het via Beveiligen of het slot in de statusbalk.</span></div>}
          </div>
        )}
        {tab === 'features' && (
          <div>
            <div className="notice" style={{ marginBottom: 12 }}>
              <Info size={15} />
              <span>Elke zichtbare knop in OpenWrite doet iets echts. Onderstaand overzicht maakt transparant welke functies volledig lokaal werken en waar beperkingen of toekomstige uitbreidingen gelden.</span>
            </div>
            {[
              {
                title: 'Volledig werkend in de app',
                badge: 'badge-success',
                items: [
                  'Tekstverwerken, opmaken (lettertype, kleuren, stijlen, lijsten, uitlijning, inspringing, tabs, randen en arcering), zoeken en vervangen, ongedaan maken/opnieuw.',
                  'A4/A3/A5/Letter/Legal en aangepast papier, oriëntatie, marges, watermerk, paginarand, paginakleur, regelnummers, verticale uitlijning, kop- en voetteksten met eerste/even pagina’s en automatische velden.',
                  'Live paginering met echte paginaovergangen, pagina- en sectie-einden, tabel- en afbeeldingsinvoeging, vormen, tekstvakken, pictogrammen, grafieken, handtekeningvelden, hyperlinks, symbolen en vergelijkingen (KaTeX).',
                  'Automatische inhoudsopgave met bijwerken, voet- en eindnoten, bronnenbeheer, citaten (APA/MLA/Chicago/IEEE), bibliografie, bijschriften, afbeeldings- en tabellenlijst, kruisverwijzingen en index.',
                  'Spellingcontrole met echte Hunspell-woordenlijsten (NL/EN), grammaticacontrole, thesaurus, woordentelling, taal, commentaar, wijzigingen bijhouden, accepteren/weigeren, vergelijken, toegankelijkheidscontrole.',
                  'Verzendlijsten: ontvangers beheren, CSV- en Excel-import, samenvoegvelden, voorbeeldresultaten en het genereren/exporteren van gepersonaliseerde DOCX- of PDF-documenten in een ZIP.',
                  'Echte DOCX-import en -export (OOXML), PDF-export, RTF- en TXT-import/export, 19 sjablonen plus eigen sjablonen, lokale bibliotheek, automatisch opslaan, versies en herstelpunten, PWA/offline, donker thema.',
                  'Optionele AI-assistent via een eigen OpenAI-compatibele provider, standaard uit en alleen na expliciete toestemming.',
                ],
              },
              {
                title: 'Gedeeltelijk of met aandachtspunten',
                badge: 'badge-warning',
                items: [
                  'Paginering in de live editor werkt op blokniveau: een heel lang blok (bijvoorbeeld een tabel met veel rijen) wordt niet in de editor over pagina’s gesplitst, maar in DOCX en PDF wel. Tabelrijen kunnen in de live weergave daardoor over de paginagrens doorlopen.',
                  'Kolommen worden toegepast in webweergave, DOCX-export en PDF-export; de live A4-paginaweergave toont één kolom.',
                  'Voetnoten staan onderaan de paginapagina in de relatief kleine ondermarge; bij zeer smalle marges kunnen ze inhoud overlappen. DOCX en PDF verwerken noten correct.',
                  'Bewerkte vormen, grafieken en tekeningen worden in DOCX als SVG/PNG of tekst opgenomen; complexe Office-vormen worden niet als bewerkbare Word-vormen geëxporteerd. SVG-afbeeldingen worden bij DOCX-export overgeslagen.',
                  'Grammaticacontrole en thesaurus zijn lokale, regelgebaseerde hulpmiddelen en geen volwaardige AI-taalcontrole zoals in commerciële pakketten.',
                  'RTF-import/export ondersteunt tekst, basisopmaak, koppen, lijsten en tabellen; afbeeldingen, noten en objecten niet.',
                  'DOCX-compatibiliteit is getest met synthetische OOXML-testbestanden en round-trips. Er is niet met de echte Microsoft Word- of LibreOffice-binary getest in deze omgeving.',
                ],
              },
              {
                title: 'Niet ingebouwd / toekomst',
                badge: 'badge',
                items: [
                  'Geen ingebouwde cloudopslagprovider: de opslaglaag is voorbereid op uitbreiding, maar standaard wordt lokaal opgeslagen en gedeeld via het systeemdeelmenu of exportbestanden.',
                  'Geen real-time samenwerking of meerdere gelijktijdige bewerkers.',
                  'Geen native Windows- of Android-installatiepakketten in deze levering: de Tauri 2-broncode en configuratie zijn aanwezig, maar de binaire pakketten vereisen een build met Rust en Android Studio/Gradle op een geschikte machine.',
                  'Geen PDF-import (PDF’s worden geëxporteerd, niet geïmporteerd).',
                ],
              },
            ].map((sec) => (
              <div key={sec.title} style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
                  <span className={`badge ${sec.badge}`}>{sec.title}</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {sec.items.map((it, i) => (
                    <li key={i} style={{ fontSize: 12.5, lineHeight: 1.55 }}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Word count                                                          */
/* ------------------------------------------------------------------ */

export function WordCountDialog() {
  const stats = useAppStore((s) => s.stats);
  const pageCount = useAppStore((s) => s.pageCount);
  const notes = useAppStore((s) => s.notes);
  const selectionText = useAppStore((s) => s.selectionText);
  const selWords = countWordsInText(selectionText);
  const cards = [
    ['Woorden', stats.words.toLocaleString('nl-NL')],
    ['Tekens (met spaties)', stats.characters.toLocaleString('nl-NL')],
    ['Tekens (zonder spaties)', stats.charactersNoSpaces.toLocaleString('nl-NL')],
    ['Alinea’s', stats.paragraphs.toLocaleString('nl-NL')],
    ['Pagina’s', String(pageCount)],
    ['Leestijd', `${stats.readingMinutes} min`],
  ];
  return (
    <Modal title="Woordentelling" subtitle="Telling van het hele document" icon={<Hash size={17} />} size="md" onClose={close} footer={<button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>}>
      <div className="form-grid-3" style={{ gap: 9 }}>
        {cards.map(([k, v]) => (
          <div key={k} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 11, padding: '12px 13px' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>{k}</div>
            <div style={{ fontSize: 21, fontWeight: 750, letterSpacing: '-0.02em', marginTop: 2 }}>{v}</div>
          </div>
        ))}
      </div>
      <div className="notice" style={{ marginTop: 14 }}>
        <Info size={15} />
        <span>De telling is inclusief {notes.length} voet- en eindnoot/noten en exclusief kop- en voetteksten. {notes.length > 0 ? 'Noottekst telt mee in het woordaantal.' : ''}</span>
      </div>
      {selectionText.trim() && (
        <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
          <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4 }}>Geselecteerde tekst</div>
          <div style={{ fontSize: 12.5 }}>{selWords.toLocaleString('nl-NL')} woorden · {selectionText.length.toLocaleString('nl-NL')} tekens</div>
          <div className="hint" style={{ marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>“{selectionText.slice(0, 120)}{selectionText.length > 120 ? '…' : ''}”</div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Language                                                            */
/* ------------------------------------------------------------------ */

export function LanguageDialog() {
  const language = useAppStore((s) => s.settings.language);
  const spell = useAppStore((s) => s.spell);
  const [value, setValue] = useState(language);
  const apply = () => {
    const st = useAppStore.getState();
    st.updatePackage({ settings: { ...st.settings, language: value } });
    st.setSpell({ language: value, status: 'idle', issues: [] });
    st.pushToast('success', `Documenttaal ingesteld op ${value === 'nl-NL' ? 'Nederlands (Nederland)' : value === 'en-GB' ? 'English (UK)' : 'English (US)'}. De spelling wordt opnieuw gecontroleerd.`);
    close();
  };
  return (
    <Modal
      title="Taal"
      subtitle="Taalinstellingen voor spelling- en grammaticacontrole"
      icon={<BookOpen size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={apply}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Documenttaal">
          <select className="select" value={value} onChange={(e) => setValue(e.target.value as any)} data-autofocus>
            <option value="nl-NL">Nederlands (Nederland)</option>
            <option value="en-US">English (United States)</option>
            <option value="en-GB">English (United Kingdom)</option>
          </select>
        </Field>
        <div className="notice">
          <BookOpen size={15} />
          <span>
            OpenWrite gebruikt echte Hunspell-woordenlijsten (uitbreidbaar via de bestanden in <code>public/dictionaries</code>). De woordenlijsten worden lokaal geladen en werken offline. Huidige status: <strong>{spell.status === 'ready' ? 'geladen' : spell.status === 'loading' ? 'laden' : spell.status === 'error' ? 'niet geladen' : 'nog niet gecontroleerd'}</strong>. Eigen woorden: {spell.customWords.length}, genegeerde woorden: {spell.ignored.length}.
          </span>
        </div>
        <p className="hint">De spelling wordt automatisch gecontroleerd terwijl je typt. Fouten krijgen een rode golvende onderstreping. Open Controleren → Spelling voor suggesties, toevoegen aan de woordenlijst of negeren.</p>
      </div>
    </Modal>
  );
}

void Row;
void FileCheck2;
void Save;
