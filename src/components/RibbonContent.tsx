import type { ReactNode } from 'react';
import { DOMSerializer } from '@tiptap/pm/model';
import {
  Accessibility,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeftToLine,
  ArrowRightToLine,
  BadgeCheck,
  Bold,
  BookOpen,
  Bot,
  Briefcase,
  CalendarClock,
  ChartColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardPaste,
  Code2,
  Columns3,
  Copy,
  Database,
  Droplets,
  Eraser,
  Eye,
  EyeOff,
  FileCheck2,
  FileDown,
  FileSignature,
  FileText,
  FileX2,
  Frame,
  GitCompare,
  Globe,
  Grid3X3,
  Hash,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Keyboard,
  LayoutPanelLeft,
  LayoutTemplate,
  Library,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Lock,
  Mail,
  Maximize,
  MessageSquarePlus,
  MessagesSquare,
  Minus,
  Palette,
  PanelLeft,
  PanelRight,
  PenLine,
  PenTool,
  Pencil,
  PencilRuler,
  Plus,
  Printer,
  Puzzle,
  Replace,
  ReplaceAll,
  Ruler,
  ScanText,
  Scissors,
  Search,
  Settings,
  Shapes,
  ShieldCheck,
  Sigma,
  Sparkles,
  SpellCheck2,
  Square,
  Stamp,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  TextCursorInput,
  Type,
  Underline,
  Wand2,
  WrapText,
  X,
  ZoomIn,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ed, getEditorOutline, insertField, insertListOfCaptions, insertPageNumberFooter, insertTable, insertTocAction, markIndexTerm, openFindBar, refreshLabels, syncRuntimeFromStore, tableAction, updateIndexBlock, updateTocAction } from '../lib/actions';
import { applyStyleById } from '../lib/actions';
import { selectedText } from '../lib/editorUtils';
import { FONT_FAMILIES, FONT_SIZES, MARGIN_PRESETS, PAPER_SIZES_MM } from '../lib/defaults';
import { DESIGN_PRESETS, applyDesignPreset } from '../lib/designPresets';
import { withExtension } from '../lib/fileService';
import { saveAsFile } from '../lib/fileActions';
import type { PageSizeName, RibbonTab, StyleDef } from '../types';
import { BigBtn, Btn, Col, ColorMenu, Group, Menu, MenuItem } from './ui';

const st = () => useAppStore.getState();
const openModal = (name: any, payload?: any) => st().openModal(name, payload ?? null);
function toast(kind: 'info' | 'success' | 'error' | 'warning', message: string) {
  st().pushToast(kind, message);
}
function afterDoc() {
  const editor = ed();
  if (!editor) return;
  st().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}
function applyBlock(attrs: Record<string, any>) {
  const editor = ed();
  if (!editor) return;
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  editor.chain().focus().updateAttributes(type, attrs).run();
  afterDoc();
}
function selectionMarks(editor: any): { type: string; attrs?: Record<string, any> }[] {
  try {
    const { from, to, empty, $from } = editor.state.selection;
    if (!empty && to > from) {
      return editor.state.doc.resolve(from + 1).marks().map((m: any) => ({ type: m.type.name, attrs: m.attrs }));
    }
    return $from.marks().map((m: any) => ({ type: m.type.name, attrs: m.attrs }));
  } catch {
    return [];
  }
}

/* ================================================================== */
/* HOME                                                                */
/* ================================================================== */

function changeCase(mode: 'upper' | 'lower' | 'title' | 'sentence') {
  const editor = ed();
  if (!editor) return;
  const { from, to, empty } = editor.state.selection;
  if (empty) {
    toast('info', 'Selecteer eerst tekst om de hoofdletters te wijzigen.');
    return;
  }
  const raw = editor.state.doc.textBetween(from, to, ' ');
  let out = raw;
  if (mode === 'upper') out = raw.toLocaleUpperCase('nl-NL');
  else if (mode === 'lower') out = raw.toLocaleLowerCase('nl-NL');
  else if (mode === 'title') out = raw.replace(/(^|\s|\p{P})([\p{L}])/gu, (_m, a, b) => a + b.toLocaleUpperCase('nl-NL'));
  else out = raw.toLocaleLowerCase('nl-NL').replace(/(^\s*[\p{L}]|[.!?]\s+[\p{L}])/gu, (m) => m.toLocaleUpperCase('nl-NL'));
  editor.chain().focus().insertContentAt({ from, to }, out).run();
  afterDoc();
}

function clearFormatting() {
  const editor = ed();
  if (!editor) return;
  editor
    .chain()
    .focus()
    .unsetAllMarks()
    .clearNodes()
    .setParagraph()
    .updateAttributes('paragraph', {
      wrdStyle: 'normal',
      textAlign: null,
      lineHeight: null,
      spaceBefore: null,
      spaceAfter: null,
      indent: null,
      firstLineIndent: null,
      shading: null,
      border: false,
      borderColor: null,
    })
    .run();
  st().setUI({ selectedStyleId: 'normal' });
  afterDoc();
}

async function copySelection(cut: boolean) {
  const editor = ed();
  if (!editor) return;
  const { from, to, empty } = editor.state.selection;
  if (empty) {
    toast('info', 'Selecteer eerst tekst.');
    return;
  }
  const text = editor.state.doc.textBetween(from, to, '\n');
  let html = '';
  try {
    const fragment = editor.state.doc.slice(from, to).content;
    const div = document.createElement('div');
    div.appendChild(DOMSerializer.fromSchema(editor.schema).serializeFragment(fragment));
    html = div.innerHTML;
  } catch {
    html = '';
  }
  let copied = false;
  try {
    const nav = navigator as any;
    if (nav.clipboard?.write && typeof ClipboardItem !== 'undefined' && html) {
      await nav.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      copied = true;
    } else if (nav.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }
  if (!copied) {
    try {
      if (typeof document.execCommand === 'function' && document.execCommand('copy')) copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) {
    toast('warning', 'Het klembord is niet beschikbaar in deze omgeving. Gebruik Ctrl+C of Ctrl+X.');
    return;
  }
  if (cut) {
    editor.chain().focus().deleteSelection().run();
    afterDoc();
    toast('success', 'Selectie geknipt.');
  } else {
    toast('success', 'Selectie gekopieerd.');
  }
}

async function pastePlain() {
  const editor = ed();
  if (!editor) return;
  try {
    const nav = navigator as any;
    if (!nav.clipboard?.readText) throw new Error('geen klembordtoegang');
    const text = await nav.clipboard.readText();
    if (!text) {
      toast('info', 'Het klembord bevat geen tekst.');
      return;
    }
    editor.chain().focus().insertContent(text).run();
    afterDoc();
    toast('success', 'Tekst zonder opmaak geplakt.');
  } catch {
    toast('warning', 'De browser geeft geen toestemming om het klembord te lezen. Gebruik Ctrl+Shift+V of plak met Ctrl+V.');
  }
}

async function pasteRich() {
  const editor = ed();
  if (!editor) return;
  try {
    const nav = navigator as any;
    if (nav.clipboard?.read) {
      const items = await nav.clipboard.read();
      for (const item of items) {
        if (item.types.includes('text/html')) {
          const blob = await item.getType('text/html');
          const html = await blob.text();
          const clean = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '');
          editor.chain().focus().insertContent(clean).run();
          afterDoc();
          toast('success', 'Geplakt met opmaak.');
          return;
        }
      }
    }
  } catch {
    /* fall through to plain text */
  }
  try {
    const text = await (navigator as any).clipboard?.readText?.();
    if (text) {
      editor.chain().focus().insertContent(text).run();
      afterDoc();
      toast('success', 'Geplakt.');
    } else {
      toast('info', 'Het klembord is leeg of niet toegankelijk. Gebruik Ctrl+V.');
    }
  } catch {
    toast('warning', 'De browser geeft geen toestemming om het klembord te lezen. Gebruik Ctrl+V om te plakken.');
  }
}

function formatPainterClick() {
  const editor = ed();
  if (!editor) return;
  const state = st();
  if (state.formatPainter?.active) {
    const fp = state.formatPainter;
    const chain = editor.chain().focus();
    fp.marks.forEach((m: any) => chain.setMark(m.type, m.attrs || {}));
    const type = editor.isActive('heading') ? 'heading' : 'paragraph';
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(fp.attrs || {})) if (v !== null && v !== undefined) clean[k] = v;
    chain.updateAttributes(type, clean).run();
    state.setUI({ formatPainter: null });
    afterDoc();
    toast('success', 'Opmaak toegepast op de selectie.');
    return;
  }
  const attrs = editor.isActive('heading') ? editor.getAttributes('heading') : editor.getAttributes('paragraph');
  state.setUI({
    formatPainter: {
      active: true,
      marks: selectionMarks(editor),
      attrs: {
        textAlign: attrs.textAlign ?? null,
        lineHeight: attrs.lineHeight ?? null,
        spaceBefore: attrs.spaceBefore ?? null,
        spaceAfter: attrs.spaceAfter ?? null,
        indent: attrs.indent ?? null,
        firstLineIndent: attrs.firstLineIndent ?? null,
        shading: attrs.shading ?? null,
        border: attrs.border ?? false,
        borderColor: attrs.borderColor ?? null,
      },
    },
  });
  toast('info', 'Opmaak gekopieerd. Selecteer nu de doeltekst en klik nogmaals op Opmaak kopiëren.');
}

