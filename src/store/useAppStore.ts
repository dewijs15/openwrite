import { create } from 'zustand';
import type {
  AIConfig,
  CommentItem,
  CompatibilityReport,
  DocJSON,
  DocPackage,
  HeadersFooters,
  LocaleSettings,
  Metadata,
  ModalName,
  NoteItem,
  OutlineItem,
  PageSettings,
  PreservedParts,
  Protection,
  Recipient,
  RibbonTab,
  SearchResult,
  SourceItem,
  SpellIssue,
  StyleDef,
  ThemeMode,
  ToastMessage,
  ViewLayout,
  ViewMode,
} from '../types';
import {
  DEFAULT_LOCALE,
  DEFAULT_METADATA,
  DEFAULT_PAGE_SETTINGS,
  DEFAULT_STYLES,
  createDefaultPackage,
  defaultHeadersFooters,
  emptyDoc,
  welcomeDoc,
} from '../lib/defaults';
import { countWords, ensureDoc, ensureStyles, getDocStats, uniqId } from '../lib/editorUtils';
import type { RecoverySnapshot, StoredDocument, StoredTemplate, StoredVersion } from '../lib/storage';

function loadLS<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function saveLS(key: string, value: unknown) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}

const DEFAULT_AI: AIConfig = {
  enabled: false,
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
  consent: false,
};

export interface AppSettings {
  autosaveSeconds: number;
  autoSaveEnabled: boolean;
  uiScale: number;
  userName: string;
  defaultLanguage: 'nl-NL' | 'en-US' | 'en-GB';
  reduceMotion: boolean;
}

const DEFAULT_APP_SETTINGS: AppSettings = {
  autosaveSeconds: 15,
  autoSaveEnabled: true,
  uiScale: 100,
  userName: '',
  defaultLanguage: 'nl-NL',
  reduceMotion: false,
};

export interface DocStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  readingMinutes: number;
  pages: number;
}

export interface SearchState {
  query: string;
  replace: string;
  matchCase: boolean;
  results: SearchResult[];
  activeIndex: number;
  open: boolean;
  mode: 'find' | 'replace';
}

export interface SpellState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  issues: SpellIssue[];
  customWords: string[];
  ignored: string[];
  language: 'nl-NL' | 'en-US' | 'en-GB';
}

const initialPkg = createDefaultPackage('Welkom — OpenWrite', welcomeDoc());
const initialMeta: Metadata = {
  ...DEFAULT_METADATA,
  title: 'Welkom bij OpenWrite',
  subject: 'Introductie',
  keywords: 'tekstverwerker, DOCX, OpenWrite',
  description: 'Kennismakingsdocument met de belangrijkste functies van OpenWrite.',
};

export interface AppState {
  /* Document package */
  docId: string | null;
  name: string;
  doc: DocJSON;
  metadata: Metadata;
  styles: StyleDef[];
  pageSettings: PageSettings;
  headersFooters: HeadersFooters;
  notes: NoteItem[];
  sources: SourceItem[];
  comments: CommentItem[];
  settings: LocaleSettings;
  protection: Protection;
  compatibility: CompatibilityReport | null;
  preservedParts: PreservedParts | null;
  epoch: number;
  dirty: boolean;
  saveStatus: 'saved' | 'dirty' | 'saving' | 'auto' | 'error';
  lastSavedAt: number | null;
  lastAutoSavedAt: number | null;
  saveError: string | null;

  /* Editor derived */
  stats: DocStats;
  pageCount: number;
  currentPage: number;
  outline: OutlineItem[];
  selectionText: string;

  /* UI */
  activeTab: RibbonTab;
  fileMenuOpen: boolean;
  startScreenOpen: boolean;
  startScreenSection: 'home' | 'templates';
  theme: ThemeMode;
  viewMode: ViewMode;
  lastPrintView: ViewMode;
  viewLayout: ViewLayout;
  zoom: number;
  zoomTouched: boolean;
  showRuler: boolean;
  showGrid: boolean;
  showLeft: boolean;
  showRight: boolean;
  leftTab: 'nav' | 'search' | 'pages';
  rightTab: 'format' | 'element' | 'document' | 'review';
  modal: ModalName;
  modalPayload: any;
  toasts: ToastMessage[];
  mobileRibbonOpen: boolean;

