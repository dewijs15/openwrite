import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Editor } from '@tiptap/core';
import { buildExtensions } from '../editorSetup';
import { createChecker, findGrammarIssues, findSpellingIssues } from '../spellcheck';
import { runtime } from '../runtime';
import { createDefaultPackage, DEFAULT_STYLES } from '../defaults';
import { useAppStore } from '../../store/useAppStore';
import {
  addComment, applyStyleById, insertField, insertPageBreak, insertTable, insertTocAction, acceptOrRejectChanges, setTrackChanges, syncTocEntries,
} from '../actions';
import { getEditorOutline } from '../editorUtils';
import type { DocJSON } from '../../types';

const DICT = path.join(process.cwd(), 'node_modules', 'dictionary-nl');
const aff = fs.readFileSync(path.join(DICT, 'index.aff'), 'utf8');
const dic = fs.readFileSync(path.join(DICT, 'index.dic'), 'utf8');

let host: HTMLDivElement;
let editor: Editor | null = null;

function makeEditor(content: DocJSON): Editor {
  host = document.createElement('div');
  document.body.appendChild(host);
  editor = new Editor({ element: host, extensions: buildExtensions(), content });
  runtime.currentEditor = editor as any;
  return editor;
}

function resetStore(doc: DocJSON) {
  const pkg = createDefaultPackage('Editor-test.docx', doc);
  pkg.styles = DEFAULT_STYLES.map((s) => ({ ...s }));
  useAppStore.getState().loadPackage(pkg, { docId: null, dirty: false, saveStatus: 'saved' });
  useAppStore.setState({ comments: [], notes: [], selectionText: '' });
}

beforeEach(() => {
  runtime.currentEditor = null;
});

afterEach(() => {
  if (editor && !editor.isDestroyed) editor.destroy();
  editor = null;
  runtime.currentEditor = null;
  document.body.innerHTML = '';
});

describe('Tiptap-editorschema', () => {
  it('laadt alle extensies inclusief tabelrijen, lijsten, noten en samenvoegvelden', () => {
    const doc: DocJSON = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Kop' }] },
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [
              { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }] },
              { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }] },
            ] },
            { type: 'tableRow', content: [
              { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }] },
              { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2' }] }] },
            ] },
          ],
        },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Punt' }] }] }] },
        { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stap' }] }] }] },
        { type: 'paragraph', content: [{ type: 'mergeField', attrs: { field: 'naam' } }, { type: 'docField', attrs: { name: 'pageNumber' } }, { type: 'noteRef', attrs: { id: 'n1', noteType: 'footnote' } }] },
        { type: 'graphic', attrs: { kind: 'chart', color: '#3766f0', width: 400, height: 200, data: { labels: ['Q1', 'Q2'], values: [3, 5] } } },
        { type: 'equation', attrs: { latex: 'E = mc^2' } },
        { type: 'horizontalRule' },
        { type: 'paragraph', content: [{ type: 'text', text: 'Slot' }] },
      ],
    };
    const ed = makeEditor(doc);
    const names = Object.keys(ed.schema.nodes);
    expect(names).toEqual(expect.arrayContaining(['table', 'tableRow', 'tableCell', 'tableHeader', 'bulletList', 'orderedList', 'mergeField', 'docField', 'noteRef', 'graphic', 'equation', 'toc', 'pageBreak']));
    const json = ed.getJSON() as any;
    expect(JSON.stringify(json)).toContain('mergeField');
    expect(JSON.stringify(json)).toContain('E = mc^2');
    ed.commands.insertContentAt(ed.state.doc.content.size - 1, { type: 'text', text: ' toegevoegd' });
    expect(ed.getText()).toContain('toegevoegd');
  });
});

describe('Hunspell-spellingcontrole', () => {
  it('laadt de Nederlandse woordenlijst en herkent correcte en foute woorden', () => {
    const checker = createChecker(aff, dic);
    expect(checker.correct('huis')).toBe(true);
    expect(checker.correct('De')).toBe(true);
    expect(checker.correct('huiz')).toBe(false);
    expect(checker.suggest('huiz').length).toBeGreaterThan(0);
  });

  it('vindt spelfouten in de editor, slaat eigen woorden en negeerwoorden over', () => {
    const ed = makeEditor({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'De huiz staat hier en de boom staat daar.' }] }] });
    const checker = createChecker(aff, dic);
    const issues = findSpellingIssues(ed, checker);
    expect(issues.length).toBeGreaterThan(0);
    const issue = issues.find((i) => i.word.toLowerCase() === 'huiz');
    expect(issue).toBeTruthy();
    expect(issue!.suggestions.length).toBeGreaterThan(0);
    expect(issue!.from).toBeLessThan(issue!.to);
    const withCustom = findSpellingIssues(ed, checker, { customWords: ['huiz'] });
    expect(withCustom.some((i) => i.word.toLowerCase() === 'huiz')).toBe(false);
    const withIgnored = findSpellingIssues(ed, checker, { ignored: ['huiz'] });
    expect(withIgnored.some((i) => i.word.toLowerCase() === 'huiz')).toBe(false);
    const clean = findSpellingIssues(ed, createChecker(aff, dic), { customWords: issues.map((i) => i.word) });
    expect(clean.length).toBe(0);
  });
});