function extendSelection() {
  const editor = ed();
  if (!editor) return;
  const { anchor, head } = editor.state.selection;
  const forward = head >= anchor;
  try {
    let pos = head;
    if (forward) {
      const limit = Math.min(editor.state.doc.content.size, head + 60);
      const after = editor.state.doc.textBetween(head, limit, ' ');
      const m = after.match(/^\S*\s*\S+/);
      pos = Math.min(limit, head + (m ? m[0].length : 8));
    } else {
      const start = Math.max(0, head - 60);
      const before = editor.state.doc.textBetween(start, head, ' ');
      const m = before.match(/\S+\s*\S*$/);
      pos = Math.max(start, head - (m ? m[0].length : 8));
    }
    if (pos === head) return;
    editor.chain().focus().setTextSelection({ from: forward ? anchor : pos, to: forward ? pos : anchor }).run();
    useAppStore.setState({ selectionText: selectedText(editor) });
  } catch {
    /* ignore */
  }
}

function HomeTab() {
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const styles = useAppStore((s) => s.styles);
  const selectedStyleId = useAppStore((s) => s.selectedStyleId);
  const formatPainter = useAppStore((s) => s.formatPainter);
  void docTick;
  void selectionText;
  const editor = ed();
  if (!editor) return <div className="ribbon-page" />;
  const style = styles.find((s) => s.id === selectedStyleId) || styles[0];
  const fontFamily = editor.getAttributes('textStyle').fontFamily || style?.fontFamily || 'Calibri';
  const fontSize = Number(editor.getAttributes('fontSize').size) || style?.fontSize || 11;
  const textColor = editor.getAttributes('textStyle').color || style?.color || '#1f2937';
  const highlight = editor.getAttributes('highlight').color || '#fde047';
  const blockAttrs = editor.isActive('heading') ? editor.getAttributes('heading') : editor.getAttributes('paragraph');
  const align = blockAttrs.textAlign || 'left';
  const lineHeight = Number(blockAttrs.lineHeight ?? 1.45);

  const nextSize = (dir: 1 | -1) => {
    const cur = Number(editor.getAttributes('fontSize').size) || 11;
    let target: number;
    if (dir > 0) target = FONT_SIZES.find((s) => s > cur + 0.01) ?? cur;
    else target = [...FONT_SIZES].reverse().find((s) => s < cur - 0.01) ?? cur;
    editor.chain().focus().setMark('fontSize', { size: target }).run();
    afterDoc();
  };

  return (
    <div className="ribbon-page">
      <Group label="Lettertype">
        <select
          className="rb-select font"
          value={FONT_FAMILIES.includes(fontFamily) ? fontFamily : '__custom'}
          aria-label="Lettertype"
          title="Lettertype"
          onChange={(e) => {
            editor.chain().focus().setFontFamily(e.target.value).run();
            afterDoc();
          }}
        >
          {!FONT_FAMILIES.includes(fontFamily) && <option value="__custom">{fontFamily}</option>}
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <select
          className="rb-select size"
          value={String(fontSize)}
          aria-label="Lettergrootte"
          title="Lettergrootte"
          onChange={(e) => {
            editor.chain().focus().setMark('fontSize', { size: Number(e.target.value) }).run();
            afterDoc();
          }}
        >
          {!FONT_SIZES.includes(fontSize) && <option value={fontSize}>{fontSize}</option>}
          {FONT_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <button type="button" className="rb" style={{ height: 26, padding: '0 4px' }} title="Groter lettertype" aria-label="Groter lettertype" onClick={() => nextSize(1)}>
            <Type size={15} />
            <Plus size={10} />
          </button>
          <button type="button" className="rb" style={{ height: 26, padding: '0 4px' }} title="Kleiner lettertype" aria-label="Kleiner lettertype" onClick={() => nextSize(-1)}>
            <Type size={15} />
            <Minus size={10} />
          </button>
        </div>
        <span className="rb-divider" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Btn icon={<Bold size={16} />} active={editor.isActive('bold')} title="Vet (Ctrl+B)" onClick={() => { editor.chain().focus().toggleBold().run(); afterDoc(); }} />
            <Btn icon={<Italic size={16} />} active={editor.isActive('italic')} title="Cursief (Ctrl+I)" onClick={() => { editor.chain().focus().toggleItalic().run(); afterDoc(); }} />
            <Btn icon={<Underline size={16} />} active={editor.isActive('underline')} title="Onderstrepen (Ctrl+U)" onClick={() => { editor.chain().focus().toggleUnderline().run(); afterDoc(); }} />
            <Btn icon={<Strikethrough size={16} />} active={editor.isActive('strike')} title="Doorhalen" onClick={() => { editor.chain().focus().toggleStrike().run(); afterDoc(); }} />
            <Btn icon={<Subscript size={15} />} active={editor.isActive('subscript')} title="Subscript" onClick={() => { editor.chain().focus().toggleSubscript().run(); afterDoc(); }} />
            <Btn icon={<Superscript size={15} />} active={editor.isActive('superscript')} title="Superscript" onClick={() => { editor.chain().focus().toggleSuperscript().run(); afterDoc(); }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ColorMenu title="Tekstkleur" icon={<Type size={15} />} value={textColor} onChange={(c) => { editor.chain().focus(); if (c) editor.chain().focus().setColor(c).run(); else editor.chain().focus().unsetColor().run(); afterDoc(); }} />
            <ColorMenu title="Markeringskleur" icon={<Highlighter size={15} />} value={highlight} allowNone noneLabel="Geen markering" onChange={(c) => { if (c) editor.chain().focus().toggleHighlight({ color: c }).run(); else editor.chain().focus().unsetHighlight().run(); afterDoc(); }} />
            <Menu
              buttonClass="rb rb-sm"
              title="Hoofdletters wijzigen"
              width={250}
              trigger={<span className="rb-icon"><Type size={15} /></span>}
            >
              {(close) => (
                <>
                  <div className="popover-heading">Hoofdletters wijzigen</div>
                  <MenuItem label={<span style={{ textTransform: 'uppercase' }}>HOOFDLETTERS</span>} onClick={() => { close(); changeCase('upper'); }} />
                  <MenuItem label={<span style={{ textTransform: 'lowercase' }}>kleine letters</span>} onClick={() => { close(); changeCase('lower'); }} />
                  <MenuItem label={<span style={{ textTransform: 'capitalize' }}>Elk Woord Met Hoofdletter</span>} onClick={() => { close(); changeCase('title'); }} />
                  <MenuItem label="Zin met hoofdletter" onClick={() => { close(); changeCase('sentence'); }} />
                </>
              )}
            </Menu>
            <Menu buttonClass="rb rb-sm" title="Teksteffecten" width={190} trigger={<span className="rb-icon"><Sparkles size={15} /></span>}>
              {(close) => (
                <>
                  <div className="popover-heading">Teksteffect</div>
                  <MenuItem label="Geen effect" onClick={() => { editor.chain().focus().unsetMark('textEffect').run(); afterDoc(); close(); }} />
                  <MenuItem label="Schaduw" onClick={() => { editor.chain().focus().setMark('textEffect', { effect: 'shadow' }).run(); afterDoc(); close(); }} />
                  <MenuItem label="Gloed" onClick={() => { editor.chain().focus().setMark('textEffect', { effect: 'glow' }).run(); afterDoc(); close(); }} />
                </>
              )}
            </Menu>
            <Btn icon={<Highlighter size={15} />} title="Tekst markeren (geel)" active={editor.isActive('highlight')} onClick={() => { editor.chain().focus().toggleHighlight({ color: '#fde047' }).run(); afterDoc(); }} />
            <Btn icon={<Eraser size={15} />} label="Opmaak wissen" title="Opmaak wissen" onClick={clearFormatting} />
          </div>
        </div>
      </Group>

      <Group label="Alinea">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Btn icon={<AlignLeft size={16} />} active={align === 'left'} title="Links uitlijnen" onClick={() => applyBlock({ textAlign: 'left' })} />
            <Btn icon={<AlignCenter size={16} />} active={align === 'center'} title="Centreren" onClick={() => applyBlock({ textAlign: 'center' })} />
            <Btn icon={<AlignRight size={16} />} active={align === 'right'} title="Rechts uitlijnen" onClick={() => applyBlock({ textAlign: 'right' })} />
            <Btn icon={<AlignJustify size={16} />} active={align === 'justify'} title="Uitvullen" onClick={() => applyBlock({ textAlign: 'justify' })} />
            <span className="rb-divider" style={{ margin: '2px 3px' }} />
            <Btn icon={<List size={16} />} active={editor.isActive('bulletList')} title="Opsommingstekens" onClick={() => { editor.chain().focus().toggleBulletList().run(); afterDoc(); }} />
            <Btn icon={<ListOrdered size={16} />} active={editor.isActive('orderedList')} title="Genummerde lijst" onClick={() => { editor.chain().focus().toggleOrderedList().run(); afterDoc(); }} />
            <Btn icon={<IndentDecrease size={16} />} title="Inspringing verkleinen" onClick={() => { editor.chain().focus().liftListItem('listItem').run(); afterDoc(); }} />
            <Btn icon={<IndentIncrease size={16} />} title="Inspringing vergroten (lijst)" onClick={() => { editor.chain().focus().sinkListItem('listItem').run(); afterDoc(); }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Menu buttonClass="rb rb-sm" title="Regelafstand" width={200} trigger={<><WrapText size={14} /><span>Regelafstand</span></>}>
              {(close) => (
                <>
                  <div className="popover-heading">Regelafstand</div>
                  {[1, 1.15, 1.45, 1.5, 2, 2.5].map((v) => (
                    <MenuItem key={v} label={`${String(v).replace('.', ',')} ×`} active={Math.abs(lineHeight - v) < 0.01} onClick={() => { applyBlock({ lineHeight: v }); close(); }} />
                  ))}
                </>
              )}
            </Menu>
            <Menu buttonClass="rb rb-sm" title="Alinea-afstand en inspringing" width={200} trigger={<><ArrowLeftToLine size={14} /><span>Alinea-afstand</span></>}>
              {(close) => (
                <>
                  <MenuItem icon={<ArrowLeftToLine size={14} />} label="Inspringing verkleinen (alinea)" onClick={() => { applyBlock({ indent: Math.max(0, (Number(blockAttrs.indent) || 0) - 24) }); close(); }} />
                  <MenuItem icon={<ArrowRightToLine size={14} />} label="Inspringing vergroten (alinea)" onClick={() => { applyBlock({ indent: (Number(blockAttrs.indent) || 0) + 24 }); close(); }} />
                  <div className="popover-sep" />
                  <MenuItem icon={<Settings size={14} />} label="Alinea-instellingen…" hint="openen" onClick={() => { close(); openModal('paragraph'); }} />
                </>
              )}
            </Menu>
            <Menu buttonClass="rb rb-sm" title="Randen en arcering" width={210} trigger={<><Frame size={14} /><span>Randen</span></>}>
              {(close) => (
                <>
                  <MenuItem icon={<Frame size={14} />} label="Alinearanden…" onClick={() => { close(); openModal('borderShading', { focus: 'border' }); }} />
                  <MenuItem icon={<Droplets size={14} />} label="Alinea-arcering…" onClick={() => { close(); openModal('borderShading', { focus: 'shading' }); }} />
                  <MenuItem icon={<X size={14} />} label="Randen en arcering wissen" onClick={() => { applyBlock({ border: false, shading: null, borderColor: null }); close(); }} />
                </>
              )}
            </Menu>
            <Btn icon={<Hash size={14} />} label="Tabs" title="Tabstops instellen" onClick={() => openModal('tabs')} />
          </div>
        </div>
      </Group>

      <Group label="Stijlen">
        <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateRows: 'repeat(3, 25px)', gap: 1, maxHeight: 78, overflowY: 'auto', overflowX: 'hidden', width: 236, paddingRight: 2 }}>
          {styles.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`style-btn${selectedStyleId === s.id ? ' is-active' : ''}`}
              style={{ minWidth: 0, width: 112, height: 24, fontSize: 11 }}
              title={`Stijl ${s.name} toepassen`}
              onClick={() => applyStyleById(s.id)}
            >
              <span style={{ fontFamily: s.fontFamily || 'Calibri', fontWeight: s.bold || s.kind === 'heading' ? 700 : 400, fontStyle: s.italic ? 'italic' : 'normal', color: s.color || 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: Math.min(13, Math.max(10.5, (s.fontSize || 11) * 0.82)) }}>{s.name}</span>
            </button>
          ))}
        </div>
        <Col>
          <Btn icon={<Pencil size={14} />} label="Stijl wijzigen" title="Geselecteerde stijl wijzigen" onClick={() => openModal('styleEditor', { styleId: selectedStyleId })} />
          <Btn icon={<Plus size={14} />} label="Nieuwe stijl" title="Eigen stijl maken" onClick={() => openModal('styleEditor', { styleId: null })} />
        </Col>
      </Group>

      <Group label="Klembord">
        <BigBtn icon={<ClipboardPaste size={22} />} label="Plakken" title="Plakken (Ctrl+V)" onClick={() => pasteRich()} />
        <Col>
          <Btn icon={<Scissors size={14} />} label="Knippen" title="Knippen (Ctrl+X)" onClick={() => copySelection(true)} />
          <Btn icon={<Copy size={14} />} label="Kopiëren" title="Kopiëren (Ctrl+C)" onClick={() => copySelection(false)} />
        </Col>
        <Col>
          <Btn icon={<ClipboardPaste size={14} />} label="Plakken zonder opmaak" title="Plakken zonder opmaak" onClick={() => pastePlain()} />
          <Btn icon={<PencilRuler size={14} />} label="Opmaak kopiëren" title="Opmaak kopiëren (kleurenroller)" active={!!formatPainter?.active} onClick={formatPainterClick} />
        </Col>
      </Group>

      <Group label="Bewerken">
        <Col>
          <Btn icon={<Search size={14} />} label="Zoeken" title="Zoeken (Ctrl+F)" onClick={() => openFindBar('find')} />
          <Btn icon={<Replace size={14} />} label="Vervangen" title="Vervangen (Ctrl+H)" onClick={() => openFindBar('replace')} />
        </Col>
        <Col>
          <Btn icon={<Square size={13} />} label="Alles selecteren" title="Alles selecteren (Ctrl+A)" onClick={() => { editor.chain().focus().selectAll().run(); useAppStore.setState({ selectionText: selectedText(editor) }); }} />
          <Btn icon={<ChevronRight size={14} />} label="Selectie uitbreiden" title="Selectie uitbreiden" onClick={extendSelection} />
        </Col>
        <Menu buttonClass="rb rb-sm" title="Meer bewerkingsopdrachten" width={210} trigger={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Wand2 size={14} /> Meer</span>}>
          {(close) => (
            <>
              <MenuItem icon={<Check size={14} />} label="Alles selecteren" hint="Ctrl+A" onClick={() => { editor.chain().focus().selectAll().run(); close(); }} />
              <MenuItem icon={<Pencil size={14} />} label="Opmaak wissen" onClick={() => { clearFormatting(); close(); }} />
            </>
          )}
        </Menu>
      </Group>
    </div>
  );
}

