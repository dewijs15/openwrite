import { describe, it, expect, beforeEach } from 'vitest';
import {
  addVersion, clearRecovery, deleteCustomTemplate, deleteDocumentFromLibrary, deleteVersion, getDocument, getRecovery,
  listCustomTemplates, listDocuments, listVersions, markRecoveryClean, resetDatabaseForTests, saveCustomTemplate,
  saveDocumentToLibrary, saveRecovery,
} from '../storage';
import { createDefaultPackage, defaultHeadersFooters } from '../defaults';
import { exportDocx } from '../docx/export';
import { importDocx } from '../docx/import';
import { createNewFileAction } from '../fileActions';
import { useAppStore } from '../../store/useAppStore';

function pkg(title: string) {
  return createDefaultPackage(`${title}.wrdpro`, {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: title }] },
      { type: 'paragraph', content: [{ type: 'text', text: `Inhoud van ${title}.` }] },
    ],
  });
}

beforeEach(async () => {
  await resetDatabaseForTests();
});

describe('Lokale bibliotheek (IndexedDB)', () => {
  it('bewaart, sorteert, leest en verwijdert documenten', async () => {
    const a = pkg('Eerste');
    const b = pkg('Tweede');
    const savedA = await saveDocumentToLibrary('doc-a', 'Eerste.wrdpro', a);
    expect(savedA.id).toBe('doc-a');
    expect(savedA.size).toBeGreaterThan(10);
    await new Promise((r) => setTimeout(r, 5));
    const savedB = await saveDocumentToLibrary('doc-b', 'Tweede.wrdpro', b);
    const list = await listDocuments();
    expect(list.map((d) => d.id)).toEqual(['doc-b', 'doc-a']);
    expect(list[0].name).toBe('Tweede.wrdpro');
    // Opnieuw opslaan werkt dezelfde record bij en behoudt createdAt.
    const updated = await saveDocumentToLibrary('doc-a', 'Eerste gewijzigd.wrdpro', pkg('Eerste gewijzigd'), savedA.createdAt);
    expect(updated.createdAt).toBe(savedA.createdAt);
    expect(updated.updatedAt).toBeGreaterThanOrEqual(savedA.updatedAt);
    expect((await getDocument('doc-a'))?.name).toBe('Eerste gewijzigd.wrdpro');
    expect((await getDocument('doc-b'))?.name).toBe('Tweede.wrdpro');
    expect(savedB.id).toBe('doc-b');
    expect((await listDocuments()).length).toBe(2);
    await deleteDocumentFromLibrary('doc-a');
    expect(await getDocument('doc-a')).toBeUndefined();
    expect((await listDocuments()).map((d) => d.id)).toEqual(['doc-b']);
  });

  it('bewaart herstelpunten en kan ze schoon markeren of wissen', async () => {
    expect(await getRecovery()).toBeUndefined();
    await saveRecovery({ id: 'current', docId: 'doc-x', name: 'Herstel.wrdpro', data: pkg('Herstel'), savedAt: Date.now(), dirty: true });
    const snap = await getRecovery();
    expect(snap?.dirty).toBe(true);
    expect(snap?.name).toBe('Herstel.wrdpro');
    await markRecoveryClean();
    expect((await getRecovery())?.dirty).toBe(false);
    await saveRecovery({ id: 'current', docId: 'doc-x', name: 'Herstel.wrdpro', data: pkg('Herstel'), savedAt: Date.now(), dirty: true });
    await clearRecovery();
    expect(await getRecovery()).toBeUndefined();
  });

  it('houdt versiegeschiedenis per document bij', async () => {
    const v1 = await addVersion('doc-1', 'Versie 1.wrdpro', pkg('Versie 1'), 'Eerste versie');
    await new Promise((r) => setTimeout(r, 5));
    const v2 = await addVersion('doc-1', 'Versie 2.wrdpro', pkg('Versie 2'), 'Handmatig opgeslagen');
    await addVersion('doc-2', 'Ander document.wrdpro', pkg('Ander'), 'Eerste versie');
    const versions = await listVersions('doc-1');
    expect(versions.length).toBe(2);
    expect(versions[0].id).toBe(v2.id);
    expect(versions[0].reason).toBe('Handmatig opgeslagen');
    expect(versions.some((v) => v.id === v1.id)).toBe(true);
    expect(versions.every((v) => v.docId === 'doc-1')).toBe(true);
    await deleteVersion(v2.id);
    expect((await listVersions('doc-1')).length).toBe(1);
    expect((await listVersions('doc-1'))[0].id).toBe(v1.id);
  });

  it('bewaart en verwijdert eigen sjablonen', async () => {
    expect(await listCustomTemplates()).toEqual([]);
    const tpl = { id: 'tpl-1', name: 'Mijn brief', description: 'Eigen brief', category: 'Eigen sjablonen', data: pkg('Sjabloon'), createdAt: Date.now(), custom: true as const };
    await saveCustomTemplate(tpl);
    const list = await listCustomTemplates();
    expect(list.length).toBe(1);
    expect(list[0].name).toBe('Mijn brief');
    expect(list[0].data.name).toBe('Sjabloon.wrdpro');
    await deleteCustomTemplate('tpl-1');
    expect(await listCustomTemplates()).toEqual([]);
  });

  it('slaat een DOCX-pakket ongeschonden op en leest het terug uit de bibliotheek', async () => {
    const original = pkg('Opslagtest');
    original.headersFooters = { ...defaultHeadersFooters(), headerDefault: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Kop' }] }] } };
    await saveDocumentToLibrary('doc-docx', 'Opslagtest.wrdpro', original);
    const stored = await getDocument('doc-docx');
    expect(stored).toBeTruthy();
    const docx = await exportDocx(stored!.data);
    const back = await importDocx({ name: 'Opslagtest.docx', bytes: docx.bytes });
    expect(JSON.stringify(back.pkg.doc)).toContain('Opslagtest');
    expect(JSON.stringify(back.pkg.headersFooters.headerDefault)).toContain('Kop');
  });

  it('maakt bij elke aanroep een nieuw bestand aan en bewaart de vorige bestanden', async () => {
    const st = useAppStore.getState();
    // Een nog niet opgeslagen document met wijzigingen.
    st.newDocument('Mijn concept');
    useAppStore.setState({ doc: pkg('Mijn concept').doc, dirty: true, saveStatus: 'dirty', epoch: useAppStore.getState().epoch + 1 });
    expect(useAppStore.getState().dirty).toBe(true);

    expect(await createNewFileAction()).toBe(true);
    let state = useAppStore.getState();
    expect(state.name).toBe('Nieuw document 1.wrdpro');
    expect(state.docId).toBeTruthy();
    expect(state.dirty).toBe(false);
    expect(state.saveStatus).toBe('saved');
    let docs = await listDocuments();
    expect(docs.length).toBe(2);
    // Het vorige concept is bewaard, niet overschreven.
    const concept = docs.find((d) => d.name === 'Mijn concept.wrdpro');
    expect(concept).toBeTruthy();
    expect(JSON.stringify(concept?.data.doc)).toContain('Inhoud van Mijn concept');
    expect(docs.some((d) => d.name === 'Nieuw document 1.wrdpro')).toBe(true);

    // Tweede keer: opnieuw een nieuw, apart bestand.
    expect(await createNewFileAction()).toBe(true);
    state = useAppStore.getState();
    expect(state.name).toBe('Nieuw document 2.wrdpro');
    docs = await listDocuments();
    expect(docs.length).toBe(3);
    expect(new Set(docs.map((d) => d.id)).size).toBe(3);

    // Wijzig het tweede bestand en maak nog een bestand: de wijziging gaat niet verloren.
    useAppStore.setState({ doc: pkg('Tweede inhoud').doc, dirty: true, saveStatus: 'dirty', epoch: state.epoch + 1 });
    expect(await createNewFileAction()).toBe(true);
    state = useAppStore.getState();
    expect(state.name).toBe('Nieuw document 3.wrdpro');
    docs = await listDocuments();
    expect(docs.length).toBe(4);
    const tweede = docs.find((d) => d.name === 'Nieuw document 2.wrdpro');
    expect(JSON.stringify(tweede?.data.doc)).toContain('Tweede inhoud');
    // Een leeg nieuw bestand bevat één lege alinea.
    expect(state.stats.words).toBe(0);
    expect(JSON.stringify(state.doc)).not.toContain('Tweede inhoud');
  });
});