  /* Feature state */
  search: SearchState;
  spell: SpellState;
  recipients: Recipient[];
  mergePreview: boolean;
  mergeIndex: number;
  recentDocs: StoredDocument[];
  recovery: RecoverySnapshot | null;
  versions: StoredVersion[];
  customTemplates: StoredTemplate[];
  ai: AIConfig;
  appSettings: AppSettings;
  formatPainter: { active: boolean; marks: any[]; attrs: Record<string, any> } | null;
  selectedStyleId: string;

  /* Actions */
  updateFromEditor: (doc: DocJSON, extra?: { outline?: OutlineItem[]; selectionText?: string }) => void;
  setPageInfo: (pageCount: number, currentPage: number, outline?: OutlineItem[]) => void;
  updatePackage: (patch: Partial<Pick<AppState, 'name' | 'metadata' | 'styles' | 'pageSettings' | 'headersFooters' | 'notes' | 'sources' | 'comments' | 'settings' | 'protection' | 'compatibility' | 'preservedParts'>>, markDirty?: boolean) => void;
  setSaveStatus: (status: AppState['saveStatus'], extra?: Partial<Pick<AppState, 'lastSavedAt' | 'lastAutoSavedAt' | 'dirty' | 'saveError' | 'docId'>>) => void;
  loadPackage: (pkg: DocPackage, opts?: { docId?: string | null; dirty?: boolean; saveStatus?: AppState['saveStatus']; resetUi?: boolean }) => void;
  newDocument: (name?: string) => void;
  loadRecoverySnapshot: (snap: RecoverySnapshot) => void;
  markSaved: (docId: string, name: string, savedAt?: number) => void;

  setActiveTab: (tab: RibbonTab) => void;
  openFileMenu: () => void;
  closeFileMenu: () => void;
  openStartScreen: (section?: 'home' | 'templates') => void;
  closeStartScreen: () => void;
  setStartScreenSection: (section: 'home' | 'templates') => void;
  setUI: (patch: Partial<Pick<AppState, 'theme' | 'viewMode' | 'lastPrintView' | 'viewLayout' | 'zoom' | 'zoomTouched' | 'showRuler' | 'showGrid' | 'showLeft' | 'showRight' | 'leftTab' | 'rightTab' | 'mobileRibbonOpen' | 'selectedStyleId' | 'formatPainter'>>) => void;
  setViewMode: (mode: ViewMode) => void;
  setTheme: (theme: ThemeMode) => void;
  setZoom: (zoom: number, touched?: boolean) => void;
  openModal: (modal: ModalName, payload?: any) => void;
  closeModal: () => void;
  pushToast: (kind: ToastMessage['kind'], message: string) => void;
  removeToast: (id: string) => void;

  setSearch: (patch: Partial<SearchState>) => void;
  closeSearch: () => void;
  setSpell: (patch: Partial<SpellState>) => void;
  addCustomWord: (word: string) => void;
  ignoreWord: (word: string) => void;

  setRecipients: (recipients: Recipient[]) => void;
  setMergePreview: (preview: boolean, index?: number) => void;

  setRecentDocs: (docs: StoredDocument[]) => void;
  setRecovery: (recovery: RecoverySnapshot | null) => void;
  setVersions: (versions: StoredVersion[]) => void;
  setCustomTemplates: (templates: StoredTemplate[]) => void;
  setAI: (patch: Partial<AIConfig>) => void;
  setAppSettings: (patch: Partial<AppSettings>) => void;
}

const spellLS = loadLS<{ customWords: string[]; ignored: string[] }>('wrp-spell-v1', { customWords: [], ignored: [] });
const aiLS = loadLS<AIConfig>('wrp-ai-config-v1', DEFAULT_AI);
const appSettingsLS = loadLS<AppSettings>('wrp-app-settings-v1', DEFAULT_APP_SETTINGS);
const themeLS = (() => {
  try {
    return (localStorage.getItem('wrp-theme') as ThemeMode) || 'light';
  } catch {
    return 'light' as ThemeMode;
  }
})();

