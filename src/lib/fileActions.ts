import { getPackage, packageFromState, useAppStore, normalizePackage } from '../store/useAppStore';
import type { DocPackage, Protection } from '../types';
import { openFileNative, saveFileNative, downloadBytes, mimeForName, pickFileBrowser } from './fileIO';
import { parseOpenedFile, saveWrdproFile, withExtension, baseName, serializeWrdpro, nextNewDocumentName } from './fileService';
import { createDefaultPackage, emptyDoc } from './defaults';
import { exportDocx } from './docx/export';
import { exportPdf } from './pdf';
import { exportRtf, exportTxt } from './rtf';
import {
  addVersion,
  clearRecovery,
  deleteCustomTemplate as deleteTemplateDB,
  deleteDocumentFromLibrary,
  deleteVersion as deleteVersionDB,
  getDocument,
  getRecovery,
  listCustomTemplates,
  listDocuments,
  listVersions,
  markRecoveryClean,
  saveCustomTemplate as saveTemplateDB,
  saveDocumentToLibrary,
  saveRecovery,
} from './storage';
import type { RecoverySnapshot, StoredTemplate, StoredVersion } from './storage';
import { uniqId } from './editorUtils';
import { runtime } from './runtime';
import { getEditorOutline } from './editorUtils';

function store() {
  return useAppStore.getState();
}

function toast(kind: 'info' | 'success' | 'error' | 'warning', message: string) {
  store().pushToast(kind, message);
}

function confirmDiscard(action: string): boolean {
  const s = store();
  if (!s.dirty) return true;
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  return window.confirm(`Je hebt niet-opgeslagen wijzigingen. Wil je doorgaan met "${action}"? De huidige wijzigingen blijven beschikbaar via Herstelbeheer totdat ze worden overschreven.`);
}

export async function refreshLibrary(): Promise<void> {
  const docs = await listDocuments();
  store().setRecentDocs(docs);
  const templates = await listCustomTemplates();
  store().setCustomTemplates(templates);
}

export async function bootstrapApp(): Promise<void> {
  try {
    await refreshLibrary();
    const recovery = await getRecovery();
    if (recovery?.dirty) {
      store().setRecovery(recovery);
      store().openModal('recovery', { startup: true });
      return;
    }
    const docs = await listDocuments();
    if (docs.length) {
      const latest = docs[0];
      const pkg = normalizePackage(latest.data, latest.name);
      store().loadPackage(pkg, { docId: latest.id, dirty: false, saveStatus: 'saved' });
      useAppStore.setState({ lastSavedAt: latest.updatedAt, name: latest.name });
      if (pkg.protection?.enabled) store().openModal('unlock');
      return;
    }
    // First launch: the welcome document is already loaded. Store a clean snapshot for recovery baseline.
    const s = store();
    await saveRecovery({ id: 'current', docId: s.docId, name: s.name, data: packageFromState(s), savedAt: Date.now(), dirty: false });
  } catch (err) {
    console.warn('Bootstrap mislukt', err);
  }
}

/**
 * Maakt ALTIJD een nieuw, apart bestand aan. Het nieuwe lege document krijgt een
 * eigen unieke naam ("Nieuw document 1.wrdpro", "Nieuw document 2.wrdpro", …),
 * een eigen id en wordt direct in de lokale bibliotheek opgeslagen. Het huidige
 * document blijft bestaan: niet-opgeslagen wijzigingen worden eerst bewaard.
 */
export async function createNewFileAction(): Promise<boolean> {
  const state = store();
  if (state.saveStatus === 'saving') {
    toast('info', 'Het huidige document wordt nog opgeslagen. Probeer het zo opnieuw.');
    return false;
  }
  // Niets gaat verloren: bewaar eerst de wijzigingen van het huidige document.
  if (state.dirty) {
    const preserved = await saveCurrent({ silent: true });
    if (!preserved) return false;
  }
  try {
    const docs = await listDocuments();
    const existing = [...docs.map((d) => d.name), store().name, ...store().recentDocs.map((d) => d.name)];
    const name = nextNewDocumentName(existing);
    const pkg = createDefaultPackage(name, emptyDoc());
    const id = uniqId('doc');
    pkg.name = name;
    pkg.metadata.revision = 1;
    pkg.metadata.modifiedAt = new Date().toISOString();
    await addVersion(id, name, pkg, 'Eerste versie');
    const record = await saveDocumentToLibrary(id, name, pkg);
    store().loadPackage(pkg, { docId: id, dirty: false, saveStatus: 'saved' });
    store().markSaved(id, name, record.updatedAt);
    useAppStore.setState({ lastAutoSavedAt: record.updatedAt, activeTab: 'home' });
    await saveRecovery({ id: 'current', docId: id, name, data: pkg, savedAt: Date.now(), dirty: false });
    store().setRecovery(null);
    await refreshLibrary();
    store().closeFileMenu();
    store().closeModal();
    toast('success', `Nieuw bestand “${name}” aangemaakt. Het staat als apart bestand in je bibliotheek.`);
    return true;
  } catch (err: any) {
    toast('error', `Nieuw bestand maken mislukt: ${err?.message || 'onbekende fout'}`);
    return false;
  }
}