/* ================================================================== */
/* INSERT                                                              */
/* ================================================================== */

function setCellColor(color: string | null) {
  const editor = ed();
  if (!editor) return;
  if (!editor.isActive('table')) {
    toast('info', 'Plaats eerst de cursor in een tabelcel.');
    return;
  }
  const type = editor.isActive('tableHeader') ? 'tableHeader' : 'tableCell';
  editor.chain().focus().updateAttributes(type, { backgroundColor: color }).run();
  afterDoc();
}

function setCellBorderColor(color: string | null) {
  const editor = ed();
  if (!editor) return;
  if (!editor.isActive('table')) {
    toast('info', 'Plaats eerst de cursor in een tabelcel.');
    return;
  }
  const type = editor.isActive('tableHeader') ? 'tableHeader' : 'tableCell';
  editor.chain().focus().updateAttributes(type, color ? { borderColor: color, borderStyle: 'solid' } : { borderColor: null, borderStyle: null }).run();
  afterDoc();
}

function setTableAttr(attrs: Record<string, any>) {
  const editor = ed();
  if (!editor) return;
  if (!editor.isActive('table')) {
    toast('info', 'Plaats eerst de cursor in een tabel.');
    return;
  }
  editor.chain().focus().updateAttributes('table', attrs).run();
  afterDoc();
}

