import { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Accessibility,
  Bot,
  Check,
  Code2,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Loader2,
  Lock,
  Mail,
  MessageSquarePlus,
  MessagesSquare,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useAppStore, packageFromState } from '../../store/useAppStore';
import { Modal, Field, Tabs, Switch, EmptyState, fmtDate } from '../ui';
import { deleteComment, ed, getEditorOutline, refreshLabels, syncRuntimeFromStore, toggleCommentResolved } from '../../lib/actions';
import { addComment as addCommentAction } from '../../lib/actions';
import { docJsonToHtml, docToText, uniqId } from '../../lib/editorUtils';
import { loadDictionary, findSpellingIssues, applySpellDecorations, findGrammarIssues, type GrammarIssue } from '../../lib/spellcheck';
import { lookupSynonyms, thesaurusSize } from '../../lib/thesaurus';
import { checkAccessibility, type AccessibilityIssue } from '../../lib/accessibility';
import { diffWords } from '../../lib/diff';
import { AI_ACTIONS, runAiAction, validateAiConfig, type AIAction } from '../../lib/ai';
import { RECIPIENT_FIELDS, SAMPLE_RECIPIENTS, emptyRecipient, hasMergeFields, parseSpreadsheet, personalizePackage, recordsToCsv, tableToRecipients } from '../../lib/mailMerge';
import { exportDocx } from '../../lib/docx/export';
import { exportPdf } from '../../lib/pdf';
import { exportPdfAction, printDocument, removeProtection, enableProtection, unlockProtection, saveCustomTemplateAction, discardRecoveryAction } from '../../lib/fileActions';
import { parseOpenedFile } from '../../lib/fileService';
import { openFileNative, pickFileBrowser, readFileBytes, saveFileNative } from '../../lib/fileIO';
import { getMarginsPx, getPageDimensionsPx, PAGE_GAP } from '../../lib/defaults';
import { noteNumber, resolveDocFieldsInJson } from '../../lib/runtime';
import type { CommentItem, DocJSON, DocNode, HeadersFooters, Recipient } from '../../types';

