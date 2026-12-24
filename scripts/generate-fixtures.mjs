#!/usr/bin/env node
/**
 * Genereert testfixtures voor OpenWrite in tests/fixtures.
 *
 * De DOCX-bestanden zijn met de hand opgebouwde Office Open XML-pakketten (geen HTML met een
 * .docx-extensie). Ze zijn bewust klein en voorspelbaar zodat tests exact kunnen controleren
 * wat de import leest en wat de export schrijft.
 *
 * Gebruik: npm run fixtures
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'tests', 'fixtures');
fs.mkdirSync(OUT, { recursive: true });

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

const contentTypes = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const rootRels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const docRels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`;

const settingsXml = `${XML_HEAD}<w:settings ${W_NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;

const stylesXml = `${XML_HEAD}<w:styles ${W_NS}>
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="36"/></w:rPr></w:style>
</w:styles>`;

const coreXml = `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Kwartaalrapport</dc:title><dc:creator>Testfixture</dc:creator><cp:lastModifiedBy>OpenWrite</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">2026-01-15T09:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-01-15T09:00:00Z</dcterms:modified></cp:coreProperties>`;
const appXml = `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>OpenWrite fixturegenerator</Application><DocSecurity>0</DocSecurity></Properties>`;

function cell(text, bold = false) {
  return `<w:tc><w:tcPr><w:tcW w:w="4650" w:type="dxa"/></w:tcPr><w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t>${text}</w:t></w:r></w:p></w:tc>`;
}

const documentXml = `${XML_HEAD}<w:document ${W_NS}><w:body>
  <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Kwartaalrapport</w:t></w:r></w:p>
  <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Omzet</w:t></w:r><w:r><w:t xml:space="preserve"> steeg met 12% ten opzichte van vorig kwartaal.</w:t></w:r></w:p>
  <w:p><w:r><w:t>De belangrijkste resultaten staan in de onderstaande tabel.</w:t></w:r></w:p>
  <w:tbl>
    <w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:left w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:right w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/></w:tblBorders></w:tblPr>
    <w:tblGrid><w:gridCol w:w="4650"/><w:gridCol w:w="4650"/></w:tblGrid>
    <w:tr><w:trPr><w:tblHeader/></w:trPr>${cell('Onderdeel', true)}${cell('Omzet', true)}</w:tr>
    <w:tr>${cell('Noord')}${cell('€ 120.000')}</w:tr>
    <w:tr>${cell('Zuid')}${cell('€ 95.000')}</w:tr>
  </w:tbl>
  <w:p><w:r><w:t>Bijlage: toelichting op de cijfers.</w:t></w:r></w:p>
  <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>
</w:body></w:document>`;

async function buildDocx(extra = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', extra.contentTypes || contentTypes);
  zip.file('_rels/.rels', rootRels);
  zip.file('word/document.xml', extra.documentXml || documentXml);
  zip.file('word/_rels/document.xml.rels', extra.docRels || docRels);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/settings.xml', settingsXml);
  zip.file('docProps/core.xml', coreXml);
  zip.file('docProps/app.xml', appXml);
  for (const [p, data] of Object.entries(extra.files || {})) zip.file(p, data);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

const files = {};

files['kwartaalrapport.docx'] = await buildDocx();

// DOCX met een (niet-uitgevoerd) macroproject: de import moet de tekst lezen en de macro negeren.
files['macro-test.docx'] = await buildDocx({
  files: {
    'word/vbaProject.bin': Buffer.from('Dit is geen echte VBA-code, alleen een testblob die nooit wordt uitgevoerd.'),
  },
});

// DOCX met een kwaadwillige zip-entry (path traversal). De import hoort alleen bekende onderdelen te lezen.
files['path-traversal.docx'] = await buildDocx({
  files: {
    '../buitenmap/boosaardig.txt': 'mag nooit worden geëxtraheerd',
    'word/../../boosaardig2.txt': 'mag nooit worden geëxtraheerd',
  },
});

// Geen geldig DOCX-pakket: een tekstbestand met .docx-extensie.
files['ongeldig.docx'] = 'Dit is geen DOCX-bestand, maar platte tekst met de verkeerde extensie.';

// Leeg document met alleen een lege alinea.
files['leeg.docx'] = await buildDocx({
  documentXml: `${XML_HEAD}<w:document ${W_NS}><w:body><w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`,
});

files['voorbeeld.rtf'] = [
  '{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fswiss Calibri;}}',
  '{\\colortbl;\\red31\\green56\\blue100;\\red15\\green23\\blue42;}',
  '\\f0\\fs22\\pard\\sa160\\b\\cf1 Kwartaalrapport\\b0\\cf2\\par',
  '\\pard\\sa160 Omzet steeg met \\b 12%\\b0  ten opzichte van vorig kwartaal.\\par',
  '\\pard\\sa160 De belangrijkste resultaten staan in de onderstaande tabel.\\par',
  '\\pard\\sa160 \\u8364? 120.000\\par',
  '\\pard\\sa160 Groeten van het team.\\par',
  '}',
].join('\n');

files['voorbeeld.txt'] = [
  'Kwartaalrapport',
  '',
  'Omzet steeg met 12% ten opzichte van vorig kwartaal.',
  'De belangrijkste resultaten staan in de onderstaande tabel.',
  '',
  'Onderdeel\tOmzet',
  'Noord\t€ 120.000',
  'Zuid\t€ 95.000',
  '',
  'Bijlage: toelichting op de cijfers.',
  '',
].join('\r\n');

files['ontvangers.csv'] = [
  'naam;bedrijf;adres;postcode;plaats;email;aanhef',
  'Sophie de Vries;De Vries Ontwerp;Havenstraat 12;3011 AB;Rotterdam;sophie@devriesontwerp.nl;Geachte mevrouw De Vries,',
  'Daan Jansen;Jansen & Partners;Kerkweg 4;3512 CD;Utrecht;daan@jansenpartners.nl;Geachte heer Jansen,',
  'Fatima El Amrani;Studio Licht;Marktplein 8;5611 EM;Eindhoven;fatima@studiolicht.nl;Geachte mevrouw El Amrani,',
  '',
].join('\r\n');

files['samenvatting.md'] = `# Testfixtures OpenWrite

Deze map wordt gevuld door \`npm run fixtures\` (script: \`scripts/generate-fixtures.mjs\`).

| Bestand | Doel |
| --- | --- |
| \`kwartaalrapport.docx\` | Geldig OOXML-pakket met kop, opmaak, tabel en alinea's. |
| \`macro-test.docx\` | DOCX met een \`vbaProject.bin\`-blob; de import voert nooit macro's uit. |
| \`path-traversal.docx\` | DOCX met kwaadwillige zip-paden (\`../\`); de import negeert deze. |
| \`ongeldig.docx\` | Platte tekst met .docx-extensie; moet een nette fout geven. |
| \`leeg.docx\` | Geldig maar leeg document. |
| \`voorbeeld.rtf\` | RTF met opmaak, euroteken en meerdere alinea's. |
| \`voorbeeld.txt\` | Platte tekst met tabs. |
| \`ontvangers.csv\` | Gegevensbron voor samenvoegen (puntkomma, Nederlandse koppen). |

Let op: dit zijn synthetische fixtures. Er is geen echte Microsoft Word- of LibreOffice-installatie gebruikt om ze te maken of te controleren.
`;

for (const [name, data] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, name), data);
  console.log(`geschreven: tests/fixtures/${name} (${Buffer.byteLength(data)} bytes)`);
}