function insertTextBox() {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent({ type: 'textBox', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tekstvak — klik hier om te bewerken.' }] }] }).run();
  afterDoc();
  st().setUI({ rightTab: 'element', showRight: true });
  toast('success', 'Tekstvak ingevoegd.');
}

function insertMergeField(field: string) {
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent({ type: 'mergeField', attrs: { field } }).run();
  syncRuntimeFromStore();
  refreshLabels({ merge: true, fields: true, notes: true });
  afterDoc();
  toast('success', `Samenvoegveld «${field}» ingevoegd.`);
}

function insertDateText(kind: 'long' | 'short' | 'time' | 'full') {
  const d = new Date();
  let text = '';
  if (kind === 'long') text = d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  else if (kind === 'short') text = d.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' });
  else if (kind === 'time') text = d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  else text = `${d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })} om ${d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`;
  const editor = ed();
  if (!editor) return;
  editor.chain().focus().insertContent(text).run();
  afterDoc();
}

const MERGE_FIELDS = ['Naam', 'Bedrijf', 'Adres', 'Postcode', 'Plaats', 'Email', 'Aanhef'];

function InsertTab() {
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  void docTick;
  void selectionText;
  const editor = ed();
  const inTable = !!editor?.isActive('table');
  const isImage = !!editor?.isActive('image');
  const fields: { name: string; label: string }[] = [
    { name: 'pageNumber', label: 'Paginanummer' },
    { name: 'totalPages', label: 'Totaal aantal pagina’s' },
    { name: 'fileName', label: 'Bestandsnaam' },
    { name: 'title', label: 'Documenttitel' },
    { name: 'author', label: 'Auteur' },
    { name: 'date', label: 'Huidige datum' },
    { name: 'words', label: 'Aantal woorden' },
  ];
  const tableMenu = (label: string, children: (close: () => void) => ReactNode, icon: ReactNode, title: string, big = false) => (
    <Menu
      buttonClass={big ? 'rb rb-lg' : 'rb rb-sm'}
      title={title}
      width={216}
      trigger={
        big ? (
          <>
            <span className="rb-icon">{icon}</span>
            <span>{label}</span>
          </>
        ) : (
          <>
            <span className="rb-icon">{icon}</span>
            <span>{label}</span>
          </>
        )
      }
    >
      {children}
    </Menu>
  );

  return (
    <div className="ribbon-page">
      <Group label="Pagina's">
        <BigBtn icon={<LayoutTemplate size={22} />} label="Voorblad" title="Voorblad invoegen" onClick={() => openModal('cover')} />
        <Col>
          <Btn icon={<FileText size={14} />} label="Lege pagina" title="Lege pagina invoegen" onClick={() => import('../lib/actions').then((m) => m.insertEmptyPage())} />
          <Btn icon={<FileCheck2 size={14} />} label="Pagina-einde" title="Pagina-einde (Ctrl+Enter)" onClick={() => import('../lib/actions').then((m) => m.insertPageBreak('page'))} />
          <Btn icon={<Columns3 size={14} />} label="Sectie-einde" title="Sectie-einde invoegen" onClick={() => import('../lib/actions').then((m) => m.insertPageBreak('section'))} />
        </Col>
        <Col>
          <Btn icon={<PanelLeft size={14} />} label="Koptekst" title="Koptekst bewerken" onClick={() => openModal('headerFooter', { section: 'header', variant: 'default' })} />
          <Btn icon={<PanelRight size={14} />} label="Voettekst" title="Voettekst bewerken" onClick={() => openModal('headerFooter', { section: 'footer', variant: 'default' })} />
          <Menu buttonClass="rb rb-sm" title="Paginanummering" width={250} trigger={<><Hash size={14} /><span>Paginanummer</span></>}>
            {(close) => (
              <>
                <div className="popover-heading">Paginanummering</div>
                <MenuItem icon={<FileText size={14} />} label="Onder aan de pagina (gecentreerd)" onClick={() => { close(); insertPageNumberFooter(); }} />
                <MenuItem icon={<Settings size={14} />} label="Voettekst bewerken…" onClick={() => { close(); openModal('headerFooter', { section: 'footer', variant: 'default' }); }} />
                <div className="popover-sep" />
                <MenuItem icon={<Hash size={14} />} label="Paginanummer op cursor invoegen" onClick={() => { insertField('pageNumber'); close(); }} />
                <MenuItem icon={<Hash size={14} />} label="Totaal aantal pagina’s invoegen" onClick={() => { insertField('totalPages'); close(); }} />
              </>
            )}
          </Menu>
        </Col>
      </Group>

      <Group label="Tabellen">
        <BigBtn icon={<Table2 size={22} />} label="Tabel" title="Tabel invoegen" onClick={() => openModal('tableInsert')} />
        {tableMenu(
          'Rijen & kolommen',
          (close) => (
            <>
              <div className="popover-heading">Rijen</div>
              <MenuItem icon={<Plus size={14} />} label="Rij erboven invoegen" disabled={!inTable} onClick={() => { tableAction('addRowBefore'); close(); }} />
              <MenuItem icon={<Plus size={14} />} label="Rij eronder invoegen" disabled={!inTable} onClick={() => { tableAction('addRowAfter'); close(); }} />
              <MenuItem icon={<X size={14} />} label="Rij verwijderen" disabled={!inTable} onClick={() => { tableAction('deleteRow'); close(); }} />
              <div className="popover-heading">Kolommen</div>
              <MenuItem icon={<Plus size={14} />} label="Kolom links invoegen" disabled={!inTable} onClick={() => { tableAction('addColumnBefore'); close(); }} />
              <MenuItem icon={<Plus size={14} />} label="Kolom rechts invoegen" disabled={!inTable} onClick={() => { tableAction('addColumnAfter'); close(); }} />
              <MenuItem icon={<X size={14} />} label="Kolom verwijderen" disabled={!inTable} onClick={() => { tableAction('deleteColumn'); close(); }} />
              <div className="popover-heading">Cellen</div>
              <MenuItem icon={<Table2 size={14} />} label="Cellen samenvoegen" disabled={!inTable} onClick={() => { tableAction('mergeCells'); close(); }} />
              <MenuItem icon={<LayoutPanelLeft size={14} />} label="Cel splitsen" disabled={!inTable} onClick={() => { tableAction('splitCell'); close(); }} />
              <MenuItem icon={<Table2 size={14} />} label="Koprij in-/uitschakelen" disabled={!inTable} onClick={() => { tableAction('toggleHeaderRow'); close(); }} />
              <div className="popover-sep" />
              <MenuItem icon={<X size={14} />} label="Tabel verwijderen" disabled={!inTable} danger onClick={() => { tableAction('deleteTable'); close(); }} />
            </>
          ),
          <Table2 size={14} />,
          'Rijen en kolommen toevoegen of verwijderen',
        )}
        {tableMenu(
          'Tabelstijlen',
          (close) => (
            <>
              <div className="popover-heading">Tabelstijl</div>
              {[
                ['grid', 'Raster'],
                ['striped', 'Gestreept'],
                ['accent', 'Accentkop'],
                ['minimal', 'Minimalistisch'],
                ['plain', 'Geen randen'],
              ].map(([value, label]) => (
                <MenuItem key={value} label={label} disabled={!inTable} onClick={() => { setTableAttr({ tableStyle: value }); close(); }} />
              ))}
              <div className="popover-sep" />
              <MenuItem label="Breedte: 100%" disabled={!inTable} onClick={() => { setTableAttr({ tableWidth: '100%' }); close(); }} />
              <MenuItem label="Breedte: 75%" disabled={!inTable} onClick={() => { setTableAttr({ tableWidth: '75%' }); close(); }} />
              <MenuItem label="Breedte: 50%" disabled={!inTable} onClick={() => { setTableAttr({ tableWidth: '50%' }); close(); }} />
              <MenuItem label="Breedte: automatisch" disabled={!inTable} onClick={() => { setTableAttr({ tableWidth: 'auto' }); close(); }} />
              <div className="popover-sep" />
              <MenuItem label="Kolommen aan inhoud aanpassen" disabled={!inTable} onClick={() => { setTableAttr({ layoutMode: 'auto' }); close(); }} />
              <MenuItem label="Vaste kolombreedtes" disabled={!inTable} onClick={() => { setTableAttr({ layoutMode: 'fixed' }); close(); }} />
            </>
          ),
          <Palette size={14} />,
          'Tabelstijlen en -breedte',
        )}
        <Col>
          <ColorMenu title="Celachtergrond" icon={<Droplets size={15} />} value="#eef3fb" allowNone noneLabel="Geen vulling" onChange={(c) => setCellColor(c)} />
          <ColorMenu title="Celranden" icon={<Frame size={15} />} value="#b8c2d3" allowNone noneLabel="Standaard rand" onChange={(c) => setCellBorderColor(c)} />
        </Col>
        <Col>
          <Btn icon={<LayoutPanelLeft size={14} />} label="Cellen samenvoegen" title="Cellen samenvoegen" onClick={() => tableAction('mergeCells')} />
          <Btn icon={<Columns3 size={14} />} label="Cel splitsen" title="Cel splitsen" onClick={() => tableAction('splitCell')} />
        </Col>
        <Btn icon={<Settings size={14} />} label="Tabeleigenschappen" title="Tabeleigenschappen in zijbalk" onClick={() => { st().setUI({ rightTab: 'element', showRight: true }); if (!inTable) toast('info', 'Plaats de cursor in een tabel om de tabeleigenschappen te zien.'); }} />
      </Group>

      <Group label="Afbeeldingen">
        <BigBtn
          icon={<ImagePlus size={22} />}
          label="Afbeelding"
          title="Afbeelding vanaf apparaat invoegen"
          onClick={() => import('../lib/actions').then((m) => m.insertImageFromDevice())}
        />
        <BigBtn
          icon={<Settings size={22} />}
          label="Eigenschappen"
          title="Afbeeldingseigenschappen (schalen, bijsnijden, terugloop)"
          onClick={() => {
            st().setUI({ rightTab: 'element', showRight: true });
            if (!isImage) toast('info', 'Selecteer een afbeelding in het document om de eigenschappen te bewerken.');
          }}
        />
        <div style={{ maxWidth: 150 }}>
          <div className="hint" style={{ lineHeight: 1.45, paddingTop: 4 }}>
            Sleep afbeeldingen ook rechtstreeks in het document of plak ze uit het klembord.
          </div>
        </div>
      </Group>

      <Group label="Illustraties">
        <BigBtn icon={<Shapes size={22} />} label="Vormen" title="Vorm invoegen" onClick={() => openModal('graphic', { kind: 'shape' })} />
        <BigBtn icon={<ChartColumn size={22} />} label="Grafiek" title="Grafiek invoegen" onClick={() => openModal('graphic', { kind: 'chart' })} />
        <BigBtn icon={<TextCursorInput size={22} />} label="Tekstvak" title="Tekstvak invoegen" onClick={insertTextBox} />
        <BigBtn icon={<Puzzle size={22} />} label="Pictogram" title="Pictogram invoegen" onClick={() => openModal('symbols', { tab: 'icons' })} />
        <BigBtn icon={<FileSignature size={22} />} label="Handtekening" title="Handtekeningveld invoegen" onClick={() => openModal('graphic', { kind: 'signature' })} />
      </Group>

      <Group label="Koppelingen">
        <BigBtn icon={<Link2 size={22} />} label="Hyperlink" title="Hyperlink invoegen (Ctrl+K)" onClick={() => openModal('hyperlink')} />
        <BigBtn icon={<Sigma size={22} />} label="Vergelijking" title="Wiskundige vergelijking" onClick={() => openModal('equation')} />
        <BigBtn icon={<Type size={22} />} label="Symbool" title="Symbool invoegen" onClick={() => openModal('symbols')} />
        <BigBtn icon={<CalendarClock size={22} />} label="Datum en tijd" title="Datum en tijd invoegen" onClick={() => insertDateText('long')} />
        <Menu buttonClass="rb rb-lg" title="Datum en tijd" width={240} trigger={<><span className="rb-icon"><CalendarClock size={22} /></span><span>Meer datumnotaties</span></>}>
          {(close) => (
            <>
              <div className="popover-heading">Datum en tijd invoegen</div>
              <MenuItem label="Datum voluit" onClick={() => { insertDateText('long'); close(); }} />
              <MenuItem label="Datum kort (dd-mm-jjjj)" onClick={() => { insertDateText('short'); close(); }} />
              <MenuItem label="Tijd (uu:mm)" onClick={() => { insertDateText('time'); close(); }} />
              <MenuItem label="Datum en tijd" onClick={() => { insertDateText('full'); close(); }} />
            </>
          )}
        </Menu>
      </Group>

      <Group label="Velden">
        <Menu
          buttonClass="rb rb-lg"
          title="Documentvelden"
          width={240}
          trigger={
            <>
              <span className="rb-icon"><Hash size={22} /></span>
              <span>Velden</span>
            </>
          }
        >
          {(close) => (
            <>
              <div className="popover-heading">Automatisch bijwerkende velden</div>
              {fields.map((f) => (
                <MenuItem key={f.name} icon={<Hash size={14} />} label={f.label} onClick={() => { insertField(f.name); close(); }} />
              ))}
            </>
          )}
        </Menu>
        <Col>
          <Btn icon={<Hash size={14} />} label="Paginanummer" title="Paginanummerveld invoegen" onClick={() => insertField('pageNumber')} />
          <Btn icon={<FileText size={14} />} label="Bestandsnaam" title="Bestandsnaamveld invoegen" onClick={() => insertField('fileName')} />
        </Col>
      </Group>
    </div>
  );
}

/* ================================================================== */
/* LAYOUT                                                              */
/* ================================================================== */

function fitZoom() {
  const s = st();
  if (s.viewMode === 'web' || s.viewMode === 'draft') {
    useAppStore.setState({ zoomTouched: false });
    s.setZoom(100, false);
    return;
  }
  const pane = document.querySelector<HTMLElement>('.canvas-pane, .mobile-canvas');
  const { width } = { width: s.pageSettings.size === 'Custom' ? Math.round((s.pageSettings.customWidth * 96) / 25.4) : Math.round(((PAPER_SIZES_MM[s.pageSettings.size] || PAPER_SIZES_MM.A4).width * 96) / 25.4) };
  const pw = s.pageSettings.orientation === 'landscape' && s.pageSettings.size !== 'Custom' ? Math.round(((PAPER_SIZES_MM[s.pageSettings.size] || PAPER_SIZES_MM.A4).height * 96) / 25.4) : width;
  const avail = (pane?.clientWidth || 900) - 86;
  const fit = Math.max(40, Math.min(100, Math.floor((avail / pw) * 100)));
  useAppStore.setState({ zoomTouched: false });
  s.setZoom(fit, false);
}

function LayoutTab() {
  const pageSettings = useAppStore((s) => s.pageSettings);
  const selectionText = useAppStore((s) => s.selectionText);
  const docTick = useAppStore((s) => s.doc);
  void selectionText;
  void docTick;
  const update = (patch: Partial<typeof pageSettings>) => st().updatePackage({ pageSettings: patch as any });
  const setPaper = (size: PageSizeName) => {
    if (size === 'Custom') {
      update({ size: 'Custom' });
      openModal('pageSetup');
    } else update({ size });
  };
  const setMargins = (key: string) => {
    if (key === 'custom') {
      openModal('pageSetup', { focus: 'margins' });
      return;
    }
    update({ margins: { ...MARGIN_PRESETS[key] } });
  };
  return (
    <div className="ribbon-page">
      <Group label="Pagina-instellingen">
        <Menu
          buttonClass="rb rb-lg"
          title="Papierformaat"
          width={230}
          trigger={
            <>
              <span className="rb-icon"><FileText size={22} /></span>
              <span>Formaat</span>
            </>
          }
        >
          {(close) => (
            <>
              <div className="popover-heading">Papierformaat</div>
              {(['A4', 'A3', 'A5', 'Letter', 'Legal'] as PageSizeName[]).map((s) => (
                <MenuItem key={s} label={`${s} (${PAPER_SIZES_MM[s].width} × ${PAPER_SIZES_MM[s].height} mm)`} active={pageSettings.size === s} onClick={() => { setPaper(s); close(); }} />
              ))}
              <div className="popover-sep" />
              <MenuItem label="Aangepast papierformaat…" active={pageSettings.size === 'Custom'} onClick={() => { close(); setPaper('Custom'); }} />
            </>
          )}
        </Menu>
        <Menu
          buttonClass="rb rb-lg"
          title="Marges"
          width={220}
          trigger={
            <>
              <span className="rb-icon"><Frame size={22} /></span>
              <span>Marges</span>
            </>
          }
        >
          {(close) => (
            <>
              <div className="popover-heading">Marges</div>
              {[
                ['normal', 'Normaal (2,54 cm)'],
                ['narrow', 'Smal (1,27 cm)'],
                ['moderate', 'Gemiddeld (1,9 / 2,54 cm)'],
                ['wide', 'Breed (5,08 cm links/rechts)'],
              ].map(([key, label]) => (
                <MenuItem key={key} label={label} onClick={() => { setMargins(key); close(); }} />
              ))}
              <div className="popover-sep" />
              <MenuItem label="Aangepaste marges…" onClick={() => { close(); setMargins('custom'); }} />
            </>
          )}
        </Menu>
        <Col>
          <div style={{ display: 'flex', gap: 2 }}>
            <Btn icon={<FileText size={14} />} label="Staand" active={pageSettings.orientation === 'portrait'} title="Staande oriëntatie" onClick={() => update({ orientation: 'portrait' })} />
            <Btn icon={<LayoutPanelLeft size={14} />} label="Liggend" active={pageSettings.orientation === 'landscape'} title="Liggende oriëntatie" onClick={() => update({ orientation: 'landscape' })} />
          </div>
          <div style={{ display: 'flex', gap: 2 }}>
            <Btn icon={<Columns3 size={14} />} label="Kolommen" title="Kolommen instellen" onClick={() => openModal('columns')} />
            <Btn icon={<Settings size={14} />} label="Secties" title="Sectie-einde invoegen" onClick={() => import('../lib/actions').then((m) => m.insertPageBreak('section'))} />
          </div>
        </Col>
        <Btn icon={<Ruler size={14} />} label="Overige instellingen" title="Alle pagina-instellingen openen" onClick={() => openModal('pageSetup')} />
      </Group>

      <Group label="Pagina-achtergrond">
        <BigBtn icon={<Stamp size={22} />} label="Watermerk" title="Watermerk instellen" onClick={() => openModal('watermark')} />
        <Col>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <ColorMenu title="Pagina-achtergrondkleur" icon={<Palette size={15} />} value={pageSettings.pageBackground} onChange={(c) => { update({ pageBackground: c || '#ffffff' }); const edt = ed(); if (edt) edt.commands.focus(); }} />
            <span style={{ fontSize: 11.5 }}>Pagina-achtergrond</span>
          </div>
          <Btn icon={<Frame size={14} />} label="Paginaranden" title="Paginarand instellen" onClick={() => openModal('pageBorder')} />
        </Col>
        <Col>
          <Btn icon={<Hash size={14} />} label="Regelnummers" title="Regelnummering aan/uit" active={pageSettings.lineNumbers} onClick={() => update({ lineNumbers: !pageSettings.lineNumbers })} />
          <Menu buttonClass="rb rb-sm" title="Verticale uitlijning" width={190} trigger={<><AlignCenter size={14} /><span>Verticaal: {pageSettings.verticalAlign === 'top' ? 'boven' : pageSettings.verticalAlign === 'center' ? 'midden' : 'onder'}</span></>}>
            {(close) => (
              <>
                <div className="popover-heading">Verticale uitlijning</div>
                <MenuItem label="Boven" active={pageSettings.verticalAlign === 'top'} onClick={() => { update({ verticalAlign: 'top' }); close(); }} />
                <MenuItem label="Midden" active={pageSettings.verticalAlign === 'center'} onClick={() => { update({ verticalAlign: 'center' }); close(); }} />
                <MenuItem label="Onder" active={pageSettings.verticalAlign === 'bottom'} onClick={() => { update({ verticalAlign: 'bottom' }); close(); }} />
              </>
            )}
          </Menu>
        </Col>
      </Group>

      <Group label="Alinea">
        <Col>
          <Btn icon={<IndentIncrease size={14} />} label="Inspringing vergroten" title="Inspringing vergroten" onClick={() => { const editor = ed(); const cur = editor?.isActive('heading') ? editor.getAttributes('heading') : editor?.getAttributes('paragraph'); applyBlock({ indent: (Number(cur?.indent) || 0) + 24 }); }} />
          <Btn icon={<IndentDecrease size={14} />} label="Inspringing verkleinen" title="Inspringing verkleinen" onClick={() => { const editor = ed(); const cur = editor?.isActive('heading') ? editor.getAttributes('heading') : editor?.getAttributes('paragraph'); applyBlock({ indent: Math.max(0, (Number(cur?.indent) || 0) - 24) }); }} />
        </Col>
        <Col>
          <Btn icon={<AlignJustify size={14} />} label="Alinea-afstand…" title="Alinea-afstand en inspringing" onClick={() => openModal('paragraph')} />
          <Btn icon={<WrapText size={14} />} label="Regelafstand: 1,5" title="Regelafstand 1,5 toepassen" onClick={() => applyBlock({ lineHeight: 1.5 })} />
        </Col>
        <Col>
          <Btn icon={<Columns3 size={14} />} label="Sectie-einde" title="Sectie-einde invoegen" onClick={() => import('../lib/actions').then((m) => m.insertPageBreak('section'))} />
          <Btn icon={<FileText size={14} />} label="Pagina-einde" title="Pagina-einde invoegen" onClick={() => import('../lib/actions').then((m) => m.insertPageBreak('page'))} />
        </Col>
      </Group>
    </div>
  );
}

/* ================================================================== */
/* REFERENCES                                                          */
/* ================================================================== */

function ReferencesTab() {
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const citationStyle = useAppStore((s) => s.settings.citationStyle || 'apa');
  const notes = useAppStore((s) => s.notes);
  void docTick;
  void selectionText;
  return (
    <div className="ribbon-page">
      <Group label="Inhoudsopgave">
        <BigBtn icon={<ListTree size={22} />} label="Inhoudsopgave" title="Automatische inhoudsopgave invoegen" onClick={() => insertTocAction()} />
        <Col>
          <Btn icon={<Plus size={14} />} label="Inhoudsopgave invoegen" title="Automatische inhoudsopgave invoegen" onClick={() => insertTocAction()} />
          <Btn icon={<Check size={14} />} label="Bijwerken" title="Inhoudsopgave bijwerken" onClick={() => updateTocAction(false)} />
        </Col>
      </Group>

      <Group label="Voetnoten">
        <BigBtn icon={<FileText size={22} />} label="Voetnoot" title="Voetnoot invoegen" onClick={() => openModal('note', { type: 'footnote' })} />
        <BigBtn icon={<FileText size={22} />} label="Eindnoot" title="Eindnoot invoegen" onClick={() => openModal('note', { type: 'endnote' })} />
        <Menu buttonClass="rb rb-sm" title="Bestaande noten" width={260} trigger={<><List size={14} /><span>Noten ({notes.length})</span></>}>
          {(close) =>
            notes.length === 0 ? (
              <div style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text-muted)' }}>Nog geen voet- of eindnoten.</div>
            ) : (
              <>
                <div className="popover-heading">Noten bewerken</div>
                {notes.map((n) => (
                  <MenuItem
                    key={n.id}
                    label={`${n.type === 'footnote' ? 'Voetnoot' : 'Eindnoot'}: ${n.text.length > 34 ? `${n.text.slice(0, 34)}…` : n.text}`}
                    onClick={() => {
                      close();
                      openModal('note', { type: n.type, noteId: n.id });
                    }}
                  />
                ))}
              </>
            )
          }
        </Menu>
      </Group>

      <Group label="Bronvermelding">
        <BigBtn icon={<Library size={22} />} label="Bronnen beheren" title="Bronnen beheren" onClick={() => openModal('sourceManager')} />
        <Col>
          <Btn icon={<BookOpen size={14} />} label="Citaat invoegen" title="Citaat invoegen" onClick={() => openModal('citation')} />
          <Btn icon={<Library size={14} />} label="Bibliografie" title="Bibliografie invoegen" onClick={() => openModal('bibliography')} />
        </Col>
        <Menu buttonClass="rb rb-sm" title="Citatiestijl" width={230} trigger={<><BookOpen size={14} /><span>Stijl: {citationStyle.toUpperCase()}</span></>}>
          {(close) => (
            <>
              <div className="popover-heading">Citatiestijl</div>
              {[
                ['apa', 'APA (auteur, jaar)'],
                ['mla', 'MLA (auteur)'],
                ['chicago', 'Chicago (auteur, jaar)'],
                ['ieee', 'IEEE (genummerd)'],
              ].map(([value, label]) => (
                <MenuItem key={value} label={label} active={citationStyle === value} onClick={() => { st().updatePackage({ settings: { ...st().settings, citationStyle: value as any } }); toast('success', `Citatiestijl ingesteld op ${value.toUpperCase()}. Nieuwe citaten en bibliografieën gebruiken deze stijl.`); close(); }} />
              ))}
            </>
          )}
        </Menu>
      </Group>

      <Group label="Bijschriften">
        <BigBtn icon={<Type size={22} />} label="Bijschrift" title="Bijschrift invoegen" onClick={() => openModal('caption')} />
        <Col>
          <Btn icon={<Eye size={14} />} label="Afbeeldingslijst" title="Lijst van afbeeldingen invoegen" onClick={() => insertListOfCaptions('figures')} />
          <Btn icon={<Table2 size={14} />} label="Tabellenlijst" title="Lijst van tabellen invoegen" onClick={() => insertListOfCaptions('tables')} />
        </Col>
        <BigBtn icon={<Link2 size={22} />} label="Kruisverwijzing" title="Kruisverwijzing invoegen" onClick={() => openModal('crossRef')} />
      </Group>

      <Group label="Index">
        <BigBtn icon={<Hash size={22} />} label="Indexitem markeren" title="Trefwoord markeren voor de index" onClick={() => openModal('index', { mode: 'mark' })} />
        <Col>
          <Btn icon={<Plus size={14} />} label="Index invoegen / bijwerken" title="Indexblok invoegen of bijwerken" onClick={() => updateIndexBlock(true)} />
          <Btn icon={<Check size={14} />} label="Index bijwerken" title="Bestaande index bijwerken" onClick={() => updateIndexBlock(false)} />
        </Col>
      </Group>
    </div>
  );
}

/* ================================================================== */
/* MAILINGS                                                            */
/* ================================================================== */

function MailingsTab() {
  const recipients = useAppStore((s) => s.recipients);
  const mergePreview = useAppStore((s) => s.mergePreview);
  const mergeIndex = useAppStore((s) => s.mergeIndex);
  const docTick = useAppStore((s) => s.doc);
  void docTick;
  const recipient = recipients[mergeIndex] || recipients[0];
  const setIndex = (i: number) => {
    if (!recipients.length) return;
    const next = Math.max(0, Math.min(recipients.length - 1, i));
    st().setMergePreview(true, next);
  };
  const fields = MERGE_FIELDS.filter((f) => !recipient || Object.keys(recipient).some((k) => k.toLowerCase() === f.toLowerCase()));
  return (
    <div className="ribbon-page">
      <Group label="Samenvoegen">
        <BigBtn icon={<Mail size={22} />} label="Adressen beheren" title="Ontvangers en adressen beheren" onClick={() => openModal('recipients')} />
        <BigBtn icon={<Database size={22} />} label="Gegevensbron" title="Gegevensbron importeren (CSV of Excel)" onClick={() => openModal('dataImport')} />
        <Menu buttonClass="rb rb-lg" title="Samenvoegveld invoegen" width={230} trigger={<><span className="rb-icon"><Plus size={22} /></span><span>Samenvoegveld</span></>}>
          {(close) => (
            <>
              <div className="popover-heading">Samenvoegveld invoegen</div>
              {(fields.length ? fields : MERGE_FIELDS).map((f) => (
                <MenuItem key={f} label={`«${f}»`} onClick={() => { insertMergeField(f); close(); }} />
              ))}
              <div className="popover-sep" />
              <MenuItem icon={<Mail size={14} />} label="Samenvoegwizard openen…" onClick={() => { close(); openModal('mailMerge'); }} />
            </>
          )}
        </Menu>
      </Group>

      <Group label="Voorbeeldresultaten">
        <BigBtn icon={mergePreview ? <EyeOff size={22} /> : <Eye size={22} />} label={mergePreview ? 'Voorbeeld uit' : 'Voorbeeld'} title="Voorbeeldresultaten aan/uit" active={mergePreview} onClick={() => { if (!recipients.length) { toast('info', 'Voeg eerst ontvangers toe via Adressen beheren of importeer een gegevensbron.'); openModal('recipients'); return; } st().setMergePreview(!mergePreview, mergeIndex); }} />
        <Col>
          <div style={{ display: 'flex', gap: 2 }}>
            <Btn icon={<ChevronLeft size={14} />} title="Vorige ontvanger" disabled={!recipients.length || mergeIndex <= 0} onClick={() => setIndex(mergeIndex - 1)} />
            <Btn icon={<ChevronRight size={14} />} title="Volgende ontvanger" disabled={!recipients.length || mergeIndex >= recipients.length - 1} onClick={() => setIndex(mergeIndex + 1)} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', padding: '0 4px' }}>{recipients.length ? `${Math.min(recipients.length, mergeIndex + 1)} / ${recipients.length}` : 'Geen ontvangers'}</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '3px 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 190 }} title={recipient?.naam}>
            {recipient ? `${recipient.naam || '—'}${recipient.plaats ? ` · ${recipient.plaats}` : ''}` : 'Importeer een CSV- of Excel-bestand.'}
          </div>
        </Col>
      </Group>

      <Group label="Voltooien">
        <BigBtn icon={<FileDown size={22} />} label="Documenten genereren" title="Gepersonaliseerde documenten genereren" onClick={() => openModal('mailMerge', { tab: 'generate' })} />
        <BigBtn icon={<FileCheck2 size={22} />} label="Exporteren" title="Samenvoegdocumenten exporteren (DOCX of PDF in ZIP)" onClick={() => openModal('mailMerge', { tab: 'generate' })} />
        <BigBtn icon={<FileX2 size={22} />} label="Samenvoeging wissen" title="Alle ontvangers en voorbeeldmodus wissen" onClick={() => { if (!recipients.length) { toast('info', 'Er zijn geen ontvangers om te wissen.'); return; } st().setRecipients([]); st().setMergePreview(false, 0); toast('info', 'Ontvangers gewist. Velden «…» blijven zichtbaar als samenvoegvelden.'); }} />
      </Group>
    </div>
  );
}

