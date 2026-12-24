import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import katex from 'katex';
import { AlignCenter, AlignLeft, AlignRight, Bold, Check, Eraser, Hash, ImagePlus, Italic, Plus, Trash2, Undo2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Modal, Field, Tabs } from '../ui';
import { ed, getEditorOutline, insertCover, insertTable, insertText, refreshLabels, syncRuntimeFromStore } from '../../lib/actions';
import { FONT_FAMILIES, FONT_SIZES, MARGIN_PRESETS, PAPER_SIZES_MM } from '../../lib/defaults';
import { buildExtensions } from '../../lib/editorSetup';
import { ICON_NAMES, SHAPES, TOC_EXPORT_HELPERS } from '../../lib/editorExtensions';
import { sanitizeUrl } from '../../lib/editorSetup';
import { selectedText } from '../../lib/editorUtils';
import type { DocJSON, PageSettings, StyleDef, Watermark } from '../../types';

const close = () => useAppStore.getState().closeModal();
const toast = (kind: any, message: string) => useAppStore.getState().pushToast(kind, message);

function afterDoc(extra: { outline?: any } = {}) {
  const editor = ed();
  if (!editor) return;
  const st = useAppStore.getState();
  st.updateFromEditor(editor.getJSON() as any, { outline: extra.outline ?? getEditorOutline(editor) });
}
function blockAttrs() {
  const editor = ed();
  if (!editor) return {} as Record<string, any>;
  return editor.isActive('heading') ? editor.getAttributes('heading') : editor.getAttributes('paragraph');
}
function applyBlock(attrs: Record<string, any>) {
  const editor = ed();
  if (!editor) return;
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  editor.chain().focus().updateAttributes(type, attrs).run();
  afterDoc();
}
const cm = (mm: number) => Math.round((mm / 10) * 100) / 100;
const mm = (v: string | number) => Math.round((Number(v) || 0) * 10 * 100) / 100;

/* ------------------------------------------------------------------ */
/* Paragraph                                                           */
/* ------------------------------------------------------------------ */

