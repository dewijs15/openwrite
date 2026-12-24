import { useAppStore } from '../store/useAppStore';
import type { RibbonTab } from '../types';
import { RibbonTabContent } from './RibbonContent';

export const RIBBON_TABS: { id: RibbonTab; label: string }[] = [
  { id: 'file', label: 'Bestand' },
  { id: 'home', label: 'Start' },
  { id: 'insert', label: 'Invoegen' },
  { id: 'layout', label: 'Indeling' },
  { id: 'references', label: 'Verwijzingen' },
  { id: 'mailings', label: 'Verzendlijsten' },
  { id: 'review', label: 'Controleren' },
  { id: 'view', label: 'Beeld' },
  { id: 'design', label: 'Ontwerpen' },
  { id: 'draw', label: 'Tekenen' },
  { id: 'help', label: 'Help' },
];

export function Ribbon() {
  const activeTab = useAppStore((s) => s.activeTab);
  const viewMode = useAppStore((s) => s.viewMode);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openFileMenu = useAppStore((s) => s.openFileMenu);
  const fmt = useAppStore((s) => s.formatPainter);
  const readOnly = useAppStore((s) => s.viewMode === 'read');

  return (
    <div className="ribbon" role="region" aria-label="Lint">
      <div className="ribbon-tabs" role="tablist" aria-label="Linttabbladen">
        {RIBBON_TABS.map((tab) => {
          if (tab.id === 'file') {
            return (
              <button key={tab.id} type="button" className="ribbon-tab file-tab" onClick={openFileMenu} title="Bestandsmenu openen (Alt+F)">
                {tab.label}
              </button>
            );
          }
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`ribbon-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              className={`ribbon-tab${activeTab === tab.id ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
        {fmt?.active && (
          <span className="badge badge-accent" style={{ marginLeft: 'auto', flex: 'none' }}>
            Opmaak kopiëren actief — klik nogmaals op de knop na het selecteren
          </span>
        )}
        {readOnly && (
          <span className="badge badge-success" style={{ marginLeft: 'auto', flex: 'none' }}>
            Leesmodus
          </span>
        )}
      </div>
      <div className="ribbon-body" role="tabpanel" aria-labelledby={`ribbon-tab-${activeTab}`}>
        <RibbonTabContent tab={activeTab === 'file' ? 'home' : activeTab} />
      </div>
    </div>
  );
}
