import { ReactNode, useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Code2,
  EyeOff,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  MessageSquarePlus,
  Palette,
  Pencil,
  Plus,
  ShieldCheck,
  Strikethrough,
  Subscript,
  Superscript,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ed, tableAction } from '../lib/actions';
import { FONT_FAMILIES, FONT_SIZES, PAPER_SIZES_MM } from '../lib/defaults';
import { acceptOrRejectChanges, deleteComment, toggleCommentResolved } from '../lib/actions';
import { getTrackedChanges, type TrackedChange } from '../lib/editorUtils';
import { ColorMenu, EmptyState, Switch, fmtDate } from './ui';

function focusEditor() {
  ed()?.commands.focus();
}

function syncDoc() {
  const editor = ed();
  if (!editor) return;
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, {});
}

function SideSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 16 }}>
      <div className="side-heading">
        <span>{title}</span>
        {action}
      </div>
      {children}
    </section>
  );
}

function updateBlockAttrs(attrs: Record<string, any>) {
  const editor = ed();
  if (!editor) return;
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  editor.chain().focus().updateAttributes(type, attrs).run();
  syncDoc();
}

function ParagraphControls() {
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const editor = ed();
  void docTick;
  void selectionText;
  const attrs = editor?.isActive('heading') ? editor.getAttributes('heading') : editor?.getAttributes('paragraph') || {};
  const align = attrs.textAlign || 'left';
  const lineHeight = attrs.lineHeight ?? 1.45;
  const spaceBefore = attrs.spaceBefore ?? 0;
  const spaceAfter = attrs.spaceAfter ?? 8;
  const indent = attrs.indent ?? 0;

  const alignBtn = (value: string, icon: ReactNode, title: string) => (
    <button type="button" className={`icon-btn${align === value ? ' is-active' : ''}`} title={title} aria-label={title} onClick={() => updateBlockAttrs({ textAlign: value })}>
      {icon}
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        {alignBtn('left', <AlignLeft size={15} />, 'Links uitlijnen')}
        {alignBtn('center', <AlignCenter size={15} />, 'Centreren')}
        {alignBtn('right', <AlignRight size={15} />, 'Rechts uitlijnen')}
        {alignBtn('justify', <AlignJustify size={15} />, 'Uitvullen')}
        <span style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 4px' }} />
        <button type="button" className={`icon-btn${editor?.isActive('bulletList') ? ' is-active' : ''}`} title="Opsomming" aria-label="Opsomming" onClick={() => { editor?.chain().focus().toggleBulletList().run(); syncDoc(); }}>
          <List size={15} />
        </button>
        <button type="button" className={`icon-btn${editor?.isActive('orderedList') ? ' is-active' : ''}`} title="Genummerde lijst" aria-label="Genummerde lijst" onClick={() => { editor?.chain().focus().toggleOrderedList().run(); syncDoc(); }}>
          <ListOrdered size={15} />
        </button>
      </div>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Regelafstand</span>
          <select className="select select-sm" value={String(lineHeight)} onChange={(e) => updateBlockAttrs({ lineHeight: Number(e.target.value) })}>
            <option value="1">1,0</option>
            <option value="1.15">1,15</option>
            <option value="1.45">1,45</option>
            <option value="1.5">1,5</option>
            <option value="2">2,0</option>
            <option value="2.5">2,5</option>
          </select>
        </label>
        <label className="field">
          <span className="label">Inspringing (px)</span>
          <input type="number" min={0} max={400} step={8} className="input" style={{ height: 28, fontSize: 12 }} value={indent} onChange={(e) => updateBlockAttrs({ indent: Number(e.target.value) || 0 })} />
        </label>
        <label className="field">
          <span className="label">Ruimte ervoor</span>
          <input type="number" min={0} max={200} className="input" style={{ height: 28, fontSize: 12 }} value={spaceBefore} onChange={(e) => updateBlockAttrs({ spaceBefore: Number(e.target.value) || 0 })} />
        </label>
        <label className="field">
          <span className="label">Ruimte erna</span>
          <input type="number" min={0} max={200} className="input" style={{ height: 28, fontSize: 12 }} value={spaceAfter} onChange={(e) => updateBlockAttrs({ spaceAfter: Number(e.target.value) || 0 })} />
        </label>
      </div>
    </div>
  );
}