export function ParagraphDialog() {
  const a = blockAttrs();
  const [form, setForm] = useState({
    align: (a.textAlign as string) || 'left',
    lineHeight: Number(a.lineHeight ?? 1.45),
    spaceBefore: Number(a.spaceBefore ?? 0),
    spaceAfter: Number(a.spaceAfter ?? 8),
    indent: Number(a.indent ?? 0),
    firstLineIndent: Number(a.firstLineIndent ?? 0),
  });
  return (
    <Modal
      title="Alinea-instellingen"
      subtitle="Uitlijning, regelafstand, afstand en inspringing voor de huidige alinea"
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { applyBlock({ textAlign: 'left', lineHeight: 1.45, spaceBefore: 0, spaceAfter: 8, indent: 0, firstLineIndent: 0 }); close(); }}>Standaardwaarden</button>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={() => { applyBlock({ ...form, textAlign: form.align }); close(); }}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-stack">
        <div>
          <div className="label">Uitlijning</div>
          <div style={{ display: 'flex', gap: 5 }}>
            {([['left', <AlignLeft size={16} key="l" />, 'Links'], ['center', <AlignCenter size={16} key="c" />, 'Gecentreerd'], ['right', <AlignRight size={16} key="r" />, 'Rechts'], ['justify', <Bold size={14} key="j" />, 'Uitgevuld']] as [string, any, string][]).map(([v, icon, label]) => (
              <button key={v} type="button" className={`btn btn-sm${form.align === v ? ' btn-primary' : ''}`} onClick={() => setForm({ ...form, align: v })}>{icon} {label}</button>
            ))}
          </div>
        </div>
        <div className="form-grid">
          <Field label="Regelafstand">
            <select className="select" value={form.lineHeight} onChange={(e) => setForm({ ...form, lineHeight: Number(e.target.value) })}>
              {[1, 1.15, 1.45, 1.5, 2, 2.5, 3].map((v) => <option key={v} value={v}>{String(v).replace('.', ',')} ×</option>)}
            </select>
          </Field>
          <Field label="Inspringing links (px)">
            <input type="number" className="input" min={0} step={8} value={form.indent} onChange={(e) => setForm({ ...form, indent: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field label="Ruimte ervoor (px)">
            <input type="number" className="input" min={0} max={240} step={2} value={form.spaceBefore} onChange={(e) => setForm({ ...form, spaceBefore: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field label="Ruimte erna (px)">
            <input type="number" className="input" min={0} max={240} step={2} value={form.spaceAfter} onChange={(e) => setForm({ ...form, spaceAfter: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field label="Eerste regel inspringing (px)" hint="Positief = inspringen, negatief = hangend.">
            <input type="number" className="input" step={8} value={form.firstLineIndent} onChange={(e) => setForm({ ...form, firstLineIndent: Number(e.target.value) || 0 })} />
          </Field>
        </div>
        <div className="notice"><span>De instellingen gelden voor de alinea(’s) in de huidige selectie. Weduwe- en weesregels worden bij export naar DOCX en PDF zo goed mogelijk vermeden.</span></div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

interface TabStop { pos: number; align: 'left' | 'center' | 'right' | 'decimal' }

export function TabsDialog() {
  const a = blockAttrs();
  const initial: TabStop[] = Array.isArray(a.tabs) ? a.tabs.map((t: any) => ({ pos: Number(t.pos) || 0, align: (t.align as any) || 'left' })) : [];
  const [tabs, setTabs] = useState<TabStop[]>(initial);
  const [posCm, setPosCm] = useState(1.27);
  const [align, setAlign] = useState<TabStop['align']>('left');
  const add = () => {
    const pos = mm(posCm);
    if (pos <= 0) return;
    setTabs((list) => [...list.filter((t) => Math.abs(t.pos - pos) > 1), { pos, align }].sort((x, y) => x.pos - y.pos));
  };
  return (
    <Modal
      title="Tabstops instellen"
      subtitle="Tabstops voor de huidige alinea of stijl"
      icon={<Hash size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => setTabs([])}>Alles wissen</button>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={() => { applyBlock({ tabs: tabs.length ? tabs : null }); toast('success', tabs.length ? 'Tabstops opgeslagen en meegegeven aan DOCX-export.' : 'Tabstops gewist.'); close(); }}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        <label className="field" style={{ flex: 1, minWidth: 110 }}>
          <span className="label">Positie (cm)</span>
          <input type="number" className="input" step={0.1} min={0.2} max={20} value={posCm} onChange={(e) => setPosCm(Number(e.target.value))} />
        </label>
        <label className="field" style={{ flex: 1, minWidth: 120 }}>
          <span className="label">Uitlijning</span>
          <select className="select" value={align} onChange={(e) => setAlign(e.target.value as any)}>
            <option value="left">Links</option>
            <option value="center">Gecentreerd</option>
            <option value="right">Rechts</option>
            <option value="decimal">Decimaal</option>
          </select>
        </label>
        <button type="button" className="btn btn-primary" style={{ alignSelf: 'flex-end', height: 32 }} onClick={add}><Plus size={14} /> Toevoegen</button>
      </div>
      {tabs.length === 0 ? (
        <div className="notice"><span>Nog geen tabstops. Voeg een positie toe of kies een veelgebruikte afstand.</span></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10 }}>
          {tabs.map((t, i) => (
            <div key={`${t.pos}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--surface-2)' }}>
              <span className="badge badge-accent">{cm(t.pos).toString().replace('.', ',')} cm</span>
              <span style={{ fontSize: 12.5 }}>{t.align === 'left' ? 'Links' : t.align === 'center' ? 'Gecentreerd' : t.align === 'right' ? 'Rechts' : 'Decimaal'}</span>
              <button type="button" className="icon-btn" style={{ marginLeft: 'auto', width: 25, height: 25 }} onClick={() => setTabs(tabs.filter((_, k) => k !== i))} aria-label="Tabstop verwijderen"><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="form-row" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
        {[1.27, 2.54, 5.08, 7.62].map((v) => (
          <button key={v} type="button" className="btn btn-sm" onClick={() => setTabs((list) => [...list.filter((t) => Math.abs(t.pos - mm(v)) > 1), { pos: mm(v), align: 'left' as const }].sort((x, y) => x.pos - y.pos))}>+ {String(v).replace('.', ',')} cm</button>
        ))}
      </div>
      <p className="hint">Tabstops worden in het document bewaard, bij DOCX-import gelezen en bij DOCX-export als echte Word-tabstops weggeschreven. In de live browserview bepaalt de browser de tabweergave; gebruik voor exacte uitlijning in het venster een tabel.</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Border & shading                                                    */
/* ------------------------------------------------------------------ */

export function BorderShadingDialog() {
  const a = blockAttrs();
  const [border, setBorder] = useState(!!a.border);
  const [borderColor, setBorderColor] = useState(a.borderColor || '#cbd5e1');
  const [shadingOn, setShadingOn] = useState(!!a.shading);
  const [shading, setShading] = useState(a.shading || '#eef3fb');
  return (
    <Modal
      title="Alinea-randen en -arcering"
      subtitle="Omrand of arceer de alinea(’s) in de selectie"
      size="sm"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { applyBlock({ border: false, borderColor: null, shading: null }); close(); }}>Wissen</button>
          <button type="button" className="btn btn-primary" onClick={() => { applyBlock({ border, borderColor: border ? borderColor : null, shading: shadingOn ? shading : null }); close(); }}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10 }}>
          <input type="checkbox" checked={border} onChange={(e) => setBorder(e.target.checked)} id="bd-on" />
          <label htmlFor="bd-on" style={{ flex: 1, fontSize: 12.5, fontWeight: 600 }}>Alinearand</label>
          <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} style={{ width: 40, height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} aria-label="Randkleur" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10 }}>
          <input type="checkbox" checked={shadingOn} onChange={(e) => setShadingOn(e.target.checked)} id="sh-on" />
          <label htmlFor="sh-on" style={{ flex: 1, fontSize: 12.5, fontWeight: 600 }}>Alinea-arcering</label>
          <input type="color" value={shading} onChange={(e) => setShading(e.target.value)} style={{ width: 40, height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} aria-label="Arceringkleur" />
        </div>
        <Field label="Snelle arceringkleuren">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['#eef3fb', '#e8f5ee', '#fff4df', '#fdeaea', '#f3ecff', '#f1f5f9', '#fef9c3'].map((c) => (
              <button key={c} type="button" title={c} aria-label={`Arcering ${c}`} onClick={() => { setShading(c); setShadingOn(true); }} style={{ width: 28, height: 28, borderRadius: 7, background: c, border: '1px solid rgba(15,23,42,.15)', outline: shading === c && shadingOn ? '2px solid var(--accent)' : 'none', outlineOffset: 1 }} />
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page setup                                                          */
/* ------------------------------------------------------------------ */

export function PageSetupDialog() {
  const ps = useAppStore((s) => s.pageSettings);
  const payload = useAppStore((s) => s.modalPayload);
  const [form, setForm] = useState<PageSettings>({ ...ps, margins: { ...ps.margins } });
  const set = (patch: Partial<PageSettings>) => setForm((f) => ({ ...f, ...patch }));
  const setMargin = (k: keyof typeof ps.margins, v: string) => setForm((f) => ({ ...f, margins: { ...f.margins, [k]: mm(v) } }));
  const apply = () => {
    useAppStore.getState().updatePackage({ pageSettings: { ...form } });
    toast('success', 'Pagina-instellingen toegepast.');
    close();
  };
  const presetKey = Object.entries(MARGIN_PRESETS).find(([, m]) => ['top', 'right', 'bottom', 'left'].every((k) => Math.abs((m as any)[k] - (form.margins as any)[k]) < 0.5))?.[0];
  return (
    <Modal
      title="Pagina-instellingen"
      subtitle="Papierformaat, oriëntatie, marges en paginaindeling"
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={apply} data-autofocus><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Papierformaat">
          <select className="select" value={form.size} onChange={(e) => set({ size: e.target.value as any })}>
            <option value="A4">A4 (210 × 297 mm)</option>
            <option value="A3">A3 (297 × 420 mm)</option>
            <option value="A5">A5 (148 × 210 mm)</option>
            <option value="Letter">Letter (215,9 × 279,4 mm)</option>
            <option value="Legal">Legal (215,9 × 355,6 mm)</option>
            <option value="Custom">Aangepast formaat</option>
          </select>
        </Field>
        <Field label="Oriëntatie">
          <select className="select" value={form.orientation} onChange={(e) => set({ orientation: e.target.value as any })}>
            <option value="portrait">Staand</option>
            <option value="landscape">Liggend</option>
          </select>
        </Field>
        {form.size === 'Custom' && (
          <>
            <Field label="Breedte (mm)"><input type="number" className="input" min={50} max={1200} value={form.customWidth} onChange={(e) => set({ customWidth: Math.max(50, Math.min(1200, Number(e.target.value) || 210)) })} /></Field>
            <Field label="Hoogte (mm)"><input type="number" className="input" min={50} max={1200} value={form.customHeight} onChange={(e) => set({ customHeight: Math.max(50, Math.min(1200, Number(e.target.value) || 297)) })} /></Field>
          </>
        )}
        <Field label="Marges (cm)">
          <select className="select" value={presetKey || 'custom'} onChange={(e) => { if (e.target.value !== 'custom') set({ margins: { ...(MARGIN_PRESETS[e.target.value] as any) } }); }}>
            <option value="normal">Normaal (2,54 cm rondom)</option>
            <option value="narrow">Smal (1,27 cm rondom)</option>
            <option value="moderate">Gemiddeld (1,9 / 2,54 cm)</option>
            <option value="wide">Breed (5,08 cm links/rechts)</option>
            <option value="custom">Aangepast</option>
          </select>
        </Field>
        <div className="form-grid-3 span-2" style={{ gap: 8 }}>
          {(['top', 'bottom', 'left', 'right', 'header', 'footer'] as const).map((k) => (
            <Field key={k} label={`${k === 'top' ? 'Boven' : k === 'bottom' ? 'Onder' : k === 'left' ? 'Links' : k === 'right' ? 'Rechts' : k === 'header' ? 'Koptekst' : 'Voettekst'} (cm)`}>
              <input type="number" className="input" step={0.1} min={0} max={15} value={cm(form.margins[k])} onChange={(e) => setMargin(k, e.target.value)} />
            </Field>
          ))}
        </div>
        <Field label="Kolommen">
          <select className="select" value={form.columns} onChange={(e) => set({ columns: Number(e.target.value) })}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'kolom' : 'kolommen'}</option>)}
          </select>
        </Field>
        <Field label="Kolomafstand (mm)">
          <input type="number" className="input" min={4} max={40} value={form.columnSpacing} onChange={(e) => set({ columnSpacing: Math.max(4, Math.min(40, Number(e.target.value) || 12)) })} />
        </Field>
        <Field label="Verticale uitlijning">
          <select className="select" value={form.verticalAlign} onChange={(e) => set({ verticalAlign: e.target.value as any })}>
            <option value="top">Boven</option>
            <option value="center">Midden</option>
            <option value="bottom">Onder</option>
          </select>
        </Field>
        <Field label="Regelnummering">
          <label className="check-row" style={{ height: 32, alignItems: 'center' }}>
            <input type="checkbox" checked={form.lineNumbers} onChange={(e) => set({ lineNumbers: e.target.checked })} style={{ marginTop: 0 }} />
            <span>Regelnummers in de linkermarge tonen</span>
          </label>
        </Field>
      </div>
      {payload?.focus === 'margins' && <p className="hint" style={{ marginTop: 8 }}>Pas hier de marges aan. De paginagrootte in de editor en de export naar PDF en DOCX gebruiken deze waarden.</p>}
      <div className="notice" style={{ marginTop: 14 }}>
        <span>Kolommen worden toegepast in webweergave, DOCX-export en PDF-export. De live A4-paginaweergave toont één kolom. Bij een liggend A4-formaat worden breedte en hoogte automatisch omgewisseld.</span>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Watermark + border + columns                                        */
/* ------------------------------------------------------------------ */

export function WatermarkDialog() {
  const ps = useAppStore((s) => s.pageSettings);
  const [wm, setWm] = useState<Watermark>({ ...ps.watermark });
  const apply = () => {
    useAppStore.getState().updatePackage({ pageSettings: { ...useAppStore.getState().pageSettings, watermark: wm } });
    toast('success', wm.enabled && wm.text.trim() ? 'Watermerk toegepast.' : 'Watermerk uitgeschakeld.');
    close();
  };
  return (
    <Modal
      title="Watermerk"
      subtitle="Achtergrondtekst op elke pagina, ook in PDF- en DOCX-export"
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={apply}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-stack">
        <label className="check-row"><input type="checkbox" checked={wm.enabled} onChange={(e) => setWm({ ...wm, enabled: e.target.checked })} /><span style={{ fontWeight: 600 }}>Watermerk tonen</span></label>
        <div className="form-row" style={{ flexWrap: 'wrap' }}>
          {['CONCEPT', 'VERTROUWELIJK', 'KOPIE', 'DEFINITIEF'].map((t) => (
            <button key={t} type="button" className="btn btn-sm" onClick={() => setWm({ ...wm, text: t, enabled: true })}>{t}</button>
          ))}
        </div>
        <Field label="Tekst"><input className="input" data-autofocus value={wm.text} maxLength={40} onChange={(e) => setWm({ ...wm, text: e.target.value })} placeholder="Bijvoorbeeld CONCEPT" /></Field>
        <div className="form-grid">
          <Field label="Kleur"><input type="color" value={wm.color} onChange={(e) => setWm({ ...wm, color: e.target.value })} style={{ width: '100%', height: 32, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: 3 }} /></Field>
          <Field label={`Doorzichtigheid: ${Math.round(wm.opacity * 100)}%`}><input type="range" min={4} max={60} value={Math.round(wm.opacity * 100)} onChange={(e) => setWm({ ...wm, opacity: Number(e.target.value) / 100 })} style={{ accentColor: 'var(--accent)', width: '100%' }} /></Field>
        </div>
        <label className="check-row"><input type="checkbox" checked={wm.diagonal} onChange={(e) => setWm({ ...wm, diagonal: e.target.checked })} /><span>Schuin over de pagina (diagonaal)</span></label>
        <div style={{ height: 110, borderRadius: 10, background: '#fff', border: '1px solid var(--border)', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: '60%', height: 5, background: '#cbd5e1', borderRadius: 3, position: 'absolute', top: 24, left: 20, opacity: 0.6 }} />
          <div style={{ width: '74%', height: 5, background: '#cbd5e1', borderRadius: 3, position: 'absolute', top: 40, left: 20, opacity: 0.5 }} />
          <div style={{ width: '45%', height: 5, background: '#cbd5e1', borderRadius: 3, position: 'absolute', top: 56, left: 20, opacity: 0.4 }} />
          {wm.enabled && wm.text.trim() && <div style={{ color: wm.color, opacity: wm.opacity, fontWeight: 800, fontSize: 30, transform: wm.diagonal ? 'rotate(-20deg)' : 'none', whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>{wm.text}</div>}
        </div>
      </div>
    </Modal>
  );
}

export function PageBorderDialog() {
  const ps = useAppStore((s) => s.pageSettings);
  const [pb, setPb] = useState({ ...ps.pageBorder });
  return (
    <Modal
      title="Paginarand"
      subtitle="Rand rondom elke pagina"
      size="sm"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={() => { useAppStore.getState().updatePackage({ pageSettings: { ...useAppStore.getState().pageSettings, pageBorder: pb } }); close(); }}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-stack">
        <label className="check-row"><input type="checkbox" checked={pb.enabled} onChange={(e) => setPb({ ...pb, enabled: e.target.checked })} /><span style={{ fontWeight: 600 }}>Paginarand tonen</span></label>
        <div className="form-grid">
          <Field label="Stijl">
            <select className="select" value={pb.style} onChange={(e) => setPb({ ...pb, style: e.target.value as any })}>
              <option value="single">Effen lijn</option>
              <option value="double">Dubbele lijn</option>
              <option value="dotted">Stippellijn</option>
              <option value="dashed">Streepjeslijn</option>
            </select>
          </Field>
          <Field label="Kleur"><input type="color" value={pb.color} onChange={(e) => setPb({ ...pb, color: e.target.value })} style={{ width: '100%', height: 32, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: 3 }} /></Field>
        </div>
        <Field label={`Dikte: ${pb.width} pt`}><input type="range" min={0.5} max={8} step={0.5} value={pb.width} onChange={(e) => setPb({ ...pb, width: Number(e.target.value) })} style={{ accentColor: 'var(--accent)', width: '100%' }} /></Field>
        <div style={{ height: 90, borderRadius: 8, background: '#fff', padding: 10 }}>
          <div style={{ width: '100%', height: '100%', border: pb.enabled ? `${Math.max(1, pb.width)}px ${pb.style} ${pb.color}` : '1px dashed #e2e8f0' }} />
        </div>
      </div>
    </Modal>
  );
}

export function ColumnsDialog() {
  const ps = useAppStore((s) => s.pageSettings);
  const [cols, setCols] = useState(ps.columns);
  const [spacing, setSpacing] = useState(ps.columnSpacing);
  return (
    <Modal
      title="Kolommen"
      subtitle="Tekst in meerdere kolommen op een pagina"
      size="sm"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={() => { useAppStore.getState().updatePackage({ pageSettings: { ...useAppStore.getState().pageSettings, columns: cols, columnSpacing: spacing } }); toast('success', `Kolomindeling met ${cols} kolom${cols === 1 ? '' : 'men'} ingesteld.`); close(); }}><Check size={15} /> Toepassen</button>
        </>
      }
    >
      <div className="form-stack">
        <div style={{ display: 'flex', gap: 6 }}>
          {[1, 2, 3, 4].map((n) => (
            <button key={n} type="button" className={`btn${cols === n ? ' btn-primary' : ''}`} style={{ flex: 1 }} onClick={() => setCols(n)}>{n}</button>
          ))}
        </div>
        <div style={{ height: 110, borderRadius: 10, background: '#fff', border: '1px solid var(--border)', padding: 12, display: 'flex', gap: spacing / 2 }}>
          {Array.from({ length: cols }).map((_, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {Array.from({ length: 6 }).map((__, k) => <span key={k} style={{ height: 4, background: '#cbd5e1', borderRadius: 2, width: k === 5 ? '60%' : '100%' }} />)}
            </div>
          ))}
        </div>
        <Field label={`Kolomafstand: ${spacing} mm`}><input type="range" min={4} max={30} step={1} value={spacing} onChange={(e) => setSpacing(Number(e.target.value))} style={{ accentColor: 'var(--accent)', width: '100%' }} /></Field>
        <div className="notice"><span>De kolomindeling wordt toegepast in webweergave, DOCX-export en PDF-export. De live A4-paginaweergave toont tekst in één kolom.</span></div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Style editor                                                        */
/* ------------------------------------------------------------------ */

export function StyleEditorDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const styles = useAppStore((s) => s.styles);
  const existing = payload?.styleId ? styles.find((s) => s.id === payload.styleId) : undefined;
  const [draft, setDraft] = useState<StyleDef>(() =>
    existing ? { ...existing } : { id: '', name: 'Eigen stijl', kind: 'paragraph', fontFamily: 'Calibri', fontSize: 11.5, color: '#1f2937', lineHeight: 1.45, spaceAfter: 8, align: 'left' },
  );
  const [bgOn, setBgOn] = useState(!!existing?.background);
  const set = (patch: Partial<StyleDef>) => setDraft((d) => ({ ...d, ...patch }));
  const save = (apply: boolean) => {
    const name = draft.name.trim();
    if (!name) { toast('warning', 'Vul een naam in voor de stijl.'); return; }
    const id = existing ? existing.id : `custom-${name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stijl'}-${Date.now().toString(36).slice(-4)}`;
    const style: StyleDef = { ...draft, id, name, builtin: existing?.builtin, background: bgOn ? draft.background || '#eef3fb' : undefined, border: draft.border || undefined };
    if (style.kind !== 'heading') delete style.headingLevel;
    import('../../lib/actions').then((m) => {
      m.saveStyleDefinition(style, existing?.id);
      if (apply) m.applyStyleById(id);
      close();
    });
  };
  return (
    <Modal
      title={existing ? `Stijl “${existing.name}” wijzigen` : 'Nieuwe stijl maken'}
      subtitle="Stijlen bepalen lettertype, kleuren en alinea-opmaak van koppen, titels en tekstblokken."
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn" onClick={() => save(true)}>Opslaan en toepassen</button>
          <button type="button" className="btn btn-primary" onClick={() => save(false)}><Check size={15} /> Opslaan</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Naam van de stijl"><input className="input" data-autofocus value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Type stijl">
          <select className="select" value={draft.kind} onChange={(e) => set({ kind: e.target.value as any, headingLevel: e.target.value === 'heading' ? draft.headingLevel || 1 : undefined })}>
            <option value="paragraph">Alinea (titel, citaat, eigen stijl)</option>
            <option value="heading">Kop (verschijnt in navigatie en inhoudsopgave)</option>
            <option value="character">Tekststijl</option>
          </select>
        </Field>
        {draft.kind === 'heading' && (
          <Field label="Kopniveau (1–9)">
            <select className="select" value={draft.headingLevel || 1} onChange={(e) => set({ headingLevel: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>Kop {n}</option>)}
            </select>
          </Field>
        )}
        <Field label="Lettertype">
          <select className="select" value={draft.fontFamily || 'Calibri'} onChange={(e) => set({ fontFamily: e.target.value })}>
            {FONT_FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </Field>
        <Field label="Lettergrootte (pt)">
          <select className="select" value={draft.fontSize || 11} onChange={(e) => set({ fontSize: Number(e.target.value) })}>
            {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Tekstkleur"><input type="color" value={/^#[0-9a-f]{6}$/i.test(draft.color || '') ? draft.color : '#1f2937'} onChange={(e) => set({ color: e.target.value })} style={{ width: '100%', height: 32, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: 3 }} /></Field>
        <Field label="Uitlijning">
          <select className="select" value={draft.align || 'left'} onChange={(e) => set({ align: e.target.value as any })}>
            <option value="left">Links</option><option value="center">Gecentreerd</option><option value="right">Rechts</option><option value="justify">Uitgevuld</option>
          </select>
        </Field>
        <div className="span-2" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="check-row"><input type="checkbox" checked={!!draft.bold} onChange={(e) => set({ bold: e.target.checked })} /><span>Vet</span></label>
          <label className="check-row"><input type="checkbox" checked={!!draft.italic} onChange={(e) => set({ italic: e.target.checked })} /><span>Cursief</span></label>
          <label className="check-row"><input type="checkbox" checked={!!draft.underline} onChange={(e) => set({ underline: e.target.checked })} /><span>Onderstrepen</span></label>
          <label className="check-row"><input type="checkbox" checked={!!draft.border} onChange={(e) => set({ border: e.target.checked })} /><span>Alinearand</span></label>
          <label className="check-row"><input type="checkbox" checked={bgOn} onChange={(e) => { setBgOn(e.target.checked); if (e.target.checked && !draft.background) set({ background: '#eef3fb' }); }} /><span>Arcering</span></label>
          {bgOn && <input type="color" value={draft.background || '#eef3fb'} onChange={(e) => set({ background: e.target.value })} aria-label="Arceringkleur" style={{ width: 36, height: 26, border: '1px solid var(--border)', borderRadius: 6, padding: 2 }} />}
        </div>
        <Field label="Regelafstand"><input type="number" className="input" step={0.05} min={0.9} max={3} value={draft.lineHeight ?? 1.45} onChange={(e) => set({ lineHeight: Number(e.target.value) || 1.45 })} /></Field>
        <Field label="Ruimte ervoor / erna (px)">
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="number" className="input" min={0} max={120} value={draft.spaceBefore ?? 0} onChange={(e) => set({ spaceBefore: Number(e.target.value) || 0 })} aria-label="Ruimte ervoor" />
            <input type="number" className="input" min={0} max={120} value={draft.spaceAfter ?? 8} onChange={(e) => set({ spaceAfter: Number(e.target.value) || 0 })} aria-label="Ruimte erna" />
          </div>
        </Field>
      </div>
      <div style={{ marginTop: 14, padding: '18px 20px', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface-2)' }}>
        <div className="section-title" style={{ marginBottom: 8 }}>Voorbeeld</div>
        <div style={{ background: draft.background || 'transparent', border: draft.border ? '1px solid #cbd5e1' : 'none', borderRadius: 4, padding: draft.border || draft.background ? '10px 12px' : 0, fontFamily: draft.fontFamily || 'Calibri', fontSize: Math.min(28, Math.max(12, draft.fontSize || 11)), fontWeight: draft.bold ? 700 : (draft.kind === 'heading' ? 700 : 400), fontStyle: draft.italic ? 'italic' : 'normal', textDecoration: draft.underline ? 'underline' : 'none', color: draft.color || '#1f2937', textAlign: (draft.align as any) || 'left', lineHeight: draft.lineHeight ?? 1.45 }}>
          {draft.name || 'Stijlvoorbeeld'} — Snelle bruine vos springt over de luie hond.
        </div>
      </div>
      {existing?.builtin && <p className="hint" style={{ marginTop: 9 }}>Dit is een ingebouwde stijl. Wijzigingen gelden voor alle alinea’s in dit document die deze stijl gebruiken.</p>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Hyperlink                                                           */
/* ------------------------------------------------------------------ */

export function HyperlinkDialog() {
  const selection = useAppStore((s) => s.selectionText);
  const editor = ed();
  const currentHref = editor?.getAttributes('link').href || '';
  const [text, setText] = useState(selection || '');
  const [url, setUrl] = useState(currentHref);
  const safe = sanitizeUrl(url) || (url.trim().startsWith('#') ? url.trim() : '');
  const apply = () => {
    const e = ed();
    if (!e) return;
    if (!safe) { toast('warning', 'Vul een geldige webadres (https://…), e-mailadres of interne koppeling (#…) in.'); return; }
    const label = text.trim() || safe;
    const { from, to } = e.state.selection;
    e.chain().focus().insertContentAt({ from, to }, { type: 'text', text: label, marks: [{ type: 'link', attrs: { href: safe, target: '_blank', rel: 'noopener noreferrer nofollow' } }] }).run();
    afterDoc();
    toast('success', 'Hyperlink ingevoegd.');
    close();
  };
  return (
    <Modal
      title="Hyperlink"
      subtitle="Koppel tekst aan een website, e-mailadres of interne bestemming"
      size="md"
      onClose={close}
      footer={
        <>
          {currentHref && <button type="button" className="btn btn-ghost left" onClick={() => { ed()?.chain().focus().unsetLink().run(); afterDoc(); close(); }}>Koppeling verwijderen</button>}
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={apply}><Check size={15} /> Invoegen</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Weer te geven tekst"><input className="input" data-autofocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Bijvoorbeeld: onze website" /></Field>
        <Field label="Adres (URL)" hint="Alleen https://, http://, mailto:, tel: en interne ankers (#…) zijn toegestaan. Onveilige koppelingen zoals javascript: worden geweigerd."><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.voorbeeld.nl" spellCheck={false} /></Field>
        {url.trim() && !safe && <div className="notice notice-warning"><span>Dit adres wordt niet herkend als veilige koppeling. Gebruik https://, mailto: of een anker zoals #hoofdstuk-1.</span></div>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Table insert                                                        */
/* ------------------------------------------------------------------ */

export function TableInsertDialog() {
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  return (
    <Modal
      title="Tabel invoegen"
      subtitle="Kies het aantal rijen en kolommen"
      size="sm"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={() => { insertTable(rows, cols, header); close(); }}><Check size={15} /> Tabel invoegen</button>
        </>
      }
    >
      <div className="form-stack">
        <div className="form-grid">
          <Field label="Aantal rijen (1–30)"><input type="number" className="input" data-autofocus min={1} max={30} value={rows} onChange={(e) => setRows(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} /></Field>
          <Field label="Aantal kolommen (1–12)"><input type="number" className="input" min={1} max={12} value={cols} onChange={(e) => setCols(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} /></Field>
        </div>
        <label className="check-row"><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /><span>Koprij met opgemaakte kolomkoppen</span></label>
        <div style={{ overflowX: 'auto', padding: '4px 0' }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(cols, 8)}, 1fr)`, gap: 3, minWidth: 180 }}>
            {Array.from({ length: Math.min(rows, 8) * Math.min(cols, 8) }).map((_, i) => {
              const r = Math.floor(i / Math.min(cols, 8));
              return <div key={i} style={{ height: 20, borderRadius: 4, background: r === 0 && header ? 'var(--accent-soft-2)' : 'var(--surface-3)', border: '1px solid var(--border)' }} />;
            })}
          </div>
        </div>
        {rows > 8 || cols > 8 ? <p className="hint">Voorbeeld toont maximaal 8 × 8 cellen; de tabel krijgt {rows} × {cols} cellen.</p> : null}
        <p className="hint">Na het invoegen kun je rijen en kolommen toevoegen, cellen samenvoegen en tabelstijlen kiezen via Invoegen of de zijbalk Element. In DOCX en PDF worden lange tabellen over pagina’s verdeeld met herhaalde koprijen.</p>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Symbols + icons                                                     */
/* ------------------------------------------------------------------ */

const SYMBOLS = ['€', '£', '¥', '©', '®', '™', '°', '±', '×', '÷', '≠', '≤', '≥', '≈', '∞', 'µ', '½', '¼', '¾', '•', '…', '†', '‡', '§', '¶', '«', '»', '“', '”', '‘', '’', '–', '—', '→', '←', '↔', '⇒', '⇐', 'α', 'β', 'γ', 'δ', 'ε', 'θ', 'λ', 'π', 'σ', 'φ', 'ω', 'Ω', '∑', '√', '∫', '∂', '∆', '∂'];

export function SymbolsDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const [tab, setTab] = useState<'symbols' | 'icons'>(payload?.tab === 'icons' ? 'icons' : 'symbols');
  const [color, setColor] = useState('#2f55e8');
  const [size, setSize] = useState(22);
  const insertIcon = (name: string) => {
    const e = ed();
    if (!e) return;
    e.chain().focus().insertContent({ type: 'iconNode', attrs: { name, color, size } }).run();
    afterDoc();
    toast('success', 'Pictogram ingevoegd.');
    close();
  };
  const ICON_LABELS: Record<string, string> = { star: 'Ster', check: 'Vinkje', heart: 'Hart', arrow: 'Pijl', mail: 'E-mail', phone: 'Telefoon', bulb: 'Idee', flag: 'Vlag', warning: 'Waarschuwing', calendar: 'Agenda', globe: 'Wereld', clock: 'Klok', user: 'Persoon', pin: 'Locatie' };
  return (
    <Modal title="Symbolen en pictogrammen" subtitle="Voeg speciale tekens of schaalbare pictogrammen in" size="lg" onClose={close} bodyClass="no-pad" footer={<button type="button" className="btn" onClick={close}>Sluiten</button>}>
      <Tabs value={tab} onChange={(v) => setTab(v as any)} tabs={[{ id: 'symbols', label: 'Symbolen' }, { id: 'icons', label: 'Pictogrammen' }]} />
      <div style={{ padding: 16, overflowY: 'auto' }}>
        {tab === 'symbols' ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))', gap: 6 }}>
              {Array.from(new Set(SYMBOLS)).map((s) => (
                <button key={s} type="button" className="btn" style={{ height: 42, fontSize: 18, fontFamily: 'Cambria, Georgia, serif' }} title={`Symbool ${s} invoegen`} onClick={() => { insertText(s); toast('success', `Symbool ${s} ingevoegd.`); close(); }}>{s}</button>
              ))}
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Klik op een symbool om het op de cursorpositie in te voegen. Voor wiskundige formules gebruik je Invoegen → Vergelijking.</p>
          </>
        ) : (
          <>
            <div className="form-row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
              <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><span className="label" style={{ margin: 0 }}>Kleur</span><input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 38, height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} /></label>
              <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><span className="label" style={{ margin: 0 }}>Grootte</span><select className="select select-sm" style={{ width: 76 }} value={size} onChange={(e) => setSize(Number(e.target.value))}>{[16, 20, 24, 32, 40, 48].map((n) => <option key={n} value={n}>{n} px</option>)}</select></label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8 }}>
              {ICON_NAMES.map((name) => (
                <button key={name} type="button" className="bs-card" style={{ flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '12px 8px', gap: 6 }} onClick={() => insertIcon(name)} title={`${ICON_LABELS[name] || name} invoegen`}>
                  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ maxWidth: '100%' }} aria-hidden="true">
                    <path d={({ star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z', check: 'M20 6L9 17l-5-5', heart: 'M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 000-7.8z', arrow: 'M5 12h14M13 6l6 6-6 6', mail: 'M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6', phone: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 2 .7 2.9a2 2 0 01-.5 2.1L8 10a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.5c.9.3 1.9.6 2.9.7a2 2 0 011.7 2z', bulb: 'M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0012 2z', flag: 'M4 22V4M4 4h13l-2 5 2 5H4', warning: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01', calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z', globe: 'M12 2a10 10 0 100 20 10 10 0 000-20zM2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z', clock: 'M12 2a10 10 0 100 20 10 10 0 000-20zM12 6v6l4 2', user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z', pin: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0zM12 13a3 3 0 100-6 3 3 0 000 6z' } as Record<string, string>)[name] || ''} />
                  </svg>
                  <span style={{ fontSize: 11.5, fontWeight: 600 }}>{ICON_LABELS[name] || name}</span>
                </button>
              ))}
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Pictogrammen zijn schaalbare SVG-tekens in de editor en worden bij PDF-export vectorieel meegenomen.</p>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Equation                                                            */
/* ------------------------------------------------------------------ */

export function EquationDialog() {
  const [latex, setLatex] = useState('');
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex || '\\text{Voorbeeld: } E = mc^2', { throwOnError: false, displayMode: false });
    } catch {
      return '<span style="color:#cf3a3a">Ongeldige vergelijking</span>';
    }
  }, [latex]);
  const insert = () => {
    const value = latex.trim();
    if (!value) { toast('warning', 'Vul eerst een vergelijking in LaTeX-notatie in.'); return; }
    const e = ed();
    if (!e) return;
    e.chain().focus().insertContent({ type: 'equation', attrs: { latex: value } }).run();
    afterDoc();
    toast('success', 'Vergelijking ingevoegd.');
    close();
  };
  const snippets = [['Breuk', '\\frac{a}{b}'], ['Macht', 'x^{2}'], ['Wortel', '\\sqrt{x}'], ['Som', '\\sum_{i=1}^{n} i'], ['Integraal', '\\int_{0}^{1} x\\,dx'], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['Grieks', '\\alpha + \\beta = \\gamma']];
  return (
    <Modal
      title="Vergelijking invoegen"
      subtitle="Wiskundige notatie met LaTeX, weergegeven met KaTeX"
      icon={<span style={{ fontWeight: 700, fontSize: 17 }}>Σ</span>}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={insert}><Check size={15} /> Invoegen</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="LaTeX-code">
          <textarea className="textarea" data-autofocus rows={3} value={latex} onChange={(e) => setLatex(e.target.value)} placeholder="Bijvoorbeeld: \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}" style={{ fontFamily: 'Consolas, monospace', fontSize: 13 }} spellCheck={false} />
        </Field>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {snippets.map(([label, code]) => <button key={label} type="button" className="btn btn-sm" onClick={() => setLatex((v) => (v ? `${v} ${code}` : code))}>{label}</button>)}
        </div>
        <div>
          <div className="label">Voorbeeld</div>
          <div style={{ minHeight: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '14px 16px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', overflowX: 'auto', fontSize: 19 }} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Graphic (shape / chart / signature)                                 */
/* ------------------------------------------------------------------ */

export function GraphicDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const [kind, setKind] = useState<'shape' | 'chart' | 'signature'>(payload?.kind || 'shape');
  const [shape, setShape] = useState('rounded');
  const [color, setColor] = useState('#3766f0');
  const [text, setText] = useState('');
  const [width, setWidth] = useState(kind === 'chart' ? 440 : kind === 'signature' ? 280 : 220);
  const [height, setHeight] = useState(kind === 'chart' ? 230 : 110);
  const [labels, setLabels] = useState('Q1, Q2, Q3, Q4');
  const [values, setValues] = useState('12, 19, 15, 24');

  const preview = useMemo(() => {
    if (kind === 'chart') {
      const data = { labels: labels.split(',').map((s) => s.trim()).filter(Boolean), values: values.split(',').map((s) => Number(s.trim()) || 0) };
      return TOC_EXPORT_HELPERS.chartMarkup(data, color, Math.min(width, 440), Math.min(height, 300));
    }
    if (kind === 'shape') return TOC_EXPORT_HELPERS.shapeMarkup(shape, color);
    return '';
  }, [kind, shape, color, labels, values, width, height]);

  const insert = () => {
    const e = ed();
    if (!e) return;
    if (kind === 'signature' && !text.trim()) { toast('warning', 'Vul een naam in voor het handtekeningveld.'); return; }
    const attrs = kind === 'chart'
      ? { kind, color, width, height, text: text.trim(), data: { labels: labels.split(',').map((s) => s.trim()).filter(Boolean), values: values.split(',').map((s) => Number(s.trim()) || 0) } }
      : kind === 'signature'
        ? { kind, color: '#1f2937', width: 280, height: 110, text: text.trim() }
        : { kind, shape, color, width, height, text: text.trim() };
    e.chain().focus().insertContent({ type: 'graphic', attrs }).run();
    afterDoc();
    toast('success', kind === 'chart' ? 'Grafiek ingevoegd.' : kind === 'signature' ? 'Handtekeningveld ingevoegd.' : 'Vorm ingevoegd.');
    close();
  };
  return (
    <Modal
      title={kind === 'chart' ? 'Grafiek invoegen' : kind === 'signature' ? 'Handtekeningveld invoegen' : 'Vorm invoegen'}
      subtitle="Voeg een vectorieel element in dat meeschaalt met het document"
      icon={<span style={{ fontSize: 16 }}>{kind === 'chart' ? '📊' : kind === 'signature' ? '✍' : '◆'}</span>}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={insert}><Check size={15} /> Invoegen</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Type element">
          <select className="select" value={kind} onChange={(e) => { const k = e.target.value as any; setKind(k); if (k === 'chart') { setWidth(440); setHeight(230); } else if (k === 'signature') { setWidth(280); setHeight(110); } else { setWidth(220); setHeight(110); } }}>
            <option value="shape">Vorm</option>
            <option value="chart">Staafgrafiek</option>
            <option value="signature">Handtekeningveld</option>
          </select>
        </Field>
        {kind === 'shape' ? (
          <Field label="Vormsoort">
            <select className="select" value={shape} onChange={(e) => setShape(e.target.value)}>
              {SHAPES.map((s) => <option key={s} value={s}>{{ rectangle: 'Rechthoek', rounded: 'Afgeronde rechthoek', ellipse: 'Ellips', triangle: 'Driehoek', diamond: 'Ruit', star: 'Ster', arrow: 'Pijl', line: 'Lijn', cloud: 'Wolk' }[s] || s}</option>)}
            </select>
          </Field>
        ) : (
          <Field label={kind === 'signature' ? 'Naam onder de handtekeninglijn' : 'Kleur'}>
            {kind === 'chart' ? <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: '100%', height: 32, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: 3 }} /> : <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Voor- en achternaam" />}
          </Field>
        )}
        {kind === 'chart' && (
          <>
            <Field label="Kleur"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: '100%', height: 32, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: 3 }} /></Field>
            <Field label="Labels (komma gescheiden)"><input className="input" value={labels} onChange={(e) => setLabels(e.target.value)} /></Field>
            <Field label="Waarden (komma gescheiden)"><input className="input" value={values} onChange={(e) => setValues(e.target.value)} /></Field>
          </>
        )}
        {kind !== 'signature' && (
          <>
            <Field label="Breedte (px)"><input type="number" className="input" min={60} max={900} value={width} onChange={(e) => setWidth(Math.max(60, Math.min(900, Number(e.target.value) || 200)))} /></Field>
            <Field label="Hoogte (px)"><input type="number" className="input" min={40} max={700} value={height} onChange={(e) => setHeight(Math.max(40, Math.min(700, Number(e.target.value) || 100)))} /></Field>
          </>
        )}
        {kind !== 'signature' && (
          <Field label="Bijschrift of tekst onder het element" className="span-2">
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'chart' ? 'Bijvoorbeeld: Omzet per kwartaal (in duizenden euro’s)' : 'Optionele tekst onder de vorm'} />
          </Field>
        )}
        <div className="span-2">
          <div className="label">Voorbeeld</div>
          <div style={{ minHeight: 130, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 6, padding: 14, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', overflow: 'hidden' }}>
            {kind === 'signature' ? (
              <>
                <div style={{ width: 240, maxWidth: '100%', borderBottom: '1.5px solid #475569', height: 34 }} />
                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>{text || 'Naam Achternaam'}</div>
              </>
            ) : width > 620 || height > 300 ? (
              <div style={{ maxWidth: '100%', maxHeight: 220, overflow: 'hidden', transform: `scale(${Math.min(1, 600 / Math.max(1, width), 240 / Math.max(1, height))})` }} dangerouslySetInnerHTML={{ __html: preview }} />
            ) : (
              <div style={{ maxWidth: '100%', overflow: 'hidden' }} dangerouslySetInnerHTML={{ __html: preview }} />
            )}
            {kind !== 'signature' && text && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{text}</div>}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Cover page                                                          */
/* ------------------------------------------------------------------ */

export function CoverDialog() {
  const metadata = useAppStore((s) => s.metadata);
  const docName = useAppStore((s) => s.name);
  const [title, setTitle] = useState(metadata.title || docName.replace(/\.wrdpro$/i, ''));
  const [subtitle, setSubtitle] = useState(metadata.subject || '');
  const [author, setAuthor] = useState(metadata.author || useAppStore.getState().appSettings.userName || '');
  return (
    <Modal
      title="Voorblad invoegen"
      subtitle="Voegt een titelpagina met pagina-einde in vóór de huidige inhoud"
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={() => { insertCover(title.trim() || 'Documenttitel', subtitle.trim(), author.trim()); close(); }}><Check size={15} /> Voorblad invoegen</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Titel"><input className="input" data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titel van het document" /></Field>
        <Field label="Ondertitel"><input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Optionele ondertitel" /></Field>
        <Field label="Auteur"><input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Naam van de auteur" /></Field>
        <div style={{ borderRadius: 11, background: '#fff', border: '1px solid var(--border)', padding: '26px 22px', textAlign: 'center', color: '#1f2937' }}>
          <div style={{ height: 4, width: 44, background: '#2f55e8', borderRadius: 3, margin: '0 auto 16px' }} />
          <div style={{ fontFamily: 'Georgia, serif', fontSize: 25, fontWeight: 700, color: '#14265c', lineHeight: 1.2 }}>{title || 'Documenttitel'}</div>
          {subtitle && <div style={{ fontSize: 13, color: '#51607a', marginTop: 8 }}>{subtitle}</div>}
          <div style={{ marginTop: 28, fontWeight: 600, fontSize: 12.5 }}>{author || 'Auteur'}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Header & footer mini editor                                         */
/* ------------------------------------------------------------------ */

type HFKey = 'headerDefault' | 'headerFirst' | 'headerEven' | 'footerDefault' | 'footerFirst' | 'footerEven';

export function HeaderFooterDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const hf = useAppStore((s) => s.headersFooters);
  const [section, setSection] = useState<'header' | 'footer'>(payload?.section === 'footer' ? 'footer' : 'header');
  const [variant, setVariant] = useState<'default' | 'first' | 'even'>(payload?.variant || 'default');
  const key: HFKey = `${section}${variant === 'default' ? 'Default' : variant === 'first' ? 'First' : 'Even'}` as HFKey;
  const [differentFirst, setDifferentFirst] = useState(hf.differentFirstPage);
  const [differentOddEven, setDifferentOddEven] = useState(hf.differentOddEven);
  const drafts = useRef<Partial<Record<HFKey, DocJSON>>>({});
  const currentKey = useRef<HFKey>(key);
  const initialDoc = (hf[key] as DocJSON | null) || ({ type: 'doc', content: [{ type: 'paragraph', attrs: { textAlign: 'center' } }] } as DocJSON);

  const editor = useEditor({
    extensions: buildExtensions(`Voer hier de ${section === 'header' ? 'koptekst' : 'voettekst'} in…`),
    content: initialDoc,
    editorProps: { attributes: { class: 'hf-mini-editor', 'aria-label': section === 'header' ? 'Koptekst bewerken' : 'Voettekst bewerken' } },
  }, []);

  useEffect(() => {
    if (!editor) return;
    const prev = currentKey.current;
    if (prev !== key) {
      drafts.current[prev] = editor.getJSON() as DocJSON;
      currentKey.current = key;
      const next = drafts.current[key] || (hf[key] as DocJSON | null) || ({ type: 'doc', content: [{ type: 'paragraph', attrs: { textAlign: 'center' } }] } as DocJSON);
      editor.commands.setContent(next as any, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, editor]);

  const insertField = (name: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent({ type: 'docField', attrs: { name } }).run();
  };
  const align = (v: string) => {
    if (!editor) return;
    editor.chain().focus().updateAttributes('paragraph', { textAlign: v }).updateAttributes('heading', { textAlign: v }).run();
  };
  const save = () => {
    if (editor) drafts.current[key] = editor.getJSON() as DocJSON;
    const next: any = { ...hf, differentFirstPage: differentFirst, differentOddEven: differentOddEven };
    (Object.keys(drafts.current) as HFKey[]).forEach((k) => { next[k] = drafts.current[k]; });
    const st = useAppStore.getState();
    st.updatePackage({ headersFooters: next });
    syncRuntimeFromStore();
    refreshLabels({ fields: true, notes: true, merge: true });
    st.pushToast('success', `${section === 'header' ? 'Koptekst' : 'Voettekst'} opgeslagen.`);
    close();
  };
  const variantLabel = variant === 'default' ? (differentOddEven ? 'Oneven pagina’s' : 'Standaard (alle pagina’s)') : variant === 'first' ? 'Eerste pagina' : 'Even pagina’s';

  return (
    <Modal
      title="Kop- en voetteksten"
      subtitle="Bewerk kop- en voetteksten met opmaak en automatische velden"
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { editor?.chain().focus().clearContent(true).run(); }}>Leegmaken</button>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={save}><Check size={15} /> Opslaan</button>
        </>
      }
    >
      <div className="form-row" style={{ marginBottom: 10, gap: 6, flexWrap: 'wrap' }}>
        {(['header', 'footer'] as const).map((s) => (
          <button key={s} type="button" className={`btn btn-sm${section === s ? ' btn-primary' : ''}`} onClick={() => setSection(s)}>{s === 'header' ? 'Koptekst' : 'Voettekst'}</button>
        ))}
        <span style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 3px' }} />
        {(['default', 'first', 'even'] as const).map((v) => (
          <button key={v} type="button" className={`btn btn-sm${variant === v ? ' btn-primary' : ''}`} onClick={() => setVariant(v)}>{v === 'default' ? 'Standaard' : v === 'first' ? 'Eerste pagina' : 'Even pagina’s'}</button>
        ))}
      </div>
      <div className="form-row" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 10 }}>
        <label className="check-row"><input type="checkbox" checked={differentFirst} onChange={(e) => setDifferentFirst(e.target.checked)} /><span>Afwijkende eerste pagina</span></label>
        <label className="check-row"><input type="checkbox" checked={differentOddEven} onChange={(e) => setDifferentOddEven(e.target.checked)} /><span> verschillend voor even en oneven pagina’s</span></label>
        <span className="badge badge-accent" style={{ marginLeft: 'auto' }}>{variantLabel}</span>
      </div>
      {(variant === 'first' && !differentFirst) || (variant === 'even' && !differentOddEven) ? (
        <div className="notice notice-warning" style={{ marginBottom: 10 }}><span>Deze variant wordt pas gebruikt als je hierboven ‘{variant === 'first' ? 'Afwijkende eerste pagina' : 'verschillend voor even en oneven pagina’s'}’ inschakelt en opslaat.</span></div>
      ) : null}
      <div className="mini-editor-wrap">
        <div className="mini-toolbar">
          <button type="button" className="icon-btn" title="Vet" aria-label="Vet" onClick={() => editor?.chain().focus().toggleBold().run()}><Bold size={15} /></button>
          <button type="button" className="icon-btn" title="Cursief" aria-label="Cursief" onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic size={15} /></button>
          <span className="divider-v" />
          <button type="button" className="icon-btn" title="Links uitlijnen" aria-label="Links uitlijnen" onClick={() => align('left')}><AlignLeft size={15} /></button>
          <button type="button" className="icon-btn" title="Centreren" aria-label="Centreren" onClick={() => align('center')}><AlignCenter size={15} /></button>
          <button type="button" className="icon-btn" title="Rechts uitlijnen" aria-label="Rechts uitlijnen" onClick={() => align('right')}><AlignRight size={15} /></button>
          <span className="divider-v" />
          {[['pageNumber', 'Paginanummer'], ['totalPages', 'Totaal pagina’s'], ['fileName', 'Bestandsnaam'], ['date', 'Datum'], ['author', 'Auteur']].map(([name, label]) => (
            <button key={name} type="button" className="btn btn-sm" onClick={() => insertField(name)}>{label}</button>
          ))}
        </div>
        <EditorContent editor={editor} />
      </div>
      <p className="hint" style={{ marginTop: 9 }}>Velden zoals paginanummer en totaal aantal pagina’s worden per pagina automatisch ingevuld in de editor, PDF-export en DOCX-export. Koppen en voetteksten staan buiten de hoofdtekst en tellen niet mee in de woordentelling.</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Drawing pad                                                         */
/* ------------------------------------------------------------------ */

interface Stroke { color: string; size: number; alpha: number; points: { x: number; y: number }[] }

export function DrawDialog() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const drawing = useRef<Stroke | null>(null);
  const [tool, setTool] = useState<'pen' | 'marker' | 'eraser'>('pen');
  const [color, setColor] = useState('#1f3a8f');
  const [size, setSize] = useState(4);
  const W = 760;
  const H = 380;

  const redraw = (list: Stroke[], live?: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of [...list, ...(live ? [live] : [])]) {
      if (s.points.length === 0) continue;
      ctx.globalAlpha = s.alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      if (s.points.length === 1) ctx.lineTo(s.points[0].x + 0.1, s.points[0].y + 0.1);
      for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  useEffect(() => {
    redraw(strokes, drawing.current);
  }, [strokes]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const s: Stroke = { color: tool === 'eraser' ? '#ffffff' : color, size: tool === 'eraser' ? Math.max(16, size * 4) : tool === 'marker' ? Math.max(12, size * 3) : size, alpha: tool === 'marker' ? 0.35 : 1, points: [pos(e)] };
    drawing.current = s;
    redraw(strokes, s);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    e.preventDefault();
    drawing.current.points.push(pos(e));
    redraw(strokes, drawing.current);
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    const finished = drawing.current;
    drawing.current = null;
    if (finished.points.length === 1) finished.points.push({ x: finished.points[0].x + 0.1, y: finished.points[0].y + 0.1 });
    setStrokes((list) => [...list, finished]);
  };
  const insert = () => {
    const canvas = canvasRef.current;
    const e = ed();
    if (!canvas || !e) return;
    if (!strokes.length) { toast('warning', 'Teken eerst iets op het tekenveld.'); return; }
    const dataUrl = canvas.toDataURL('image/png');
    const width = 440;
    const height = Math.round((H / W) * width);
    e.chain().focus().setImage({ src: dataUrl, alt: 'Getekende afbeelding', width, height, wrap: 'center' } as any).run();
    afterDoc();
    toast('success', 'Tekening als afbeelding ingevoegd.');
    close();
  };
  return (
    <Modal
      title="Tekenen"
      subtitle="Teken met pen, markeerstift of gum en voeg de tekening als afbeelding in"
      size="xl"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => setStrokes([])}><Trash2 size={14} /> Wissen</button>
          <button type="button" className="btn" onClick={() => setStrokes((l) => l.slice(0, -1))} disabled={!strokes.length}><Undo2 size={14} /> Laatste ongedaan</button>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={insert}><ImagePlus size={15} /> Tekening invoegen</button>
        </>
      }
    >
      <div className="form-row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        {([['pen', 'Pen'], ['marker', 'Markeerstift'], ['eraser', 'Gum']] as const).map(([t, label]) => (
          <button key={t} type="button" className={`btn btn-sm${tool === t ? ' btn-primary' : ''}`} onClick={() => setTool(t)}>{label}</button>
        ))}
        <span style={{ width: 1, height: 20, background: 'var(--border)' }} />
        {['#1f3a8f', '#111827', '#cf3a3a', '#12805c', '#b25e09', '#7c3aed'].map((c) => (
          <button key={c} type="button" aria-label={`Kleur ${c}`} title={c} onClick={() => { setColor(c); if (tool === 'eraser') setTool('pen'); }} style={{ width: 26, height: 26, borderRadius: 8, background: c, border: '1px solid rgba(15,23,42,.15)', outline: color === c ? '2px solid var(--accent)' : 'none', outlineOffset: 1 }} />
        ))}
        <span style={{ width: 1, height: 20, background: 'var(--border)' }} />
        <label className="form-row" style={{ gap: 6, fontSize: 12 }}>Dikte
          <input type="range" min={1} max={14} value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: 90, accentColor: 'var(--accent)' }} />
        </label>
        <span style={{ marginLeft: 'auto' }} className="badge">{strokes.length} streek{strokes.length === 1 ? '' : 'en'}</span>
      </div>
      <div className="draw-canvas-wrap">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="draw-canvas"
          style={{ width: '100%', aspectRatio: `${W} / ${H}`, touchAction: 'none' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          aria-label="Tekenveld"
        />
      </div>
      <p className="hint" style={{ marginTop: 9 }}>De tekening wordt als PNG-afbeelding (440 px breed) in het document ingevoegd. Je kunt de grootte, rotatie en tekstterugloop daarna aanpassen via de zijbalk Element. Op touchscreens werkt tekenen met vinger of stylus.</p>
    </Modal>
  );
}

void Eraser;
void useMemo;
void selectedText;
void FONT_SIZES;
