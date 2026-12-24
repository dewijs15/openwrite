export type JSONValue = string | number | boolean | null | JSONValue[] | { [key: string]: JSONValue };

export interface MarkJSON {
  type: string;
  attrs?: Record<string, any>;
}

export interface DocNode {
  type?: string;
  attrs?: Record<string, any>;
  content?: DocNode[];
  marks?: MarkJSON[];
  text?: string;
  [key: string]: any;
}

export interface DocJSON {
  type: 'doc';
  content: DocNode[];
}

export type PageSizeName = 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal' | 'Custom';
export type Orientation = 'portrait' | 'landscape';

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
  header: number;
  footer: number;
}

export interface PageBorder {
  enabled: boolean;
  color: string;
  width: number;
  style: 'single' | 'double' | 'dotted' | 'dashed';
}

export interface Watermark {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number;
  diagonal: boolean;
}

export interface PageSettings {
  size: PageSizeName;
  customWidth: number;
  customHeight: number;
  orientation: Orientation;
  margins: Margins;
  columns: number;
  columnSpacing: number;
  pageBorder: PageBorder;
  pageBackground: string;
  watermark: Watermark;
  lineNumbers: boolean;
  verticalAlign: 'top' | 'center' | 'bottom';
}

export interface HeadersFooters {
  differentFirstPage: boolean;
  differentOddEven: boolean;
  headerDefault: DocJSON | null;
  headerFirst: DocJSON | null;
  headerEven: DocJSON | null;
  footerDefault: DocJSON | null;
  footerFirst: DocJSON | null;
  footerEven: DocJSON | null;
}

export interface Metadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  description: string;
  category: string;
  company: string;
  createdAt: string;
  modifiedAt: string;
  lastModifiedBy: string;
  revision: number;
}

export type StyleKind = 'paragraph' | 'heading' | 'character';

export interface StyleDef {
  id: string;
  name: string;
  kind: StyleKind;
  builtin?: boolean;
  headingLevel?: number;
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  lineHeight?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  background?: string;
  border?: boolean;
}

export interface NoteItem {
  id: string;
  type: 'footnote' | 'endnote';
  text: string;
}

export interface SourceItem {
  id: string;
  type: 'book' | 'article' | 'website' | 'report';
  author: string;
  title: string;
  year: string;
  publisher: string;
  city: string;
  url: string;
  accessed: string;
}

export interface CommentItem {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
  quote?: string;
}

export interface Protection {
  enabled: boolean;
  readOnly: boolean;
  passwordHash?: string;
  salt?: string;
  hint?: string;
}

export type CitationStyle = 'apa' | 'mla' | 'chicago' | 'ieee';

export interface LocaleSettings {
  language: 'nl-NL' | 'en-US' | 'en-GB';
  trackChanges: boolean;
  trackAuthor: string;
  citationStyle?: CitationStyle;
}

export type CompatStatus = 'full' | 'partial' | 'none';

export interface CompatItem {
  feature: string;
  status: CompatStatus;
  note: string;
}

export interface CompatibilityReport {
  generatedAt: string;
  source: string;
  items: CompatItem[];
  warnings: string[];
}

export interface PreservedParts {
  [path: string]: string;
}

export interface DocPackage {
  format: 'openwrite' | 'word-rebuild-pro';
  version: 1;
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
  protection?: Protection;
  compatibility?: CompatibilityReport;
  preservedParts?: PreservedParts;
}

export interface Recipient {
  id: string;
  naam: string;
  bedrijf: string;
  adres: string;
  postcode: string;
  plaats: string;
  email: string;
  aanhef: string;
  [key: string]: string;
}

export type ViewMode = 'print' | 'web' | 'draft' | 'read' | 'focus';
export type ViewLayout = 'single' | 'multi';
export type ThemeMode = 'light' | 'dark' | 'system';
export type RibbonTab =
  | 'file'
  | 'home'
  | 'insert'
  | 'layout'
  | 'references'
  | 'mailings'
  | 'review'
  | 'view'
  | 'design'
  | 'draw'
  | 'help';

export type ModalName =
  | null
  | 'templates'
  | 'settings'
  | 'docProperties'
  | 'recovery'
  | 'versions'
  | 'compat'
  | 'shortcuts'
  | 'about'
  | 'wordCount'
  | 'language'
  | 'paragraph'
  | 'tabs'
  | 'borderShading'
  | 'pageSetup'
  | 'watermark'
  | 'pageBorder'
  | 'columns'
  | 'styleEditor'
  | 'hyperlink'
  | 'tableInsert'
  | 'imageInsert'
  | 'symbols'
  | 'equation'
  | 'graphic'
  | 'toc'
  | 'note'
  | 'sourceManager'
  | 'citation'
  | 'bibliography'
  | 'caption'
  | 'crossRef'
  | 'index'
  | 'mailMerge'
  | 'recipients'
  | 'dataImport'
  | 'spell'
  | 'grammar'
  | 'thesaurus'
  | 'comment'
  | 'comments'
  | 'compare'
  | 'protect'
  | 'unlock'
  | 'accessibility'
  | 'findReplace'
  | 'ai'
  | 'draw'
  | 'headerFooter'
  | 'printPreview'
  | 'customTemplate'
  | 'tableProps'
  | 'imageProps'
  | 'saveName'
  | 'share'
  | 'openLibrary'
  | 'confirm'
  | 'prompt'
  | 'cover';

export interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'error' | 'warning';
  message: string;
}

export interface AIConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
  consent: boolean;
}

export interface SearchResult {
  from: number;
  to: number;
  text: string;
  context: string;
  index: number;
}

export interface SpellIssue {
  word: string;
  from: number;
  to: number;
  suggestions: string[];
  context: string;
  paragraph: number;
}

export interface OutlineItem {
  level: number;
  text: string;
  pos: number;
  id: string;
  page?: number;
}

export interface GraphicData {
  labels: string[];
  values: number[];
}