function FormatTab() {
  const styles = useAppStore((s) => s.styles);
  const selectedStyleId = useAppStore((s) => s.selectedStyleId);
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const openModal = useAppStore((s) => s.openModal);
  const editor = ed();
  void docTick;
  void selectionText;
  const style = styles.find((s) => s.id === selectedStyleId) || styles[0];
  const fontFamily = editor?.getAttributes('textStyle').fontFamily || style?.fontFamily || 'Calibri';
  const fontSize = Number(editor?.getAttributes('fontSize').size) || style?.fontSize || 11;
  const textColor = editor?.getAttributes('textStyle').color || style?.color || '#1f2937';
  const highlight = editor?.getAttributes('highlight').color || '#fde047';

  const cmd = (fn: () => void) => {
    fn();
    syncDoc();
  };

  return (
    <div>
      <SideSection title="Lettertype">
        <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
          <select
            className="select select-sm"
            style={{ flex: 1, minWidth: 0 }}
            value={FONT_FAMILIES.includes(fontFamily) ? fontFamily : 'Calibri'}
            aria-label="Lettertype"
            onChange={(e) => cmd(() => editor?.chain().focus().setFontFamily(e.target.value).run())}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select
            className="select select-sm"
            style={{ width: 66 }}
            value={String(fontSize)}
            aria-label="Lettergrootte"
            onChange={(e) => cmd(() => editor?.chain().focus().setMark('fontSize', { size: Number(e.target.value) }).run())}
          >
            {!FONT_SIZES.includes(fontSize) && <option value={fontSize}>{fontSize}</option>}
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <button type="button" className={`icon-btn${editor?.isActive('bold') ? ' is-active' : ''}`} title="Vet (Ctrl+B)" aria-label="Vet" onClick={() => cmd(() => editor?.chain().focus().toggleBold().run())}>
            <Bold size={15} />
          </button>
          <button type="button" className={`icon-btn${editor?.isActive('italic') ? ' is-active' : ''}`} title="Cursief (Ctrl+I)" aria-label="Cursief" onClick={() => cmd(() => editor?.chain().focus().toggleItalic().run())}>
            <Italic size={15} />
          </button>
          <button type="button" className={`icon-btn${editor?.isActive('underline') ? ' is-active' : ''}`} title="Onderstrepen (Ctrl+U)" aria-label="Onderstrepen" onClick={() => cmd(() => editor?.chain().focus().toggleUnderline().run())}>
            <Underline size={15} />
          </button>
          <button type="button" className={`icon-btn${editor?.isActive('strike') ? ' is-active' : ''}`} title="Doorhalen" aria-label="Doorhalen" onClick={() => cmd(() => editor?.chain().focus().toggleStrike().run())}>
            <Strikethrough size={15} />
          </button>
          <button type="button" className={`icon-btn${editor?.isActive('subscript') ? ' is-active' : ''}`} title="Subscript" aria-label="Subscript" onClick={() => cmd(() => editor?.chain().focus().toggleSubscript().run())}>
            <Subscript size={15} />
          </button>
          <button type="button" className={`icon-btn${editor?.isActive('superscript') ? ' is-active' : ''}`} title="Superscript" aria-label="Superscript" onClick={() => cmd(() => editor?.chain().focus().toggleSuperscript().run())}>
            <Superscript size={15} />
          </button>
          <ColorMenu
            title="Tekstkleur"
            icon={<Palette size={15} />}
            value={textColor}
            onChange={(c) => cmd(() => (c ? editor?.chain().focus().setColor(c).run() : editor?.chain().focus().unsetColor().run()))}
          />
          <ColorMenu
            title="Markeringskleur"
            icon={<Highlighter size={15} />}
            value={highlight}
            allowNone
            noneLabel="Geen markering"
            onChange={(c) => cmd(() => (c ? editor?.chain().focus().toggleHighlight({ color: c }).run() : editor?.chain().focus().unsetHighlight().run()))}
          />
          <button
            type="button"
            className="icon-btn"
            title="Opmaak wissen"
            aria-label="Opmaak wissen"
            onClick={() => cmd(() => editor?.chain().focus().unsetAllMarks().run())}
          >
            <X size={15} />
          </button>
        </div>
      </SideSection>

      <SideSection title="Alinea">
        <ParagraphControls />
      </SideSection>

      <SideSection
        title="Stijlen"
        action={
          <button type="button" className="btn btn-sm" style={{ height: 24, fontSize: 11 }} onClick={() => openModal('styleEditor', { styleId: null })}>
            <Plus size={12} /> Nieuw
          </button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 300, overflowY: 'auto', margin: '0 -4px', padding: '0 4px' }}>
          {styles.map((s) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <button
                type="button"
                className={`style-btn${selectedStyleId === s.id ? ' is-active' : ''}`}
                style={{ flex: 1, minWidth: 0 }}
                title={`Stijl ${s.name} toepassen`}
                onClick={() => {
                  const edt = ed();
                  if (!edt) return;
                  import('../lib/actions').then((m) => m.applyStyleById(s.id));
                }}
              >
                <span
                  style={{
                    fontFamily: s.fontFamily || 'Calibri',
                    fontSize: Math.max(11, Math.min(17, (s.fontSize || 11) * 0.82)),
                    fontWeight: s.bold || s.kind === 'heading' ? 700 : 400,
                    fontStyle: s.italic ? 'italic' : 'normal',
                    color: s.color || 'var(--text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {s.name}
                </span>
              </button>
              <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} title={`Stijl ${s.name} wijzigen`} aria-label={`Stijl ${s.name} wijzigen`} onClick={() => openModal('styleEditor', { styleId: s.id })}>
                <Pencil size={12} />
              </button>
            </div>
          ))}
        </div>
      </SideSection>
    </div>
  );
}

