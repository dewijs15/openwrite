import { ChevronDown, ChevronUp, Replace, ReplaceAll, Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { applySearchDecorations, ed, nextSearchResult, replaceAllAction, replaceCurrentMatch, toggleMatchCase, updateSearchQuery } from '../lib/actions';

export function FindBar({ floating = true }: { floating?: boolean }) {
  const open = useAppStore((s) => s.search.open);
  const mode = useAppStore((s) => s.search.mode);
  const query = useAppStore((s) => s.search.query);
  const replace = useAppStore((s) => s.search.replace);
  const matchCase = useAppStore((s) => s.search.matchCase);
  const results = useAppStore((s) => s.search.results);
  const activeIndex = useAppStore((s) => s.search.activeIndex);
  const setSearch = useAppStore((s) => s.setSearch);

  if (!open) return null;

  return (
    <div className={`find-bar${floating ? '' : ' is-static'}`} role="search" aria-label="Zoeken en vervangen" style={floating ? undefined : { position: 'relative', top: 'auto', right: 'auto', width: '100%', marginBottom: 10 }}>
      <div className="find-row">
        <Search size={15} style={{ color: 'var(--text-faint)', flex: 'none' }} />
        <input
          data-find-input
          className="input"
          style={{ height: 29 }}
          placeholder="Zoeken in document…"
          value={query}
          onChange={(e) => updateSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              nextSearchResult(e.shiftKey ? -1 : 1);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              closeFindBar();
            }
          }}
          aria-label="Zoektekst"
          autoComplete="off"
        />
        <button type="button" className={`btn btn-sm${matchCase ? ' btn-primary' : ''}`} title="Hoofdlettergevoelig (Aa)" onClick={() => toggleMatchCase()} aria-pressed={matchCase}>
          Aa
        </button>
        <span className="find-count" aria-live="polite">
          {!query.trim() ? '' : results.length ? `${activeIndex + 1} van ${results.length}` : 'Geen resultaten'}
        </span>
        <button type="button" className="icon-btn" title="Vorige (Shift+Enter)" onClick={() => nextSearchResult(-1)} disabled={!results.length} aria-label="Vorige resultaat">
          <ChevronUp size={17} />
        </button>
        <button type="button" className="icon-btn" title="Volgende (Enter)" onClick={() => nextSearchResult(1)} disabled={!results.length} aria-label="Volgende resultaat">
          <ChevronDown size={17} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Zoekbalk sluiten (Esc)"
          onClick={() => closeFindBar()}
          aria-label="Zoeken sluiten"
        >
          <X size={17} />
        </button>
      </div>
      {mode === 'replace' && (
        <div className="find-row">
          <Replace size={15} style={{ color: 'var(--text-faint)', flex: 'none' }} />
          <input
            className="input"
            style={{ height: 29 }}
            placeholder="Vervangen door…"
            value={replace}
            onChange={(e) => setSearch({ replace: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                replaceCurrentMatch();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                closeFindBar();
              }
            }}
            aria-label="Vervangtekst"
            autoComplete="off"
          />
          <button type="button" className="btn btn-sm" onClick={() => replaceCurrentMatch()} title="Huidig resultaat vervangen">
            <Replace size={13} /> Vervangen
          </button>
          <button type="button" className="btn btn-sm" onClick={() => replaceAllAction()} title="Alle resultaten vervangen">
            <ReplaceAll size={13} /> Alles
          </button>
        </div>
      )}
    </div>
  );
}

export function closeFindBar() {
  useAppStore.getState().closeSearch();
  applySearchDecorations(ed(), [], 0);
  const editor = ed();
  if (editor) editor.commands.focus();
}