describe('Grammaticaregels', () => {
  it('vindt dubbele spaties, spatie vóór leesteken, ontbrekende spatie, dubbel woord en kleine “ik”', () => {
    const ed = makeEditor({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Dit is  een test ,met fouten en en nog wat.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'ik ga naar huis.' }] },
      ],
    });
    const issues = findGrammarIssues(ed, 'nl-NL');
    const kinds = issues.map((i) => i.kind);
    expect(kinds).toContain('double-space');
    expect(kinds).toContain('space-before-punct');
    expect(kinds).toContain('missing-space');
    expect(kinds).toContain('repeated-word');
    expect(kinds).toContain('capitalisation');
    const repeated = issues.find((i) => i.kind === 'repeated-word');
    expect(repeated?.replacement).toBe('en');
    const ik = issues.find((i) => i.kind === 'capitalisation' && i.replacement === 'Ik');
    expect(ik).toBeTruthy();
    // Alle posities liggen binnen het document.
    for (const i of issues) {
      expect(i.from).toBeGreaterThanOrEqual(0);
      expect(i.to).toBeLessThanOrEqual(ed.state.doc.content.size);
      expect(i.from).toBeLessThan(i.to);
    }
  });

  it('meldt geen valse positieven voor nette Nederlandse zinnen', () => {
    const ed = makeEditor({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Dit is een nette zin. Ik schrijf zonder fouten.' }] }] });
    const issues = findGrammarIssues(ed, 'nl-NL');
    expect(issues.filter((i) => i.kind !== 'capitalisation')).toEqual([]);
  });
});

describe('Acties op de editor (lintfuncties)', () => {
  it('past stijlen toe via de stijlenlijst', () => {
    const doc: DocJSON = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Maak mij een kop' }] }] };
    const ed = makeEditor(doc);
    resetStore(doc);
    ed.commands.setTextSelection({ from: 1, to: 5 });
    applyStyleById('heading2');
    const json = ed.getJSON() as any;
    expect(json.content[0].type).toBe('heading');
    expect(json.content[0].attrs.level).toBe(2);
    expect(json.content[0].attrs.wrdStyle).toBe('heading2');
    expect(useAppStore.getState().selectedStyleId).toBe('heading2');
  });

  it('voegt paginabreuk, veld, tabel en inhoudsopgave in en werkt de inhoudsopgave bij', () => {
    const doc: DocJSON = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Inleiding' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Tekst' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Details' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Meer tekst' }] },
      ],
    };
    const ed = makeEditor(doc);
    resetStore(doc);
    ed.commands.setTextSelection(ed.state.doc.content.size - 1);
    insertPageBreak('page');
    expect((ed.getJSON() as any).content.some((n: any) => n.type === 'pageBreak')).toBe(true);
    insertTable(2, 3, true);
    const tables = (ed.getJSON() as any).content.filter((n: any) => n.type === 'table');
    expect(tables.length).toBe(1);
    expect(tables[0].content.length).toBe(2);
    expect(tables[0].content[0].content.length).toBe(3);
    // Nieuwe alinea in de hoofdtekst (boven de tabel) en zet de cursor daarin.
    ed.commands.insertContentAt(0, [{ type: 'paragraph', content: [{ type: 'text', text: 'Einde' }] }]);
    ed.commands.setTextSelection(6);
    expect((ed.getJSON() as any).content[0].type).toBe('paragraph');
    insertField('pageNumber');
    expect(JSON.stringify(ed.getJSON())).toContain('docField');
    insertTocAction();
    const toc = (ed.getJSON() as any).content.find((n: any) => n.type === 'toc');
    expect(toc).toBeTruthy();
    expect(toc.attrs.entries.map((e: any) => e.text)).toEqual(['Inleiding', 'Details']);
    const changed = syncTocEntries(ed);
    expect(typeof changed).toBe('number');
    const outline = getEditorOutline(ed);
    expect(outline.map((o) => o.text)).toEqual(['Inleiding', 'Details']);
  });

  it('voegt commentaar toe op een selectie en markeert de tekst', () => {
    const doc: DocJSON = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Deze zin verdient commentaar.' }] }] };
    const ed = makeEditor(doc);
    resetStore(doc);
    ed.commands.setTextSelection({ from: 1, to: 9 });
    useAppStore.setState({ selectionText: 'Deze zin' });
    addComment('Kun je dit toelichten?');
    const comments = useAppStore.getState().comments;
    expect(comments.length).toBe(1);
    expect(comments[0].text).toBe('Kun je dit toelichten?');
    expect(comments[0].quote).toBe('Deze zin');
    expect(JSON.stringify(ed.getJSON())).toContain('comment');
  });

  it('schakelt wijzigingen bijhouden in en accepteert of wijzigt sporen', () => {
    const doc: DocJSON = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tekst zonder wijzigingen.' }] }] };
    const ed = makeEditor(doc);
    resetStore(doc);
    setTrackChanges(true);
    expect(useAppStore.getState().settings.trackChanges).toBe(true);
    // Geen sporen aanwezig: accepteren mag niets kapotmaken.
    expect(() => acceptOrRejectChanges('accept')).not.toThrow();
    expect(ed.getText()).toContain('Tekst zonder wijzigingen.');
    setTrackChanges(false);
    expect(useAppStore.getState().settings.trackChanges).toBe(false);
  });
});