function ImageProps() {
  const docTick = useAppStore((s) => s.doc);
  void docTick;
  const editor = ed();
  if (!editor) return null;
  const a = editor.getAttributes('image') || {};
  const set = (patch: Record<string, any>) => {
    editor.chain().focus().updateAttributes('image', patch).run();
    syncDoc();
  };
  return (
    <div className="form-stack" style={{ gap: 9 }}>
      <label className="field">
        <span className="label">Alternatieve tekst</span>
        <input className="input" style={{ height: 29 }} value={a.alt || ''} placeholder="Beschrijf de afbeelding" onChange={(e) => set({ alt: e.target.value })} />
      </label>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Breedte (px)</span>
          <input type="number" className="input" style={{ height: 28 }} min={20} max={1400} value={Math.round(Number(a.width) || 0)} onChange={(e) => set({ width: Number(e.target.value) || null })} />
        </label>
        <label className="field">
          <span className="label">Hoogte (px)</span>
          <input type="number" className="input" style={{ height: 28 }} min={20} max={1400} value={Math.round(Number(a.height) || 0)} placeholder="Auto" onChange={(e) => set({ height: e.target.value ? Number(e.target.value) : null })} />
        </label>
      </div>
      <label className="field">
        <span className="label">Tekstterugloop</span>
        <select className="select select-sm" value={a.wrap || 'inline'} onChange={(e) => set({ wrap: e.target.value })}>
          <option value="inline">In de tekst (inline)</option>
          <option value="left">Links uitgelijnd, tekst eromheen</option>
          <option value="right">Rechts uitgelijnd, tekst eromheen</option>
          <option value="center">Gecentreerd op eigen regel</option>
          <option value="behind">Achter de tekst</option>
          <option value="front">Voor de tekst</option>
        </select>
      </label>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Rotatie: {Number(a.rotation) || 0}°</span>
          <input type="range" min={-180} max={180} step={5} value={Number(a.rotation) || 0} onChange={(e) => set({ rotation: Number(e.target.value) })} style={{ accentColor: 'var(--accent)' }} />
        </label>
        <label className="field">
          <span className="label">Transparantie: {Math.round((a.opacity ?? 1) * 100)}%</span>
          <input type="range" min={10} max={100} step={5} value={Math.round((a.opacity ?? 1) * 100)} onChange={(e) => set({ opacity: Number(e.target.value) / 100 })} style={{ accentColor: 'var(--accent)' }} />
        </label>
      </div>
      <div>
        <div className="label" style={{ marginBottom: 5 }}>Bijsnijden (% van elke zijde)</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
          {(
            [
              ['cropTop', 'Boven'],
              ['cropRight', 'Rechts'],
              ['cropBottom', 'Onder'],
              ['cropLeft', 'Links'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="field" style={{ alignItems: 'center' }}>
              <input type="number" className="input" style={{ height: 27, padding: '0 5px', textAlign: 'center' }} min={0} max={45} value={Number(a[k]) || 0} onChange={(e) => set({ [k]: Math.max(0, Math.min(48, Number(e.target.value) || 0)) })} aria-label={`Bijsnijden ${label}`} />
              <span className="hint" style={{ fontSize: 10 }}>{label}</span>
            </label>
          ))}
        </div>
      </div>
      <button type="button" className="btn btn-sm" onClick={() => set({ rotation: 0, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0 })}>
        Bijsnijden en effecten herstellen
      </button>
    </div>
  );
}

function TableProps() {
  const docTick = useAppStore((s) => s.doc);
  void docTick;
  const editor = ed();
  if (!editor) return null;
  const tableAttrs = editor.getAttributes('table') || {};
  const cellAttrs = editor.isActive('tableHeader') ? editor.getAttributes('tableHeader') : editor.getAttributes('tableCell');
  const setTable = (patch: Record<string, any>) => {
    editor.chain().focus().updateAttributes('table', patch).run();
    syncDoc();
  };
  const setCell = (patch: Record<string, any>) => {
    const cellType = editor.isActive('tableHeader') ? 'tableHeader' : 'tableCell';
    editor.chain().focus().updateAttributes(cellType, patch).run();
    syncDoc();
  };
  const act = (name: string) => tableAction(name);
  const btn = (label: string, cmd: string, danger = false) => (
    <button key={cmd + label} type="button" className={`btn btn-sm${danger ? ' btn-danger' : ''}`} style={{ justifyContent: 'flex-start', height: 28 }} onClick={() => act(cmd)}>
      {label}
    </button>
  );
  return (
    <div className="form-stack" style={{ gap: 10 }}>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Tabelstijl</span>
          <select className="select select-sm" value={tableAttrs.tableStyle || 'grid'} onChange={(e) => setTable({ tableStyle: e.target.value })}>
            <option value="grid">Raster</option>
            <option value="striped">Gestreept</option>
            <option value="accent">Accentkop</option>
            <option value="minimal">Minimalistisch</option>
            <option value="plain">Geen randen</option>
          </select>
        </label>
        <label className="field">
          <span className="label">Tabelbreedte</span>
          <select className="select select-sm" value={tableAttrs.tableWidth || '100%'} onChange={(e) => setTable({ tableWidth: e.target.value })}>
            <option value="100%">100% van paginabreedte</option>
            <option value="75%">75%</option>
            <option value="50%">50%</option>
            <option value="auto">Automatisch</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span className="label">Automatisch aanpassen</span>
        <select className="select select-sm" value={tableAttrs.layoutMode || 'auto'} onChange={(e) => setTable({ layoutMode: e.target.value })}>
          <option value="auto">Kolommen aan inhoud aanpassen</option>
          <option value="fixed">Vaste kolombreedtes</option>
        </select>
      </label>
      <div>
        <div className="label" style={{ marginBottom: 5 }}>Rijen en kolommen</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
          {btn('Rij erboven', 'addRowBefore')}
          {btn('Rij eronder', 'addRowAfter')}
          {btn('Kolom links', 'addColumnBefore')}
          {btn('Kolom rechts', 'addColumnAfter')}
          {btn('Rij verwijderen', 'deleteRow')}
          {btn('Kolom verwijderen', 'deleteColumn')}
          {btn('Cellen samenvoegen', 'mergeCells')}
          {btn('Cel splitsen', 'splitCell')}
          {btn('Koprij wisselen', 'toggleHeaderRow')}
          {btn('Tabel verwijderen', 'deleteTable', true)}
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 9 }}>
        <div className="label" style={{ marginBottom: 6 }}>Celopmaak</div>
        <div className="form-grid" style={{ gap: 8 }}>
          <label className="field">
            <span className="label">Celachtergrond</span>
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(cellAttrs.backgroundColor || '') ? cellAttrs.backgroundColor : '#ffffff'} onChange={(e) => setCell({ backgroundColor: e.target.value })} style={{ width: '100%', height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} />
          </label>
          <label className="field">
            <span className="label">Randkleur</span>
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(cellAttrs.borderColor || '') ? cellAttrs.borderColor : '#b8c2d3'} onChange={(e) => setCell({ borderColor: e.target.value })} style={{ width: '100%', height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} />
          </label>
          <label className="field">
            <span className="label">Horizontale uitlijning</span>
            <select className="select select-sm" value={cellAttrs.textAlign || 'left'} onChange={(e) => setCell({ textAlign: e.target.value })}>
              <option value="left">Links</option>
              <option value="center">Gecentreerd</option>
              <option value="right">Rechts</option>
            </select>
          </label>
          <label className="field">
            <span className="label">Verticale uitlijning</span>
            <select className="select select-sm" value={cellAttrs.verticalAlign || 'top'} onChange={(e) => setCell({ verticalAlign: e.target.value })}>
              <option value="top">Boven</option>
              <option value="middle">Midden</option>
              <option value="bottom">Onder</option>
            </select>
          </label>
        </div>
        <div style={{ display: 'flex', gap: 5, marginTop: 7 }}>
          <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => setCell({ backgroundColor: null, borderColor: null })}>
            Celstijl wissen
          </button>
        </div>
      </div>
    </div>
  );
}