/* ================================================================== */
/* REVIEW                                                              */
/* ================================================================== */

function ReviewTab() {
  const docTick = useAppStore((s) => s.doc);
  const selectionText = useAppStore((s) => s.selectionText);
  const trackChanges = useAppStore((s) => s.settings.trackChanges);
  const comments = useAppStore((s) => s.comments);
  const protection = useAppStore((s) => s.protection);
  void docTick;
  void selectionText;
  const editor = ed();
  const changesCount = editor ? (() => { let n = 0; editor.state.doc.descendants((node) => { if (node.isText && node.marks.some((m) => m.type.name === 'insertion' || m.type.name === 'deletion')) n += 1; }); return n; })() : 0;
  return (
    <div className="ribbon-page">
      <Group label="Controle">
        <BigBtn icon={<SpellCheck2 size={22} />} label="Spelling" title="Spelling controleren" onClick={() => openModal('spell')} />
        <BigBtn icon={<ScanText size={22} />} label="Grammatica" title="Grammaticacontrole" onClick={() => openModal('grammar')} />
        <BigBtn icon={<Hash size={22} />} label="Woordentelling" title="Woordentelling" onClick={() => openModal('wordCount')} />
        <Col>
          <Btn icon={<Globe size={14} />} label="Taal" title="Taalinstellingen" onClick={() => openModal('language')} />
          <Btn icon={<BookOpen size={14} />} label="Synoniemen" title="Synoniemen (thesaurus)" onClick={() => { if (!selectionText.trim()) toast('info', 'Selecteer eerst een woord in de tekst.'); openModal('thesaurus'); }} />
        </Col>
        <BigBtn icon={<Sparkles size={22} />} label="AI-assistent" title="Optionele AI-assistent" onClick={() => openModal('ai')} />
      </Group>

      <Group label="Commentaar">
        <BigBtn icon={<MessageSquarePlus size={22} />} label="Nieuw commentaar" title="Commentaar toevoegen aan selectie" onClick={() => { if (selectionText.trim()) openModal('comment'); else { toast('info', 'Selecteer eerst tekst waarop je commentaar wilt plaatsen.'); openModal('comment'); } }} />
        <BigBtn icon={<MessagesSquare size={22} />} label="Alle commentaar" title="Alle commentaar bekijken" onClick={() => openModal('comments')} />
        <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: '0 4px' }}>{comments.length} opmerking{comments.length === 1 ? '' : 'en'}</div>
      </Group>

      <Group label="Bijhouden">
        <BigBtn icon={<Pencil size={22} />} label={trackChanges ? 'Bijhouden aan' : 'Bijhouden'} title="Wijzigingen bijhouden aan/uit" active={trackChanges} onClick={() => import('../lib/actions').then((m) => m.setTrackChanges(!trackChanges))} />
        <Col>
          <Btn icon={<Check size={14} />} label="Accepteren" title="Alle wijzigingen accepteren" onClick={() => import('../lib/actions').then((m) => m.acceptOrRejectChanges('accept'))} />
          <Btn icon={<X size={14} />} label="Weigeren" title="Alle wijzigingen weigeren" onClick={() => import('../lib/actions').then((m) => m.acceptOrRejectChanges('reject'))} />
        </Col>
        <Col>
          <Btn icon={<List size={14} />} label={`Wijzigingen (${changesCount})`} title="Gemarkeerde wijzigingen bekijken" onClick={() => st().setUI({ rightTab: 'review', showRight: true })} />
          <Btn icon={<MessagesSquare size={14} />} label="Opmerkingen" title="Opmerkingen in zijbalk" onClick={() => st().setUI({ rightTab: 'review', showRight: true })} />
        </Col>
      </Group>

      <Group label="Vergelijken en beveiligen">
        <BigBtn icon={<GitCompare size={22} />} label="Vergelijken" title="Document vergelijken met een bestand" onClick={() => openModal('compare')} />
        <BigBtn icon={<ShieldCheck size={22} />} label={protection.enabled ? 'Beveiliging' : 'Beveiligen'} title="Document beveiligen" active={protection.enabled} onClick={() => openModal('protect')} />
        <BigBtn icon={<Accessibility size={22} />} label="Toegankelijkheid" title="Toegankelijkheidscontrole" onClick={() => openModal('accessibility')} />
        <BigBtn icon={<Lock size={22} />} label="Ontgrendelen" title="Beveiligd document ontgrendelen" onClick={() => { if (!protection.enabled || !protection.readOnly) { toast('info', 'Dit document is niet vergrendeld voor bewerken.'); return; } openModal('unlock'); }} />
      </Group>
    </div>
  );
}

