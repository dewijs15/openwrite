import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { createDefaultPackage, DEFAULT_STYLES, getMarginsPx, getPageDimensionsPx, MARGIN_PRESETS } from '../defaults';
import {
  RECIPIENT_FIELDS, SAMPLE_RECIPIENTS, emptyRecipient, hasMergeFields, normalizeHeader, parseCsv, parseSpreadsheet,
  personalizeDoc, personalizePackage, recordsToCsv, tableToRecipients,
} from '../mailMerge';
import { lookupSynonyms, thesaurusSize } from '../thesaurus';
import { diffHunks, diffWords } from '../diff';
import { checkAccessibility } from '../accessibility';
import { AI_ACTIONS, buildPrompt, runAiAction, validateAiConfig } from '../ai';
import { DESIGN_PRESETS, applyDesignPreset, buildStylesForPreset } from '../designPresets';
import { TEMPLATES, TEMPLATE_CATEGORIES, buildTemplate } from '../templates';
import { sanitizeUrl } from '../editorSetup';
import { estimateLines, pageForPos } from '../pagination';
import { formatBibliography, formatCitation, mergeValue } from '../runtime';
import type { AIConfig, DocJSON, DocNode, DocPackage, Recipient, SourceItem } from '../../types';

const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(FIX, name)));
const text = (t: string, marks?: any[]): DocNode => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const para = (t: string): DocNode => ({ type: 'paragraph', content: t ? [text(t)] : [] });
function doc(...content: DocNode[]): DocJSON {
  return { type: 'doc', content };
}
function walk(node: any, fn: (n: any) => void) {
  fn(node);
  node.content?.forEach((c: any) => walk(c, fn));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Samenvoegen (mail merge)', () => {
  it('herkent kolomkoppen, aliassen en lege velden', () => {
    expect(normalizeHeader('E-mailadres')).toBe('email');
    expect(normalizeHeader('Naam')).toBe('naam');
    expect(normalizeHeader('Postcode')).toBe('postcode');
    const rec = emptyRecipient();
    expect(rec.id).toBeTruthy();
    expect(rec.naam).toBe('');
    expect(RECIPIENT_FIELDS.map((f) => f.key)).toContain('aanhef');
  });

  it('leest de CSV-fixture met puntkomma’s en maakt ontvangers aan', async () => {
    const parsed = await parseSpreadsheet(fixture('ontvangers.csv'), 'ontvangers.csv');
    expect(parsed.headers).toContain('naam');
    expect(parsed.rows.length).toBe(3);
    const list = tableToRecipients(parsed.headers, parsed.rows);
    expect(list.length).toBe(3);
    expect(list[0].naam).toBe('Sophie de Vries');
    expect(list[0].plaats).toBe('Rotterdam');
    expect(list[1].bedrijf).toBe('Jansen & Partners');
    expect(list[2].aanhef).toBe('Geachte mevrouw El Amrani,');
    expect(list[0].id).not.toBe(list[1].id);
  });

  it('leest kommagescheiden CSV met aanhalingstekens en nieuwe regels', () => {
    const parsed = parseCsv('naam,plaats,notitie\n"Jansen, Jan",Utrecht,"Regel een\nRegel twee"\nPiet,Delft,');
    expect(parsed.headers).toEqual(['naam', 'plaats', 'notitie']);
    expect(parsed.rows[0][0]).toBe('Jansen, Jan');
    expect(parsed.rows[0][2]).toBe('Regel een\nRegel twee');
    expect(parsed.rows[1]).toEqual(['Piet', 'Delft', '']);
  });

  it('leest een echt XLSX-werkblad', async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['naam', 'bedrijf', 'plaats', 'email'],
      ['Anna Bakker', 'Bakker BV', 'Groningen', 'anna@bakker.nl'],
      ['Bram Smit', 'Smit AG', 'Haarlem', 'bram@smit.nl'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ontvangers');
    const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    const parsed = await parseSpreadsheet(bytes, 'lijst.xlsx');
    expect(parsed.headers).toEqual(['naam', 'bedrijf', 'plaats', 'email']);
    expect(parsed.rows.length).toBe(2);
    const list = tableToRecipients(parsed.headers, parsed.rows);
    expect(list[0].naam).toBe('Anna Bakker');
    expect(list[1].email).toBe('bram@smit.nl');
  });

  it('vervangt samenvoegvelden en personaliseert een pakket', () => {
    const source = doc(
      para('Aan: '),
      { type: 'paragraph', content: [text('Beste '), { type: 'mergeField', attrs: { field: 'naam' } }, text(', welkom bij '), { type: 'mergeField', attrs: { field: 'bedrijf' } }] },
    );
    source.content![0].content!.push({ type: 'mergeField', attrs: { field: 'naam' } });
    expect(hasMergeFields(source)).toBe(true);
    const person: Recipient = { ...SAMPLE_RECIPIENTS[0], naam: 'Sophie de Vries', bedrijf: 'De Vries Ontwerp' };
    const result = personalizeDoc(source, person);
    const json = JSON.stringify(result);
    expect(json).toContain('Sophie de Vries');
    expect(json).toContain('De Vries Ontwerp');
    expect(json).not.toContain('mergeField');
    expect(hasMergeFields(result)).toBe(false);
    expect(mergeValue('naam')).toBe('«naam»');
    const pkg = createDefaultPackage('Brief.docx', source);
    const merged = personalizePackage(pkg, person, 0);
    expect(merged.name).toContain('Sophie de Vries');
    expect(merged.name.endsWith('.docx')).toBe(true);
    expect(JSON.stringify(merged.doc)).toContain('Sophie de Vries');
    // Origineel pakket blijft ongewijzigd.
    expect(hasMergeFields(pkg.doc)).toBe(true);
  });

  it('exporteert ontvangers naar CSV en leest die terug', () => {
    const csv = recordsToCsv(SAMPLE_RECIPIENTS);
    expect(csv.split('\r\n').length).toBe(SAMPLE_RECIPIENTS.length + 1);
    const parsed = parseCsv(csv);
    expect(parsed.rows.length).toBe(SAMPLE_RECIPIENTS.length);
    expect(parsed.rows[0].join('|')).toContain('Sophie de Vries');
  });
});