export function normalizePackage(input: Partial<DocPackage>, fallbackName = 'Document'): DocPackage {
  const base = createDefaultPackage(fallbackName);
  const pkg = input || {};
  const doc = ensureDoc(pkg.doc ?? base.doc);
  let name = String(pkg.name || fallbackName || 'Document');
  if (!/\.(wrdpro|docx)$/i.test(name)) name = `${name}.wrdpro`;
  const metadata: Metadata = { ...DEFAULT_METADATA, ...base.metadata, ...(pkg.metadata || {}) };
  return {
    format: 'openwrite',
    version: 1,
    name,
    doc,
    metadata,
    styles: ensureStyles(pkg.styles),
    pageSettings: {
      ...DEFAULT_PAGE_SETTINGS,
      ...base.pageSettings,
      ...(pkg.pageSettings || {}),
      margins: { ...DEFAULT_PAGE_SETTINGS.margins, ...(pkg.pageSettings?.margins || {}) },
      pageBorder: { ...DEFAULT_PAGE_SETTINGS.pageBorder, ...(pkg.pageSettings?.pageBorder || {}) },
      watermark: { ...DEFAULT_PAGE_SETTINGS.watermark, ...(pkg.pageSettings?.watermark || {}) },
    },
    headersFooters: { ...defaultHeadersFooters(), ...(pkg.headersFooters || {}) },
    notes: Array.isArray(pkg.notes) ? pkg.notes : [],
    sources: Array.isArray(pkg.sources) ? pkg.sources : [],
    comments: Array.isArray(pkg.comments) ? pkg.comments : [],
    settings: { ...DEFAULT_LOCALE, ...base.settings, ...(pkg.settings || {}) },
    protection: pkg.protection?.enabled ? pkg.protection : { enabled: false, readOnly: false },
    compatibility: pkg.compatibility ?? undefined,
    preservedParts: pkg.preservedParts ?? undefined,
  };
}

export function packageFromState(state: AppState): DocPackage {
  return {
    format: 'openwrite',
    version: 1,
    name: state.name,
    doc: state.doc,
    metadata: { ...state.metadata, modifiedAt: new Date().toISOString() },
    styles: state.styles,
    pageSettings: state.pageSettings,
    headersFooters: state.headersFooters,
    notes: state.notes,
    sources: state.sources,
    comments: state.comments,
    settings: state.settings,
    protection: state.protection,
    ...(state.compatibility ? { compatibility: state.compatibility } : {}),
    ...(state.preservedParts ? { preservedParts: state.preservedParts } : {}),
  };
}

const initialStats = getDocStats(initialPkg.doc, []);