/* ================================================================== */
/* VIEW                                                                */
/* ================================================================== */

async function toggleFullscreenAction() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('info', 'Volledig scherm wordt niet ondersteund in deze omgeving.');
  }
}

function ViewTab() {
  const viewMode = useAppStore((s) => s.viewMode);
  const viewLayout = useAppStore((s) => s.viewLayout);
  const zoom = useAppStore((s) => s.zoom);
  const showRuler = useAppStore((s) => s.showRuler);
  const showGrid = useAppStore((s) => s.showGrid);
  const showLeft = useAppStore((s) => s.showLeft);
  const showRight = useAppStore((s) => s.showRight);
  const setUI = useAppStore((s) => s.setUI);
  const setZoom = useAppStore((s) => s.setZoom);
  const setViewMode = useAppStore((s) => s.setViewMode);
  return (
    <div className="ribbon-page">
      <Group label="Weergaven">
        <BigBtn icon={<Printer size={22} />} label="Afdrukweergave" title="Afdrukweergave" active={viewMode === 'print'} onClick={() => setViewMode('print')} />
        <BigBtn icon={<Globe size={22} />} label="Webweergave" title="Webweergave" active={viewMode === 'web'} onClick={() => setViewMode('web')} />
        <BigBtn icon={<PenLine size={22} />} label="Conceptweergave" title="Conceptweergave" active={viewMode === 'draft'} onClick={() => setViewMode('draft')} />
        <BigBtn icon={<BookOpen size={22} />} label="Leesmodus" title="Leesmodus" active={viewMode === 'read'} onClick={() => setViewMode('read')} />
        <BigBtn icon={<ZoomIn size={22} />} label="Focusmodus" title="Focusmodus" active={viewMode === 'focus'} onClick={() => setViewMode('focus')} />
      </Group>

      <Group label="Pagina's">
        <BigBtn icon={<Square size={22} />} label="Eén pagina" title="Eén pagina weergeven" active={viewLayout === 'single'} onClick={() => setUI({ viewLayout: 'single' })} />
        <BigBtn icon={<LayoutPanelLeft size={22} />} label="Meerdere pagina's" title="Meerdere pagina's (doorlopend onder elkaar)" active={viewLayout === 'multi'} onClick={() => setUI({ viewLayout: 'multi' })} />
        <BigBtn icon={<ZoomIn size={22} />} label="Passend maken" title="Passend maken aan vensterbreedte" onClick={fitZoom} />
      </Group>

      <Group label="Zoom">
        <Col>
          <div style={{ display: 'flex', gap: 2 }}>
            <Btn icon={<Minus size={14} />} label="Uitzoomen" title="Uitzoomen" onClick={() => setZoom(zoom - 10)} />
            <span style={{ fontSize: 11.5, fontWeight: 650, display: 'inline-flex', alignItems: 'center', minWidth: 40, justifyContent: 'center' }}>{zoom}%</span>
            <Btn icon={<Plus size={14} />} label="Inzoomen" title="Inzoomen" onClick={() => setZoom(zoom + 10)} />
          </div>
          <div style={{ display: 'flex', gap: 2 }}>
            <Btn label="100%" title="Zoom 100%" onClick={() => setZoom(100)} />
            <Btn label="75%" title="Zoom 75%" onClick={() => setZoom(75)} />
          </div>
        </Col>
        <Menu buttonClass="rb rb-sm" title="Zoomniveau kiezen" width={170} trigger={<><Search size={14} /><span>Zoomniveau</span></>}>
          {(close) => (
            <>
              <div className="popover-heading">Zoom</div>
              {[50, 75, 100, 125, 150, 175, 200].map((z) => (
                <MenuItem key={z} label={`${z}%`} active={zoom === z} onClick={() => { setZoom(z); close(); }} />
              ))}
              <div className="popover-sep" />
              <MenuItem label="Passend maken" onClick={() => { fitZoom(); close(); }} />
            </>
          )}
        </Menu>
      </Group>

      <Group label="Weergeven">
        <Col>
          <Btn icon={<Ruler size={14} />} label="Liniaal" active={showRuler} title="Linialen aan/uit" onClick={() => setUI({ showRuler: !showRuler })} />
          <Btn icon={<Grid3X3 size={14} />} label="Rasterlijnen" active={showGrid} title="Rasterlijnen aan/uit" onClick={() => setUI({ showGrid: !showGrid })} />
        </Col>
        <Col>
          <Btn icon={<ListTree size={14} />} label="Navigatievenster" active={showLeft} title="Navigatievenster aan/uit" onClick={() => setUI({ showLeft: !showLeft, leftTab: 'nav' })} />
          <Btn icon={<Settings size={14} />} label="Opmaakvenster" active={showRight} title="Opmaakvenster aan/uit" onClick={() => setUI({ showRight: !showRight })} />
        </Col>
        <BigBtn icon={<Maximize size={22} />} label="Volledig scherm" title="Volledig scherm" onClick={toggleFullscreenAction} />
      </Group>
    </div>
  );
}