describe('Thesaurus en synoniemen', () => {
  it('vindt synoniemen en is hoofdletterongevoelig', () => {
    expect(thesaurusSize()).toBeGreaterThan(50);
    expect(lookupSynonyms('belangrijk')).toContain('essentieel');
    expect(lookupSynonyms('Belangrijk!')).toEqual(lookupSynonyms('belangrijk'));
    expect(lookupSynonyms('bestaatnietxyz')).toEqual([]);
    expect(lookupSynonyms('')).toEqual([]);
  });
});

describe('Vergelijken (diff)', () => {
  it('markeert toegevoegde en verwijderde woorden', () => {
    const d = diffWords('De snelle vos springt over de hond.', 'De snelle kat springt over de hond.');
    expect(d.added).toBeGreaterThan(0);
    expect(d.removed).toBeGreaterThan(0);
    const rebuiltOld = d.ops.filter((o) => o.type !== 'insert').map((o) => o.text).join('');
    const rebuiltNew = d.ops.filter((o) => o.type !== 'delete').map((o) => o.text).join('');
    expect(rebuiltOld).toBe('De snelle vos springt over de hond.');
    expect(rebuiltNew).toBe('De snelle kat springt over de hond.');
    expect(d.truncated).toBe(false);
  });

  it('geeft geen wijzigingen voor identieke tekst en groepeert hunks', () => {
    const same = diffWords('Hetzelfde', 'Hetzelfde');
    expect(same.added).toBe(0);
    expect(same.removed).toBe(0);
    const big = diffWords('a '.repeat(1500) + 'oud', 'a '.repeat(1500) + 'nieuw');
    expect(big.truncated).toBe(true);
    const hunks = diffHunks(diffWords('een twee drie vier vijf', 'een twee DRIE vier vijf'));
    expect(hunks.length).toBeGreaterThanOrEqual(1);
  });
});

