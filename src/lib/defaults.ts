import type {
  DocJSON,
  DocNode,
  DocPackage,
  HeadersFooters,
  Margins,
  Metadata,
  PageSettings,
  StyleDef,
} from '../types';

export const APP_NAME = 'OpenWrite';
export const APP_VERSION = '1.0.0';
export const MM_TO_PX = 96 / 25.4;
export const PAGE_GAP = 26;

export const FONT_FAMILIES = [
  'Calibri',
  'Aptos',
  'Arial',
  'Georgia',
  'Cambria',
  'Times New Roman',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Garamond',
  'Courier New',
  'Consolas',
  'Segoe UI',
];

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 42, 48, 54, 60, 72];

export const PAPER_SIZES_MM: Record<string, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
};

export const MARGIN_PRESETS: Record<string, Margins> = {
  normal: { top: 25.4, right: 25.4, bottom: 25.4, left: 25.4, header: 12.7, footer: 12.7 },
  narrow: { top: 12.7, right: 12.7, bottom: 12.7, left: 12.7, header: 8, footer: 8 },
  wide: { top: 25.4, right: 50.8, bottom: 25.4, left: 50.8, header: 12.7, footer: 12.7 },
  moderate: { top: 25.4, right: 19.05, bottom: 25.4, left: 19.05, header: 12.7, footer: 12.7 },
};

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  size: 'A4',
  customWidth: 210,
  customHeight: 297,
  orientation: 'portrait',
  margins: { ...MARGIN_PRESETS.normal },
  columns: 1,
  columnSpacing: 12,
  pageBorder: { enabled: false, color: '#94a3b8', width: 1.5, style: 'single' },
  pageBackground: '#ffffff',
  watermark: { enabled: false, text: 'CONCEPT', color: '#94a3b8', opacity: 0.12, diagonal: true },
  lineNumbers: false,
  verticalAlign: 'top',
};

export const DEFAULT_LOCALE = {
  language: 'nl-NL' as const,
  trackChanges: false,
  trackAuthor: 'Gebruiker',
  citationStyle: 'apa' as const,
};

export const DEFAULT_STYLES: StyleDef[] = [
  { id: 'normal', name: 'Normaal', kind: 'paragraph', builtin: true, fontFamily: 'Calibri', fontSize: 11, color: '#1f2937', lineHeight: 1.45, spaceAfter: 8 },
  { id: 'title', name: 'Titel', kind: 'paragraph', builtin: true, fontFamily: 'Georgia', fontSize: 28, bold: true, color: '#14265c', align: 'left', spaceAfter: 4 },
  { id: 'subtitle', name: 'Ondertitel', kind: 'paragraph', builtin: true, fontFamily: 'Calibri', fontSize: 14, color: '#51607a', align: 'left', spaceAfter: 14 },
  { id: 'heading1', name: 'Kop 1', kind: 'heading', headingLevel: 1, builtin: true, fontFamily: 'Calibri', fontSize: 20, bold: true, color: '#1b3a8f', spaceBefore: 16, spaceAfter: 8 },
  { id: 'heading2', name: 'Kop 2', kind: 'heading', headingLevel: 2, builtin: true, fontFamily: 'Calibri', fontSize: 15.5, bold: true, color: '#1f3f99', spaceBefore: 14, spaceAfter: 6 },
  { id: 'heading3', name: 'Kop 3', kind: 'heading', headingLevel: 3, builtin: true, fontFamily: 'Calibri', fontSize: 13, bold: true, color: '#233a73', spaceBefore: 12, spaceAfter: 4 },
  { id: 'heading4', name: 'Kop 4', kind: 'heading', headingLevel: 4, builtin: true, fontFamily: 'Calibri', fontSize: 11.5, bold: true, color: '#26395f', spaceBefore: 10, spaceAfter: 3 },
  { id: 'heading5', name: 'Kop 5', kind: 'heading', headingLevel: 5, builtin: true, fontFamily: 'Calibri', fontSize: 11, bold: true, color: '#2f405f', spaceBefore: 8, spaceAfter: 2 },
  { id: 'heading6', name: 'Kop 6', kind: 'heading', headingLevel: 6, builtin: true, fontFamily: 'Calibri', fontSize: 10.5, bold: true, italic: true, color: '#3a4b68', spaceBefore: 8, spaceAfter: 2 },
  { id: 'heading7', name: 'Kop 7', kind: 'heading', headingLevel: 7, builtin: true, fontFamily: 'Calibri', fontSize: 10.5, bold: true, color: '#445571', spaceBefore: 6, spaceAfter: 2 },
  { id: 'heading8', name: 'Kop 8', kind: 'heading', headingLevel: 8, builtin: true, fontFamily: 'Calibri', fontSize: 10, bold: true, italic: true, color: '#51607a', spaceBefore: 6, spaceAfter: 1 },
  { id: 'heading9', name: 'Kop 9', kind: 'heading', headingLevel: 9, builtin: true, fontFamily: 'Calibri', fontSize: 10, italic: true, color: '#5d6b83', spaceBefore: 6, spaceAfter: 1 },
  { id: 'quote', name: 'Citaat', kind: 'paragraph', builtin: true, fontFamily: 'Georgia', fontSize: 12, italic: true, color: '#37455f', spaceBefore: 8, spaceAfter: 10, background: '#f3f6fc', border: true },
  { id: 'caption', name: 'Bijschrift', kind: 'paragraph', builtin: true, fontFamily: 'Calibri', fontSize: 9.5, italic: true, color: '#526078', align: 'center', spaceAfter: 10 },
];