function GraphicProps() {
  const docTick = useAppStore((s) => s.doc);
  void docTick;
  const editor = ed();
  if (!editor) return null;
  const a = editor.getAttributes('graphic') || {};
  const set = (patch: Record<string, any>) => {
    editor.chain().focus().updateAttributes('graphic', patch).run();
    syncDoc();
  };
  const labels = (a.data?.labels || []).join(', ');
  const values = (a.data?.values || []).join(', ');
  return (
    <div className="form-stack" style={{ gap: 9 }}>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Vorm</span>
          <select className="select select-sm" value={a.shape || 'rectangle'} onChange={(e) => set({ shape: e.target.value })}>
            <option value="rectangle">Rechthoek</option>
            <option value="rounded">Afgeronde rechthoek</option>
            <option value="ellipse">Ellips</option>
            <option value="triangle">Driehoek</option>
            <option value="diamond">Ruit</option>
            <option value="star">Ster</option>
            <option value="arrow">Pijl</option>
            <option value="line">Lijn</option>
            <option value="cloud">Wolk</option>
          </select>
        </label>
        <label className="field">
          <span className="label">Kleur</span>
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(a.color || '') ? a.color : '#3766f0'} onChange={(e) => set({ color: e.target.value })} style={{ width: '100%', height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} />
        </label>
      </div>
      <label className="field">
        <span className="label">Bijschrift / tekst</span>
        <input className="input" style={{ height: 29 }} value={a.text || ''} placeholder="Optionele tekst onder de vorm" onChange={(e) => set({ text: e.target.value })} />
      </label>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Breedte (px)</span>
          <input type="number" className="input" style={{ height: 28 }} min={40} max={1200} value={Number(a.width) || 220} onChange={(e) => set({ width: Number(e.target.value) || 220 })} />
        </label>
        <label className="field">
          <span className="label">Hoogte (px)</span>
          <input type="number" className="input" style={{ height: 28 }} min={30} max={900} value={Number(a.height) || 110} onChange={(e) => set({ height: Number(e.target.value) || 110 })} />
        </label>
      </div>
      {a.kind === 'chart' && (
        <>
          <label className="field">
            <span className="label">Grafiek: labels (komma gescheiden)</span>
            <input key={`l-${labels}`} defaultValue={labels} className="input" style={{ height: 28 }} onBlur={(e) => set({ data: { ...(a.data || {}), labels: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } })} />
          </label>
          <label className="field">
            <span className="label">Grafiek: waarden (komma gescheiden)</span>
            <input key={`v-${values}`} defaultValue={values} className="input" style={{ height: 28 }} onBlur={(e) => set({ data: { ...(a.data || {}), values: e.target.value.split(',').map((s) => Number(s.trim()) || 0) } })} />
          </label>
        </>
      )}
      <p className="hint">Klik op de vorm in het document om deze te selecteren. Verplaatsen gebeurt door te slepen.</p>
    </div>
  );
}

