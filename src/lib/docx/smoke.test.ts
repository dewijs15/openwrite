import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { createDefaultPackage, rawDoc, h, p, bulletList, listItem, orderedList, table, pageBreak, text, docField, defaultHeadersFooters } from '../defaults';
import { exportDocx } from './export';
import { importDocx } from './import';
import { exportPdf } from '../pdf';
import type { DocNode } from '../../types';

function richPackage() {
  const doc = rawDoc([
    h(1, 'Testdocument'),
    p('Een gewone alinea met wat tekst.'),
    { type: 'paragraph', content: [text('Vet', [{ type: 'bold' }]), text(' en '), text('cursief', [{ type: 'italic' }]), text(' en '), text('link', [{ type: 'link', attrs: { href: 'https://example.com' } }])] },
    bulletList([listItem('Punt een'), listItem('Punt twee', [orderedList([listItem('Genest een'), listItem('Genest twee')])])]),
    table([['Kop A', 'Kop B'], ['Cel 1', 'Cel 2'], ['Cel 3', 'Cel 4']], { style: 'accent' }),
    pageBreak('page'),
    h(2, 'Tweede pagina'),
    p('Tekst op pagina twee.'),
  ]);
  const pkg = createDefaultPackage('Test.docx', doc);
  pkg.notes = [{ id: 'fn-1', type: 'footnote', text: 'Dit is een voetnoot.' }, { id: 'en-1', type: 'endnote', text: 'Dit is een eindnoot.' }];
  pkg.comments = [{ id: 'c-1', author: 'Tester', text: 'Een opmerking', createdAt: new Date().toISOString(), resolved: false }];
  pkg.sources = [{ id: 's1', type: 'book', author: 'Jansen, Jan', title: 'Testboek', year: '2024', publisher: 'Uitgeverij', city: 'Amsterdam', url: '', accessed: '' }];
  pkg.doc.content![1].content!.push({ type: 'noteRef', attrs: { id: 'fn-1', noteType: 'footnote' } });
  pkg.doc.content![1].content!.push({ type: 'noteRef', attrs: { id: 'en-1', noteType: 'endnote' } });
  pkg.doc.content!.push({ type: 'toc', attrs: { title: 'Inhoudsopgave', entries: [{ level: 1, text: 'Testdocument', page: 1 }, { level: 2, text: 'Tweede pagina', page: 2 }] } });
  pkg.headersFooters = { ...defaultHeadersFooters(), headerDefault: rawDoc([p('Koptekst', { textAlign: 'right' })]), footerDefault: rawDoc([{ type: 'paragraph', attrs: { textAlign: 'center' }, content: [text('Pagina '), docField('pageNumber'), text(' van '), docField('totalPages')] }]) };
  pkg.pageSettings.pageBorder = { enabled: true, color: '#94a3b8', width: 1.5, style: 'single' };
  pkg.pageSettings.watermark = { enabled: true, text: 'CONCEPT', color: '#94a3b8', opacity: 0.12, diagonal: true };
  return pkg;
}

describe('DOCX export/import smoke', () => {
  it('exports a valid OOXML package with relationships and re-imports content', async () => {
    const pkg = richPackage();
    const exported = await exportDocx(pkg);
    expect(exported.bytes[0]).toBe(0x50);
    const zip = await JSZip.loadAsync(exported.bytes);
    for (const path of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/settings.xml', 'word/_rels/document.xml.rels']) {
      expect(zip.file(path), path).toBeTruthy();
    }
    console.log('ZIP FILES:', Object.keys(zip.files).filter((f) => !zip.files[f].dir).join(', '));
    const docXml = await zip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('Testdocument');
    expect(docXml).toContain('w:tbl');
    const imported = await importDocx({ name: 'Test.docx', bytes: exported.bytes });
    const plain = JSON.stringify(imported.pkg.doc);
    console.log('IMPORTED TYPES:', imported.pkg.doc.content?.map((n) => n.type).join(','));
    console.log('WARNINGS:', imported.warnings);
    expect(plain).toContain('Testdocument');
    expect(plain).toContain('Tweede pagina');
    expect(plain).toContain('Punt een');
    expect(imported.pkg.notes.length).toBeGreaterThanOrEqual(1);
    expect(imported.pkg.headersFooters.headerDefault).toBeTruthy();
  });

  it('exports a real PDF with multiple pages', async () => {
    const pkg = richPackage();
    const pdf = await exportPdf(pkg);
    const head = new TextDecoder('latin1').decode(pdf.bytes.slice(0, 8));
    console.log('PDF head:', head, 'pages', pdf.pages, 'size', pdf.bytes.length);
    expect(head.startsWith('%PDF-')).toBe(true);
    expect(pdf.pages).toBeGreaterThanOrEqual(2);
  });
});