export const useAppStore = create<AppState>((set, get) => ({
  docId: null,
  name: initialPkg.name,
  doc: initialPkg.doc,
  metadata: initialMeta,
  styles: initialPkg.styles,
  pageSettings: initialPkg.pageSettings,
  headersFooters: initialPkg.headersFooters,
  notes: [],
  sources: [],
  comments: [],
  settings: { ...initialPkg.settings },
  protection: { enabled: false, readOnly: false },
  compatibility: null,
  preservedParts: null,
  epoch: 0,
  dirty: false,
  saveStatus: 'saved',
  lastSavedAt: null,
  lastAutoSavedAt: null,
  saveError: null,

  stats: initialStats,
  pageCount: 2,
  currentPage: 1,
  outline: [],
  selectionText: '',

  activeTab: 'home',
  fileMenuOpen: false,
  startScreenOpen: false,
  startScreenSection: 'home',
  theme: themeLS,
  viewMode: 'print',
  lastPrintView: 'print',
  viewLayout: 'multi',
  zoom: 100,
  zoomTouched: false,
  showRuler: true,
  showGrid: false,
  showLeft: true,
  showRight: true,
  leftTab: 'nav',
  rightTab: 'format',
  modal: null,
  modalPayload: null,
  toasts: [],
  mobileRibbonOpen: false,

  search: { query: '', replace: '', matchCase: false, results: [], activeIndex: 0, open: false, mode: 'find' },
  spell: {
    status: 'idle',
    issues: [],
    customWords: spellLS.customWords || [],
    ignored: spellLS.ignored || [],
    language: initialPkg.settings.language,
  },
  recipients: [],
  mergePreview: false,
  mergeIndex: 0,
  recentDocs: [],
  recovery: null,
  versions: [],
  customTemplates: [],
  ai: { ...DEFAULT_AI, ...aiLS },
  appSettings: { ...DEFAULT_APP_SETTINGS, ...appSettingsLS },
  formatPainter: null,
  selectedStyleId: 'normal',

  updateFromEditor: (doc, extra) => {
    const state = get();
    const stats = getDocStats(doc, state.notes);
    const outlineBase = extra?.outline ?? state.outline;
    set({
      doc,
      stats: { ...stats, pages: state.pageCount },
      outline: outlineBase,
      selectionText: extra?.selectionText ?? state.selectionText,
      dirty: true,
      saveStatus: state.saveStatus === 'saving' ? 'saving' : 'dirty',
    });
  },

  setPageInfo: (pageCount, currentPage, outline) => {
    const state = get();
    set({
      pageCount,
      currentPage: Math.max(1, Math.min(pageCount, currentPage)),
      stats: { ...state.stats, pages: pageCount },
      outline: outline ?? state.outline,
    });
  },

  updatePackage: (patch, markDirty = true) => {
    set((state) => {
      const next: Partial<AppState> = { ...patch };
      if (markDirty) {
        next.dirty = true;
        if (state.saveStatus !== 'saving') next.saveStatus = 'dirty';
      }
      if (patch.headersFooters) {
        next.headersFooters = {
          ...state.headersFooters,
          ...patch.headersFooters,
        };
      }
      if (patch.pageSettings) {
        next.pageSettings = {
          ...state.pageSettings,
          ...patch.pageSettings,
          margins: { ...state.pageSettings.margins, ...(patch.pageSettings.margins || {}) },
          pageBorder: { ...state.pageSettings.pageBorder, ...(patch.pageSettings.pageBorder || {}) },
          watermark: { ...state.pageSettings.watermark, ...(patch.pageSettings.watermark || {}) },
        };
      }
      if (patch.metadata) next.metadata = { ...state.metadata, ...patch.metadata };
      if (patch.settings) next.settings = { ...state.settings, ...patch.settings };
      if (patch.protection) next.protection = { ...state.protection, ...patch.protection };
      return next;
    });
  },

  setSaveStatus: (status, extra) => set((state) => ({ ...extra, saveStatus: status, ...(status !== 'error' ? { saveError: null } : {}) })),

  loadPackage: (input, opts = {}) => {
    const pkg = normalizePackage(input, input.name);
    const stats = getDocStats(pkg.doc, pkg.notes);
    set((state) => ({
      docId: opts.docId !== undefined ? opts.docId : null,
      name: pkg.name,
      doc: pkg.doc,
      metadata: pkg.metadata,
      styles: pkg.styles,
      pageSettings: pkg.pageSettings,
      headersFooters: pkg.headersFooters,
      notes: pkg.notes,
      sources: pkg.sources,
      comments: pkg.comments,
      settings: pkg.settings,
      protection: pkg.protection || { enabled: false, readOnly: false },
      compatibility: pkg.compatibility ?? null,
      preservedParts: pkg.preservedParts ?? null,
      epoch: state.epoch + 1,
      startScreenOpen: false,
      dirty: opts.dirty ?? false,
      saveStatus: opts.saveStatus ?? 'saved',
      currentPage: 1,
      stats: { ...stats, pages: state.stats.pages },
      outline: [],
      selectionText: '',
      search: { query: '', replace: '', matchCase: false, results: [], activeIndex: 0, open: false, mode: 'find' },
      spell: { ...state.spell, language: pkg.settings.language, issues: [], status: 'idle' },
      mergePreview: false,
      mergeIndex: 0,
      formatPainter: null,
      selectedStyleId: 'normal',
      pageCount: 1,
    }));
  },

  newDocument: (name = 'Document') => {
    const fileName = /\.wrdpro$/i.test(name) ? name : `${name}.wrdpro`;
    const pkg = createDefaultPackage(fileName, emptyDoc());
    get().loadPackage(pkg, { docId: null, dirty: false, saveStatus: 'saved' });
    set({ activeTab: 'home' });
  },

  loadRecoverySnapshot: (snap) => {
    get().loadPackage(snap.data, { docId: snap.docId, dirty: true, saveStatus: 'dirty' });
  },

  markSaved: (docId, name, savedAt = Date.now()) => {
    set({ docId, name, dirty: false, saveStatus: 'saved', lastSavedAt: savedAt, saveError: null });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  openFileMenu: () => set({ fileMenuOpen: true }),
  closeFileMenu: () => set({ fileMenuOpen: false }),

  openStartScreen: (section = 'home') =>
    set({ startScreenOpen: true, startScreenSection: section, fileMenuOpen: false, mobileRibbonOpen: false }),
  closeStartScreen: () => set({ startScreenOpen: false }),
  setStartScreenSection: (section) => set({ startScreenSection: section }),

  setUI: (patch) => set(patch),

  setViewMode: (mode) => {
    const state = get();
    const patch: Partial<AppState> = { viewMode: mode };
    if (mode === 'print' || mode === 'web' || mode === 'draft') patch.lastPrintView = mode;
    if (mode === 'focus' || mode === 'read') {
      patch.showLeft = false;
      patch.showRight = false;
    }
    if (mode === 'print') {
      patch.showLeft = state.viewMode === 'focus' ? true : state.showLeft;
    }
    set(patch);
  },

  setTheme: (theme) => {
    try {
      localStorage.setItem('wrp-theme', theme);
    } catch {
      /* ignore */
    }
    set({ theme });
  },

  setZoom: (zoom, touched = true) => set({ zoom: Math.max(30, Math.min(200, Math.round(zoom))), ...(touched ? { zoomTouched: true } : {}) }),

  openModal: (modal, payload = null) => set({ modal, modalPayload: payload }),
  closeModal: () => set({ modal: null, modalPayload: null }),

  pushToast: (kind, message) => {
    const id = uniqId('toast');
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, kind, message }] }));
    setTimeout(() => {
      try {
        get().removeToast(id);
      } catch {
        /* ignore */
      }
    }, 4800);
  },
  removeToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  setSearch: (patch) => set((state) => ({ search: { ...state.search, ...patch } })),
  closeSearch: () => set((state) => ({ search: { ...state.search, open: false, results: [], activeIndex: 0 } })),
  setSpell: (patch) => set((state) => ({ spell: { ...state.spell, ...patch } })),
  addCustomWord: (word) => {
    const clean = word.trim();
    if (!clean) return;
    set((state) => {
      const customWords = Array.from(new Set([...state.spell.customWords, clean]));
      const ignored = state.spell.ignored.filter((w) => w !== clean);
      const next = { ...state.spell, customWords, ignored };
      saveLS('wrp-spell-v1', { customWords, ignored });
      return { spell: next };
    });
  },
  ignoreWord: (word) => {
    const clean = word.trim();
    if (!clean) return;
    set((state) => {
      const ignored = Array.from(new Set([...state.spell.ignored, clean]));
      const next = { ...state.spell, ignored };
      saveLS('wrp-spell-v1', { customWords: state.spell.customWords, ignored });
      return { spell: next };
    });
  },

  setRecipients: (recipients) => set({ recipients }),
  setMergePreview: (preview, index) => set((state) => ({ mergePreview: preview, mergeIndex: index ?? state.mergeIndex })),

  setRecentDocs: (recentDocs) => set({ recentDocs }),
  setRecovery: (recovery) => set({ recovery }),
  setVersions: (versions) => set({ versions }),
  setCustomTemplates: (customTemplates) => set({ customTemplates }),
  setAI: (patch) => {
    set((state) => {
      const ai = { ...state.ai, ...patch };
      saveLS('wrp-ai-config-v1', ai);
      return { ai };
    });
  },
  setAppSettings: (patch) => {
    set((state) => {
      const appSettings = { ...state.appSettings, ...patch };
      saveLS('wrp-app-settings-v1', appSettings);
      return { appSettings };
    });
  },
}));

export function getPackage(): DocPackage {
  return packageFromState(useAppStore.getState());
}

export { countWords };