/* ================================================================== */
/* DESIGN                                                              */
/* ================================================================== */

function DesignTab() {
  const pageSettings = useAppStore((s) => s.pageSettings);
  const update = (patch: Partial<typeof pageSettings>) => st().updatePackage({ pageSettings: patch as any });
  const openStyle = (styleId: string | null) => openModal('styleEditor', { styleId });
  return (
    <div className="ribbon-page">
      <Group label="Documentopmaak">
        {DESIGN_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="rb"
            style={{ flexDirection: 'column', height: 64, width: 82, padding: '5px 4px', gap: 3, fontSize: 10.5, textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.15 }}
            title={preset.description}
            onClick={() => applyDesignPreset(preset)}
          >
            <span style={{ display: 'flex', gap: 2 }}>
              {preset.swatches.map((c) => (
                <span key={c} style={{ width: 13, height: 20, borderRadius: 3, background: c, border: '1px solid rgba(15,23,42,.12)' }} />
              ))}
            </span>
            <span>{preset.name}</span>
          </button>
        ))}
      </Group>

      <Group label="Pagina-achtergrond">
        <BigBtn icon={<Stamp size={22} />} label="Watermerk" title="Watermerk instellen" onClick={() => openModal('watermark')} />
        <Col>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <ColorMenu title="Pagina-achtergrondkleur" icon={<Palette size={15} />} value={pageSettings.pageBackground} allowNone noneLabel="Wit" onChange={(c) => update({ pageBackground: c || '#ffffff' })} />
            <span style={{ fontSize: 11.5 }}>Pagina-achtergrond</span>
          </div>
          <Btn icon={<Frame size={14} />} label="Paginaranden" title="Paginarand instellen" onClick={() => openModal('pageBorder')} />
        </Col>
      </Group>

      <Group label="Stijlen">
        <BigBtn icon={<Pencil size={22} />} label="Stijl wijzigen" title="Geselecteerde stijl wijzigen" onClick={() => openStyle(useAppStore.getState().selectedStyleId)} />
        <BigBtn icon={<Plus size={22} />} label="Nieuwe stijl" title="Eigen stijl maken" onClick={() => openStyle(null)} />
        <div style={{ maxWidth: 190, fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45, padding: '4px 6px' }}>
          Een ontwerpthema past de kleuren en lettertypen van alle koppen, de titel, het citaat en de lopende tekst aan.
        </div>
      </Group>
    </div>
  );
}