describe('Toegankelijkheidscontrole', () => {
  it('vindt ontbrekende alt-tekst, overgeslagen kopniveaus en vage links', () => {
    const pkg = createDefaultPackage('Toegankelijkheid.docx', doc(
      { type: 'heading', attrs: { level: 1 }, content: [text('Titel')] },
      { type: 'heading', attrs: { level: 3 }, content: [text('Overgeslagen niveau')] },
      { type: 'paragraph', content: [{ type: 'image', attrs: { src: 'data:image/png;base64,AAAA', alt: '' } }] },
      { type: 'paragraph', content: [text('Klik '), text('hier', [{ type: 'link', attrs: { href: 'https://example.com' } }]), text(' voor meer.')] },
    ));
    pkg.metadata.title = '';
    const issues = checkAccessibility(pkg);
    const rules = issues.map((i) => i.rule);
    expect(issues.some((i) => i.rule === 'image-alt' && i.severity === 'error')).toBe(true);
    expect(rules.some((r) => /heading/.test(r))).toBe(true);
    expect(issues.some((i) => /link/i.test(i.rule))).toBe(true);
  });

  it('keurt een net document zonder fouten', () => {
    const pkg = createDefaultPackage('Net.docx', doc(
      { type: 'heading', attrs: { level: 1 }, content: [text('Kop')] },
      { type: 'paragraph', content: [text('Een gewone, goed leesbare alinea met voldoende tekst.'), { type: 'image', attrs: { src: 'data:image/png;base64,AAAA', alt: 'Grafiek van de omzet per kwartaal' } }] },
    ));
    pkg.metadata.title = 'Net document';
    const errors = checkAccessibility(pkg).filter((i) => i.severity === 'error' && i.rule === 'image-alt');
    expect(errors.length).toBe(0);
  });
});

describe('Optionele AI-module', () => {
  const base: AIConfig = { enabled: true, baseUrl: 'https://api.example.test/v1', model: 'test-model', apiKey: 'sk-test', consent: true };

  it('valideert configuratie en weigert onveilige URL’s', () => {
    expect(validateAiConfig({ ...base, enabled: false })).toMatch(/niet ingeschakeld/i);
    expect(validateAiConfig({ ...base, baseUrl: 'http://evil.example/v1' })).toMatch(/https/i);
    expect(validateAiConfig({ ...base, baseUrl: 'http://localhost:11434/v1' })).toBeNull();
    expect(validateAiConfig({ ...base, apiKey: '' })).toMatch(/API-sleutel/i);
    expect(validateAiConfig({ ...base, model: '' })).toMatch(/modelnaam/i);
    expect(validateAiConfig(base)).toBeNull();
  });

  it('bouwt prompts per actie', () => {
    expect(AI_ACTIONS.map((a) => a.id)).toContain('rewrite');
    const rewrite = buildPrompt('rewrite', 'Hallo wereld');
    expect(rewrite.user).toContain('Hallo wereld');
    const ask = buildPrompt('ask', 'Documenttekst', 'Wat is de conclusie?');
    expect(ask.user).toContain('Wat is de conclusie?');
    expect(ask.user).toContain('Documenttekst');
    const translated = buildPrompt('translate-en', 'Goedemorgen', undefined, 'en-US');
    expect(translated.user).toMatch(/English|Engels/i);
  });

  it('verstuurt alleen na geldige configuratie en verwerkt het antwoord', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '  Herschreven tekst.  ' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const out = await runAiAction(base, 'rewrite', 'Oude tekst');
    expect(out).toBe('Herschreven tekst.');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.test/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(init.body);
    expect(body.model).toBe('test-model');
    expect(body.messages[1].content).toContain('Oude tekst');
    await expect(runAiAction({ ...base, enabled: false }, 'rewrite', 'x')).rejects.toThrow(/niet ingeschakeld/i);
    vi.unstubAllGlobals();
  });

  it('geeft begrijpelijke fouten bij 401, 429 en netwerkfouten', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'invalid key' } }), { status: 401 })));
    await expect(runAiAction(base, 'summarize', 'tekst')).rejects.toThrow(/401/);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 429 })));
    await expect(runAiAction(base, 'summarize', 'tekst')).rejects.toThrow(/429/);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));
    await expect(runAiAction(base, 'summarize', 'tekst')).rejects.toThrow(/niet bereikbaar/i);
    vi.unstubAllGlobals();
  });
});