const close = () => useAppStore.getState().closeModal();
const toast = (kind: any, message: string) => useAppStore.getState().pushToast(kind, message);
function makeDoc() {
  const e = ed();
  if (!e) return;
  useAppStore.getState().updateFromEditor(e.getJSON() as any, { outline: getEditorOutline(e) });
}
function jumpTo(from: number, to = from) {
  const e = ed();
  if (!e) return;
  try {
    e.chain().focus().setTextSelection({ from: Math.max(1, from), to: Math.max(from, Math.min(to, e.state.doc.content.size)) }).run();
    const node = e.view.domAtPos(Math.max(1, from)).node;
    const el = (node.nodeType === 1 ? (node as HTMLElement) : node.parentElement) || null;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch { /* ignore */ }
}
function plainInsert(text: string, replaceSelection: boolean) {
  const e = ed();
  if (!e) return;
  const blocks = text.split(/\n+/).map((line) => (line.trim() ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' }));
  const { from, to, empty } = e.state.selection;
  if (replaceSelection && !empty) e.chain().focus().insertContentAt({ from, to }, blocks).run();
  else e.chain().focus().insertContent(blocks).run();
  makeDoc();
}

/* ================================================================== */
/* Mail merge wizard                                                   */
/* ================================================================== */

function mergeFieldInsert(field: string) {
  const e = ed();
  if (!e) return;
  e.chain().focus().insertContent({ type: 'mergeField', attrs: { field } }).run();
  syncRuntimeFromStore();
  refreshLabels({ merge: true, fields: true, notes: true });
  makeDoc();
  toast('success', `Samenvoegveld «${field}» ingevoegd.`);
}

export function MailMergeDialog({ initialTab = 'fields', autoImport = false }: { initialTab?: 'fields' | 'recipients' | 'import' | 'generate'; autoImport?: boolean }) {
  const [tab, setTab] = useState<'fields' | 'recipients' | 'import' | 'generate'>(initialTab);
  const recipients = useAppStore((s) => s.recipients);
  const mergePreview = useAppStore((s) => s.mergePreview);
  const mergeIndex = useAppStore((s) => s.mergeIndex);
  const docTick = useAppStore((s) => s.doc);
  const setRecipients = useAppStore((s) => s.setRecipients);
  const setMergePreview = useAppStore((s) => s.setMergePreview);
  const [importPreview, setImportPreview] = useState<{ headers: string[]; rows: string[][]; fileName: string } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState('');
  const [output, setOutput] = useState<'docx' | 'pdf'>('docx');
  const autoRan = useRef(false);
  void docTick;
  const pkg = packageFromState(useAppStore.getState());
  const fieldPresent = useMemo(() => hasMergeFields(pkg.doc), [docTick]);

  const chooseImport = async () => {
    setImportError(null);
    try {
      const files = await pickFileBrowser('.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', false);
      const file = files[0];
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) { setImportError('Het bestand is groter dan 15 MB. Splits de gegevensbron in kleinere bestanden.'); return; }
      const bytes = await readFileBytes(file);
      const parsed = await parseSpreadsheet(bytes, file.name);
      if (!parsed.headers.length || !parsed.rows.length) { setImportError('Geen gegevens gevonden. Zorg dat de eerste rij kolomkoppen bevat en er minstens één datarij is.'); return; }
      setImportPreview({ ...parsed, fileName: file.name });
    } catch (err: any) {
      setImportError(err?.message || 'Het bestand kon niet worden gelezen.');
    }
  };

  useEffect(() => {
    if (autoImport && !autoRan.current) {
      autoRan.current = true;
      chooseImport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyImport = () => {
    if (!importPreview) return;
    const list = tableToRecipients(importPreview.headers, importPreview.rows);
    if (!list.length) { setImportError('Geen geldige ontvangers gevonden.'); return; }
    setRecipients(list);
    setMergePreview(false, 0);
    setTab('recipients');
    setImportPreview(null);
    toast('success', `${list.length} ontvanger${list.length === 1 ? '' : 's'} geïmporteerd uit ${importPreview.fileName}.`);
  };

  const updateRecipient = (id: string, key: string, value: string) => {
    setRecipients(recipients.map((r) => (r.id === id ? { ...r, [key]: value } : r)));
  };
  const addRecipient = () => setRecipients([...recipients, { ...emptyRecipient(), id: uniqId('rcp') }]);
  const removeRecipient = (id: string) => setRecipients(recipients.filter((r) => r.id !== id));

  const saveCsv = async () => {
    if (!recipients.length) return;
    const bytes = new TextEncoder().encode(recordsToCsv(recipients));
    const res = await saveFileNative({ suggestedName: 'ontvangers.csv', bytes, mime: 'text/csv;charset=utf-8', filter: 'any', description: 'CSV-bestand' });
    if (!res.cancelled) toast('success', `Ontvangers geëxporteerd als “${res.name}”.`);
  };

  const generate = async () => {
    if (!recipients.length) { toast('warning', 'Voeg eerst ontvangers toe.'); return; }
    setGenerating(true);
    setProgress('Voorbereiden…');
    try {
      const basePkg = packageFromState(useAppStore.getState());
      const zip = new JSZip();
      const usedNames = new Set<string>();
      for (let i = 0; i < recipients.length; i++) {
        const person = recipients[i];
        setProgress(`Document ${i + 1} van ${recipients.length} maken voor ${person.naam || 'ontvanger'}…`);
        const merged = personalizePackage(basePkg, person, i);
        let bytes: Uint8Array;
        let fileName: string;
        if (output === 'docx') {
          const out = await exportDocx(merged);
          bytes = out.bytes;
          fileName = out.fileName;
        } else {
          const out = await exportPdf(merged);
          bytes = out.bytes;
          fileName = out.fileName;
        }
        let unique = fileName.replace(/[\\/:*?"<>|]+/g, '-');
        let n = 2;
        while (usedNames.has(unique.toLowerCase())) {
          unique = unique.replace(/(\.[a-z0-9]+)$/i, ` (${n})$1`);
          n += 1;
        }
        usedNames.add(unique.toLowerCase());
        zip.file(unique, bytes);
      }
      setProgress('ZIP-bestand maken…');
      const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
      const zipName = `${basePkg.name.replace(/\.(wrdpro|docx)$/i, '').replace(/[\\/:*?"<>|]+/g, '-')} - samenvoeging (${recipients.length}).zip`;
      const res = await saveFileNative({ suggestedName: zipName, bytes: zipBytes, mime: 'application/zip', filter: 'any', description: 'ZIP-archief' });
      if (res.cancelled) { setProgress('Opslaan geannuleerd.'); return; }
      setProgress(`Klaar: ${recipients.length} ${output.toUpperCase()}-document${recipients.length === 1 ? '' : 'en'} opgeslagen als “${res.name}”.`);
      toast('success', `${recipients.length} gepersonaliseerde documenten gegenereerd en als ZIP opgeslagen.`);
    } catch (err: any) {
      setProgress('');
      toast('error', `Genereren mislukt: ${err?.message || 'onbekende fout'}`);
    } finally {
      setGenerating(false);
    }
  };

  const previewPerson = recipients[mergeIndex] || recipients[0];

  return (
    <Modal
      title="Verzendlijsten — samenvoegen"
      subtitle="Beheer ontvangers, importeer gegevens en genereer gepersonaliseerde documenten."
      icon={<Mail size={17} />}
      size="xl"
      onClose={close}
      bodyClass="no-pad"
      footer={
        <>
          <span className="hint left">{recipients.length} ontvanger{recipients.length === 1 ? '' : 's'} · {tab === 'generate' ? 'Documenten worden lokaal opgebouwd.' : 'Gegevens blijven lokaal.'}</span>
          <button type="button" className="btn" onClick={close}>Sluiten</button>
        </>
      }
    >
      <Tabs value={tab} onChange={(v) => setTab(v as any)} tabs={[{ id: 'fields', label: 'Velden & voorbeeld' }, { id: 'recipients', label: `Ontvangers (${recipients.length})` }, { id: 'import', label: 'Gegevensbron importeren' }, { id: 'generate', label: 'Documenten genereren' }]} />
      <div style={{ padding: 18, overflowY: 'auto' }}>
        {tab === 'fields' && (
          <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            <div>
              <div className="section-title" style={{ marginBottom: 8 }}>Samenvoegvelden invoegen</div>
              <p className="hint" style={{ marginBottom: 9 }}>Plaats de cursor in het document en klik op een veld. Het veld verschijnt als «Veldnaam» en wordt bij het genereren vervangen door de gegevens van elke ontvanger.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                {RECIPIENT_FIELDS.map((f) => (
                  <button key={f.key} type="button" className="btn btn-sm" onClick={() => mergeFieldInsert(f.key)} title={`Samenvoegveld «${f.label}» invoegen`}>+ {f.label}</button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {[['Naam', '«Naam»'], ['Aanhef', '«Aanhef»'], ['Plaats', '«Plaats»']].map(([label, field]) => (
                  <button key={label} type="button" className="btn btn-sm btn-primary" onClick={() => mergeFieldInsert(label as string)}>{field} invoegen</button>
                ))}
              </div>
              {!fieldPresent && <div className="notice notice-warning"><TriangleAlert size={15} /><span>Dit document bevat nog geen samenvoegvelden. Voeg ze hierboven in, bijvoorbeeld een aanhef en «Naam», en kom terug om te genereren.</span></div>}
              {fieldPresent && <div className="notice notice-success"><Check size={15} /><span>Het document bevat samenvoegvelden. Schakel hiernaast voorbeeldresultaten in om te zien hoe de tekst voor een ontvanger wordt.</span></div>}
            </div>
            <div>
              <div className="section-title" style={{ marginBottom: 8 }}>Voorbeeldresultaten</div>
              <div className="form-row" style={{ justifyContent: 'space-between', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>Voorbeeld bekijken</div>
                  <div className="hint">Toont de waarden van één ontvanger in het document.</div>
                </div>
                <Switch checked={mergePreview} onChange={(v) => { if (v && !recipients.length) { toast('info', 'Voeg eerst ontvangers toe.'); setTab('recipients'); return; } setMergePreview(v, mergeIndex); }} label="Voorbeeld bekijken" />
              </div>
              {recipients.length === 0 ? (
                <div className="notice"><span>Er zijn nog geen ontvangers. Importeer een CSV- of Excel-bestand of voeg ontvangers handmatig toe.</span></div>
              ) : (
                <>
                  <div className="form-row" style={{ marginBottom: 8 }}>
                    <button type="button" className="btn btn-sm" disabled={mergeIndex <= 0} onClick={() => setMergePreview(true, mergeIndex - 1)}>Vorige</button>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>Ontvanger {Math.min(recipients.length, mergeIndex + 1)} van {recipients.length}</span>
                    <button type="button" className="btn btn-sm" disabled={mergeIndex >= recipients.length - 1} onClick={() => setMergePreview(true, mergeIndex + 1)}>Volgende</button>
                  </div>
                  {previewPerson && (
                    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-2)' }}>
                      <div style={{ fontWeight: 650, fontSize: 13, marginBottom: 3 }}>{previewPerson.naam || '—'}</div>
                      <div className="hint" style={{ lineHeight: 1.55 }}>
                        {[previewPerson.aanhef, previewPerson.bedrijf, previewPerson.adres, `${previewPerson.postcode || ''} ${previewPerson.plaats || ''}`.trim(), previewPerson.email].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  )}
                </>
              )}
              <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setTab('generate')}><FileDown size={14} /> Naar documenten genereren</button>
            </div>
          </div>
        )}

        {tab === 'recipients' && (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>
              <button type="button" className="btn btn-sm btn-primary" onClick={addRecipient}><UserPlus size={14} /> Ontvanger toevoegen</button>
              <button type="button" className="btn btn-sm" onClick={chooseImport}><Upload size={14} /> CSV / Excel importeren</button>
              <button type="button" className="btn btn-sm" onClick={() => { const existing = new Set(recipients.map((r) => `${r.naam}|${r.email}`)); const extra = SAMPLE_RECIPIENTS.filter((r) => !existing.has(`${r.naam}|${r.email}`)); setRecipients([...recipients, ...extra]); toast('success', `${extra.length} voorbeeldontvanger(s) toegevoegd.`); }}><Plus size={14} /> Voorbeeldontvangers toevoegen</button>
              <button type="button" className="btn btn-sm" onClick={saveCsv} disabled={!recipients.length}><Download size={14} /> CSV opslaan</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => { if (recipients.length && window.confirm('Alle ontvangers verwijderen?')) { setRecipients([]); setMergePreview(false, 0); } }} disabled={!recipients.length}><Trash2 size={14} /> Alles wissen</button>
            </div>
            {importError && <div className="notice notice-danger" style={{ marginBottom: 10 }}><TriangleAlert size={15} /><span>{importError}</span></div>}
            {recipients.length === 0 ? (
              <EmptyState icon={<Mail size={22} />} title="Nog geen ontvangers" text="Voeg handmatig een ontvanger toe, voeg voorbeeldontvangers toe of importeer een CSV- of Excel-bestand met kolomkoppen in de eerste rij." />
            ) : (
              <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 640 }}>
                  <thead>
                    <tr style={{ background: 'var(--surface-2)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      {['Naam', 'Bedrijf', 'Plaats', 'E-mail', 'Aanhef', ''].map((h) => <th key={h} style={{ padding: '8px 9px', fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap' }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {recipients.map((r) => (
                      <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}>
                        {(['naam', 'bedrijf', 'plaats', 'email', 'aanhef'] as const).map((k) => (
                          <td key={k} style={{ padding: '4px 5px' }}>
                            <input className="input" style={{ height: 28, fontSize: 12, minWidth: k === 'naam' || k === 'email' || k === 'aanhef' ? 130 : 92 }} value={r[k] || ''} aria-label={`${k} van ontvanger`} onChange={(e) => updateRecipient(r.id, k, e.target.value)} />
                          </td>
                        ))}
                        <td style={{ padding: '4px 6px', textAlign: 'right' }}>
                          <button type="button" className="icon-btn" style={{ width: 26, height: 26, color: 'var(--danger)' }} title="Ontvanger verwijderen" aria-label="Ontvanger verwijderen" onClick={() => removeRecipient(r.id)}><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="hint" style={{ marginTop: 9 }}>De kolommen Naam, Bedrijf, Adres, Postcode, Plaats, E-mail en Aanhef worden herkend bij CSV- en Excel-import. Extra kolommen uit het bestand blijven bewaard en zijn via Samenvoegveld te gebruiken.</p>
          </div>
        )}

        {tab === 'import' && (
          <div className="form-stack">
            <div className="bs-grid">
              <button type="button" className="bs-card" onClick={chooseImport}>
                <div className="bs-card-icon"><Upload size={19} /></div>
                <div>
                  <div className="bs-card-title">CSV- of Excel-bestand kiezen</div>
                  <div className="bs-card-desc">Ondersteunt .csv (komma, puntkomma of tab), .xlsx en .xls. De eerste rij bevat kolomkoppen.</div>
                </div>
              </button>
              <button type="button" className="bs-card" onClick={() => setImportPreview({ headers: ['naam', 'bedrijf', 'adres', 'postcode', 'plaats', 'email', 'aanhef'], rows: SAMPLE_RECIPIENTS.map((r) => [r.naam, r.bedrijf, r.adres, r.postcode, r.plaats, r.email, r.aanhef]), fileName: 'Voorbeeldontvangers' })}>
                <div className="bs-card-icon"><FileSpreadsheet size={19} /></div>
                <div>
                  <div className="bs-card-title">Voorbeeldgegevens gebruiken</div>
                  <div className="bs-card-desc">Laad {SAMPLE_RECIPIENTS.length} voorbeeldontvangers om samenvoegen direct uit te proberen.</div>
                </div>
              </button>
            </div>
            {importError && <div className="notice notice-danger"><TriangleAlert size={15} /><span>{importError}</span></div>}
            {importPreview && (
              <div>
                <div className="form-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 650 }}>{importPreview.fileName} — {importPreview.rows.length} rij(en), {importPreview.headers.length} kolom(men)</div>
                  <button type="button" className="btn btn-primary btn-sm" onClick={applyImport}><Check size={14} /> {importPreview.rows.length} ontvangers importeren</button>
                </div>
                <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead><tr style={{ background: 'var(--surface-2)' }}>{importPreview.headers.map((h, i) => <th key={i} style={{ padding: '7px 8px', textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead>
                    <tbody>{importPreview.rows.slice(0, 5).map((row, ri) => <tr key={ri} style={{ borderTop: '1px solid var(--border)' }}>{row.map((c, ci) => <td key={ci} style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{c || '—'}</td>)}</tr>)}</tbody>
                  </table>
                </div>
                {importPreview.rows.length > 5 && <p className="hint" style={{ marginTop: 6 }}>Voorbeeld toont de eerste 5 rijen. Alle {importPreview.rows.length} rijen worden geïmporteerd.</p>}
              </div>
            )}
            <div className="notice"><ShieldCheck size={15} /><span>De gegevensbron wordt lokaal in het geheugen verwerkt en niet geüpload. Bestanden groter dan 15 MB worden geweigerd.</span></div>
          </div>
        )}

        {tab === 'generate' && (
          <div className="form-stack" style={{ maxWidth: 660 }}>
            <div className="notice">
              <span>Elke ontvanger krijgt een eigen document waarin alle samenvoegvelden zijn vervangen door de bijbehorende gegevens. De kop- en voetteksten, noten en lay-out blijven behouden. De documenten worden als ZIP-archief opgeslagen.</span>
            </div>
            {!fieldPresent && <div className="notice notice-warning"><TriangleAlert size={15} /><span>Het document bevat geen samenvoegvelden. Voeg ze eerst toe via het tabblad ‘Velden & voorbeeld’.</span></div>}
            <Field label="Uitvoerformaat">
              <select className="select" value={output} onChange={(e) => setOutput(e.target.value as any)} disabled={generating}>
                <option value="docx">DOCX — Word-documenten (aanbevolen)</option>
                <option value="pdf">PDF — vectordocumenten</option>
              </select>
            </Field>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 11, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
              <FileCheck2 size={20} style={{ color: 'var(--accent)' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 650 }}>{recipients.length} gepersonaliseerde {output === 'docx' ? 'DOCX' : 'PDF'}-document{recipients.length === 1 ? '' : 'en'}</div>
                <div className="hint">{fieldPresent ? 'Samenvoegvelden worden vervangen.' : 'Geen samenvoegvelden gevonden; documenten worden ongewijzigd gekopieerd.'} {recipients.length > 60 ? 'Bij veel ontvangers kan het genereren even duren.' : ''}</div>
              </div>
            </div>
            <div className="form-row">
              <button type="button" className="btn btn-primary btn-lg" onClick={generate} disabled={generating || !recipients.length}>
                {generating ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} {generating ? 'Bezig met genereren…' : 'Documenten genereren en als ZIP opslaan'}
              </button>
              {!recipients.length && <button type="button" className="btn" onClick={() => setTab('recipients')}>Ontvangers toevoegen</button>}
            </div>
            {progress && <div className="notice" role="status"><span>{progress}</span></div>}
            <p className="hint">De ZIP bevat één bestand per ontvanger, met de naam van de ontvanger in de bestandsnaam. Bestandsnamen worden ontdaan van ongeldige tekens.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Spelling                                                            */
/* ================================================================== */

async function recomputeSpell(): Promise<void> {
  const st = useAppStore.getState();
  const e = ed();
  if (!e) return;
  try {
    st.setSpell({ status: 'loading' });
    const { spell } = await loadDictionary(st.settings.language);
    const cur = useAppStore.getState();
    const issues = findSpellingIssues(e, spell, { customWords: cur.spell.customWords, ignored: cur.spell.ignored });
    applySpellDecorations(e, issues);
    useAppStore.getState().setSpell({ status: 'ready', issues, language: cur.settings.language });
  } catch {
    useAppStore.getState().setSpell({ status: 'error', issues: [] });
  }
}

export function SpellDialog() {
  const spell = useAppStore((s) => s.spell);
  const language = useAppStore((s) => s.settings.language);
  const addCustomWord = useAppStore((s) => s.addCustomWord);
  const ignoreWord = useAppStore((s) => s.ignoreWord);
  useEffect(() => {
    recomputeSpell();
  }, [language]);
  const applySuggestion = (from: number, to: number, suggestion: string) => {
    const e = ed();
    if (!e) return;
    e.chain().focus().setTextSelection({ from, to }).insertContent(suggestion).run();
    makeDoc();
    recomputeSpell();
  };
  return (
    <Modal
      title="Spellingscontrole"
      subtitle={`Hunspell-woordenlijst · ${language === 'nl-NL' ? 'Nederlands (Nederland)' : language === 'en-GB' ? 'English (UK)' : 'English (US)'}`}
      icon={<Check size={17} />}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { close(); useAppStore.getState().openModal('language'); }}>Taal wijzigen</button>
          <button type="button" className="btn" onClick={() => recomputeSpell()} disabled={spell.status === 'loading'}><RefreshCw size={14} /> Opnieuw controleren</button>
          <button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>
        </>
      }
    >
      {spell.status === 'loading' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 18, color: 'var(--text-muted)' }}><Loader2 size={18} className="animate-spin" /> Woordenlijst laden en document controleren…</div>
      )}
      {spell.status === 'error' && (
        <div className="notice notice-danger"><TriangleAlert size={16} /><span>De Hunspell-woordenlijst kon niet worden geladen. Start de app via de webserver of PWA zodat <code>/dictionaries</code> beschikbaar is, en probeer opnieuw.</span></div>
      )}
      {spell.status === 'ready' && spell.issues.length === 0 && (
        <div className="notice notice-success"><Check size={16} /><span>Geen spelfouten gevonden. Eigen woorden: {spell.customWords.length} · genegeerde woorden: {spell.ignored.length}.</span></div>
      )}
      {spell.status === 'ready' && spell.issues.length > 0 && (
        <>
          <div className="notice" style={{ marginBottom: 12 }}><span><strong>{spell.issues.length} mogelijk{spell.issues.length === 1 ? 'e spelfout' : 'e spelfouten'}.</strong> Klik op een suggestie om deze toe te passen, voeg een correct woord toe aan je persoonlijke woordenlijst of negeer het woord.</span></div>
          <div className="issue-list" style={{ maxHeight: 400, overflowY: 'auto' }}>
            {spell.issues.map((issue, i) => (
              <div key={`${issue.from}-${i}`} className="issue-row" style={{ flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                  <button type="button" onClick={() => jumpTo(issue.from, issue.to)} className="issue-title" style={{ color: 'var(--danger)', background: 'transparent', border: 'none', padding: 0, textDecoration: 'underline dotted', cursor: 'pointer' }}>{issue.word}</button>
                  <span className="hint" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{issue.context}</span>
                  <button type="button" className="btn btn-sm" onClick={() => addCustomWord(issue.word)}><Plus size={13} /> Woordenlijst</button>
                  <button type="button" className="btn btn-sm" onClick={() => ignoreWord(issue.word)}><EyeOff size={13} /> Negeren</button>
                </div>
                {issue.suggestions.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {issue.suggestions.map((s) => <button key={s} type="button" className="btn btn-sm" onClick={() => applySuggestion(issue.from, issue.to, s)}>{s}</button>)}
                  </div>
                ) : <span className="hint">Geen suggesties. Controleer de spelling handmatig.</span>}
              </div>
            ))}
          </div>
        </>
      )}
      <p className="hint" style={{ marginTop: 12 }}>De spellingcontrole gebruikt echte Hunspell-woordenlijsten (nl_NL en en_US/en_GB) uit de map <code>public/dictionaries</code>. Je kunt extra woorden toevoegen via ‘Woordenlijst’; die worden lokaal bewaard. De controle werkt volledig offline.</p>
    </Modal>
  );
}

/* ================================================================== */
/* Grammar                                                             */
/* ================================================================== */

export function GrammarDialog() {
  const language = useAppStore((s) => s.settings.language);
  const [issues, setIssues] = useState<GrammarIssue[]>([]);
  const run = () => {
    const e = ed();
    setIssues(e ? findGrammarIssues(e, language) : []);
  };
  useEffect(() => { run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [language]);
  const fix = (issue: GrammarIssue) => {
    const e = ed();
    if (!e || !issue.replacement) return;
    e.chain().focus().setTextSelection({ from: issue.from, to: issue.to }).insertContent(issue.replacement).run();
    makeDoc();
    setTimeout(run, 40);
  };
  return (
    <Modal
      title="Grammaticacontrole"
      subtitle="Lokale controle op veelvoorkomende fouten in Nederlandse en Engelse tekst"
      icon={<FileCheck2 size={17} />}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={run}><RefreshCw size={14} /> Opnieuw controleren</button>
          <button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>
        </>
      }
    >
      <div className="notice" style={{ marginBottom: 12 }}>
        <span>Deze controle gebruikt lokale regels voor dubbele spaties, verkeerde spaties bij leestekens, dubbele woorden en hoofdletters aan het begin van zinnen. Het is een aanvulling op de spellingcontrole, geen volwaardige AI-grammaticacontrole.</span>
      </div>
      {issues.length === 0 ? (
        <div className="notice notice-success"><Check size={16} /><span>Geen aandachtspunten gevonden met de huidige regels.</span></div>
      ) : (
        <div className="issue-list" style={{ maxHeight: 380, overflowY: 'auto' }}>
          {issues.map((issue, i) => (
            <div key={`${issue.from}-${i}`} className="issue-row" style={{ alignItems: 'flex-start' }}>
              <span className="issue-dot warning" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="issue-title">{issue.message}</div>
                <button type="button" onClick={() => jumpTo(issue.from, issue.to)} style={{ display: 'block', textAlign: 'left', background: 'transparent', border: 'none', padding: 0, marginTop: 3, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }} title="Ga naar deze plek">…{issue.excerpt}…</button>
                {issue.replacement !== undefined && <div style={{ fontSize: 12, marginTop: 4 }}>Voorstel: <strong>{issue.replacement === ' ' ? 'één spatie' : issue.replacement}</strong></div>}
              </div>
              {issue.replacement !== undefined && <button type="button" className="btn btn-sm" onClick={() => fix(issue)}><Check size={13} /> Herstellen</button>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ================================================================== */
/* Thesaurus                                                           */
/* ================================================================== */

export function ThesaurusDialog() {
  const selection = useAppStore((s) => s.selectionText);
  const initial = selection.trim().split(/\s+/)[0] || '';
  const [word, setWord] = useState(initial);
  const [query, setQuery] = useState(initial);
  const synonyms = useMemo(() => lookupSynonyms(query), [query]);
  const applySynonym = (syn: string) => {
    const e = ed();
    if (!e) return;
    const { from, to, empty } = e.state.selection;
    if (!empty && selection.trim().toLowerCase() === query.trim().toLowerCase()) {
      e.chain().focus().insertContentAt({ from, to }, syn).run();
    } else {
      e.chain().focus().insertContent(syn).run();
    }
    makeDoc();
    toast('success', `“${syn}” ingevoegd.`);
    close();
  };
  return (
    <Modal
      title="Synoniemen"
      subtitle={`Lokale thesaurus met ${thesaurusSize()} trefwoorden (Nederlands en Engels)`}
      icon={<Sparkles size={17} />}
      size="md"
      onClose={close}
      footer={<button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>}
    >
      <div className="form-stack">
        <div className="form-row">
          <input className="input" data-autofocus value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setQuery(word.trim().toLowerCase()); }} placeholder="Typ een woord…" aria-label="Zoekwoord" />
          <button type="button" className="btn btn-primary" onClick={() => setQuery(word.trim().toLowerCase())}>Zoeken</button>
        </div>
        {query && synonyms.length === 0 && <div className="notice"><span>Geen synoniemen gevonden voor “{query}”. De ingebouwde thesaurus is beperkt tot veelvoorkomende woorden; probeer een ander woord of gebruik de optionele AI-assistent.</span></div>}
        {synonyms.length > 0 && (
          <>
            <div>
              <div className="label">Synoniemen voor “{query}”</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {synonyms.map((s) => <button key={s} type="button" className="btn" onClick={() => applySynonym(s)} title={`“${s}” invoegen`}>{s}</button>)}
              </div>
            </div>
            <p className="hint">{selection.trim() && selection.trim().toLowerCase().split(/\s+/)[0] === query ? 'Klik op een synoniem om de geselecteerde tekst te vervangen.' : 'Klik op een synoniem om het op de cursorpositie in te voegen.'} De thesaurus werkt volledig offline.</p>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Comments                                                            */
/* ================================================================== */

export function CommentDialog() {
  const selection = useAppStore((s) => s.selectionText);
  const [text, setText] = useState('');
  const submit = () => {
    if (!text.trim()) { toast('warning', 'Schrijf eerst een opmerking.'); return; }
    if (!selection.trim()) { toast('warning', 'Selecteer eerst tekst in het document waarop je commentaar wilt plaatsen.'); return; }
    addCommentAction(text);
    close();
  };
  return (
    <Modal
      title="Nieuw commentaar"
      subtitle="Plaats een opmerking bij de geselecteerde tekst"
      icon={<MessageSquarePlus size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={submit}><Check size={15} /> Commentaar toevoegen</button>
        </>
      }
    >
      <div className="form-stack">
        {selection.trim() ? (
          <div style={{ background: 'var(--surface-3)', borderLeft: '3px solid var(--accent)', borderRadius: 6, padding: '8px 11px', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
            “{selection.length > 260 ? `${selection.slice(0, 260)}…` : selection}”
          </div>
        ) : (
          <div className="notice notice-warning"><TriangleAlert size={15} /><span>Er is nog geen tekst geselecteerd. Sluit dit venster, selecteer de tekst in het document en open Controleren → Nieuw commentaar opnieuw.</span></div>
        )}
        <Field label="Opmerking">
          <textarea className="textarea" data-autofocus rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Typ je opmerking of vraag…" />
        </Field>
      </div>
    </Modal>
  );
}

function jumpToComment(id: string) {
  const e = ed();
  if (!e) return;
  let found: { from: number; to: number } | null = null;
  e.state.doc.descendants((node, pos) => {
    if (found || !node.isText) return;
    if (node.marks.some((m) => m.type.name === 'comment' && m.attrs.id === id)) found = { from: pos, to: pos + node.nodeSize };
  });
  if (found) jumpTo((found as any).from, (found as any).to);
  else toast('info', 'De gemarkeerde tekst van dit commentaar is niet meer in het document aanwezig.');
}

export function CommentsDialog() {
  const comments = useAppStore((s) => s.comments);
  return (
    <Modal
      title="Alle commentaar"
      subtitle={`${comments.filter((c) => !c.resolved).length} open · ${comments.filter((c) => c.resolved).length} opgelost`}
      icon={<MessagesSquare size={17} />}
      size="lg"
      onClose={close}
      footer={<button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>}
    >
      {comments.length === 0 ? (
        <EmptyState icon={<MessagesSquare size={22} />} title="Nog geen commentaar" text="Selecteer tekst in het document en kies Controleren → Nieuw commentaar om een opmerking toe te voegen." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 460, overflowY: 'auto' }}>
          {comments.map((c: CommentItem) => (
            <div key={c.id} style={{ border: '1px solid var(--border)', borderRadius: 11, padding: '10px 12px', background: c.resolved ? 'var(--surface-2)' : 'var(--surface)', opacity: c.resolved ? 0.8 : 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 12.5 }}>{c.author}</strong>
                <span className="hint">{fmtDate(c.createdAt)}</span>
                {c.resolved && <span className="badge badge-success">Opgelost</span>}
              </div>
              {c.quote && <button type="button" onClick={() => jumpToComment(c.id)} title="Ga naar gemarkeerde tekst" style={{ display: 'block', textAlign: 'left', background: 'var(--surface-3)', border: 'none', borderLeft: '2px solid var(--accent)', borderRadius: 4, padding: '5px 8px', margin: '6px 0', fontSize: 12, color: 'var(--text-muted)', width: '100%' }}>“{c.quote}”</button>}
              <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 5 }}>{c.text}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button type="button" className="btn btn-sm" onClick={() => toggleCommentResolved(c.id)}>{c.resolved ? 'Heropenen' : 'Markeren als opgelost'}</button>
                <button type="button" className="btn btn-sm btn-danger" style={{ marginLeft: 'auto' }} onClick={() => deleteComment(c.id)}><Trash2 size={13} /> Verwijderen</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ================================================================== */
/* Compare                                                             */
/* ================================================================== */

export function CompareDialog() {
  const [otherName, setOtherName] = useState('');
  const [otherText, setOtherText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const docTick = useAppStore((s) => s.doc);
  const name = useAppStore((s) => s.name);
  const currentText = useMemo(() => docToText(packageFromState(useAppStore.getState()).doc), [docTick]);
  const diff = useMemo(() => (otherName ? diffWords(otherText, currentText) : null), [otherText, currentText, otherName]);

  const choose = async () => {
    setError(null);
    setLoading(true);
    try {
      const opened = await openFileNative('document');
      if (!opened) return;
      const res = await parseOpenedFile(opened);
      setOtherName(opened.name);
      setOtherText(docToText(res.pkg.doc));
    } catch (err: any) {
      setError(err?.message || 'Het vergelijkingsbestand kon niet worden gelezen.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal
      title="Document vergelijken"
      subtitle="Vergelijk het huidige document met een DOCX-, WRDPRO-, RTF- of TXT-bestand"
      icon={<GitCompare size={17} />}
      size="xl"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={choose} disabled={loading}><Upload size={14} /> {otherName ? 'Ander bestand kiezen' : 'Vergelijkingsbestand kiezen'}</button>
          <button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>
        </>
      }
    >
      <div className="form-stack">
        {!otherName && !loading && !error && (
          <>
            <EmptyState icon={<GitCompare size={22} />} title="Kies een bestand om te vergelijken" text={`Het gekozen document wordt woord voor woord vergeleken met “${name}”. Toevoegingen en verwijderingen worden gekleurd weergegeven.`} />
            <button type="button" className="btn btn-primary" style={{ alignSelf: 'center' }} onClick={choose}><Upload size={15} /> Vergelijkingsbestand kiezen</button>
          </>
        )}
        {loading && <div style={{ display: 'flex', gap: 9, alignItems: 'center', padding: 16 }}><Loader2 size={18} className="animate-spin" /> Bestand lezen…</div>}
        {error && <div className="notice notice-danger"><TriangleAlert size={15} /><span>{error}</span></div>}
        {diff && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span className="badge badge-accent">Vergelijkingsbasis: {otherName}</span>
              <span className="badge badge-success">+{diff.added} toegevoegd</span>
              <span className="badge badge-danger">−{diff.removed} verwijderd</span>
              <span className="badge">{diff.unchanged} ongewijzigd</span>
              <span className="hint" style={{ marginLeft: 'auto' }}>Links = {otherName}, rechts = huidig document</span>
            </div>
            {diff.truncated && <div className="notice notice-warning"><span>Het document is zeer groot. Alleen de eerste 2200 woorden zijn vergeleken.</span></div>}
            <div className="diff-view">
              {diff.ops.map((op, i) => op.type === 'equal' ? <span key={i}>{op.text}</span> : op.type === 'insert' ? <ins key={i} className="diff-ins" title="Aanwezig in huidig document">{op.text}</ins> : <del key={i} className="diff-del" title={`Alleen in ${otherName}`}>{op.text}</del>)}
            </div>
            <p className="hint">Groen (onderstreept) = tekst die in het huidige document staat maar niet in het vergelijkingsbestand. Rood (doorgestreept) = tekst die alleen in het vergelijkingsbestand staat. De vergelijking is gebaseerd op platte tekst, niet op opmaak.</p>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Protect / unlock                                                    */
/* ================================================================== */

export function ProtectDialog() {
  const protection = useAppStore((s) => s.protection);
  const [mode, setMode] = useState<'set' | 'remove' | 'unlock'>(protection.enabled ? 'remove' : 'set');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [hint, setHint] = useState('');
  const [readOnly, setReadOnly] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      if (mode === 'set') {
        if (pw.length < 4) { setError('Gebruik een wachtwoord van minimaal 4 tekens.'); return; }
        if (pw !== pw2) { setError('De wachtwoorden komen niet overeen.'); return; }
        await enableProtection(pw, readOnly, hint);
      } else if (mode === 'remove') {
        const ok = await removeProtection(pw);
        if (!ok) setError('Onjuist wachtwoord. De beveiliging is niet opgeheven.');
      } else {
        const ok = await unlockProtection(pw);
        if (!ok) setError('Onjuist wachtwoord. Het document blijft vergrendeld.');
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Document beveiligen"
      subtitle="Beperk bewerken met een wachtwoord"
      icon={<Lock size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          {mode !== 'set' && <button type="button" className="btn btn-primary" disabled={busy || !pw} onClick={submit}><Check size={15} /> {mode === 'unlock' ? 'Ontgrendelen' : 'Beveiliging opheffen'}</button>}
        </>
      }
    >
      <div className="form-stack">
        <Tabs value={mode} onChange={(v) => { setMode(v as any); setError(''); setPw(''); }} tabs={[{ id: protection.enabled ? 'remove' : 'set', label: protection.enabled ? 'Beveiliging opheffen' : 'Beveiligen' }, ...(protection.enabled ? [{ id: 'unlock', label: 'Ontgrendelen voor deze sessie' }] : [])]} />
        {mode === 'set' && (
          <>
            <div className="notice notice-warning"><TriangleAlert size={15} /><span>Bewaar je wachtwoord veilig. Het wordt als SHA-256-hash met zout opgeslagen en kan niet worden hersteld. Dit is een schrijfrechtbeperking, geen versleuteling van het bestand.</span></div>
            <Field label="Wachtwoord (minimaal 4 tekens)"><input className="input" type="password" data-autofocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
            <Field label="Herhaal wachtwoord"><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
            <Field label="Wachtwoordhint (optioneel, zichtbaar voor gebruikers)"><input className="input" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Bijv. naam van je eerste huisdier" /></Field>
            <label className="check-row"><input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} /><span>Alleen-lezen: bewerken is vergrendeld tot het wachtwoord wordt ingevoerd</span></label>
            <button type="button" className="btn btn-primary btn-lg" onClick={submit} disabled={busy || !pw}><Lock size={15} /> Document beveiligen</button>
          </>
        )}
        {mode === 'remove' && (
          <>
            <div className="notice"><ShieldCheck size={15} /><span>{protection.readOnly ? 'Het document is beveiligd tegen bewerken.' : 'De beveiligingsinstelling is actief.'} {protection.hint ? `Hint: “${protection.hint}”.` : 'Er is geen wachtwoordhint ingesteld.'} Voer het wachtwoord in om de beveiliging volledig op te heffen.</span></div>
            <Field label="Huidig wachtwoord"><input className="input" type="password" data-autofocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></Field>
          </>
        )}
        {mode === 'unlock' && (
          <>
            <div className="notice"><Lock size={15} /><span>Ontgrendelen heft de vergrendeling alleen voor deze sessie op. Bij opslaan blijft de beveiliging in het document staan. {protection.hint ? `Hint: “${protection.hint}”.` : ''}</span></div>
            <Field label="Wachtwoord"><input className="input" type="password" data-autofocus value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && pw) submit(); }} autoComplete="current-password" /></Field>
          </>
        )}
        {error && <div className="notice notice-danger"><TriangleAlert size={15} /><span>{error}</span></div>}
      </div>
    </Modal>
  );
}

export function UnlockDialog() {
  const protection = useAppStore((s) => s.protection);
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      const ok = await unlockProtection(pw);
      if (!ok) setError('Onjuist wachtwoord. Probeer het opnieuw.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Beveiligd document"
      subtitle="Voer het wachtwoord in om dit document te bewerken"
      icon={<Lock size={17} />}
      size="sm"
      onClose={() => { close(); toast('info', 'Het document blijft vergrendeld. Je kunt het alleen-lezen bekijken.'); }}
      footer={
        <>
          <button type="button" className="btn left" onClick={() => { close(); toast('info', 'Het document blijft vergrendeld. Je kunt het alleen-lezen bekijken.'); }}>Alleen-lezen openen</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy || !pw}><Lock size={15} /> Ontgrendelen</button>
        </>
      }
    >
      <div className="form-stack">
        <div className="notice notice-warning"><Lock size={15} /><span>Dit document is beveiligd tegen bewerken. {protection.hint ? `Hint: “${protection.hint}”.` : 'Er is geen wachtwoordhint ingesteld.'}</span></div>
        <Field label="Wachtwoord"><input className="input" type="password" data-autofocus value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && pw) submit(); }} autoComplete="current-password" /></Field>
        {error && <div className="notice notice-danger"><TriangleAlert size={15} /><span>{error}</span></div>}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Accessibility                                                       */
/* ================================================================== */

export function AccessibilityDialog() {
  const [issues, setIssues] = useState<AccessibilityIssue[]>([]);
  const run = () => setIssues(checkAccessibility(packageFromState(useAppStore.getState())));
  useEffect(() => { run(); }, []);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  return (
    <Modal
      title="Toegankelijkheidscontrole"
      subtitle="Controleer alt-teksten, koppenstructuur, tabellen, koppelingen, contrast en documenttitel"
      icon={<Accessibility size={17} />}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={run}><RefreshCw size={14} /> Opnieuw controleren</button>
          <button type="button" className="btn btn-primary" onClick={close}>Sluiten</button>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 9, marginBottom: 14 }}>
        {[['Fouten', errors, 'badge-danger'], ['Waarschuwingen', warnings, 'badge-warning'], ['Tips', infos, 'badge-accent']].map(([label, count, badge]) => (
          <div key={String(label)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
            <span className={`badge ${badge}`} style={{ fontSize: 15, padding: '3px 9px' }}>{count as number}</span>
            <span style={{ fontSize: 12, fontWeight: 600 }}>{label}</span>
          </div>
        ))}
      </div>
      {issues.length === 0 ? (
        <div className="notice notice-success"><Check size={16} /><span>Geen automatische toegankelijkheidsproblemen gevonden. Controleer altijd handmatig of de tekst duidelijk is en de leesvolgorde klopt.</span></div>
      ) : (
        <div className="issue-list" style={{ maxHeight: 380, overflowY: 'auto' }}>
          {issues.map((issue, i) => (
            <div key={i} className="issue-row">
              <span className={`issue-dot ${issue.severity}`} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="issue-title">{issue.message}</div>
                {issue.detail && <div className="issue-detail">{issue.detail}</div>}
                <div className="hint" style={{ fontSize: 10.5, marginTop: 3 }}>{issue.rule}</div>
              </div>
              {issue.pos !== undefined && <button type="button" className="btn btn-sm" onClick={() => { close(); jumpTo(issue.pos!); }}>Ga naar</button>}
            </div>
          ))}
        </div>
      )}
      <p className="hint" style={{ marginTop: 12 }}>De controle kijkt onder meer naar ontbrekende of zwakke alternatieve tekst, overgeslagen kopniveaus, lege koppen, ontbrekende tabelkoppen, vage linkteksten, tekstcontrast, documents titel en de aanwezigheid van een documenttaal. Automatische controles kunnen niet alles vinden; bekijk het document ook met toetsenbord en schermlezer.</p>
    </Modal>
  );
}

/* ================================================================== */
/* AI assistant                                                        */
/* ================================================================== */

export function AiDialog() {
  const ai = useAppStore((s) => s.ai);
  const language = useAppStore((s) => s.settings.language);
  const openModal = useAppStore((s) => s.openModal);
  const [action, setAction] = useState<AIAction>('rewrite');
  const [scope, setScope] = useState<'selection' | 'document'>('selection');
  const [question, setQuestion] = useState('');
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const selectionText = useAppStore((s) => s.selectionText);
  const docTick = useAppStore((s) => s.doc);
  void docTick;
  const configError = validateAiConfig(ai);
  const meta = AI_ACTIONS.find((a) => a.id === action);
  const docRequired = action === 'doc-summary' || action === 'structure' || action === 'ask';
  const effectiveScope = docRequired ? 'document' : scope;
  const docText = useMemo(() => docToText(packageFromState(useAppStore.getState()).doc), [docTick, scope]);
  const inputText = effectiveScope === 'selection' ? selectionText : docText;

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async () => {
    setError('');
    setResult('');
    if (!ai.enabled || configError) { setError(configError || 'AI is niet ingeschakeld.'); return; }
    if (!ai.consent || !consent) { setError('Geef eerst toestemming voor het versturen van tekst naar de AI-provider.'); return; }
    if (meta?.needsText && !inputText.trim()) { setError(effectiveScope === 'selection' ? 'Selecteer eerst tekst in het document of kies ‘Heel document\'.' : 'Het document bevat geen tekst om te verwerken.'); return; }
    if (action === 'ask' && !question.trim()) { setError('Typ eerst een vraag over het document.'); return; }
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const out = await runAiAction(ai, action, inputText.slice(0, 24000), question, language, controller.signal);
      setResult(out.trim());
    } catch (err: any) {
      setError(err?.name === 'AbortError' ? 'Verzoek geannuleerd.' : err?.message || 'Het AI-verzoek is mislukt.');
    } finally {
      setLoading(false);
    }
  };

  const insertResult = (replaceSelection: boolean) => {
    if (!result.trim()) return;
    plainInsert(result, replaceSelection);
    toast('success', 'AI-resultaat ingevoegd.');
  };

  const groups = Array.from(new Set(AI_ACTIONS.map((a) => a.group)));

  return (
    <Modal
      title="AI-assistent"
      subtitle="Optionele AI-hulp via jouw eigen provider. Standaard uit; niets wordt verstuurd zonder jouw toestemming."
      icon={<Bot size={17} />}
      size="lg"
      onClose={() => { abortRef.current?.abort(); close(); }}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { close(); openModal('settings'); }}><Sparkles size={14} /> AI-instellingen</button>
          <button type="button" className="btn" onClick={close}>Sluiten</button>
          {result && <button type="button" className="btn btn-primary" onClick={() => insertResult(true)}><Check size={15} /> Resultaat toepassen</button>}
        </>
      }
    >
      {!ai.enabled || configError ? (
        <div className="form-stack">
          <div className="notice notice-warning"><TriangleAlert size={16} /><span><strong>De AI-assistent is nog niet ingesteld of staat uit.</strong> {configError || 'Schakel AI in via Instellingen → AI-provider en vul een OpenAI-compatibele basis-URL, model en API-sleutel in.'}</span></div>
          <button type="button" className="btn btn-primary" onClick={() => { close(); openModal('settings'); }}><Sparkles size={15} /> Naar AI-instellingen</button>
          <p className="hint">De AI-module is volledig optioneel. Alle andere functies van OpenWrite werken zonder internet en zonder AI. Er is geen ingebouwde AI-sleutel: je gebruikt je eigen provider.</p>
        </div>
      ) : (
        <div className="form-stack">
          <div className="form-grid" style={{ gap: 10 }}>
            <Field label="Actie">
              <select className="select" data-autofocus value={action} onChange={(e) => { setAction(e.target.value as AIAction); setResult(''); setError(''); }}>
                {groups.map((g) => (
                  <optgroup key={g} label={g}>
                    {AI_ACTIONS.filter((a) => a.group === g).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label="Wat moet er verwerkt worden?">
              <select className="select" value={effectiveScope} disabled={docRequired} onChange={(e) => setScope(e.target.value as any)}>
                <option value="selection">Geselecteerde tekst{selectionText.trim() ? ` (${selectionText.trim().split(/\s+/).length} woorden)` : ' (niets geselecteerd)'}</option>
                <option value="document">Heel document ({docText.split(/\s+/).filter(Boolean).length} woorden)</option>
              </select>
            </Field>
          </div>
          {meta && <div className="hint" style={{ marginTop: -4 }}>{meta.description}{docRequired ? ' Hiervoor wordt altijd de tekst van het hele document gebruikt.' : ''}</div>}
          {action === 'ask' && (
            <Field label="Je vraag over het document"><textarea className="textarea" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Bijvoorbeeld: Wat zijn de belangrijkste conclusies?" /></Field>
          )}
          <div className="notice notice-warning">
            <TriangleAlert size={15} />
            <span>
              Bij verzenden wordt {effectiveScope === 'selection' ? 'de geselecteerde tekst' : 'de tekst van het hele document'} (maximaal 24.000 tekens) verstuurd naar <strong>{ai.baseUrl || 'de ingestelde provider'}</strong> met model <strong>{ai.model || '—'}</strong>. Er wordt niets opgeslagen door OpenWrite.
            </span>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>Ik geef voor dit verzoek toestemming om deze tekst naar de hierboven genoemde AI-provider te sturen.</span>
          </label>
          <div className="form-row">
            <button type="button" className="btn btn-primary" onClick={run} disabled={loading || !consent || (ai.enabled && !ai.consent)}>
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {loading ? 'Bezig…' : 'Versturen'}
            </button>
            {loading && <button type="button" className="btn" onClick={() => abortRef.current?.abort()}>Annuleren</button>}
            {!ai.consent && <span className="hint" style={{ color: 'var(--warning)' }}>Zet eerst toestemming aan in Instellingen → AI-provider.</span>}
          </div>
          {error && <div className="notice notice-danger"><TriangleAlert size={15} /><span>{error}</span></div>}
          {result && (
            <div>
              <div className="label">Resultaat</div>
              <div className="ai-result">{result}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 9 }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => insertResult(false)}><Plus size={13} /> Invoegen op cursor</button>
                {effectiveScope === 'selection' && selectionText.trim() && <button type="button" className="btn btn-sm" onClick={() => insertResult(true)}>Selectie vervangen</button>}
                <button type="button" className="btn btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(result); toast('success', 'Resultaat gekopieerd.'); } catch { toast('warning', 'Kopiëren naar klembord is niet toegestaan door de browser.'); } }}>Kopiëren</button>
              </div>
              <p className="hint" style={{ marginTop: 7 }}>Controleer AI-resultaten altijd voordat je ze gebruikt. Het resultaat wordt pas in het document gezet als je op een invoegknop klikt.</p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ================================================================== */
/* Print preview                                                       */
/* ================================================================== */

function pickHf(hf: HeadersFooters, kind: 'header' | 'footer', pageNum: number): DocJSON | null {
  if (kind === 'header') {
    if (hf.differentFirstPage && pageNum === 1) return hf.headerFirst;
    if (hf.differentOddEven && pageNum % 2 === 0) return hf.headerEven;
    return hf.headerDefault;
  }
  if (hf.differentFirstPage && pageNum === 1) return hf.footerFirst;
  if (hf.differentOddEven && pageNum % 2 === 0) return hf.footerEven;
  return hf.footerDefault;
}
function hfHtml(doc: DocJSON | null, pageNum: number): string {
  if (!doc) return '';
  try { return docJsonToHtml(resolveDocFieldsInJson(doc, pageNum) as DocJSON); } catch { return ''; }
}

interface PreviewBlock { html: string; top: number }
interface PreviewData { blocks: Map<number, PreviewBlock[]>; pageCount: number; pageW: number; pageH: number; pageBackground: string; noteMap: Record<string, number> }

export function PrintPreviewDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const prevSimpleRef = useRef<string | null>(null);
  const [data, setData] = useState<PreviewData | null>(null);
  const [building, setBuilding] = useState(true);
  const pkg = packageFromState(useAppStore.getState());
  const ps = pkg.pageSettings;
  const { width: pageW, height: pageH } = getPageDimensionsPx(ps);
  const m = getMarginsPx(ps);
  const step = pageH + PAGE_GAP;

  useEffect(() => {
    const st = useAppStore.getState();
    if ((st.viewMode === 'web' || st.viewMode === 'draft') && !payload?.alreadyPrint) {
      prevSimpleRef.current = st.viewMode;
      useAppStore.setState({ viewMode: 'print' });
    }
    const timer = window.setTimeout(() => {
      const cur = useAppStore.getState();
      const editor = ed();
      const settings = cur.pageSettings;
      const dims = getPageDimensionsPx(settings);
      const margins = getMarginsPx(settings);
      const stp = dims.height + PAGE_GAP;
      const blocks = new Map<number, PreviewBlock[]>();
      const noteMap: Record<string, number> = {};
      let pageCount = Math.max(1, cur.pageCount);
      if (editor) {
        try {
          const pm = editor.view.dom as HTMLElement;
          const pmRect = pm.getBoundingClientRect();
          const scale = pmRect.width / Math.max(1, pm.offsetWidth) || 1;
          const children = Array.from(pm.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('pg-spacer'));
          const coords: { el: HTMLElement; top: number }[] = children.map((el) => ({ el, top: (el.getBoundingClientRect().top - pmRect.top) / scale }));
          const maxTop = coords.reduce((mx, c) => Math.max(mx, c.top), 0);
          const detected = Math.max(1, Math.floor((maxTop + margins.bottom - 0.1) / stp) + 1);
          pageCount = Math.max(pageCount, detected, runtimePageCount());
          for (const c of coords) {
            const idx = Math.max(0, Math.min(pageCount - 1, Math.floor((c.top + 4) / stp)));
            const relTop = c.top - idx * stp;
            if (!blocks.has(idx)) blocks.set(idx, []);
            blocks.get(idx)!.push({ html: c.el.outerHTML, top: relTop });
          }
          pm.querySelectorAll<HTMLElement>('.note-ref[data-note-id]').forEach((el) => {
            const r = el.getBoundingClientRect();
            const y = (r.top - pmRect.top) / scale;
            const idx = Math.max(0, Math.min(pageCount - 1, Math.floor((y + 8) / stp)));
            if (el.dataset.noteId) noteMap[el.dataset.noteId] = idx;
          });
        } catch { /* ignore */ }
      }
      setData({ blocks, pageCount, pageW: dims.width, pageH: dims.height, pageBackground: settings.pageBackground || '#ffffff', noteMap });
      setBuilding(false);
    }, 240);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function runtimePageCount() {
    return useAppStore.getState().pageCount;
  }

  const handleClose = () => {
    const prev = prevSimpleRef.current;
    if (prev) {
      useAppStore.getState().setViewMode(prev as any);
      prevSimpleRef.current = null;
    }
    close();
  };

  const curPkg = packageFromState(useAppStore.getState());
  const hf = curPkg.headersFooters;
  const notes = curPkg.notes;
  const wm = curPkg.pageSettings.watermark;
  const pb = curPkg.pageSettings.pageBorder;

  return (
    <Modal
      title="Afdrukvoorbeeld"
      subtitle={`${pageW} × ${pageH} px · ${ps.size === 'Custom' ? 'aangepast formaat' : ps.size} ${ps.orientation === 'landscape' ? 'liggend' : 'staand'} · marges ${Math.round(m.left / 3.7795)} / ${Math.round(m.right / 3.7795)} mm`}
      icon={<Printer size={17} />}
      size="2xl"
      onClose={handleClose}
      bodyClass="no-pad"
      footer={
        <>
          <span className="hint left">Afdrukken gebruikt de PDF-renderer van OpenWrite en opent daarna het afdrukdialoog van je systeem of browser.</span>
          <button type="button" className="btn" onClick={handleClose}>Sluiten</button>
          <button type="button" className="btn" onClick={() => exportPdfAction()}><Download size={15} /> PDF opslaan</button>
          <button type="button" className="btn btn-primary" onClick={() => printDocument()}><Printer size={15} /> Afdrukken</button>
        </>
      }
    >
      <div className="preview-scroll" style={{ minHeight: 300 }}>
        {building || !data ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: 28, color: 'var(--text-muted)' }}><Loader2 size={18} className="animate-spin" /> Afdrukvoorbeeld opbouwen…</div>
        ) : (
          Array.from({ length: data.pageCount }).map((_, i) => {
            const num = i + 1;
            const pageBlocks = (data.blocks.get(i) || []).sort((a, b) => a.top - b.top);
            const footnotes = notes.filter((n) => n.type === 'footnote' && data.noteMap[n.id] === i);
            const endnotes = i === data.pageCount - 1 ? notes.filter((n) => n.type === 'endnote') : [];
            const pageNotes = [...footnotes, ...endnotes];
            const lineCount = ps.lineNumbers ? Math.max(1, Math.floor((pageH - m.top - m.bottom) / 34)) : 0;
            return (
              <div key={i} style={{ position: 'relative', marginTop: 16 }}>
                <span className="preview-page-label">Pagina {num} van {data.pageCount}</span>
                <div className="preview-page" style={{ width: data.pageW, height: data.pageH, background: data.pageBackground }}>
                  <div style={{ position: 'absolute', top: 6, right: 9, fontSize: 10, color: '#9aa7ba' }}>{num}</div>
                  {wm.enabled && wm.text.trim() && (
                    <div style={{ position: 'absolute', left: '50%', top: '50%', color: wm.color, opacity: wm.opacity, transform: `translate(-50%, -50%) rotate(${wm.diagonal ? -32 : 0}deg)`, fontWeight: 700, fontSize: Math.min(92, data.pageW * 0.13, Math.max(36, (data.pageW - m.left - m.right) / Math.max(4, wm.text.length) * 1.75)), whiteSpace: 'nowrap', letterSpacing: '0.04em', zIndex: 0, pointerEvents: 'none', fontFamily: 'Segoe UI, Arial, sans-serif' }}>{wm.text}</div>
                  )}
                  {pb.enabled && <div style={{ position: 'absolute', inset: 12, border: `${Math.max(1, pb.width)}px ${pb.style} ${pb.color}`, pointerEvents: 'none' }} />}
                  {lineCount > 0 && <div style={{ position: 'absolute', left: Math.max(4, m.left - 30), top: m.top, height: lineCount * 34, overflow: 'hidden', whiteSpace: 'pre', fontSize: 9, lineHeight: '34px', textAlign: 'right', color: '#9aa7ba', fontFamily: 'Calibri, sans-serif' }}>{Array.from({ length: lineCount }).map((_, n) => n + 1).join('\n')}</div>}
                  {hfHtml(pickHf(hf, 'header', num), num) && <div className="preview-hf" style={{ top: Math.max(8, m.header), left: m.left, right: m.right }} dangerouslySetInnerHTML={{ __html: hfHtml(pickHf(hf, 'header', num), num) }} />}
                  {hfHtml(pickHf(hf, 'footer', num), num) && <div className="preview-hf" style={{ bottom: Math.max(8, m.footer), left: m.left, right: m.right }} dangerouslySetInnerHTML={{ __html: hfHtml(pickHf(hf, 'footer', num), num) }} />}
                  <div className="preview-flow ProseMirror">
                    {pageBlocks.map((b, bi) => (
                      <div key={bi} className="preview-block" style={{ left: m.left, top: b.top, width: data.pageW - m.left - m.right }} dangerouslySetInnerHTML={{ __html: b.html }} />
                    ))}
                  </div>
                  {pageNotes.length > 0 && (
                    <div style={{ position: 'absolute', left: m.left, right: m.right, bottom: Math.max(46, m.footer + 20), zIndex: 4, background: data.pageBackground, borderTop: '1px solid #94a3b8', paddingTop: 3, fontFamily: 'Calibri, Segoe UI, sans-serif', fontSize: '8.6pt', lineHeight: 1.3, color: '#334155', maxHeight: Math.max(24, m.bottom - m.footer - 8), overflow: 'hidden' }}>
                      {pageNotes.map((n) => (
                        <div key={n.id} style={{ display: 'flex', gap: 4, marginBottom: 1 }}>
                          <span style={{ fontWeight: 700, color: '#1e3a8a', minWidth: 10, textAlign: 'right' }}>{noteNumber(n.id, n.type)}</span>
                          <span>{n.type === 'endnote' ? `Eindnoot: ${n.text}` : n.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Custom template                                                     */
/* ================================================================== */

export function CustomTemplateDialog() {
  const name = useAppStore((s) => s.name);
  const [tplName, setTplName] = useState(name.replace(/\.wrdpro$/i, ''));
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Eigen sjablonen');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!tplName.trim()) { toast('warning', 'Vul een naam in voor het sjabloon.'); return; }
    setBusy(true);
    await saveCustomTemplateAction(tplName, description, category);
    setBusy(false);
  };
  return (
    <Modal
      title="Huidig document als sjabloon opslaan"
      subtitle="Bewaar de inhoud, stijlen en pagina-instellingen als herbruikbaar sjabloon"
      icon={<Save size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}><Check size={15} /> Sjabloon opslaan</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Naam van het sjabloon"><input className="input" data-autofocus value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Bijv. Mijn zakelijke brief" /></Field>
        <Field label="Korte omschrijving"><textarea className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Waar is dit sjabloon voor bedoeld?" /></Field>
        <Field label="Categorie">
          <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} list="tpl-categories" placeholder="Eigen sjablonen" />
          <datalist id="tpl-categories"><option value="Eigen sjablonen" /><option value="Zakelijk" /><option value="Onderwijs" /><option value="Persoonlijk" /></datalist>
        </Field>
        <div className="notice"><span>Het sjabloon wordt lokaal in IndexedDB bewaard en verschijnt daarna in de sjablonengalerij onder ‘Eigen sjablonen’. Je kunt het op elk moment verwijderen.</span></div>
      </div>
    </Modal>
  );
}

void Code2;
void FileText;
void Eye;
void ShieldCheck;
void discardRecoveryAction;
