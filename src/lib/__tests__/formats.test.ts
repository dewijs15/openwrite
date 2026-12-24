import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createDefaultPackage, defaultHeadersFooters } from '../defaults';
import { exportDocx } from '../docx/export';
import { importDocx } from '../docx/import';
import { exportPdf } from '../pdf';
import { exportRtf, importRtf, exportTxt, importTxt } from '../rtf';
import { docToText } from '../editorUtils';
import { parseOpenedFile, parseWrdpro, serializeWrdpro, baseName, withExtension, nextNewDocumentName } from '../fileService';
import type { DocJSON, DocNode, DocPackage } from '../../types';

const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(FIX, name)));

function allNodes(node: DocNode, type: string, out: DocNode[] = []): DocNode[] {
  if (node.type === type) out.push(node);
  node.content?.forEach((c) => allNodes(c, type, out));
  return out;
}

function testDoc(): DocJSON {
  return {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Hoofdstuk Een' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Dit is ' },
          { type: 'text', text: 'vette tekst', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' en ' },
          { type: 'text', text: 'cursief', marks: [{ type: 'italic' }] },
          { type: 'text', text: '.' },
        ],
      },
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Eerste punt' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tweede punt' }] }] },
        ],
      },
      {
        type: 'orderedList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stap een' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stap twee' }] }] },
        ],
      },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Kolom A' }] }] },
              { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Kolom B' }] }] },
            ],
          },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Waarde 1' }] }] },
              { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Waarde 2' }] }] },
            ],
          },
        ],
      },
      { type: 'pageBreak', attrs: { type: 'page' } },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Tweede deel' }] },
      { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: 'Afsluitende alinea met extra tekens: € “citaat” — streepje.' }] },
    ],
  };
}

function richPackage(): DocPackage {
  const pkg = createDefaultPackage('Roundtrip.docx', testDoc());
  pkg.notes = [
    { id: 'fn-1', type: 'footnote', text: 'Een voetnoot met uitleg.' },
    { id: 'en-1', type: 'endnote', text: 'Een eindnoot.' },
  ];
  const firstPara = pkg.doc.content![1];
  firstPara.content = [...(firstPara.content || []), { type: 'noteRef', attrs: { id: 'fn-1', noteType: 'footnote' } }];
  pkg.doc.content!.push({ type: 'paragraph', content: [{ type: 'text', text: 'Alinea met eindnoot' }, { type: 'noteRef', attrs: { id: 'en-1', noteType: 'endnote' } }] });
  pkg.headersFooters = {
    ...defaultHeadersFooters(),
    headerDefault: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Koptekst van het rapport' }] }] },
    footerDefault: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Voettekst' }] }] },
  };
  return pkg;
}

describe('DOCX-import van synthetische fixtures', () => {
  it('leest kop, opmaak, tabel en alinea’s uit kwartaalrapport.docx', async () => {
    const res = await importDocx({ name: 'kwartaalrapport.docx', bytes: fixture('kwartaalrapport.docx') });
    const text = docToText(res.pkg.doc);
    expect(text).toContain('Kwartaalrapport');
    expect(text).toContain('Omzet');
    expect(text).toContain('12%');
    expect(text).toContain('Noord');
    expect(text).toContain('€ 120.000');
    expect(text).toContain('Bijlage: toelichting op de cijfers.');
    const types = res.pkg.doc.content!.map((n) => n.type);
    expect(types).toContain('heading');
    expect(types).toContain('table');
    const tables = allNodes(res.pkg.doc as DocNode, 'table');
    expect(tables.length).toBe(1);
    const rows = allNodes(tables[0], 'tableRow');
    expect(rows.length).toBe(3);
    // Vette run "Omzet" moet als bold-mark zijn geïmporteerd.
    const bold = allNodes(res.pkg.doc as DocNode, 'text').filter((n) => n.marks?.some((m: any) => m.type === 'bold'));
    expect(bold.map((n) => n.text).join('')).toContain('Omzet');
    expect(res.stats.tables).toBe(1);
    expect(res.pkg.metadata.title).toBe('Kwartaalrapport');
  });

  it('importeert een geldig maar leeg DOCX-document', async () => {
    const res = await importDocx({ name: 'leeg.docx', bytes: fixture('leeg.docx') });
    expect(res.pkg.doc.type).toBe('doc');
    expect(res.pkg.doc.content?.length).toBeGreaterThanOrEqual(1);
  });

  it('voert macro’s nooit uit en meldt aanwezige macro-onderdelen', async () => {
    const before = (globalThis as any).eval;
    const res = await importDocx({ name: 'macro-test.docx', bytes: fixture('macro-test.docx') });
    expect((globalThis as any).eval).toBe(before);
    expect(docToText(res.pkg.doc)).toContain('Kwartaalrapport');
    expect(res.warnings.join(' ').toLowerCase()).toMatch(/macro|vba/);
  });

  it('weigert een DOCX met path-traversal-paden in de zip', async () => {
    await expect(importDocx({ name: 'path-traversal.docx', bytes: fixture('path-traversal.docx') })).rejects.toThrow(/onveilig|pad/i);
  });

  it('geeft een duidelijke fout voor een tekstbestand met .docx-extensie', async () => {
    await expect(importDocx({ name: 'ongeldig.docx', bytes: fixture('ongeldig.docx') })).rejects.toThrow(/DOCX|ZIP|Office Open XML/i);
  });
});

