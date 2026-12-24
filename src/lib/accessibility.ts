import type { DocJSON, DocNode, DocPackage } from '../types';

export interface AccessibilityIssue {
  severity: 'error' | 'warning' | 'info';
  rule: string;
  message: string;
  detail?: string;
  pos?: number;
  fixable?: boolean;
}

function textOf(node: DocNode): string {
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return ' ';
  if (node.type === 'image') return node.attrs?.alt || '';
  if (node.type === 'docField' || node.type === 'mergeField' || node.type === 'noteRef') return '';
  return (node.content || []).map(textOf).join('');
}

export function checkAccessibility(pkg: DocPackage): AccessibilityIssue[] {
  const issues: AccessibilityIssue[] = [];
  const doc = pkg.doc;
  let headingCount = 0;
  let prevLevel = 0;
  let charCount = 0;
  let pos = 0;
  const checkInline = (node: DocNode, at: number) => {
    if (node.type === 'image') {
      const alt = String(node.attrs?.alt || '').trim();
      if (!alt) {
        issues.push({ severity: 'error', rule: 'image-alt', message: 'Afbeelding mist alternatieve tekst.', detail: 'Voeg in het rechterpaneel een beschrijving toe voor schermlezers.', pos: at });
      } else if (/^(image|img|afbeelding|foto|picture|screenshot|png|jpe?g)\b/i.test(alt) || /^[\d\s._-]+$/.test(alt)) {
        issues.push({ severity: 'warning', rule: 'image-alt-quality', message: `Alternatieve tekst is weinig beschrijvend: “${alt}”.`, detail: 'Beschrijf wat de afbeelding toont en waarom die relevant is.', pos: at });
      }
    }
    if (node.type === 'text' && node.marks?.some((m) => m.type === 'link')) {
      const txt = (node.text || '').trim().toLowerCase();
      if (/^(hier|klik hier|click here|here|link|deze link)$/.test(txt)) {
        issues.push({ severity: 'warning', rule: 'link-text', message: `Linktekst “${node.text}” is niet beschrijvend.`, detail: 'Gebruik een korte tekst die het doel van de link duidelijk maakt.', pos: at });
      }
    }
    if (node.type === 'text' && node.marks?.some((m) => m.type === 'textStyle' && m.attrs?.color)) {
      // flag very light text colors (probable low contrast on white)
      const color = String(node.marks.find((m) => m.type === 'textStyle')?.attrs?.color || '');
      const m = color.match(/^#?([0-9a-f]{6})$/i);
      if (m) {
        const r = parseInt(m[1].slice(0, 2), 16);
        const g = parseInt(m[1].slice(2, 4), 16);
        const b = parseInt(m[1].slice(4, 6), 16);
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        if (lum > 0.82 && (node.text || '').trim()) {
          issues.push({ severity: 'warning', rule: 'contrast', message: 'Zeer lichte tekstkleur kan onvoldoende contrast hebben op een witte pagina.', detail: `Kleur ${color} heeft een lage lichtheid.`, pos: at });
        }
      }
    }
    if (node.content) {
      let childPos = at + 1;
      for (const child of node.content) {
        checkInline(child, childPos);
        childPos += pmSize(child);
      }
    }
  };

  for (const node of doc.content || []) {
    if (node.type === 'heading') {
      headingCount += 1;
      const level = Number(node.attrs?.level) || 1;
      const text = textOf(node).trim();
      if (!text) issues.push({ severity: 'warning', rule: 'empty-heading', message: 'Een kop is leeg.', pos });
      if (prevLevel > 0 && level > prevLevel + 1) {
        issues.push({ severity: 'error', rule: 'heading-skip', message: `Kopniveau overgeslagen: van Kop ${prevLevel} naar Kop ${level}.`, detail: `“${text || 'Lege kop'}”`, pos });
      }
      if (prevLevel === 0 && level > 1) {
        issues.push({ severity: 'warning', rule: 'heading-start', message: `Het document begint met Kop ${level} in plaats van Kop 1.`, detail: `“${text || 'Lege kop'}”`, pos });
      }
      prevLevel = level;
      charCount += text.length;
    } else if (node.type === 'paragraph') {
      charCount += textOf(node).length;
    } else if (node.type === 'table') {
      const firstRow = doc.content && (node.content || [])[0];
      const hasHeaderCells = (firstRow?.content || []).some((c) => c.type === 'tableHeader');
      if (node.content && node.content.length > 1 && !hasHeaderCells) {
        issues.push({ severity: 'warning', rule: 'table-header', message: 'Tabel heeft geen duidelijke koprij.', detail: 'Markeer de eerste rij als koprij via Invoegen → Tabel → Koprij.', pos });
      }
      if ((node.content || []).some((r) => (r.content || []).some((c) => !textOf(c).trim()))) {
        issues.push({ severity: 'info', rule: 'table-empty-cell', message: 'Een tabel bevat een of meer lege cellen.', pos });
      }
    }
    checkInline(node, pos);
    pos += pmSize(node);
  }

  if (headingCount === 0 && charCount > 220) {
    issues.push({ severity: 'warning', rule: 'no-headings', message: 'Het document gebruikt geen koppen.', detail: 'Koppen helpen schermlezers en lezers om de structuur te begrijpen.' });
  }
  if (!pkg.metadata.title?.trim()) {
    issues.push({ severity: 'warning', rule: 'doc-title', message: 'Documenteigenschap “Titel” is leeg.', detail: 'Vul een titel in via Bestand → Documenteigenschappen.' });
  }
  const tableCount = (doc.content || []).filter((n) => n.type === 'table').length;
  if (tableCount > 0) issues.push({ severity: 'info', rule: 'table-nav', message: `${tableCount} tabel${tableCount === 1 ? '' : 'len'} gevonden. Controleer of de leesvolgorde logisch is.` });
  if (pkg.headersFooters?.headerDefault || pkg.headersFooters?.footerDefault) {
    const hfText = JSON.stringify(pkg.headersFooters);
    if (/<img|"type":"image"/.test(hfText)) issues.push({ severity: 'info', rule: 'header-images', message: 'Controleer of afbeeldingen in kop- en voetteksten alternatieve tekst hebben.' });
  }
  return issues;
}

function pmSize(node: DocNode): number {
  if (node.type === 'text') return (node.text || '').length;
  if (['image', 'hardBreak', 'docField', 'mergeField', 'noteRef', 'citation', 'crossRef', 'equation', 'iconNode', 'pageBreak', 'graphic', 'toc', 'indexBlock'].includes(node.type || '')) return 1;
  return 2 + (node.content || []).reduce((s, c) => s + pmSize(c), 0);
}

export function accessibilitySummary(issues: AccessibilityIssue[]) {
  return {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    infos: issues.filter((i) => i.severity === 'info').length,
  };
}
