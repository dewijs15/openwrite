import type { DocJSON, DocNode, DocPackage, Recipient } from '../types';
import { uniqId } from './editorUtils';

export const RECIPIENT_FIELDS = [
  { key: 'naam', label: 'Naam' },
  { key: 'bedrijf', label: 'Bedrijf' },
  { key: 'adres', label: 'Adres' },
  { key: 'postcode', label: 'Postcode' },
  { key: 'plaats', label: 'Plaats' },
  { key: 'email', label: 'E-mail' },
  { key: 'aanhef', label: 'Aanhef' },
];

const HEADER_ALIASES: Record<string, string> = {
  name: 'naam',
  naam: 'naam',
  volledigenaam: 'naam',
  company: 'bedrijf',
  bedrijf: 'bedrijf',
  organisatie: 'bedrijf',
  address: 'adres',
  adres: 'adres',
  straat: 'adres',
  zip: 'postcode',
  zipcode: 'postcode',
  postalcode: 'postcode',
  postcode: 'postcode',
  city: 'plaats',
  plaats: 'plaats',
  woonplaats: 'plaats',
  email: 'email',
  emailadres: 'email',
  mail: 'email',
  salutation: 'aanhef',
  aanhef: 'aanhef',
  aanhefbrief: 'aanhef',
};

export function normalizeHeader(header: string): string {
  const clean = header.trim().toLowerCase().replace(/[\s_\-]+/g, '');
  return HEADER_ALIASES[clean] || clean;
}

export function emptyRecipient(): Recipient {
  return { id: uniqId('rcpt'), naam: '', bedrijf: '', adres: '', postcode: '', plaats: '', email: '', aanhef: '' };
}

export function normalizeRecipient(raw: Record<string, any>, index = 0): Recipient {
  const out: Record<string, any> = { ...emptyRecipient(), id: raw.id || uniqId('rcpt') };
  const fixedKeys = new Set(['id', 'naam', 'bedrijf', 'adres', 'postcode', 'plaats', 'email', 'aanhef']);
  for (const [key, value] of Object.entries(raw)) {
    if (fixedKeys.has(key)) continue;
    // Keep extra fields under their normalized header key so merge fields can use them.
    const norm = normalizeHeader(key);
    out[norm] = value == null ? '' : String(value);
  }
  for (const key of Object.keys(HEADER_ALIASES)) {
    void key;
  }
  out.naam = String(raw.naam ?? raw.name ?? raw.Naam ?? raw.Name ?? '');
  out.bedrijf = String(raw.bedrijf ?? raw.company ?? raw.Bedrijf ?? '');
  out.adres = String(raw.adres ?? raw.address ?? raw.Adres ?? '');
  out.postcode = String(raw.postcode ?? raw.zip ?? raw.Postcode ?? '');
  out.plaats = String(raw.plaats ?? raw.city ?? raw.Plaats ?? '');
  out.email = String(raw.email ?? raw.Email ?? raw.emailadres ?? '');
  out.aanhef = String(raw.aanhef ?? raw.salutation ?? raw.Aanhef ?? '');
  if (!out.aanhef) out.aanhef = out.naam ? `Geachte ${out.naam},` : 'Geachte heer/mevrouw,';
  if (!out.naam) out.naam = `Relatie ${index + 1}`;
  return out as Recipient;
}

/** RFC-4180-style CSV parser with automatic delimiter detection and quoted newlines. */
export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const clean = text.replace(/^\uFEFF/, '');
  // Detect delimiter from the first non-empty line, ignoring quoted segments.
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim().length) || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === ',' || ch === ';' || ch === '\t')) counts[ch] += 1;
  }
  const delimiter = counts[';'] >= counts[','] && counts[';'] >= counts['\t'] ? ';' : counts['\t'] > counts[','] ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  if (!rows.length) return { headers: [], rows: [] };
  const headers = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1).map((r) => {
    const padded = headers.map((_, i) => (r[i] ?? '').trim());
    return padded;
  });
  return { headers, rows: dataRows };
}

