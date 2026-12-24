import type { DocPackage } from '../types';
import { normalizePackage } from '../store/useAppStore';
import { importDocx } from './docx/import';
import { exportDocx, type DocxExportResult } from './docx/export';
import { exportPdf } from './pdf';
import { exportRtf, importRtf, exportTxt, importTxt } from './rtf';
import type { OpenedFile, SavedFileResult } from './fileIO';
import { mimeForName, saveFileNative } from './fileIO';

export interface OpenResult {
  pkg: DocPackage;
  sourceType: 'wrdpro' | 'docx' | 'rtf' | 'txt';
  warnings: string[];
  dirty: boolean;
}

function cleanFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'Document';
}

export function baseName(name: string): string {
  return name.replace(/\.(wrdpro|docx|rtf|txt|pdf)$/i, '');
}

export function withExtension(name: string, ext: string): string {
  const clean = cleanFileName(baseName(name));
  return `${clean}.${ext}`;
}

/**
 * Geeft de naam voor het volgende nieuwe, lege bestand: "Nieuw document 1.wrdpro",
 * "Nieuw document 2.wrdpro", enz. Bestaande namen worden overgeslagen, zodat
 * elke aanroep een uniek nieuw bestand oplevert.
 */
export function nextNewDocumentName(existingNames: string[]): string {
  let highest = 0;
  const taken = new Set<string>();
  for (const raw of existingNames) {
    const value = String(raw || '').trim();
    if (!value) continue;
    taken.add(value.toLowerCase());
    const match = /^Nieuw document (\d+)$/i.exec(baseName(value).trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > highest) highest = n;
    }
  }
  let next = highest + 1;
  while (taken.has(`nieuw document ${next}.wrdpro`)) next += 1;
  return `Nieuw document ${next}.wrdpro`;
}

export async function parseOpenedFile(opened: OpenedFile): Promise<OpenResult> {
  const name = opened.name || 'document';
  const lower = name.toLowerCase();
  const bytes = opened.bytes;
  if (!bytes || !bytes.length) throw new Error('Het bestand is leeg.');
  if (bytes.length > 80 * 1024 * 1024) throw new Error('Het bestand is groter dan 80 MB en kan niet worden geopend.');

  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const head = new TextDecoder('utf-8').decode(bytes.slice(0, Math.min(bytes.length, 64))).trimStart();
  const isJson = head.startsWith('{');
  const isRtf = /^\{\\rtf/.test(head);

  // Let op: RTF-bestanden beginnen met '{\rtf', wat ook op JSON lijkt. Sluit RTF daarom expliciet uit.
  if (lower.endsWith('.wrdpro') || (isJson && !isRtf && !lower.endsWith('.docx') && !lower.endsWith('.rtf'))) {
    return parseWrdpro(name, bytes);
  }
  if (lower.endsWith('.docx') || isZip) {
    const result = await importDocx({ name, bytes });
    return { pkg: result.pkg, sourceType: 'docx', warnings: result.warnings, dirty: true };
  }
  if (lower.endsWith('.rtf') || isRtf) {
    const result = importRtf({ name, bytes });
    return { pkg: result.pkg, sourceType: 'rtf', warnings: result.warnings, dirty: true };
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv')) {
    const pkg = importTxt({ name, bytes });
    return { pkg, sourceType: 'txt', warnings: [], dirty: true };
  }
  if (lower.endsWith('.doc')) {
    throw new Error('Oude .doc-bestanden (Word 97-2003) worden niet ondersteund. Open het bestand in Word of LibreOffice en sla het op als .docx.');
  }
  if (isJson) return parseWrdpro(name, bytes);
  throw new Error('Dit bestandstype wordt niet ondersteund. Kies een .wrdpro-, .docx-, .rtf- of .txt-bestand.');
}

export function parseWrdpro(name: string, bytes: Uint8Array): OpenResult {
  let parsed: any;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8').decode(bytes));
  } catch {
    throw new Error('Het OpenWrite-document is beschadigd: de JSON kon niet worden gelezen.');
  }
  // 'openwrite' is het huidige formaat; 'word-rebuild-pro' blijft geldig voor bestaande bestanden.
  if (!parsed || (parsed.format !== 'openwrite' && parsed.format !== 'word-rebuild-pro') || !parsed.doc) {
    throw new Error('Dit is geen geldig OpenWrite-document (.wrdpro).');
  }
  const pkg = normalizePackage(parsed, name.replace(/\.wrdpro$/i, ''));
  pkg.name = withExtension(pkg.name || name, 'wrdpro');
  return { pkg, sourceType: 'wrdpro', warnings: [], dirty: false };
}

export function serializeWrdpro(pkg: DocPackage): { bytes: Uint8Array; fileName: string } {
  const clean: DocPackage = { ...pkg, format: 'openwrite', version: 1, name: withExtension(pkg.name, 'wrdpro') };
  const text = JSON.stringify(clean, null, 1);
  const bytes = new TextEncoder().encode(text);
  return { bytes, fileName: clean.name };
}

export async function saveWrdproFile(pkg: DocPackage): Promise<SavedFileResult & { fileName: string; bytes: Uint8Array }> {
  const { bytes, fileName } = serializeWrdpro(pkg);
  const res = await saveFileNative({ suggestedName: fileName, bytes, mime: mimeForName(fileName), filter: 'wrdpro', description: 'OpenWrite-document' });
  return { ...res, fileName, bytes };
}

export async function buildDocx(pkg: DocPackage): Promise<DocxExportResult> {
  return exportDocx(pkg);
}

export async function saveDocxFile(pkg: DocPackage): Promise<{ result: SavedFileResult; exportResult: DocxExportResult }> {
  const exportResult = await exportDocx(pkg);
  const result = await saveFileNative({
    suggestedName: exportResult.fileName,
    bytes: exportResult.bytes,
    mime: mimeForName(exportResult.fileName),
    filter: 'docx',
    description: 'Word-document',
  });
  return { result, exportResult };
}

export async function savePdfFile(pkg: DocPackage): Promise<{ result: SavedFileResult; fileName: string; bytes: Uint8Array; pages: number }> {
  const pdf = await exportPdf(pkg);
  const result = await saveFileNative({ suggestedName: pdf.fileName, bytes: pdf.bytes, mime: 'application/pdf', filter: 'any', description: 'PDF-document' });
  return { result, fileName: pdf.fileName, bytes: pdf.bytes, pages: pdf.pages };
}

export async function saveRtfFile(pkg: DocPackage): Promise<{ result: SavedFileResult; fileName: string; bytes: Uint8Array }> {
  const rtf = exportRtf(pkg);
  const result = await saveFileNative({ suggestedName: rtf.fileName, bytes: rtf.bytes, mime: 'application/rtf', filter: 'rtf', description: 'RTF-document' });
  return { result, fileName: rtf.fileName, bytes: rtf.bytes };
}

export async function saveTxtFile(pkg: DocPackage): Promise<{ result: SavedFileResult; fileName: string; bytes: Uint8Array }> {
  const txt = exportTxt(pkg);
  const result = await saveFileNative({ suggestedName: txt.fileName, bytes: txt.bytes, mime: mimeForName(txt.fileName), filter: 'any', description: 'Tekstdocument' });
  return { result, fileName: txt.fileName, bytes: txt.bytes };
}

export function downloadExport(bytes: Uint8Array, fileName: string): SavedFileResult {
  return saveFallback(bytes, fileName);
}

import { downloadBytes } from './fileIO';
function saveFallback(bytes: Uint8Array, fileName: string): SavedFileResult {
  return downloadBytes(bytes, fileName, mimeForName(fileName));
}