export async function openFileAction(): Promise<void> {
  if (!confirmDiscard('Bestand openen')) return;
  try {
    const opened = await openFileNative('document');
    if (!opened) return;
    const res = await parseOpenedFile(opened);
    store().loadPackage(res.pkg, { docId: null, dirty: true, saveStatus: 'dirty' });
    store().closeFileMenu();
    store().closeModal();
    const summary = `“${opened.name}” geopend als ${res.sourceType.toUpperCase()}-document.`;
    toast(res.warnings.length ? 'warning' : 'success', res.warnings.length ? `${summary} ${res.warnings.length} waarschuwing(en) — zie Help → Compatibiliteitsrapport.` : summary);
    if (res.sourceType === 'wrdpro' && res.pkg.protection?.enabled) store().openModal('unlock');
    if (res.sourceType === 'docx') store().updatePackage({ compatibility: res.pkg.compatibility }, true);
  } catch (err: any) {
    toast('error', err?.message || 'Het bestand kon niet worden geopend.');
  }
}

export async function openFromLibrary(id: string): Promise<void> {
  if (!confirmDiscard('Document openen')) return;
  const doc = await getDocument(id);
  if (!doc) {
    toast('error', 'Document niet gevonden in de lokale bibliotheek.');
    await refreshLibrary();
    return;
  }
  const pkg = normalizePackage(doc.data, doc.name);
  store().loadPackage(pkg, { docId: doc.id, dirty: false, saveStatus: 'saved' });
  useAppStore.setState({ lastSavedAt: doc.updatedAt, lastAutoSavedAt: doc.updatedAt });
  store().closeFileMenu();
  store().closeModal();
  if (pkg.protection?.enabled) store().openModal('unlock');
  toast('success', `“${doc.name}” geopend.`);
  await markRecoveryClean();
}

export async function deleteLibraryDocument(id: string): Promise<void> {
  const doc = store().recentDocs.find((d) => d.id === id);
  if (!doc) return;
  if (typeof window !== 'undefined' && !window.confirm(`“${doc.name}” definitief uit de lokale bibliotheek verwijderen?`)) return;
  await deleteDocumentFromLibrary(id);
  if (store().docId === id) useAppStore.setState({ docId: null });
  await refreshLibrary();
  toast('info', 'Document uit de bibliotheek verwijderd.');
}

export async function saveCurrent(opts: { silent?: boolean } = {}): Promise<boolean> {
  const state = store();
  if (state.saveStatus === 'saving') return false;
  if (state.protection.enabled && state.protection.readOnly) {
    // Saving is always allowed; editing is what is protected.
  }
  store().setSaveStatus('saving');
  try {
    const pkg = packageFromState(state);
    const current = state.docId;
    const isNew = !current;
    const id = current || uniqId('doc');
    pkg.metadata.revision = isNew ? 1 : Math.max(1, (pkg.metadata.revision || 1) + (state.dirty ? 1 : 0));
    pkg.metadata.modifiedAt = new Date().toISOString();
    pkg.name = withExtension(state.name, 'wrdpro');
    // Store a version snapshot for history before overwriting.
    if (!isNew) {
      await addVersion(id, pkg.name, pkg, state.docId === id ? 'Opgeslagen versie' : 'Kopie');
    } else {
      await addVersion(id, pkg.name, pkg, 'Eerste versie');
    }
    const record = await saveDocumentToLibrary(id, pkg.name, pkg);
    store().markSaved(id, pkg.name, record.updatedAt);
    if (!isNew) useAppStore.setState({ metadata: { ...state.metadata, revision: pkg.metadata.revision, modifiedAt: pkg.metadata.modifiedAt } });
    await saveRecovery({ id: 'current', docId: id, name: pkg.name, data: pkg, savedAt: Date.now(), dirty: false });
    await refreshLibrary();
    if (!opts.silent) toast('success', `“${pkg.name}” opgeslagen in de lokale bibliotheek.`);
    return true;
  } catch (err: any) {
    store().setSaveStatus('error', { saveError: err?.message || 'Opslaan mislukt' });
    toast('error', `Opslaan mislukt: ${err?.message || 'onbekende fout'}. Je wijzigingen blijven in het venster staan.`);
    return false;
  }
}