function TextBoxProps() {
  const docTick = useAppStore((s) => s.doc);
  void docTick;
  const editor = ed();
  if (!editor) return null;
  const a = editor.getAttributes('textBox') || {};
  const set = (patch: Record<string, any>) => {
    editor.chain().focus().updateAttributes('textBox', patch).run();
    syncDoc();
  };
  return (
    <div className="form-stack" style={{ gap: 9 }}>
      <label className="field">
        <span className="label">Breedte tekstvak</span>
        <select className="select select-sm" value={a.width || '72%'} onChange={(e) => set({ width: e.target.value })}>
          <option value="100%">100%</option>
          <option value="85%">85%</option>
          <option value="72%">72%</option>
          <option value="50%">50%</option>
        </select>
      </label>
      <div className="form-grid" style={{ gap: 8 }}>
        <label className="field">
          <span className="label">Achtergrond</span>
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(a.background || '') ? a.background : '#f8fafc'} onChange={(e) => set({ background: e.target.value })} style={{ width: '100%', height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} />
        </label>
        <label className="field">
          <span className="label">Randkleur</span>
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(a.borderColor || '') ? a.borderColor : '#cbd5e1'} onChange={(e) => set({ borderColor: e.target.value })} style={{ width: '100%', height: 28, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', padding: 2 }} />
        </label>
      </div>
    </div>
  );
}

function ElementTab() {
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const editor = ed();
  void docTick;
  void selectionText;
  const isImage = editor?.isActive('image');
  const inTable = editor?.isActive('table');
  const isGraphic = editor?.isActive('graphic');
  const inTextBox = editor?.isActive('textBox');

  if (isImage) {
    return (
      <div>
        <SideSection title="Afbeeldingseigenschappen">
          <ImageProps />
        </SideSection>
        <div className="notice">
          <Palette size={15} />
          <span>Afbeeldingen worden als PNG of JPEG in DOCX opgeslagen. SVG-afbeeldingen blijven in het document maar worden bij DOCX-export overgeslagen.</span>
        </div>
      </div>
    );
  }
  if (inTable) {
    return (
      <div>
        <SideSection title="Tabeleigenschappen">
          <TableProps />
        </SideSection>
      </div>
    );
  }
  if (isGraphic) {
    return (
      <div>
        <SideSection title={editor?.getAttributes('graphic')?.kind === 'chart' ? 'Grafiek bewerken' : 'Vorm bewerken'}>
          <GraphicProps />
        </SideSection>
      </div>
    );
  }
  if (inTextBox) {
    return (
      <div>
        <SideSection title="Tekstvak">
          <TextBoxProps />
        </SideSection>
      </div>
    );
  }
  return (
    <div>
      <SideSection title="Context">
        <div className="notice" style={{ marginBottom: 12 }}>
          <Palette size={15} />
          <span>Plaats de cursor in een afbeelding, tabel, vorm of tekstvak om de bijbehorende eigenschappen hier te bewerken.</span>
        </div>
      </SideSection>
      <SideSection title="Alinea-opmaak">
        <ParagraphControls />
      </SideSection>
    </div>
  );
}

function DocumentTab() {
  const metadata = useAppStore((s) => s.metadata);
  const docName = useAppStore((s) => s.name);
  const pageSettings = useAppStore((s) => s.pageSettings);
  const stats = useAppStore((s) => s.stats);
  const pageCount = useAppStore((s) => s.pageCount);
  const protection = useAppStore((s) => s.protection);
  const compatibility = useAppStore((s) => s.compatibility);
  const openModal = useAppStore((s) => s.openModal);
  const paper = pageSettings.size === 'Custom' ? { width: pageSettings.customWidth, height: pageSettings.customHeight } : PAPER_SIZES_MM[pageSettings.size] || PAPER_SIZES_MM.A4;
  const orient = pageSettings.orientation === 'landscape';
  const m = pageSettings.margins;
  return (
    <div>
      <SideSection title="Document">
        <dl className="kv" style={{ gridTemplateColumns: '104px 1fr', fontSize: 12 }}>
          <dt>Bestand</dt>
          <dd style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={docName}>{docName}</dd>
          <dt>Titel</dt>
          <dd>{metadata.title || '—'}</dd>
          <dt>Auteur</dt>
          <dd>{metadata.author || '—'}</dd>
          <dt>Onderwerp</dt>
          <dd>{metadata.subject || '—'}</dd>
          <dt>Gewijzigd</dt>
          <dd>{fmtDate(metadata.modifiedAt)}</dd>
          <dt>Revisie</dt>
          <dd>{metadata.revision || 1}</dd>
        </dl>
        <button type="button" className="btn btn-sm" style={{ width: '100%', marginTop: 10 }} onClick={() => openModal('docProperties')}>
          <Pencil size={13} /> Eigenschappen bewerken
        </button>
      </SideSection>

      <SideSection title="Overzicht">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {[
            ['Pagina’s', pageCount],
            ['Woorden', stats.words.toLocaleString('nl-NL')],
            ['Tekens', stats.characters.toLocaleString('nl-NL')],
            ['Alinea’s', stats.paragraphs.toLocaleString('nl-NL')],
          ].map(([label, value]) => (
            <div key={label} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 9, padding: '8px 10px' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 600 }}>{label}</div>
              <div style={{ fontSize: 16, fontWeight: 700, marginTop: 1 }}>{value}</div>
            </div>
          ))}
        </div>
      </SideSection>

      <SideSection title="Pagina-instellingen">
        <dl className="kv" style={{ gridTemplateColumns: '104px 1fr', fontSize: 12 }}>
          <dt>Papierformaat</dt>
          <dd>
            {pageSettings.size === 'Custom' ? 'Aangepast' : pageSettings.size} ({Math.round(orient ? paper.height : paper.width)} × {Math.round(orient ? paper.width : paper.height)} mm)
          </dd>
          <dt>Oriëntatie</dt>
          <dd>{orient ? 'Liggend' : 'Staand'}</dd>
          <dt>Marges</dt>
          <dd>
            {[m.top, m.right, m.bottom, m.left].map((x) => String(Math.round((x / 10) * 10) / 10).replace('.', ',')).join(' / ')} mm
          </dd>
          <dt>Kolommen</dt>
          <dd>{pageSettings.columns}</dd>
        </dl>
        <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={() => openModal('pageSetup')}>Pagina-instellingen</button>
          <button type="button" className="btn btn-sm" onClick={() => openModal('watermark')}>Watermerk</button>
          <button type="button" className="btn btn-sm" onClick={() => openModal('pageBorder')}>Paginarand</button>
        </div>
      </SideSection>

      <SideSection title="Beveiliging & compatibiliteit">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9 }}>
          <ShieldCheck size={16} style={{ color: protection.enabled ? 'var(--warning)' : 'var(--success)' }} />
          <span style={{ fontSize: 12.5 }}>{protection.enabled ? (protection.readOnly ? 'Beveiligd tegen bewerken' : 'Beveiliging ingesteld') : 'Niet beveiligd'}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={() => openModal('protect')}>
            {protection.enabled ? 'Beveiliging beheren' : 'Document beveiligen'}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => openModal('compat')}>
            <Code2 size={13} /> {compatibility ? 'Compatibiliteitsrapport' : 'DOCX-rapport'}
          </button>
        </div>
      </SideSection>
    </div>
  );
}