describe('Sjablonen, ontwerpstijlen en documenthulpfuncties', () => {
  it('kan elk ingebouwd sjabloon bouwen', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(6);
    expect(TEMPLATE_CATEGORIES[0]).toBe('Alle');
    for (const t of TEMPLATES) {
      const pkg = buildTemplate(t.id);
      expect(pkg, t.id).toBeTruthy();
      expect(pkg!.doc.content!.length, t.id).toBeGreaterThan(0);
      expect(pkg!.styles.length, t.id).toBeGreaterThan(0);
      expect(pkg!.name).toMatch(/\.(wrdpro|docx)$/);
    }
    expect(buildTemplate('bestaat-niet')).toBeNull();
  });

  it('bouwt stijlen per ontwerppreset', () => {
    expect(DESIGN_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of DESIGN_PRESETS) {
      const styles = buildStylesForPreset(DEFAULT_STYLES, preset);
      expect(styles.find((s) => s.id === 'heading1')?.color).toBe(preset.h1);
      expect(styles.find((s) => s.id === 'normal')?.fontFamily).toBe(preset.bodyFont);
    }
    applyDesignPreset(DESIGN_PRESETS[1]);
  });

  it('sanitiseert URL’s tegen javascript:- en data:-injectie', () => {
    expect(sanitizeUrl('https://example.com/pad?x=1')).toBe('https://example.com/pad?x=1');
    expect(sanitizeUrl('www.example.com')).toBe('https://www.example.com');
    expect(sanitizeUrl('info@example.com')).toBe('mailto:info@example.com');
    expect(sanitizeUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeUrl('vbscript:msgbox(1)')).toBe('');
    expect(sanitizeUrl('  ')).toBe('');
  });

  it('berekent paginageometrie en schat regels', () => {
    const pkg = createDefaultPackage('A4.docx');
    const dims = getPageDimensionsPx(pkg.pageSettings);
    expect(dims.width).toBeGreaterThan(700);
    expect(dims.height).toBeGreaterThan(1000);
    pkg.pageSettings.orientation = 'landscape';
    const land = getPageDimensionsPx(pkg.pageSettings);
    expect(land.width).toBeGreaterThan(land.height);
    const m = getMarginsPx({ ...pkg.pageSettings, margins: { top: 10, right: 10, bottom: 10, left: 10 } as any });
    expect(m.top).toBeGreaterThan(0);
    expect(Number.isFinite(m.header)).toBe(true);
    expect(getMarginsPx({ ...pkg.pageSettings, margins: { ...MARGIN_PRESETS.narrow } }).left).toBeCloseTo(12.7 * 3.7795, 1);
    expect(estimateLines('een twee drie vier vijf zes', 10)).toBeGreaterThanOrEqual(2);
    expect(pageForPos(null, 1, 1000, 3)).toBe(1);
  });

  it('formatteert citaten en bibliografieën in meerdere stijlen', () => {
    const source: SourceItem = { id: 's1', type: 'book', author: 'Jansen, Jan', title: 'Testboek', year: '2024', publisher: 'Uitgeverij', city: 'Amsterdam', url: '', accessed: '' };
    const apa = formatCitation(['s1'], 'apa');
    const ieee = formatCitation(['s1'], 'ieee');
    expect(apa.length).toBeGreaterThan(3);
    expect(ieee.length).toBeGreaterThan(3);
    expect(formatBibliography(source, 0, 'apa')).toContain('Jansen');
    expect(formatBibliography(source, 0, 'ieee')).toContain('Testboek');
    $: {
      // Niets: alleen controleren dat onbekende stijlen niet crashen.
      expect(typeof formatBibliography(source, 1, 'onbekend')).toBe('string');
    }
  });
});