describe('DOCX round-trip: import → bewerken → export → opnieuw importeren', () => {
  it('behoudt inhoud, tabel, lijsten, noten en kop-/voetteksten', async () => {
    const pkg = richPackage();
    const first = await exportDocx(pkg);
    expect(first.bytes[0]).toBe(0x50);
    const zip = await JSZip.loadAsync(first.bytes);
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/settings.xml', 'word/_rels/document.xml.rels']) {
      expect(zip.file(part), part).toBeTruthy();
    }
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('<w:document');
    expect(xml).toContain('w:tbl');
    expect(xml).toContain('Kolom A');
    expect(xml).toContain('Hoofdstuk Een');
    const ct = await zip.file('[Content_Types].xml')!.async('string');
    expect(ct).toContain('wordprocessingml.document.main+xml');
    expect(ct).toContain('footnotes+xml');
    expect(ct).toContain('endnotes+xml');
    expect(ct).toContain('header+xml');
    expect(ct).toContain('footer+xml');

    const imported = await importDocx({ name: 'Roundtrip.docx', bytes: first.bytes });
    const text1 = docToText(imported.pkg.doc);
    expect(text1).toContain('Hoofdstuk Een');
    expect(text1).toContain('vette tekst');
    expect(text1).toContain('Eerste punt');
    expect(text1).toContain('Stap twee');
    expect(text1).toContain('Waarde 1');

    // Bewerking na import: alinea toevoegen en tabelcel wijzigen.
    imported.pkg.doc.content!.push({ type: 'paragraph', content: [{ type: 'text', text: 'Toegevoegd na import.' }] });
    const table = allNodes(imported.pkg.doc as DocNode, 'table')[0];
    const cell = allNodes(table, 'tableCell').find((c) => JSON.stringify(c).includes('Waarde 2'));
    if (cell) cell.content![0].content![0].text = 'Aangepaste waarde';
    imported.pkg.metadata.title = 'Roundtrip bewerkt';

    const second = await exportDocx(imported.pkg);
    const imported2 = await importDocx({ name: 'Roundtrip2.docx', bytes: second.bytes });
    const text2 = docToText(imported2.pkg.doc);
    expect(text2).toContain('Toegevoegd na import.');
    expect(text2).toContain('Aangepaste waarde');
    expect(text2).toContain('Hoofdstuk Een');
    expect(allNodes(imported2.pkg.doc as DocNode, 'table').length).toBe(1);

    // Noten en kop-/voetteksten overleven de volledige cyclus.
    expect(imported2.pkg.notes.length).toBeGreaterThanOrEqual(2);
    expect(imported2.pkg.notes.some((n) => n.text.includes('voetnoot'))).toBe(true);
    expect(imported2.pkg.notes.some((n) => n.text.includes('eindnoot'))).toBe(true);
    expect(imported2.pkg.headersFooters.headerDefault).toBeTruthy();
    expect(JSON.stringify(imported2.pkg.headersFooters.headerDefault)).toContain('Koptekst');
    expect(JSON.stringify(imported2.pkg.headersFooters.footerDefault)).toContain('Voettekst');
  });

  it('exporteert de kwartaalrapport-fixture opnieuw als geldig OOXML-pakket', async () => {
    const src = await importDocx({ name: 'kwartaalrapport.docx', bytes: fixture('kwartaalrapport.docx') });
    const out = await exportDocx(src.pkg);
    const again = await importDocx({ name: 'opnieuw.docx', bytes: out.bytes });
    const text = docToText(again.pkg.doc);
    expect(text).toContain('Kwartaalrapport');
    expect(text).toContain('Noord');
    expect(text).toContain('€ 120.000');
    expect(out.report.items.length).toBeGreaterThan(0);
  });
});