function jumpToRange(from: number, to: number) {
  const editor = ed();
  if (!editor) return;
  try {
    editor.chain().focus().setTextSelection({ from: Math.max(1, from), to: Math.max(from, Math.min(to, editor.state.doc.content.size)) }).run();
    const dom = editor.view.domAtPos(from).node;
    const el = (dom.nodeType === 1 ? (dom as HTMLElement) : dom.parentElement) || null;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch {
    /* ignore */
  }
}

function ReviewTab() {
  const spell = useAppStore((s) => s.spell);
  const comments = useAppStore((s) => s.comments);
  const trackChanges = useAppStore((s) => s.settings.trackChanges);
  const docTick = useAppStore((s) => s.doc);
  const openModal = useAppStore((s) => s.openModal);
  const addCustomWord = useAppStore((s) => s.addCustomWord);
  const ignoreWord = useAppStore((s) => s.ignoreWord);
  const editor = ed();
  void docTick;
  const changes: TrackedChange[] = editor ? getTrackedChanges(editor) : [];

  const applySuggestion = (from: number, to: number, suggestion: string) => {
    const edt = ed();
    if (!edt) return;
    edt.chain().focus().setTextSelection({ from, to }).insertContent(suggestion).run();
    syncDoc();
  };

  const jumpToComment = (id: string) => {
    const edt = ed();
    if (!edt) return;
    let found: { from: number; to: number } | null = null;
    edt.state.doc.descendants((node, pos) => {
      if (found || !node.isText) return;
      const mark = node.marks.find((m) => m.type.name === 'comment' && m.attrs.id === id);
      if (mark) found = { from: pos, to: pos + node.nodeSize };
    });
    const range = found as { from: number; to: number } | null;
    if (range) jumpToRange(range.from, range.to);
  };

  return (
    <div>
      <SideSection
        title="Spelling & grammatica"
        action={
          <button type="button" className="btn btn-sm" style={{ height: 24, fontSize: 11 }} onClick={() => openModal('spell')}>
            Controleren
          </button>
        }
      >
        {spell.status === 'loading' && <p className="hint">Hunspell-woordenlijst laden…</p>}
        {spell.status === 'error' && (
          <div className="notice notice-warning">
            <span>De woordenlijst kon niet worden geladen. Open het document via de webserver of PWA zodat de woordenlijsten beschikbaar zijn.</span>
          </div>
        )}
        {spell.status === 'idle' && <p className="hint">De spelling wordt automatisch gecontroleerd zodra je typt.</p>}
        {spell.status === 'ready' && spell.issues.length === 0 && (
          <div className="notice notice-success">
            <Check size={15} />
            <span>Geen spellingproblemen gevonden met de woordenlijst ({useAppStore.getState().settings.language === 'nl-NL' ? 'Nederlands' : 'Engels'}).</span>
          </div>
        )}
        {spell.status === 'ready' && spell.issues.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 250, overflowY: 'auto' }}>
            {spell.issues.slice(0, 25).map((issue, i) => (
              <div key={`${issue.from}-${i}`} style={{ border: '1px solid var(--border)', borderRadius: 9, padding: '7px 9px', background: 'var(--surface-2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button type="button" onClick={() => jumpToRange(issue.from, issue.to)} style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: 700, color: 'var(--danger)', fontSize: 12.5, textDecoration: 'underline dotted' }} title="Ga naar dit woord">
                    {issue.word}
                  </button>
                  <button type="button" className="icon-btn" style={{ width: 24, height: 24, marginLeft: 'auto' }} title="Aan woordenlijst toevoegen" aria-label={`${issue.word} toevoegen aan woordenlijst`} onClick={() => addCustomWord(issue.word)}>
                    <Plus size={13} />
                  </button>
                  <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} title="Negeren" aria-label={`${issue.word} negeren`} onClick={() => ignoreWord(issue.word)}>
                    <EyeOff size={13} />
                  </button>
                </div>
                {issue.context && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.4 }}>{issue.context}</div>}
                {issue.suggestions.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                    {issue.suggestions.slice(0, 5).map((s) => (
                      <button key={s} type="button" className="btn btn-sm" style={{ height: 23, fontSize: 11, padding: '0 7px' }} onClick={() => applySuggestion(issue.from, issue.to, s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="hint" style={{ marginTop: 3 }}>Geen suggesties beschikbaar.</div>
                )}
              </div>
            ))}
            {spell.issues.length > 25 && <div className="hint">En nog {spell.issues.length - 25} andere aandachtspunten…</div>}
          </div>
        )}
      </SideSection>

      <SideSection
        title="Wijzigingen bijhouden"
        action={<Switch checked={trackChanges} onChange={(v) => useAppStore.getState().updatePackage({ settings: { ...useAppStore.getState().settings, trackChanges: v } })} label="Wijzigingen bijhouden" />}
      >
        {changes.length === 0 ? (
          <p className="hint">{trackChanges ? 'Bijhouden is aan. Nieuwe invoer en verwijderingen worden gemarkeerd zodra je typt of tekst verwijdert.' : 'Bijhouden is uit. Zet de schakelaar aan om wijzigingen te registreren.'}</p>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, marginBottom: 7 }}>
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => acceptOrRejectChanges('accept')}>
                <Check size={13} /> Alles accepteren
              </button>
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => acceptOrRejectChanges('reject')}>
                <X size={13} /> Alles weigeren
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 190, overflowY: 'auto' }}>
              {changes.map((c) => (
                <div key={c.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', background: 'var(--surface-2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className={`badge ${c.kind === 'insertion' ? 'badge-success' : 'badge-danger'}`}>{c.kind === 'insertion' ? 'Ingevoegd' : 'Verwijderd'}</span>
                    <button type="button" className="icon-btn" style={{ width: 23, height: 23, marginLeft: 'auto', color: 'var(--success)' }} title="Accepteren" aria-label="Wijziging accepteren" onClick={() => acceptOrRejectChanges('accept', c.id)}>
                      <Check size={13} />
                    </button>
                    <button type="button" className="icon-btn" style={{ width: 23, height: 23, color: 'var(--danger)' }} title="Weigeren" aria-label="Wijziging weigeren" onClick={() => acceptOrRejectChanges('reject', c.id)}>
                      <X size={13} />
                    </button>
                  </div>
                  <button type="button" onClick={() => jumpToRange(c.from, c.to)} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'transparent', border: 'none', padding: 0, marginTop: 3, fontSize: 12 }} title="Ga naar wijziging">
                    {c.text.length > 120 ? `${c.text.slice(0, 120)}…` : c.text}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </SideSection>

      <SideSection
        title="Commentaar"
        action={
          <button type="button" className="btn btn-sm" style={{ height: 24, fontSize: 11 }} onClick={() => openModal('comment')}>
            <MessageSquarePlus size={12} /> Nieuw
          </button>
        }
      >
        {comments.length === 0 ? (
          <p className="hint">Nog geen commentaar. Selecteer tekst en kies Nieuw commentaar.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {comments.map((c) => (
              <div key={c.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px', background: c.resolved ? 'var(--surface-2)' : 'var(--surface)', opacity: c.resolved ? 0.75 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 12 }}>{c.author}</strong>
                  <span className="hint" style={{ fontSize: 10.5 }}>{fmtDate(c.createdAt)}</span>
                  {c.resolved && <span className="badge badge-success">Opgelost</span>}
                </div>
                {c.quote && (
                  <button type="button" onClick={() => jumpToComment(c.id)} style={{ display: 'block', textAlign: 'left', background: 'var(--surface-3)', border: 'none', borderLeft: '2px solid var(--accent)', borderRadius: 4, padding: '4px 6px', margin: '5px 0', fontSize: 11.5, color: 'var(--text-muted)', width: '100%' }} title="Ga naar gemarkeerde tekst">
                    “{c.quote}”
                  </button>
                )}
                <div style={{ fontSize: 12.5, lineHeight: 1.45, marginTop: 4 }}>{c.text}</div>
                <div style={{ display: 'flex', gap: 5, marginTop: 7 }}>
                  <button type="button" className="btn btn-sm" style={{ height: 25, fontSize: 11 }} onClick={() => toggleCommentResolved(c.id)}>
                    {c.resolved ? 'Heropenen' : 'Markeren als opgelost'}
                  </button>
                  <button type="button" className="icon-btn" style={{ width: 25, height: 25, marginLeft: 'auto', color: 'var(--danger)' }} title="Commentaar verwijderen" aria-label="Commentaar verwijderen" onClick={() => deleteComment(c.id)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SideSection>

      <SideSection title="Toegankelijkheid">
        <button type="button" className="btn btn-sm" style={{ width: '100%' }} onClick={() => openModal('accessibility')}>
          Toegankelijkheidscontrole uitvoeren
        </button>
      </SideSection>
    </div>
  );
}

export function RightSidebar({ onClose }: { onClose?: () => void }) {
  const rightTab = useAppStore((s) => s.rightTab);
  const setUI = useAppStore((s) => s.setUI);
  const spellCount = useAppStore((s) => s.spell.issues.length);
  const comments = useAppStore((s) => s.comments.length);
  const noticeCount = spellCount + comments;

  const tabs: { id: 'format' | 'element' | 'document' | 'review'; label: string; badge?: number }[] = [
    { id: 'format', label: 'Opmaak' },
    { id: 'element', label: 'Element' },
    { id: 'document', label: 'Document' },
    { id: 'review', label: 'Review', badge: noticeCount || undefined },
  ];

  return (
    <aside className="sidebar sidebar-right" aria-label="Rechterzijbalk" style={onClose ? { width: '100%', borderLeft: 'none', flex: 1, maxHeight: '75vh' } : undefined}>
      <div className="side-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={rightTab === t.id} className={`side-tab${rightTab === t.id ? ' is-active' : ''}`} onClick={() => setUI({ rightTab: t.id })}>
            {t.label}
            {t.badge !== undefined && <span className="badge" style={{ background: 'var(--accent)', color: '#fff', padding: '0 5px', fontSize: 9.5 }}>{t.badge}</span>}
          </button>
        ))}
        <button type="button" className="icon-btn" style={{ marginLeft: 'auto', width: 26, height: 26 }} onClick={() => (onClose ? onClose() : setUI({ showRight: false }))} aria-label="Zijbalk sluiten" title="Zijbalk sluiten">
          <X size={15} />
        </button>
      </div>
      <div className="side-body">
        {rightTab === 'format' && <FormatTab />}
        {rightTab === 'element' && <ElementTab />}
        {rightTab === 'document' && <DocumentTab />}
        {rightTab === 'review' && <ReviewTab />}
      </div>
    </aside>
  );
}