export const DEFAULT_METADATA: Metadata = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  description: '',
  category: '',
  company: '',
  createdAt: new Date().toISOString(),
  modifiedAt: new Date().toISOString(),
  lastModifiedBy: '',
  revision: 1,
};

export function text(value: string, marks?: DocNode['marks']): DocNode {
  return marks && marks.length ? { type: 'text', text: value, marks } : { type: 'text', text: value };
}

export function p(value = '', attrs: Record<string, any> = {}, marks?: DocNode['marks']): DocNode {
  const para: DocNode = { type: 'paragraph', attrs };
  if (value) {
    para.content = value.split('\n').flatMap((line, index) => {
      const nodes: DocNode[] = [];
      if (index > 0) nodes.push({ type: 'hardBreak' });
      if (line) nodes.push(text(line, marks));
      return nodes;
    });
  }
  return para;
}

export function h(level: number, value: string, attrs: Record<string, any> = {}): DocNode {
  const base = DEFAULT_STYLES.find((s) => s.id === `heading${level}`);
  const marks: DocNode['marks'] = base
    ? [
        ...(base.bold ? [{ type: 'bold' }] : []),
        ...(base.italic ? [{ type: 'italic' }] : []),
        ...(base.fontFamily ? [{ type: 'textStyle', attrs: { fontFamily: base.fontFamily } }] : []),
        ...(base.color ? [{ type: 'textStyle', attrs: { color: base.color } }] : []),
        ...(base.fontSize ? [{ type: 'fontSize', attrs: { size: base.fontSize } }] : []),
      ]
    : [];
  return { type: 'heading', attrs: { level, wrdStyle: `heading${level}`, ...attrs }, content: value ? [text(value, marks)] : [] };
}

export function listItem(value: string, nested?: DocNode[], marks?: DocNode['marks']): DocNode {
  const content: DocNode[] = [p(value, {}, marks)];
  if (nested?.length) content.push(...nested);
  return { type: 'listItem', content };
}

export function bulletList(items: DocNode[]): DocNode {
  return { type: 'bulletList', content: items };
}

export function orderedList(items: DocNode[], start = 1): DocNode {
  return { type: 'orderedList', attrs: { start, type: null }, content: items };
}