describe('PDF-export', () => {
  it('maakt een meerdelige PDF met geldige header en pagina-aantal', async () => {
    const pkg = richPackage();
    const pdf = await exportPdf(pkg);
    const head = new TextDecoder('latin1').decode(pdf.bytes.slice(0, 8));
    expect(head.startsWith('%PDF-')).toBe(true);
    expect(pdf.pages).toBeGreaterThanOrEqual(2);
    expect(pdf.fileName.endsWith('.pdf')).toBe(true);
    expect(pdf.bytes.length).toBeGreaterThan(1000);
    const tail = new TextDecoder('latin1').decode(pdf.bytes.slice(-32));
    expect(tail).toContain('%%EOF');
  });

  it('verwerkt paginagrootte, marges en landschap zonder te falen', async () => {
    const pkg = createDefaultPackage('Liggend.pdf', testDoc());
    pkg.pageSettings.orientation = 'landscape';
    pkg.pageSettings.margins = { top: 10, right: 10, bottom: 10, left: 15, header: 8, footer: 8 };
    const pdf = await exportPdf(pkg);
    expect(pdf.pages).toBeGreaterThanOrEqual(1);
    expect(new TextDecoder('latin1').decode(pdf.bytes.slice(0, 5))).toBe('%PDF-');
  });
});

describe('RTF en TXT', () => {
  it('importeert RTF met opmaak en euroteken', () => {
    const res = importRtf({ name: 'voorbeeld.rtf', bytes: fixture('voorbeeld.rtf') });
    const text = docToText(res.pkg.doc);
    expect(text).toContain('Kwartaalrapport');
    expect(text).toContain('Omzet steeg met 12%');
    expect(text).toContain('€ 120.000');
    expect(text).toContain('Groeten van het team.');
    const bold = allNodes(res.pkg.doc as DocNode, 'text').filter((n) => n.marks?.some((m: any) => m.type === 'bold'));
    expect(bold.map((n) => n.text).join(' ')).toContain('12%');
  });

  it('exporteert RTF en leest die opnieuw in', () => {
    const pkg = createDefaultPackage('Rtf.docx', testDoc());
    const out = exportRtf(pkg);
    expect(out.text.startsWith('{\\rtf1')).toBe(true);
    expect(out.fileName.endsWith('.rtf')).toBe(true);
    const back = importRtf({ name: out.fileName, bytes: out.bytes });
    const text = docToText(back.pkg.doc);
    expect(text).toContain('Hoofdstuk Een');
    expect(text).toContain('vette tekst');
    expect(text).toContain('Eerste punt');
    expect(text).toContain('Afsluitende alinea');
    // Unicode-ontsnapping voor niet-ASCII tekens in RTF.
    expect(out.text).toMatch(/\\u\d+\?/);
  });

  it('importeert en exporteert platte tekst met tabs en accenten', () => {
    const res = importTxt({ name: 'voorbeeld.txt', bytes: fixture('voorbeeld.txt') });
    const text = docToText(res.doc);
    expect(text).toContain('Kwartaalrapport');
    expect(text).toContain('Noord');
    expect(text).toContain('€ 120.000');
    const exported = exportTxt(createDefaultPackage('Txt.txt', testDoc()));
    expect(exported.text).toContain('Hoofdstuk Een');
    expect(exported.text).toContain('Afsluitende alinea');
    const again = importTxt({ name: 'Txt.txt', bytes: exported.bytes });
    expect(docToText(again.doc)).toContain('vette tekst');
  });
});