/* ================================================================== */
/* DRAW                                                                */
/* ================================================================== */

function DrawTab() {
  return (
    <div className="ribbon-page">
      <Group label="Tekenen">
        <BigBtn icon={<Pencil size={22} />} label="Tekenen" title="Vrij tekenen met pen en markeerstift" onClick={() => openModal('draw')} />
        <BigBtn icon={<BrushIcon />} label="Inkt invoegen" title="Open het tekenvenster en voeg de tekening in" onClick={() => openModal('draw')} />
      </Group>
      <Group label="Vormen en grafieken">
        <BigBtn icon={<Shapes size={22} />} label="Vormen" title="Vorm invoegen" onClick={() => openModal('graphic', { kind: 'shape' })} />
        <BigBtn icon={<ChartColumn size={22} />} label="Grafiek" title="Grafiek invoegen" onClick={() => openModal('graphic', { kind: 'chart' })} />
        <BigBtn icon={<Puzzle size={22} />} label="Pictogram" title="Pictogram invoegen" onClick={() => openModal('symbols', { tab: 'icons' })} />
      </Group>
      <Group label="Handtekening">
        <BigBtn icon={<FileSignature size={22} />} label="Handtekening" title="Handtekeningveld invoegen" onClick={() => openModal('graphic', { kind: 'signature' })} />
        <BigBtn icon={<Type size={22} />} label="Tekstvak" title="Tekstvak invoegen" onClick={insertTextBox} />
      </Group>
    </div>
  );
}

function BrushIcon() {
  return <PenTool size={22} />;
}

/* ================================================================== */
/* HELP                                                                */
/* ================================================================== */

function HelpTab() {
  return (
    <div className="ribbon-page">
      <Group label="Help">
        <BigBtn icon={<CircleHelp size={22} />} label="Sneltoetsen" title="Overzicht van sneltoetsen" onClick={() => openModal('shortcuts')} />
        <BigBtn icon={<Info size={22} />} label="Over OpenWrite" title="Over deze applicatie" onClick={() => openModal('about')} />
        <BigBtn icon={<BadgeCheck size={22} />} label="Toegankelijkheid" title="Toegankelijkheidscontrole" onClick={() => openModal('accessibility')} />
        <BigBtn icon={<Keyboard size={22} />} label="Functieoverzicht" title="Overzicht van functies en beperkingen" onClick={() => openModal('about', { tab: 'features' })} />
      </Group>
      <Group label="Document">
        <BigBtn icon={<Code2 size={22} />} label="Compatibiliteitsrapport" title="DOCX-compatibiliteitsrapport bekijken" onClick={() => openModal('compat')} />
        <BigBtn icon={<FileText size={22} />} label="Afdrukvoorbeeld" title="Afdrukvoorbeeld" onClick={() => openModal('printPreview')} />
        <BigBtn icon={<FileCheck2 size={22} />} label="Versies" title="Documentversies en geschiedenis" onClick={() => openModal('versions')} />
        <BigBtn icon={<FileX2 size={22} />} label="Herstelbeheer" title="Herstelpunten bekijken" onClick={() => { openModal('recovery'); import('../lib/fileActions').then((m) => m.checkForRecoveryNow()); }} />
      </Group>
      <Group label="Instellingen">
        <BigBtn icon={<Settings size={22} />} label="Instellingen" title="Applicatie-instellingen" onClick={() => openModal('settings')} />
        <BigBtn icon={<Briefcase size={22} />} label="Sjablonen" title="Sjablonenbibliotheek" onClick={() => openModal('templates')} />
        <BigBtn icon={<Bot size={22} />} label="AI-assistent" title="Optionele AI-assistent" onClick={() => openModal('ai')} />
        <BigBtn icon={<ShieldCheck size={22} />} label="Document beveiligen" title="Document beveiligen" onClick={() => openModal('protect')} />
      </Group>
    </div>
  );
}

/* ================================================================== */
/* Wrapper                                                             */
/* ================================================================== */

export function RibbonTabContent({ tab, mobile = false }: { tab: RibbonTab; mobile?: boolean }) {
  let content: ReactNode = null;
  switch (tab) {
    case 'home':
      content = <HomeTab />;
      break;
    case 'insert':
      content = <InsertTab />;
      break;
    case 'layout':
      content = <LayoutTab />;
      break;
    case 'references':
      content = <ReferencesTab />;
      break;
    case 'mailings':
      content = <MailingsTab />;
      break;
    case 'review':
      content = <ReviewTab />;
      break;
    case 'view':
      content = <ViewTab />;
      break;
    case 'design':
      content = <DesignTab />;
      break;
    case 'draw':
      content = <DrawTab />;
      break;
    case 'help':
      content = <HelpTab />;
      break;
    default:
      content = <HomeTab />;
  }
  return <div className={mobile ? 'ribbon-page mobile-ribbon-page' : 'ribbon-page'}>{content}</div>;
}

void withExtension;
void saveAsFile;
void markIndexTerm;
void insertTable;
void PdfBytesUnused;
function PdfBytesUnused() {
  return null;
}