export function docField(name: string): DocNode {
  return { type: 'docField', attrs: { name } };
}

export function pageBreak(type: 'page' | 'section' | 'column' = 'page'): DocNode {
  return { type: 'pageBreak', attrs: { type } };
}

export function table(rows: string[][], opts: { header?: boolean; style?: string; widths?: string[] } = {}): DocNode {
  const header = opts.header !== false;
  return {
    type: 'table',
    attrs: { tableStyle: opts.style || 'grid', tableWidth: '100%', layout: 'auto' },
    content: rows.map((row, r) =>
      r === 0 && header
        ? {
            type: 'tableRow',
            content: row.map((cell) => ({
              type: 'tableHeader',
              attrs: { colspan: 1, rowspan: 1, colwidth: null },
              content: [p(cell)],
            })),
          }
        : {
            type: 'tableRow',
            content: row.map((cell) => ({
              type: 'tableCell',
              attrs: { colspan: 1, rowspan: 1, colwidth: null },
              content: [p(cell)],
            })),
          },
    ),
  };
}

export function rawDoc(content: DocNode[]): DocJSON {
  return { type: 'doc', content };
}

export function defaultHeadersFooters(): HeadersFooters {
  return {
    differentFirstPage: false,
    differentOddEven: false,
    headerDefault: rawDoc([p('', { textAlign: 'center' })]),
    headerFirst: null,
    headerEven: null,
    footerDefault: rawDoc([
      {
        type: 'paragraph',
        attrs: { textAlign: 'center' },
        content: [text('Pagina '), docField('pageNumber'), text(' van '), docField('totalPages')],
      },
    ]),
    footerFirst: null,
    footerEven: null,
  };
}

export function emptyDoc(): DocJSON {
  return rawDoc([p('')]);
}

export function createDefaultPackage(name = 'Document', doc?: DocJSON): DocPackage {
  const now = new Date().toISOString();
  return {
    format: 'openwrite',
    version: 1,
    name,
    doc: doc ?? emptyDoc(),
    metadata: { ...DEFAULT_METADATA, title: name.replace(/\.(docx|wrdpro)$/i, ''), createdAt: now, modifiedAt: now },
    styles: DEFAULT_STYLES.map((s) => ({ ...s })),
    pageSettings: { ...DEFAULT_PAGE_SETTINGS, margins: { ...DEFAULT_PAGE_SETTINGS.margins }, pageBorder: { ...DEFAULT_PAGE_SETTINGS.pageBorder }, watermark: { ...DEFAULT_PAGE_SETTINGS.watermark } },
    headersFooters: defaultHeadersFooters(),
    notes: [],
    sources: [],
    comments: [],
    settings: { ...DEFAULT_LOCALE },
  };
}