export async function saveAsFile(): Promise<void> {
  const state = store();
  try {
    const pkg = packageFromState(state);
    pkg.name = withExtension(state.name, 'wrdpro');
    pkg.metadata.modifiedAt = new Date().toISOString();
    const res = await saveWrdproFile(pkg);
    if (res.cancelled) return;
    // Also register the saved file in the local library so autosave and recent files work.
    const id = state.docId || uniqId('doc');
    await addVersion(id, pkg.name, pkg, 'Opgeslagen als bestand');
    await saveDocumentToLibrary(id, pkg.name, pkg);
    store().markSaved(id, pkg.name);
    await saveRecovery({ id: 'current', docId: id, name: pkg.name, data: pkg, savedAt: Date.now(), dirty: false });
    await refreshLibrary();
    store().closeFileMenu();
    toast('success', `Opgeslagen als “${res.fileName}” (${res.method === 'tauri' ? 'lokaal bestand' : res.method === 'filesystem' ? 'gekozen map' : 'downloads'}).`);
  } catch (err: any) {
    toast('error', `Opslaan als mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function saveCopy(): Promise<void> {
  const state = store();
  if (!confirmDiscard('Kopie opslaan')) return;
  try {
    const pkg = packageFromState(state);
    const copyName = withExtension(`Kopie van ${baseName(state.name)}`, 'wrdpro');
    pkg.name = copyName;
    pkg.metadata.title = `${pkg.metadata.title || baseName(state.name)} (kopie)`;
    const id = uniqId('doc');
    await addVersion(id, copyName, pkg, 'Kopie');
    const rec = await saveDocumentToLibrary(id, copyName, pkg);
    store().markSaved(id, copyName, rec.updatedAt);
    await refreshLibrary();
    store().closeFileMenu();
    toast('success', `Kopie “${copyName}” opgeslagen in de lokale bibliotheek.`);
  } catch (err: any) {
    toast('error', `Kopie opslaan mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function exportDocxAction(): Promise<void> {
  const state = store();
  const busy = state.pushToast('info', 'DOCX-bestand wordt opgebouwd…');
  void busy;
  try {
    const pkg = packageFromState(state);
    const exported = await exportDocx(pkg);
    store().updatePackage({ compatibility: exported.report }, false);
    const res = await saveFileNative({ suggestedName: exported.fileName, bytes: exported.bytes, mime: mimeForName(exported.fileName), filter: 'docx', description: 'Word-document' });
    if (res.cancelled) return;
    store().closeFileMenu();
    if (exported.warnings.length) toast('warning', `DOCX geëxporteerd als “${res.name}”. Let op: ${exported.warnings.length} onderdeel(en) zijn anders of niet geëxporteerd — zie Help → Compatibiliteitsrapport.`);
    else toast('success', `DOCX geëxporteerd als “${res.name}”.`);
  } catch (err: any) {
    toast('error', `DOCX-export mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function exportPdfAction(): Promise<void> {
  const state = store();
  try {
    const pkg = packageFromState(state);
    const pdf = await exportPdf(pkg);
    const res = await saveFileNative({ suggestedName: pdf.fileName, bytes: pdf.bytes, mime: 'application/pdf', filter: 'any', description: 'PDF-document' });
    if (res.cancelled) return;
    store().closeFileMenu();
    toast('success', `PDF geëxporteerd als “${res.name}” (${pdf.pages} pagina${pdf.pages === 1 ? '' : '’s'}).`);
  } catch (err: any) {
    toast('error', `PDF-export mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function exportRtfAction(): Promise<void> {
  try {
    const pkg = packageFromState(store());
    const rtf = exportRtf(pkg);
    const res = await saveFileNative({ suggestedName: rtf.fileName, bytes: rtf.bytes, mime: 'application/rtf', filter: 'rtf', description: 'RTF-document' });
    if (res.cancelled) return;
    store().closeFileMenu();
    toast('success', `RTF geëxporteerd als “${res.name}”. Afbeeldingen en geavanceerde objecten worden niet in RTF opgenomen.`);
  } catch (err: any) {
    toast('error', `RTF-export mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function exportTxtAction(): Promise<void> {
  try {
    const pkg = packageFromState(store());
    const txt = exportTxt(pkg);
    const res = await saveFileNative({ suggestedName: txt.fileName, bytes: txt.bytes, mime: mimeForName(txt.fileName), filter: 'any', description: 'Tekstdocument' });
    if (res.cancelled) return;
    store().closeFileMenu();
    toast('success', `Tekst geëxporteerd als “${res.name}”. Alleen de tekstinhoud is bewaard.`);
  } catch (err: any) {
    toast('error', `TXT-export mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function printDocument(): Promise<void> {
  try {
    const pkg = packageFromState(store());
    const pdf = await exportPdf(pkg);
    const blob = new Blob([pdf.bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(url, '_blank', 'noopener');
      }
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60000);
    };
  } catch (err: any) {
    toast('error', `Afdrukken mislukt: ${err?.message || 'onbekende fout'}`);
  }
}

export async function downloadCompatibilityReport(): Promise<void> {
  const pkg = packageFromState(store());
  const report = pkg.compatibility || (await exportDocx(pkg)).report;
  const lines: string[] = [];
  lines.push('OPENWRITE — DOCX-COMPATIBILITEITSRAPPORT');
  lines.push(`Bron: ${report.source}`);
  lines.push(`Gegenereerd: ${new Date(report.generatedAt).toLocaleString('nl-NL')}`);
  lines.push('');
  for (const status of ['full', 'partial', 'none'] as const) {
    const label = status === 'full' ? 'VOLLEDIG ONDERSTEUND' : status === 'partial' ? 'GEDEELTELIJK ONDERSTEUND' : 'NIET ONDERSTEUND';
    lines.push(`## ${label}`);
    for (const item of report.items.filter((i) => i.status === status)) {
      lines.push(`- ${item.feature}: ${item.note}`);
    }
    lines.push('');
  }
  if (report.warnings.length) {
    lines.push('## Waarschuwingen');
    report.warnings.forEach((w) => lines.push(`- ${w}`));
  }
  const bytes = new TextEncoder().encode(lines.join('\n'));
  await saveFileNative({ suggestedName: 'DOCX-compatibiliteitsrapport.txt', bytes, mime: 'text/plain', filter: 'any' });
  toast('success', 'Compatibiliteitsrapport opgeslagen.');
}

/* ------------------------------------------------------------------ */
/* Autosave & recovery                                                 */
/* ------------------------------------------------------------------ */

export async function writeRecoverySnapshot(reason = 'auto'): Promise<void> {
  const state = store();
  if (!state.appSettings.autoSaveEnabled) return;
  if (!state.dirty && reason === 'auto') return;
  const pkg = packageFromState(state);
  const snapshot: RecoverySnapshot = { id: 'current', docId: state.docId, name: state.name, data: pkg, savedAt: Date.now(), dirty: true };
  await saveRecovery(snapshot);
  store().setSaveStatus(state.saveStatus === 'dirty' ? 'auto' : state.saveStatus, { lastAutoSavedAt: snapshot.savedAt });
}

export async function restoreRecoveryAction(): Promise<void> {
  const snap = store().recovery;
  if (!snap) {
    toast('info', 'Geen herstelpunt gevonden.');
    return;
  }
  store().loadRecoverySnapshot(snap);
  store().closeModal();
  toast('success', `Herstelpunt van ${new Date(snap.savedAt).toLocaleString('nl-NL')} hersteld. Sla het document op om het definitief te bewaren.`);
}

export async function discardRecoveryAction(): Promise<void> {
  await clearRecovery();
  store().setRecovery(null);
  store().closeModal();
  const docs = store().recentDocs;
  if (docs.length) {
    const doc = await getDocument(docs[0].id);
    if (doc) {
      const pkg = normalizePackage(doc.data, doc.name);
      store().loadPackage(pkg, { docId: doc.id, dirty: false, saveStatus: 'saved' });
      useAppStore.setState({ lastSavedAt: doc.updatedAt });
    }
  }
  toast('info', 'Herstelpunt genegeerd.');
}

export async function checkForRecoveryNow(): Promise<void> {
  const snap = await getRecovery();
  store().setRecovery(snap ?? null);
  store().openModal('recovery');
}

/* ------------------------------------------------------------------ */
/* Versions, templates                                                 */
/* ------------------------------------------------------------------ */

export async function loadVersionsForCurrent(): Promise<void> {
  const state = store();
  if (!state.docId) {
    // Nog niet opgeslagen document: er zijn nog geen versies voor dit document.
    store().setVersions([]);
    return;
  }
  store().setVersions(await listVersions(state.docId));
}

export async function restoreVersionAction(version: StoredVersion): Promise<void> {
  if (!confirmDiscard('Versie herstellen')) return;
  store().loadPackage(normalizePackage(version.data, version.name), { docId: version.docId, dirty: true, saveStatus: 'dirty' });
  store().closeModal();
  useAppStore.setState({ lastSavedAt: version.savedAt });
  toast('success', `Versie van ${new Date(version.savedAt).toLocaleString('nl-NL')} hersteld. Nog niet opgeslagen.`);
}

export async function removeVersionAction(id: string): Promise<void> {
  await deleteVersionDB(id);
  await loadVersionsForCurrent();
}

export async function saveCustomTemplateAction(name: string, description: string, category: string): Promise<void> {
  const state = store();
  const clean = name.trim();
  if (!clean) {
    toast('warning', 'Vul een naam in voor het sjabloon.');
    return;
  }
  const data = packageFromState(state);
  data.name = withExtension(clean, 'wrdpro');
  const template: StoredTemplate = {
    id: uniqId('tpl'),
    name: clean,
    description: description.trim() || 'Eigen sjabloon',
    category: category.trim() || 'Eigen sjablonen',
    data,
    createdAt: Date.now(),
    custom: true,
  };
  await saveTemplateDB(template);
  const templates = await listCustomTemplates();
  store().setCustomTemplates(templates);
  store().closeModal();
  toast('success', `Sjabloon “${clean}” opgeslagen in je bibliotheek.`);
}

export async function removeCustomTemplateAction(id: string): Promise<void> {
  await deleteTemplateDB(id);
  store().setCustomTemplates(await listCustomTemplates());
  toast('info', 'Sjabloon verwijderd.');
}

export function applyTemplateAction(pkg: DocPackage, name: string): void {
  if (!confirmDiscard(`Sjabloon “${name}” gebruiken`)) return;
  store().loadPackage(pkg, { docId: null, dirty: true, saveStatus: 'dirty' });
  store().closeModal();
  store().closeFileMenu();
  store().setActiveTab('home');
  toast('success', `Sjabloon “${name}” geopend. Pas de tekst aan en sla je document op.`);
}

/* ------------------------------------------------------------------ */
/* Protection                                                          */
/* ------------------------------------------------------------------ */

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  try {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    let h = 5381;
    for (const b of data) h = ((h << 5) + h + b) | 0;
    return `fallback-${(h >>> 0).toString(16)}`;
  }
}

export async function enableProtection(password: string, readOnly: boolean, hint: string): Promise<void> {
  if (password.length < 4) {
    toast('warning', 'Gebruik een wachtwoord van minimaal 4 tekens.');
    return;
  }
  const salt = uniqId('salt');
  const passwordHash = await hashPassword(password, salt);
  const protection: Protection = { enabled: true, readOnly, passwordHash, salt, hint: hint.trim() };
  store().updatePackage({ protection });
  store().closeModal();
  store().updatePackage({}, false);
  refreshEditorEditable();
  toast('success', readOnly ? 'Document is beveiligd tegen bewerken. Bewaar je wachtwoord veilig; het kan niet worden hersteld.' : 'Documentbeveiliging is ingesteld.');
}

export async function removeProtection(password: string): Promise<boolean> {
  const p = store().protection;
  if (!p.enabled) return true;
  const hash = await hashPassword(password, p.salt || '');
  if (hash !== p.passwordHash) return false;
  store().updatePackage({ protection: { enabled: false, readOnly: false } });
  refreshEditorEditable();
  store().closeModal();
  toast('success', 'Beveiliging van het document is opgeheven.');
  return true;
}

export async function unlockProtection(password: string): Promise<boolean> {
  const p = store().protection;
  if (!p.enabled) return true;
  const hash = await hashPassword(password, p.salt || '');
  if (hash !== p.passwordHash) return false;
  // Temporarily allow editing for this session, keep protection for saved documents.
  useAppStore.setState({ protection: { ...p, readOnly: false } });
  refreshEditorEditable();
  store().closeModal();
  toast('success', 'Document is ontgrendeld voor deze sessie.');
  return true;
}

export function refreshEditorEditable(): void {
  const editor = runtime.currentEditor;
  const state = store();
  const locked = state.protection.enabled && state.protection.readOnly;
  const editable = !locked && state.viewMode !== 'read';
  if (editor && !editor.isDestroyed) {
    try {
      editor.setEditable(editable, false);
    } catch {
      /* ignore */
    }
  }
}

export function getCurrentPkg(): DocPackage {
  return getPackage();
}

// Keep TypeScript aware that this helper is intentionally exported for tests.
export const _internal = { serializeWrdpro, downloadBytes, pickFileBrowser };
