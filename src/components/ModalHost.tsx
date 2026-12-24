import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { openFindBar } from '../lib/actions';
import {
  TemplatesDialog, SettingsDialog, DocPropertiesDialog, RecoveryDialog, VersionsDialog,
  CompatDialog, ShortcutsDialog, AboutDialog, WordCountDialog, LanguageDialog,
} from './modals/BasicDialogs';
import {
  ParagraphDialog, TabsDialog, BorderShadingDialog, PageSetupDialog, WatermarkDialog,
  PageBorderDialog, ColumnsDialog, StyleEditorDialog, HyperlinkDialog, TableInsertDialog,
  SymbolsDialog, EquationDialog, GraphicDialog, CoverDialog, HeaderFooterDialog, DrawDialog,
} from './modals/FormatDialogs';
import {
  NoteDialog, SourceManagerDialog, CitationDialog, BibliographyDialog, CaptionDialog,
  CrossRefDialog, IndexDialog,
} from './modals/ReferenceDialogs';
import {
  MailMergeDialog, SpellDialog, GrammarDialog, ThesaurusDialog, CommentDialog, CommentsDialog,
  CompareDialog, ProtectDialog, UnlockDialog, AccessibilityDialog, AiDialog,
  PrintPreviewDialog, CustomTemplateDialog,
} from './modals/ToolDialogs';

/**
 * Renders exactly one modal for the current store state.
 * Unknown / action-only modal names (e.g. findReplace) are handled here without a dialog.
 */
export function ModalHost() {
  const modal = useAppStore((s) => s.modal);
  const payload = useAppStore((s) => s.modalPayload);

  useEffect(() => {
    if (modal === 'findReplace') {
      useAppStore.getState().closeModal();
      openFindBar('replace');
    }
  }, [modal]);

  if (!modal) return null;

  switch (modal) {
    case 'templates': return <TemplatesDialog />;
    case 'settings': return <SettingsDialog />;
    case 'docProperties': return <DocPropertiesDialog />;
    case 'recovery': return <RecoveryDialog />;
    case 'versions': return <VersionsDialog />;
    case 'compat': return <CompatDialog />;
    case 'shortcuts': return <ShortcutsDialog />;
    case 'about': return <AboutDialog />;
    case 'wordCount': return <WordCountDialog />;
    case 'language': return <LanguageDialog />;

    case 'paragraph': return <ParagraphDialog />;
    case 'tabs': return <TabsDialog />;
    case 'borderShading': return <BorderShadingDialog />;
    case 'pageSetup': return <PageSetupDialog />;
    case 'watermark': return <WatermarkDialog />;
    case 'pageBorder': return <PageBorderDialog />;
    case 'columns': return <ColumnsDialog />;
    case 'styleEditor': return <StyleEditorDialog />;
    case 'hyperlink': return <HyperlinkDialog />;
    case 'tableInsert': return <TableInsertDialog />;
    case 'symbols': return <SymbolsDialog />;
    case 'equation': return <EquationDialog />;
    case 'graphic': return <GraphicDialog />;
    case 'cover': return <CoverDialog />;
    case 'headerFooter': return <HeaderFooterDialog />;
    case 'draw': return <DrawDialog />;

    case 'note': return <NoteDialog />;
    case 'sourceManager': return <SourceManagerDialog />;
    case 'citation': return <CitationDialog />;
    case 'bibliography': return <BibliographyDialog />;
    case 'caption': return <CaptionDialog />;
    case 'crossRef': return <CrossRefDialog />;
    case 'index': return <IndexDialog />;

    case 'mailMerge': return <MailMergeDialog initialTab={payload?.tab || 'fields'} />;
    case 'recipients': return <MailMergeDialog initialTab="recipients" />;
    case 'dataImport': return <MailMergeDialog initialTab="import" autoImport />;
    case 'spell': return <SpellDialog />;
    case 'grammar': return <GrammarDialog />;
    case 'thesaurus': return <ThesaurusDialog />;
    case 'comment': return <CommentDialog />;
    case 'comments': return <CommentsDialog />;
    case 'compare': return <CompareDialog />;
    case 'protect': return <ProtectDialog />;
    case 'unlock': return <UnlockDialog />;
    case 'accessibility': return <AccessibilityDialog />;
    case 'ai': return <AiDialog />;
    case 'printPreview': return <PrintPreviewDialog />;
    case 'customTemplate': return <CustomTemplateDialog />;

    /* Action-only or reserved names (handled elsewhere / not used as dialogs). */
    case 'findReplace':
    case 'toc':
    case 'imageInsert':
    case 'tableProps':
    case 'imageProps':
    case 'saveName':
    case 'share':
    case 'openLibrary':
    case 'confirm':
    case 'prompt':
      return null;
    default:
      return null;
  }
}