export function welcomeDoc(author = ''): DocJSON {
  const t = (value: string, marks?: DocNode['marks']) => text(value, marks);
  const accent = (value: string) => t(value, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#1f3f99' } }]);
  return rawDoc([
    p('OPENWRITE', { textAlign: 'left', spaceBefore: 12 }, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#3766f0', fontFamily: 'Calibri' } }, { type: 'fontSize', attrs: { size: 10 } }]),
    { type: 'heading', attrs: { level: 1, wrdStyle: 'title', spaceBefore: 2, spaceAfter: 4, lineHeight: 1.1 }, content: [t('Slimmer werken met documenten', [{ type: 'bold' }, { type: 'textStyle', attrs: { fontFamily: 'Georgia', color: '#14265c' } }, { type: 'fontSize', attrs: { size: 30 } }])] },
    p('Een complete, lokale tekstverwerker voor Windows, Android en je browser.', { wrdStyle: 'subtitle', spaceAfter: 16 }, [{ type: 'textStyle', attrs: { color: '#51607a' } }, { type: 'fontSize', attrs: { size: 13.5 } }]),
    p('Welkom! Dit document laat de belangrijkste functies van OpenWrite zien. Bewerk de tekst direct, voeg elementen toe via het lint en sla alles lokaal op. Je documenten blijven van jou.', { spaceAfter: 10 }),
    p('Alles wat je typt wordt automatisch bewaard in deze browser. Gebruik ', {}, []),
    h(2, 'Wat kun je direct doen?'),
    p('De editor ondersteunt professionele documentopmaak, echte A4-pagina’s en een groot aantal kantoorfuncties:'),
    bulletList([
      listItem('Rijke tekst opmaken met stijlen, kleuren, lijsten en alinea-instellingen.', undefined, []),
      listItem('Tabellen, afbeeldingen, vormen, tekstvakken, vergelijkingen en pictogrammen invoegen.', undefined, []),
      listItem('Kop- en voetteksten, paginanummers, inhoudsopgaven, voetnoten en eindnoten beheren.', undefined, []),
      listItem('DOCX-bestanden importeren en exporteren via echte Office Open XML.', undefined, []),
      listItem('Documenten opslaan als PDF, RTF, TXT of OpenWrite-document (.wrdpro).', undefined, []),
    ]),
    h(2, 'Een snelle start'),
    table(
      [
        ['Wat je wilt doen', 'Waar je het vindt', 'Sneltoets'],
        ['Nieuw of openen', 'Bestand', 'Ctrl + N / Ctrl + O'],
        ['Opslaan', 'Bestand of de opslagknop', 'Ctrl + S'],
        ['Zoeken en vervangen', 'Start → Bewerken', 'Ctrl + F / Ctrl + H'],
        ['Afdrukken of PDF', 'Bestand → Afdrukken', 'Ctrl + P'],
        ['Woorden tellen', 'Controleren', '—'],
      ],
      { header: true, style: 'grid' },
    ),
    p('', { spaceAfter: 4 }),
    h(3, 'Jouw gegevens blijven lokaal'),
    p('Standaard verlaat geen enkel document je apparaat. Automatische herstelpunten worden lokaal bewaard. Alleen wanneer je zelf een externe AI-provider inschakelt en een opdracht bevestigt, wordt de geselecteerde tekst verstuurd.', { spaceAfter: 12 }),
    p('Tip: kies Bestand → Sjablonen voor een professioneel begin van je rapport, cv, brief, factuur of projectplan.', { shading: '#eef4ff', border: true, borderColor: '#bdd2ff', spaceBefore: 4, spaceAfter: 12 }, [{ type: 'textStyle', attrs: { color: '#1e338b' } }]),
    pageBreak('page'),
    h(1, 'Aan de slag'),
    p(' Deze tweede pagina laat zien dat de paginering echt werkt: inhoud stroomt door naar de volgende A4-pagina, inclusief marges, kop- en voetteksten en paginanummers.'),
    h(2, 'Opmaak en stijlen'),
    p('Selecteer tekst en gebruik het tabblad Start om het lettertype, de grootte, kleur en uitlijning aan te passen. Kies een stijl zoals Kop 1 of Citaat voor een consistente uitstraling. Eigen stijlen maak en bewaar je via het stijlenmenu.'),
    p('Citaat: “Goede documenten ontstaan door aandacht voor structuur, ritme en leesbaarheid.”', { wrdStyle: 'quote', spaceBefore: 6, spaceAfter: 12 }, [{ type: 'italic' }, { type: 'textStyle', attrs: { fontFamily: 'Georgia', color: '#37455f' } }]),
    h(2, 'Samenwerken en controleren'),
    p('Gebruik Controleren voor spelling, grammatica, woordentelling, synoniemen, commentaren, wijzigingen bijhouden en toegankelijkheidscontrole. De spellingscontrole gebruikt een echte Hunspell-woordenlijst voor Nederlands en Engels.'),
    orderedList([
      listItem('Schrijf je tekst in de vertrouwde paginawergave.', undefined, []),
      listItem('Controleer spelling en stijl met het tabblad Controleren.', undefined, []),
      listItem('Exporteer naar DOCX voor Microsoft Word of LibreOffice, of naar PDF voor delen en afdrukken.', undefined, []),
    ]),
    h(2, 'Klaar voor meer'),
    p('Verken het lint: Invoegen, Indeling, Verwijzingen, Verzendlijsten, Beeld, Ontwerpen en Tekenen. Onder Help vind je sneltoetsen, het DOCX-compatibiliteitsrapport en deze handleiding.'),
    p(author ? `Dit document staat op naam van ${author}.` : 'Veel plezier met schrijven!', { spaceBefore: 8 }, [{ type: 'italic' }, { type: 'textStyle', attrs: { color: '#51607a' } }]),
  ]);
}

export const PAPER_LABEL: Record<string, string> = {
  A4: 'A4 (210 × 297 mm)',
  A3: 'A3 (297 × 420 mm)',
  A5: 'A5 (148 × 210 mm)',
  Letter: 'Letter (8,5 × 11 in)',
  Legal: 'Legal (8,5 × 14 in)',
  Custom: 'Aangepast papierformaat',
};

export function getPaperMm(settings: PageSettings): { width: number; height: number } {
  const base = settings.size === 'Custom' ? { width: settings.customWidth, height: settings.customHeight } : PAPER_SIZES_MM[settings.size] ?? PAPER_SIZES_MM.A4;
  return settings.orientation === 'landscape' ? { width: base.height, height: base.width } : { ...base };
}

export function getPageDimensionsPx(settings: PageSettings): { width: number; height: number } {
  const mm = getPaperMm(settings);
  return { width: Math.round(mm.width * MM_TO_PX), height: Math.round(mm.height * MM_TO_PX) };
}

export function getMarginsPx(settings: PageSettings) {
  const m = { ...MARGIN_PRESETS.normal, ...(settings.margins || {}) };
  return {
    top: (m.top ?? 25.4) * MM_TO_PX,
    right: (m.right ?? 25.4) * MM_TO_PX,
    bottom: (m.bottom ?? 25.4) * MM_TO_PX,
    left: (m.left ?? 25.4) * MM_TO_PX,
    header: (m.header ?? 12.7) * MM_TO_PX,
    footer: (m.footer ?? 12.7) * MM_TO_PX,
  };
}

export function mmToTwips(mm: number): number {
  return Math.round((mm / 25.4) * 1440);
}

export function twipsToMm(twips: number): number {
  return Math.round(((twips / 1440) * 25.4) * 10) / 10;
}

export function pxToTwips(px: number): number {
  return Math.round(px * 15);
}

export function twipsToPx(twips: number): number {
  return Math.round((twips / 15) * 100) / 100;
}

export function ptToHalfPoints(pt: number): number {
  return Math.round(pt * 2);
}

export function normalizeHex(color: string): string {
  if (!color) return '';
  const c = color.trim();
  if (c.startsWith('#')) {
    if (c.length === 4) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toUpperCase();
    return c.slice(0, 7).toUpperCase();
  }
  const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (m) {
    const hex = (n: string) => Number(n).toString(16).padStart(2, '0');
    return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`.toUpperCase();
  }
  return c.toUpperCase();
}

export function hexNoHash(color: string): string {
  const c = normalizeHex(color);
  if (c.startsWith('#')) return c.slice(1).toUpperCase();
  const named: Record<string, string> = { black: '000000', white: 'FFFFFF', red: 'FF0000', blue: '0000FF', green: '008000', yellow: 'FFFF00' };
  return named[c.toLowerCase()] ?? '';
}

export function fromHexNoHash(hex: string): string {
  if (!hex) return '';
  return `#${hex.replace(/^#/, '').slice(0, 6).toUpperCase()}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