export function tableToRecipients(headers: string[], rows: string[][]): Recipient[] {
  const normalized = headers.map((h) => normalizeHeader(h));
  return rows
    .filter((r) => r.some((c) => String(c || '').trim() !== ''))
    .map((r, idx) => {
      const raw: Record<string, any> = {};
      normalized.forEach((h, i) => {
        if (h) raw[h] = r[i] ?? '';
      });
      return normalizeRecipient(raw, idx);
    });
}

export async function parseSpreadsheet(bytes: Uint8Array, fileName: string): Promise<{ headers: string[]; rows: string[][] }> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = new TextDecoder('utf-8').decode(bytes);
    return parseCsv(text);
  }
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(bytes, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('Het spreadsheet bevat geen werkbladen.');
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '', raw: false });
  const nonEmpty = matrix.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
  if (!nonEmpty.length) return { headers: [], rows: [] };
  const headers = (nonEmpty[0] as any[]).map((h) => String(h ?? '').trim());
  const rows = nonEmpty.slice(1).map((r) => headers.map((_, i) => String((r as any[])[i] ?? '').trim()));
  return { headers, rows };
}

export function recordsToCsv(recipients: Recipient[]): string {
  const extras = Array.from(new Set(recipients.flatMap((r) => Object.keys(r)))).filter((k) => k !== 'id');
  const escape = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [extras.map(escape).join(';')];
  for (const r of recipients) lines.push(extras.map((k) => escape(String(r[k] ?? ''))).join(';'));
  return lines.join('\r\n');
}

export function mergeValueFor(recipient: Recipient | undefined, field: string): string {
  if (!recipient) return '';
  const key = normalizeHeader(field);
  const val = recipient[field] ?? recipient[key] ?? recipient[field.toLowerCase()];
  return val == null ? '' : String(val);
}

function replaceMergeFields(node: DocNode, recipient: Recipient): DocNode {
  if (node.type === 'mergeField') {
    const value = mergeValueFor(recipient, node.attrs?.field || '');
    return value ? { type: 'text', text: value } : { type: 'text', text: '' };
  }
  if (node.content) return { ...node, content: node.content.map((c) => replaceMergeFields(c, recipient)) };
  return { ...node };
}

export function personalizeDoc(doc: DocJSON, recipient: Recipient): DocJSON {
  return { type: 'doc', content: (doc.content || []).map((n) => replaceMergeFields(n, recipient)) };
}

export function personalizePackage(pkg: DocPackage, recipient: Recipient, index = 0): DocPackage {
  const doc = personalizeDoc(pkg.doc, recipient);
  const safeName = (recipient.naam || `ontvanger-${index + 1}`).replace(/[\\/:*?"<>|]+/g, '-').trim();
  const base = pkg.name.replace(/\.(wrdpro|docx)$/i, '');
  return {
    ...JSON.parse(JSON.stringify(pkg)),
    name: `${base} - ${safeName}.docx`,
    doc,
    metadata: { ...pkg.metadata, title: `${pkg.metadata.title || base} — ${recipient.naam}` },
  };
}

export function hasMergeFields(doc: DocJSON): boolean {
  let found = false;
  const walk = (n: DocNode) => {
    if (found) return;
    if (n.type === 'mergeField') found = true;
    n.content?.forEach(walk);
  };
  (doc.content || []).forEach(walk);
  return found;
}

export const SAMPLE_RECIPIENTS: Recipient[] = [
  normalizeRecipient({ naam: 'Sophie de Vries', bedrijf: 'De Vries Ontwerp', adres: 'Havenstraat 12', postcode: '3011 AB', plaats: 'Rotterdam', email: 'sophie@devriesontwerp.nl', aanhef: 'Geachte mevrouw De Vries,' }, 0),
  normalizeRecipient({ naam: 'Daan Jansen', bedrijf: 'Jansen & Partners', adres: 'Kerkweg 4', postcode: '3512 CD', plaats: 'Utrecht', email: 'daan@jansenpartners.nl', aanhef: 'Geachte heer Jansen,' }, 1),
  normalizeRecipient({ naam: 'Fatima El Amrani', bedrijf: 'Studio Noor', adres: 'Stationsplein 8', postcode: '5611 EX', plaats: 'Eindhoven', email: 'fatima@studionoor.nl', aanhef: 'Geachte mevrouw El Amrani,' }, 2),
];
