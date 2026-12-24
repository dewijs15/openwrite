import type { StyleDef } from '../types';
import { DEFAULT_STYLES } from './defaults';
import { ed, getEditorOutline, syncRuntimeFromStore } from './actions';
import { updateStyleInDocument } from './editorUtils';
import { useAppStore } from '../store/useAppStore';

export interface DesignPreset {
  id: string;
  name: string;
  description: string;
  swatches: [string, string, string];
  headingFont: string;
  bodyFont: string;
  titleColor: string;
  h1: string;
  h2: string;
  h3: string;
  body: string;
  quoteBg: string;
  quoteBorder: string;
  accent: string;
}

export const DESIGN_PRESETS: DesignPreset[] = [
  {
    id: 'heldere-blauw',
    name: 'Helder Blauw',
    description: 'Het standaardthema met rustige blauwtinten en Calibri.',
    swatches: ['#2f55e8', '#1b3a8f', '#e8eeff'],
    headingFont: 'Calibri',
    bodyFont: 'Calibri',
    titleColor: '#14265c',
    h1: '#1b3a8f',
    h2: '#1f3f99',
    h3: '#233a73',
    body: '#1f2937',
    quoteBg: '#f3f6fc',
    quoteBorder: '#b8cbff',
    accent: '#2f55e8',
  },
  {
    id: 'modern-groen',
    name: 'Modern Groen',
    description: 'Fris groen palet voor rapporten en duurzame projecten.',
    swatches: ['#0f766e', '#115e59', '#dff5ef'],
    headingFont: 'Calibri',
    bodyFont: 'Calibri',
    titleColor: '#0b3b37',
    h1: '#0f5e58',
    h2: '#0f766e',
    h3: '#115e59',
    body: '#1f2d2b',
    quoteBg: '#effaf6',
    quoteBorder: '#8fd8c8',
    accent: '#0f766e',
  },
  {
    id: 'warm-aards',
    name: 'Warm Aards',
    description: 'Terracotta en leisteen voor een warme, redactionele uitstraling.',
    swatches: ['#b4532a', '#7c2d12', '#fbeee5'],
    headingFont: 'Georgia',
    bodyFont: 'Calibri',
    titleColor: '#4a1f0e',
    h1: '#7c2d12',
    h2: '#9a3412',
    h3: '#b4532a',
    body: '#2c2520',
    quoteBg: '#fbf3ec',
    quoteBorder: '#e4b796',
    accent: '#b4532a',
  },
  {
    id: 'elegant-paars',
    name: 'Elegant Paars',
    description: 'Diepe paarse koppen met een verfijnde, zakelijke uitstraling.',
    swatches: ['#6d28d9', '#4c1d95', '#f1eafe'],
    headingFont: 'Georgia',
    bodyFont: 'Calibri',
    titleColor: '#2e1065',
    h1: '#4c1d95',
    h2: '#5b21b6',
    h3: '#6d28d9',
    body: '#241f33',
    quoteBg: '#f6f2ff',
    quoteBorder: '#c4b5fd',
    accent: '#6d28d9',
  },
  {
    id: 'minimalistisch',
    name: 'Minimalistisch',
    description: 'Strak zwart-wit met veel witruimte en heldere hiërarchie.',
    swatches: ['#111827', '#374151', '#f3f4f6'],
    headingFont: 'Arial',
    bodyFont: 'Arial',
    titleColor: '#0b0f17',
    h1: '#111827',
    h2: '#1f2937',
    h3: '#374151',
    body: '#1f2937',
    quoteBg: '#f7f8fa',
    quoteBorder: '#9ca3af',
    accent: '#111827',
  },
];

export function buildStylesForPreset(base: StyleDef[] | undefined, preset: DesignPreset): StyleDef[] {
  const current = base?.length ? base : DEFAULT_STYLES;
  const ids = new Set(current.map((s) => s.id));
  for (const d of DEFAULT_STYLES) if (!ids.has(d.id)) current.push({ ...d });
  return current.map((s) => {
    if (s.kind === 'heading') {
      const color = s.headingLevel === 1 ? preset.h1 : s.headingLevel === 2 ? preset.h2 : s.headingLevel === 3 ? preset.h3 : preset.h3;
      return { ...s, fontFamily: preset.headingFont, color };
    }
    if (s.id === 'title') return { ...s, fontFamily: preset.headingFont, color: preset.titleColor };
    if (s.id === 'subtitle') return { ...s, fontFamily: preset.bodyFont, color: preset.h3 };
    if (s.id === 'quote') return { ...s, fontFamily: preset.headingFont, color: preset.body, background: preset.quoteBg };
    if (s.id === 'normal') return { ...s, fontFamily: preset.bodyFont, color: preset.body };
    if (s.id === 'caption') return { ...s, fontFamily: preset.bodyFont, color: '#526078' };
    return { ...s, fontFamily: preset.bodyFont };
  });
}

export function applyDesignPreset(preset: DesignPreset): void {
  const state = useAppStore.getState();
  const styles = buildStylesForPreset(state.styles.map((s) => ({ ...s })), preset);
  state.updatePackage({ styles });
  const editor = ed();
  if (editor && !editor.isDestroyed) {
    for (const style of styles) {
      if (['normal', 'title', 'subtitle', 'quote', 'caption'].includes(style.id) || style.kind === 'heading') {
        try {
          updateStyleInDocument(editor, style);
        } catch {
          /* ignore individual style issues */
        }
      }
    }
    useAppStore.getState().updateFromEditor(editor.getJSON() as any, { outline: getEditorOutline(editor) });
    syncRuntimeFromStore();
  }
  state.pushToast('success', `Ontwerpthema “${preset.name}” toegepast op de stijlen van dit document.`);
}
