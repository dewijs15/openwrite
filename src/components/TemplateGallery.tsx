import { useMemo, useState } from 'react';
import { FilePlus2, Plus, Search, Trash2 } from 'lucide-react';
import { TEMPLATES, buildTemplate } from '../lib/templates';
import { useAppStore } from '../store/useAppStore';
import { applyTemplateAction, removeCustomTemplateAction } from '../lib/fileActions';
import { normalizePackage } from '../store/useAppStore';
import { EmptyState } from './ui';

export function TemplateGallery({ onSaveCurrent }: { onSaveCurrent?: () => void }) {
  const customTemplates = useAppStore((s) => s.customTemplates);
  const openModal = useAppStore((s) => s.openModal);
  const [category, setCategory] = useState('Alle');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const base = Array.from(new Set(TEMPLATES.map((t) => t.category)));
    return ['Alle', ...base, 'Eigen sjablonen'];
  }, []);

  const q = query.trim().toLowerCase();
  const builtin = TEMPLATES.filter((t) => (category === 'Alle' || t.category === category) && (!q || `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(q)));
  const custom = (category === 'Alle' || category === 'Eigen sjablonen') && (!q || customTemplates.some((t) => `${t.name} ${t.description}`.toLowerCase().includes(q))) ? customTemplates.filter((t) => !q || `${t.name} ${t.description}`.toLowerCase().includes(q)) : [];

  const useTemplate = (id: string) => {
    const pkg = buildTemplate(id);
    const def = TEMPLATES.find((t) => t.id === id);
    if (pkg && def) applyTemplateAction(pkg, def.name);
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <input className="input" style={{ paddingLeft: 30 }} placeholder="Sjabloon zoeken…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Sjabloon zoeken" />
        </div>
        {onSaveCurrent && (
          <button type="button" className="btn btn-sm" onClick={onSaveCurrent}>
            <Plus size={14} /> Huidig document als sjabloon opslaan
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
        {categories.map((c) => (
          <button key={c} type="button" className={`btn btn-sm${category === c ? ' btn-primary' : ''}`} onClick={() => setCategory(c)}>
            {c}
            {c === 'Eigen sjablonen' && customTemplates.length > 0 ? ` (${customTemplates.length})` : ''}
          </button>
        ))}
      </div>

      {builtin.length === 0 && custom.length === 0 ? (
        <EmptyState icon={<FilePlus2 size={20} />} title="Geen sjablonen gevonden" text="Pas je zoekopdracht of categorie aan." />
      ) : (
        <div className="tpl-grid">
          {custom.map((t, i) => {
            const accent = ['#2f55e8', '#0f766e', '#b4532a', '#6d28d9', '#111827'][i % 5];
            return (
              <div key={t.id} className="tpl-card" style={{ position: 'relative', cursor: 'default' }}>
                <button
                  type="button"
                  onClick={() => applyTemplateAction(normalizePackage(t.data, t.name), t.name)}
                  style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', background: 'transparent', border: 'none', padding: 0, color: 'inherit', width: '100%' }}
                  title={`Sjabloon ${t.name} gebruiken`}
                >
                  <div className="tpl-preview">
                    <div className="tpl-paper">
                      <div className="tp-accent" style={{ background: accent }} />
                      <div className="tp-title" />
                      <div className="tp-sub" />
                      <div className="tp-line" />
                      <div className="tp-line" />
                      <div className="tp-line short" />
                      <div className="tp-block">
                        <span />
                        <span />
                        <span />
                      </div>
                    </div>
                  </div>
                  <div className="tpl-info">
                    <div className="tpl-name">{t.name}</div>
                    <div className="tpl-desc">{t.description}</div>
                    <span className="tpl-cat" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
                      Eigen sjabloon
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ position: 'absolute', top: 6, right: 6, background: 'var(--surface)', border: '1px solid var(--border)', width: 28, height: 28, color: 'var(--danger)' }}
                  title={`Sjabloon ${t.name} verwijderen`}
                  aria-label={`Sjabloon ${t.name} verwijderen`}
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.confirm(`Sjabloon “${t.name}” verwijderen?`)) removeCustomTemplateAction(t.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
          {builtin.map((t) => (
            <button key={t.id} type="button" className="tpl-card" onClick={() => useTemplate(t.id)} title={`Sjabloon ${t.name} gebruiken`}>
              <div className="tpl-preview">
                <div className="tpl-paper">
                  <div className="tp-accent" style={{ background: t.accent }} />
                  <div className="tp-title" />
                  <div className="tp-sub" />
                  <div className="tp-line" />
                  <div className="tp-line" />
                  <div className="tp-line short" />
                  <div className="tp-block">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
              <div className="tpl-info">
                <div className="tpl-name">{t.name}</div>
                <div className="tpl-desc">{t.description}</div>
                <span className="tpl-cat">{t.category}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {onSaveCurrent && customTemplates.length === 0 && (
        <p className="hint" style={{ marginTop: 14 }}>
          Je kunt elk eigen document opslaan als herbruikbaar sjabloon. Klik daarvoor op ‘Huidig document als sjabloon opslaan’ of gebruik het menu Bestand → Opslaan als sjabloon. Eigen sjablonen worden lokaal in deze browser bewaard.
        </p>
      )}
    </div>
  );
}
