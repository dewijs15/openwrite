import { useMemo, useState } from 'react';
import { BookOpen, Check, Library, ListTree, Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Modal, Field, EmptyState } from '../ui';
import { addNote, deleteNote, ed, getEditorOutline, markIndexTerm, refreshLabels, syncRuntimeFromStore, updateIndexBlock, updateNoteText } from '../../lib/actions';
import { uniqId } from '../../lib/editorUtils';
import { formatBibliography, formatCitation } from '../../lib/runtime';
import type { DocNode, SourceItem } from '../../types';

const close = () => useAppStore.getState().closeModal();
const toast = (kind: any, message: string) => useAppStore.getState().pushToast(kind, message);
function afterDoc() {
  const editor = ed();
  if (!editor) return;
  useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
}

/* ------------------------------------------------------------------ */
/* Footnote / endnote                                                  */
/* ------------------------------------------------------------------ */

export function NoteDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const notes = useAppStore((s) => s.notes);
  const existing = payload?.noteId ? notes.find((n) => n.id === payload.noteId) : undefined;
  const type: 'footnote' | 'endnote' = existing?.type || payload?.type || 'footnote';
  const [text, setText] = useState(existing?.text || '');
  const save = () => {
    if (!text.trim()) { toast('warning', 'Vul eerst de tekst van de noot in.'); return; }
    if (existing) {
      updateNoteText(existing.id, text.trim());
      refreshLabels({ notes: true });
      const e = ed();
      if (e) useAppStore.getState().updateFromEditor(e.getJSON() as any, { outline: getEditorOutline(e) });
      toast('success', 'Noot bijgewerkt.');
      close();
    } else {
      addNote(type, text);
      close();
    }
  };
  return (
    <Modal
      title={existing ? (type === 'footnote' ? 'Voetnoot bewerken' : 'Eindnoot bewerken') : type === 'footnote' ? 'Voetnoot invoegen' : 'Eindnoot invoegen'}
      subtitle={type === 'footnote' ? 'De noot verschijnt onderaan de pagina waar de verwijzing staat.' : 'De eindnoot wordt achteraan het document bij de eindnoten geplaatst.'}
      icon={<BookOpen size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          {existing && <button type="button" className="btn btn-danger left" onClick={() => { deleteNote(existing.id); toast('info', 'Noot verwijderd.'); close(); }}><Trash2 size={14} /> Verwijderen</button>}
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={save}><Check size={15} /> {existing ? 'Opslaan' : 'Invoegen'}</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Tekst van de noot">
          <textarea className="textarea" data-autofocus rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Typ hier de inhoud van de voet- of eindnoot…" />
        </Field>
        {!existing && <div className="notice"><span>De verwijzing wordt als superscriptnummer op de cursorpositie ingevoegd. {type === 'footnote' ? 'Voetnoten worden per pagina genummerd in volgorde van voorkomen.' : 'Eindnoten krijgen een eigen nummering en staan op de laatste pagina.'}</span></div>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Sources                                                             */
/* ------------------------------------------------------------------ */

const EMPTY_SOURCE: Omit<SourceItem, 'id'> = { type: 'book', author: '', title: '', year: '', publisher: '', city: '', url: '', accessed: '' };
const TYPE_LABEL: Record<SourceItem['type'], string> = { book: 'Boek', article: 'Artikel', website: 'Website', report: 'Rapport' };

export function SourceManagerDialog() {
  const sources = useAppStore((s) => s.sources);
  const citationStyle = useAppStore((s) => s.settings.citationStyle || 'apa');
  const [form, setForm] = useState<Omit<SourceItem, 'id'>>(EMPTY_SOURCE);
  const [editId, setEditId] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY_SOURCE, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const reset = () => { setForm(EMPTY_SOURCE); setEditId(null); };
  const edit = (s: SourceItem) => { const { id, ...rest } = s; setForm(rest); setEditId(id); };
  const save = () => {
    if (!form.title.trim() && !form.author.trim()) { toast('warning', 'Vul minstens een auteur of titel in.'); return; }
    const st = useAppStore.getState();
    const item: SourceItem = { ...form, id: editId || uniqId('src'), author: form.author.trim(), title: form.title.trim() || 'Zonder titel' };
    const next = editId ? sources.map((s) => (s.id === editId ? item : s)) : [...sources, item];
    st.updatePackage({ sources: next });
    syncRuntimeFromStore();
    refreshLabels({});
    const e = ed();
    if (e) afterDoc();
    toast('success', editId ? 'Bron bijgewerkt.' : 'Bron toegevoegd.');
    reset();
  };
  const remove = (id: string) => {
    if (typeof window !== 'undefined' && !window.confirm('Deze bron verwijderen? Bestaande citaten naar deze bron tonen daarna “(bron)”.')) return;
    const st = useAppStore.getState();
    st.updatePackage({ sources: sources.filter((s) => s.id !== id) });
    syncRuntimeFromStore();
    refreshLabels({});
    const e = ed();
    if (e) afterDoc();
    if (editId === id) reset();
  };
  return (
    <Modal
      title="Bronnen beheren"
      subtitle="Beheer bronnen voor citaten en de bibliografie. Bronnen worden lokaal in het document bewaard."
      icon={<Library size={17} />}
      size="xl"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={reset}>Nieuwe bron</button>
          <button type="button" className="btn" onClick={close}>Sluiten</button>
          <button type="button" className="btn btn-primary" onClick={save}><Check size={15} /> {editId ? 'Bron bijwerken' : 'Bron toevoegen'}</button>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 18 }}>
        <div>
          <div className="section-title" style={{ marginBottom: 8 }}>Bronnen ({sources.length})</div>
          {sources.length === 0 ? (
            <EmptyState icon={<Library size={20} />} title="Nog geen bronnen" text="Vul rechts een bron in en klik op Bron toevoegen." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 360, overflowY: 'auto' }}>
              {sources.map((s) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, border: `1px solid ${editId === s.id ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 10, padding: '8px 10px', background: editId === s.id ? 'var(--accent-soft)' : 'var(--surface-2)' }}>
                  <button type="button" onClick={() => edit(s)} style={{ flex: 1, textAlign: 'left', background: 'transparent', border: 'none', padding: 0, color: 'inherit' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 650 }}>{s.author || 'Anoniem'} ({s.year || 'z.d.'})</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.4 }}>{s.title}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-faint)', marginTop: 2 }}>{TYPE_LABEL[s.type]} · {s.publisher || 'geen uitgever'}</div>
                  </button>
                  <button type="button" className="icon-btn" style={{ width: 25, height: 25, color: 'var(--danger)' }} title="Bron verwijderen" aria-label={`${s.title} verwijderen`} onClick={() => remove(s.id)}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          )}
          {sources.length > 0 && (
            <div style={{ marginTop: 12, padding: '9px 11px', borderRadius: 9, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div className="label" style={{ marginBottom: 3 }}>Voorbeeld citaat ({citationStyle.toUpperCase()})</div>
              <div style={{ fontSize: 12.5 }}>{formatCitation([editId || sources[0].id], citationStyle)}</div>
            </div>
          )}
        </div>
        <div>
          <div className="section-title" style={{ marginBottom: 8 }}>{editId ? 'Bron bewerken' : 'Nieuwe bron'}</div>
          <div className="form-grid" style={{ gap: 10 }}>
            <Field label="Type bron">
              <select className="select" value={form.type} onChange={(e) => set('type', e.target.value)}>
                {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Jaar"><input className="input" value={form.year} onChange={(e) => set('year', e.target.value)} placeholder="2025" /></Field>
            <Field label="Auteur(s)" className="span-2" hint="Bijvoorbeeld: Jansen, Jan of Jan Jansen"><input className="input" data-autofocus value={form.author} onChange={(e) => set('author', e.target.value)} /></Field>
            <Field label="Titel" className="span-2"><input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} /></Field>
            <Field label="Uitgever"><input className="input" value={form.publisher} onChange={(e) => set('publisher', e.target.value)} /></Field>
            <Field label="Plaats"><input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="URL" className="span-2"><input className="input" value={form.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" spellCheck={false} /></Field>
            <Field label="Geraadpleegd op" className="span-2"><input className="input" value={form.accessed} onChange={(e) => set('accessed', e.target.value)} placeholder="Bijv. 23 december 2026" /></Field>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Citation                                                            */
/* ------------------------------------------------------------------ */

export function CitationDialog() {
  const sources = useAppStore((s) => s.sources);
  const defaultStyle = useAppStore((s) => s.settings.citationStyle || 'apa');
  const [style, setStyle] = useState(defaultStyle);
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const insert = () => {
    if (!selected.length) { toast('warning', 'Selecteer minstens één bron.'); return; }
    const e = ed();
    if (!e) return;
    e.chain().focus().insertContent({ type: 'citation', attrs: { ids: selected, style } }).run();
    syncRuntimeFromStore();
    refreshLabels({});
    afterDoc();
    toast('success', 'Citaat ingevoegd.');
    close();
  };
  return (
    <Modal
      title="Citaat invoegen"
      subtitle="Kies een of meer bronnen en een citatiestijl"
      icon={<BookOpen size={17} />}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { close(); useAppStore.getState().openModal('sourceManager'); }}><Plus size={14} /> Bron toevoegen</button>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={insert} disabled={!sources.length}><Check size={15} /> Citaat invoegen</button>
        </>
      }
    >
      {sources.length === 0 ? (
        <EmptyState icon={<Library size={22} />} title="Nog geen bronnen" text="Voeg eerst een bron toe via Bronnen beheren. Daarna kun je hier citaten invoegen." />
      ) : (
        <div className="form-stack">
          <Field label="Citatiestijl">
            <select className="select" value={style} onChange={(e) => setStyle(e.target.value as any)}>
              <option value="apa">APA (auteur, jaar)</option>
              <option value="mla">MLA (auteur)</option>
              <option value="chicago">Chicago (auteur, jaar)</option>
              <option value="ieee">IEEE (genummerd)</option>
            </select>
          </Field>
          <div>
            <div className="label">Bronnen</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 260, overflowY: 'auto' }}>
              {sources.map((s) => (
                <label key={s.id} className="check-row" style={{ padding: '8px 10px', border: `1px solid ${selected.includes(s.id) ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 9, background: selected.includes(s.id) ? 'var(--accent-soft)' : 'var(--surface)', alignItems: 'center' }}>
                  <input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} style={{ marginTop: 0 }} />
                  <span style={{ flex: 1 }}>
                    <span style={{ fontWeight: 600 }}>{s.author || 'Anoniem'} ({s.year || 'z.d.'})</span> — {s.title}
                  </span>
                </label>
              ))}
            </div>
          </div>
          {selected.length > 0 && (
            <div className="notice"><BookOpen size={15} /><span>Voorbeeld: <strong>{formatCitation(selected, style)}</strong> — kleur en stijl van het citaat worden bij DOCX- en PDF-export meegenomen.</span></div>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Bibliography                                                        */
/* ------------------------------------------------------------------ */

export function BibliographyDialog() {
  const sources = useAppStore((s) => s.sources);
  const defaultStyle = useAppStore((s) => s.settings.citationStyle || 'apa');
  const [style, setStyle] = useState(defaultStyle);
  const sorted = useMemo(() => [...sources].sort((a, b) => (a.author || 'zzz').localeCompare(b.author || 'zzz', 'nl')), [sources]);
  const insert = () => {
    if (!sources.length) { toast('warning', 'Voeg eerst bronnen toe.'); return; }
    const e = ed();
    if (!e) return;
    const nodes: DocNode[] = [
      { type: 'heading', attrs: { level: 2, wrdStyle: 'heading2', spaceBefore: 16, spaceAfter: 8 }, content: [{ type: 'text', text: sorted.length === 1 ? 'Bibliografie' : 'Bibliografie', marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#1f3f99' } }, { type: 'fontSize', attrs: { size: 15.5 } }] }] },
      ...sorted.map((s, i) => ({
        type: 'paragraph',
        attrs: { indent: 24, firstLineIndent: -24, spaceAfter: 7, lineHeight: 1.35 },
        content: [{ type: 'text', text: formatBibliography(s, i, style as any) }],
      })),
      { type: 'paragraph' },
    ];
    e.chain().focus().insertContent(nodes).run();
    afterDoc();
    toast('success', `Bibliografie met ${sorted.length} bron${sorted.length === 1 ? '' : 'nen'} ingevoegd.`);
    close();
  };
  return (
    <Modal
      title="Bibliografie invoegen"
      subtitle="Genereert een gesorteerde bronnenlijst op de cursorpositie"
      icon={<Library size={17} />}
      size="lg"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { close(); useAppStore.getState().openModal('sourceManager'); }}><Plus size={14} /> Bronnen beheren</button>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={insert} disabled={!sources.length}><Check size={15} /> Bibliografie invoegen</button>
        </>
      }
    >
      {sources.length === 0 ? (
        <EmptyState icon={<Library size={22} />} title="Nog geen bronnen" text="Voeg eerst bronnen toe via Bronnen beheren." />
      ) : (
        <div className="form-stack">
          <Field label="Citatiestijl">
            <select className="select" value={style} onChange={(e) => setStyle(e.target.value as any)}>
              <option value="apa">APA</option>
              <option value="mla">MLA</option>
              <option value="chicago">Chicago</option>
              <option value="ieee">IEEE</option>
            </select>
          </Field>
          <div>
            <div className="label">Voorbeeld ({sorted.length} bronnen)</div>
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface-2)', padding: '13px 16px', maxHeight: 260, overflowY: 'auto' }}>
              <div style={{ fontWeight: 700, color: '#1f3f99', marginBottom: 8, fontSize: 13.5 }}>Bibliografie</div>
              {sorted.map((s, i) => (
                <div key={s.id} style={{ fontSize: 12.5, lineHeight: 1.5, paddingLeft: 20, textIndent: -20, marginBottom: 6 }}>{formatBibliography(s, i, style as any)}</div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Caption                                                             */
/* ------------------------------------------------------------------ */

export function CaptionDialog() {
  const doc = useAppStore((s) => s.doc);
  const [label, setLabel] = useState('Afbeelding');
  const [text, setText] = useState('');
  const nextNumber = useMemo(() => {
    let count = 0;
    const walk = (nodes: DocNode[] | undefined) => {
      for (const n of nodes || []) {
        if (n.type === 'paragraph') {
          const t = (n.content || []).map((c) => (c.type === 'text' ? c.text || '' : '')).join('').trim();
          if (t.toLowerCase().startsWith(`${label.toLowerCase()} `)) count += 1;
        }
        if (n.content) walk(n.content);
      }
    };
    walk(doc.content);
    return count + 1;
  }, [doc, label]);
  const full = `${label} ${nextNumber}${text.trim() ? ` — ${text.trim()}` : ''}`;
  const insert = () => {
    const e = ed();
    if (!e) return;
    const content: any[] = [{ type: 'text', text: label + ' ' + nextNumber, marks: [{ type: 'bold' }] }];
    if (text.trim()) content.push({ type: 'text', text: ' — ' + text.trim(), marks: [{ type: 'italic' }] });
    e.chain().focus().insertContent({ type: 'paragraph', attrs: { wrdStyle: 'caption', textAlign: 'center', spaceBefore: 2, spaceAfter: 10 }, content }).run();
    afterDoc();
    toast('success', 'Bijschrift ingevoegd.');
    close();
  };
  return (
    <Modal
      title="Bijschrift invoegen"
      subtitle="Automatisch genummerd bijschrift voor een afbeelding, tabel of ander object"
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
        <div className="form-grid">
          <Field label="Label">
            <select className="select" value={label} onChange={(e) => setLabel(e.target.value)}>
              <option value="Afbeelding">Afbeelding</option>
              <option value="Figuur">Figuur</option>
              <option value="Tabel">Tabel</option>
              <option value="Formule">Formule</option>
              <option value="Listing">Listing</option>
            </select>
          </Field>
          <Field label="Volgnummer"><input className="input" value={`${label} ${nextNumber}`} readOnly /></Field>
        </div>
        <Field label="Bijschrifttekst"><input className="input" data-autofocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Korte omschrijving van het object" /></Field>
        <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', textAlign: 'center', fontStyle: 'italic', fontSize: 12.5, color: 'var(--text-muted)' }}>
          <strong style={{ fontStyle: 'normal', color: 'var(--text)' }}>{label} {nextNumber}</strong>{text.trim() ? ` — ${text.trim()}` : ''}
        </div>
        <p className="hint">Het nummer wordt automatisch bepaald op basis van bestaande bijschriften met hetzelfde label. Bijschriften met ‘Afbeelding’ of ‘Figuur’ verschijnen in de lijst van afbeeldingen; ‘Tabel’ in de lijst van tabellen.</p>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Cross reference                                                     */
/* ------------------------------------------------------------------ */

export function CrossRefDialog() {
  const outline = useAppStore((s) => s.outline);
  const docTick = useAppStore((s) => s.doc);
  const [kind, setKind] = useState<'heading' | 'caption'>('heading');
  const [chosen, setChosen] = useState<string>('');
  void docTick;
  const captions = useMemo(() => {
    const e = ed();
    const out: { text: string; pos: number; page?: number }[] = [];
    if (!e) return out;
    e.state.doc.forEach((node, offset) => {
      if (node.type.name === 'paragraph') {
        const t = node.textContent.trim();
        if (/^(afbeelding|figuur|tabel|formule|listing)\s+\d+/i.test(t)) out.push({ text: t, pos: offset });
      }
    });
    return out;
  }, [docTick]);
  const options = kind === 'heading' ? outline.map((o) => ({ key: `h-${o.pos}`, label: `${'  '.repeat(Math.max(0, (o.level || 1) - 1))}${o.text}`, page: o.page, text: o.text })) : captions.map((c) => ({ key: `c-${c.pos}`, label: c.text, page: c.page, text: c.text }));
  const current = options.find((o) => o.key === chosen) || options[0];
  const insert = () => {
    if (!current) { toast('warning', 'Er zijn geen koppen of bijschriften gevonden om naar te verwijzen.'); return; }
    const e = ed();
    if (!e) return;
    const label = current.text.length > 70 ? `${current.text.slice(0, 70)}…` : current.text;
    e.chain().focus().insertContent({ type: 'crossRef', attrs: { label, page: current.page ? String(current.page) : '' } }).run();
    afterDoc();
    toast('success', 'Kruisverwijzing ingevoegd.');
    close();
  };
  return (
    <Modal
      title="Kruisverwijzing invoegen"
      subtitle="Verwijs naar een kop of bijschrift in het document"
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close}>Annuleren</button>
          <button type="button" className="btn btn-primary" onClick={insert} disabled={!options.length}><Check size={15} /> Invoegen</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Verwijzen naar">
          <select className="select" value={kind} onChange={(e) => { setKind(e.target.value as any); setChosen(''); }}>
            <option value="heading">Kop</option>
            <option value="caption">Bijschrift</option>
          </select>
        </Field>
        <Field label={kind === 'heading' ? 'Kies een kop' : 'Kies een bijschrift'} hint={options.length ? 'De verwijzing neemt de tekst en het paginanummer over.' : kind === 'heading' ? 'Voeg eerst koppen toe met een Kop-stijl.' : 'Voeg eerst een bijschrift toe via Verwijzingen → Bijschrift.'}>
          <select className="select" value={chosen || options[0]?.key || ''} onChange={(e) => setChosen(e.target.value)} disabled={!options.length}>
            {options.length === 0 && <option value="">— geen items —</option>}
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}{o.page ? ` (pagina ${o.page})` : ''}</option>)}
          </select>
        </Field>
        {current && (
          <div className="notice">
            <ListTree size={15} />
            <span>Wordt: <strong>{current.text}{current.page ? ` (pagina ${current.page})` : ''}</strong>. De verwijzing is een echt kruisverwijzingsveld en wordt bij DOCX-export als verwijzingstekst opgenomen.</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Index                                                               */
/* ------------------------------------------------------------------ */

export function IndexDialog() {
  const payload = useAppStore((s) => s.modalPayload);
  const selectionText = useAppStore((s) => s.selectionText);
  const [term, setTerm] = useState(selectionText.trim().replace(/\s+/g, ' ').slice(0, 60));
  return (
    <Modal
      title="Index"
      subtitle="Markeer trefwoorden en voeg een automatisch bij te werken index toe"
      icon={<ListTree size={17} />}
      size="md"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-ghost left" onClick={() => { updateIndexBlock(false); close(); }}>Index bijwerken</button>
          <button type="button" className="btn" onClick={close}>Sluiten</button>
          <button type="button" className="btn btn-primary" onClick={() => { markIndexTerm(term); if (selectionText.trim()) close(); }}><Check size={15} /> Trefwoord markeren</button>
        </>
      }
    >
      <div className="form-stack">
        <Field label="Trefwoord" hint={selectionText.trim() ? 'Voorgevuld met de geselecteerde tekst. Je mag het trefwoord aanpassen.' : 'Selecteer eerst een woord in de tekst en open dit venster opnieuw, of typ het trefwoord en selecteer het daarna.'}>
          <input className="input" data-autofocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Bijvoorbeeld: duurzaamheid" />
        </Field>
        <div className="notice">
          <span><strong>Zo werkt de index:</strong> selecteer in de tekst een woord of begrip, markeer het als indexitem en voeg daarna een indexblok in via ‘Index invoegen / bijwerken’. De index verzamelt alle gemarkeerde trefwoorden en hun paginanummers. Gebruik ‘Index bijwerken’ nadat je tekst hebt verplaatst of inhoud hebt toegevoegd.</span>
        </div>
        {payload?.mode === 'mark' && !selectionText.trim() && (
          <div className="notice notice-warning"><span>Er is nog geen tekst geselecteerd. Sluit dit venster, selecteer het trefwoord in het document en open Verwijzingen → Indexitem markeren opnieuw. Je kunt het indexblok wel alvast invoegen.</span></div>
        )}
        <button type="button" className="btn" onClick={() => { updateIndexBlock(true); close(); }}>Indexblok invoegen / bijwerken</button>
      </div>
    </Modal>
  );
}