describe('WRDPRO-bestandsformaat en bestandsservice', () => {
  it('serialiseert en parseert een .wrdpro-pakket', () => {
    const pkg = richPackage();
    const { bytes, fileName } = serializeWrdpro(pkg);
    expect(fileName).toBe('Roundtrip.wrdpro');
    const parsed = parseWrdpro('Roundtrip.wrdpro', bytes);
    expect(parsed.sourceType).toBe('wrdpro');
    expect(parsed.dirty).toBe(false);
    expect(docToText(parsed.pkg.doc)).toContain('Hoofdstuk Een');
    expect(parsed.pkg.notes.length).toBe(2);
  });

  it('weigert ongeldige .wrdpro-inhoud', () => {
    expect(() => parseWrdpro('stuk.wrdpro', new TextEncoder().encode('geen json'))).toThrow();
    expect(() => parseWrdpro('leeg.wrdpro', new TextEncoder().encode('{}'))).toThrow();
  });

  it('herkent bestandstypen en opent via parseOpenedFile', async () => {
    const rtf = await parseOpenedFile({ name: 'voorbeeld.rtf', bytes: fixture('voorbeeld.rtf'), mime: 'application/rtf' });
    expect(rtf.sourceType).toBe('rtf');
    const docx = await parseOpenedFile({ name: 'kwartaalrapport.docx', bytes: fixture('kwartaalrapport.docx'), mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    expect(docx.sourceType).toBe('docx');
    const txt = await parseOpenedFile({ name: 'voorbeeld.txt', bytes: fixture('voorbeeld.txt'), mime: 'text/plain' });
    expect(txt.sourceType).toBe('txt');
    await expect(parseOpenedFile({ name: 'kwaad.exe', bytes: new Uint8Array([1, 2, 3]), mime: 'application/octet-stream' })).rejects.toThrow();
    expect(baseName('Verslag.docx')).toBe('Verslag');
    expect(withExtension('Verslag', 'wrdpro')).toBe('Verslag.wrdpro');
    expect(withExtension('Verslag.docx', 'docx')).toBe('Verslag.docx');
  });
});

describe('Bestandsformaat na de naamsverandering', () => {
  it('schrijft het formaat-id openwrite en leest nog oude bestanden met word-rebuild-pro', async () => {
    const pkg = createDefaultPackage('Oud.wrdpro', testDoc());
    expect(pkg.format).toBe('openwrite');
    // Nieuw bestand: formaat-id openwrite.
    const fresh = parseWrdpro('Oud.wrdpro', serializeWrdpro(pkg).bytes);
    expect(fresh.pkg.format).toBe('openwrite');
    // Bestaand bestand met het oude formaat-id blijft leesbaar.
    const legacyBytes = new TextEncoder().encode(JSON.stringify({ ...pkg, format: 'word-rebuild-pro' }));
    const res = await parseOpenedFile({ name: 'Oud.wrdpro', bytes: legacyBytes, mime: 'application/json' });
    expect(res.sourceType).toBe('wrdpro');
    expect(res.pkg.format).toBe('openwrite');
    expect(docToText(res.pkg.doc)).toContain('Hoofdstuk Een');
    // Een onbekend formaat-id wordt nog steeds geweigerd.
    const badBytes = new TextEncoder().encode(JSON.stringify({ ...pkg, format: 'iets-anders' }));
    await expect(parseOpenedFile({ name: 'Fout.wrdpro', bytes: badBytes, mime: 'application/json' })).rejects.toThrow(/geldig OpenWrite-document/);
  });
});

describe('Nieuw bestand: unieke naamgeving', () => {
  it('geeft altijd het volgende vrije nummer voor een nieuw bestand', () => {
    expect(nextNewDocumentName([])).toBe('Nieuw document 1.wrdpro');
    expect(nextNewDocumentName(['Brief.wrdpro', 'Nieuw document 1.wrdpro'])).toBe('Nieuw document 2.wrdpro');
    expect(nextNewDocumentName(['Nieuw document 2.wrdpro', 'Nieuw document 5.wrdpro', 'Rapport.docx'])).toBe('Nieuw document 6.wrdpro');
    // Hoofdletterongevoelig en zonder dubbele nummers.
    expect(nextNewDocumentName(['nieuw document 3.WRDPRO'])).toBe('Nieuw document 4.wrdpro');
  });
});
