# Ontwikkelhandleiding

## Stack

| Laag | Keuze |
| --- | --- |
| UI | React 18.3, TypeScript 5.7 (strict), Tailwind 3.4 + eigen CSS-ontwerpsysteem |
| Editor | Tiptap 2.27 (ProseMirror) met eigen extensies en NodeViews |
| Status | Zustand 5 (`src/store/useAppStore.ts`) |
| Build | Vite 6.4, `tsc -b`, Vitest 3 |
| Documenten | `docx` 9.19 (DOCX-export), eigen OOXML-parser (import), `jszip` |
| PDF | `jspdf` 4.2 met eigen layoutengine (`src/lib/pdf.ts`) |
| Overig | `xlsx` (Excel-import), `nspell` + `dictionary-nl`/`dictionary-en`, `katex`, `idb`, `lucide-react` |
| Native | Tauri 2 (Rust) in `src-tauri/` |

## Architectuur in het kort

```
index.html → src/main.tsx → src/App.tsx
                                 ├─ TopBar / Ribbon / FileMenu / StatusBar (desktop)
                                 ├─ MobileApp (≤ 820 px)
                                 ├─ EditorCanvas (Tiptap + paginering)
                                 ├─ LeftSidebar / RightSidebar
                                 ├─ ModalHost → alle dialogen
                                 └─ Toasts
```

### Datastroom

1. **`DocPackage`** (`src/types.ts`) is de volledige documenttoestand: `doc` (ProseMirror-JSON), `metadata`, `styles`, `pageSettings`, `headersFooters`, `notes`, `sources`, `comments`, `settings`, `protection`, `compatibility`, `preservedParts`.
2. De Zustand-store (`useAppStore`) bevat het pakket veld-voor-veld plus UI-status (linttab, thema, zoom, zijbalken, modaal) en functiestatus (spelling, zoekactie, ontvangers, herstelpunten, versies, sjablonen, AI-instellingen).
3. `EditorCanvas` maakt één Tiptap-editor (opnieuw bij wijziging van `epoch`) en koppelt wijzigingen via `updateFromEditor(...)` terug naar de store. De editor is de bron van waarheid voor de documentinhoud; de store voor al het overige.
4. `src/lib/actions.ts` bevat alle editoracties die het lint en de zijbalken aanroepen (opmaken, invoegen, zoeken, inhoudsopgave, noten, commentaar, velden, enz.).
5. `src/lib/fileActions.ts` regelt bestands- en bibliotheekacties (nieuw, openen, opslaan, exporteren, herstel, versies, sjablonen, beveiliging).
6. `src/lib/runtime.ts` bevat een kleine, niet-reactieve `runtime`-object voor waarden die Tiptap-NodeViews nodig hebben (noten, bronnen, ontvangers, velden, paginanummers). `syncRuntimeFromStore()` werkt die bij.

### Paginering

- `EditorCanvas` rendert een `stage-frame` met daaronder absolute `.page-sheet`-vellen en één doorlopende ProseMirror-editor eroverheen.
- `src/lib/pagination.ts` (`paginateEditor`) meet de top-level blokken en voegt widget-decoraties (`pg-spacer`) toe die blokken naar de volgende pagina duwen. Koppen gebruiken “keep-with-next”; pagina-einden en sectie-einden zijn expliciete blokken.
- De live editor pagineert op **blokniveau**: een te groot blok of een lange tabel wordt in de editor niet over pagina's gesplitst. De PDF- en DOCX-export splitsen tabellen wél en herhalen de kopregel.
- `viewLayout: 'single'` toont één pagina met een navigatiepil; `'multi'` toont de doorlopende stapel pagina's. `web` en `draft` zijn eenvoudige weergaven zonder vellen; `read` en `focus` verbergen het lint.

### Bestandsformaten

| Formaat | Import | Export |
| --- | --- | --- |
| `.wrdpro` | `parseWrdpro` (JSON, versie 1) | `serializeWrdpro` |
| `.docx` | `src/lib/docx/import.ts` (eigen OOXML-parser) | `src/lib/docx/export.ts` (`docx` + `jszip`) |
| `.pdf` | — | `src/lib/pdf.ts` |
| `.rtf` | `importRtf` (eigen parser) | `exportRtf` |
| `.txt` | `importTxt` | `exportTxt` |
| `.csv` / `.xlsx` | `parseSpreadsheet` (alleen voor verzendlijsten) | CSV-export van ontvangers |

`src/lib/fileService.ts` kiest op basis van extensie en magic bytes het juiste formaat en levert altijd een genormaliseerd `DocPackage` op (`normalizePackage` vult ontbrekende velden aan).

## Mappenoverzicht

```
src/
  App.tsx                  Thema, UI-schaal, sneltoetsen, autosave, drag-and-drop, responsive schakelaar
  main.tsx                 React-entry
  types.ts                 Alle gedeelde typen (DocPackage, DocNode, PageSettings, ModalName, enz.)
  store/useAppStore.ts     Zustand-store, normalizePackage, packageFromState
  components/
    StartScreen.tsx        Startscherm: recente bestanden, zoeken, nieuw/openen en sjabloongalerij
    TopBar.tsx             Merk (klikbaar voor startscherm), opslagpil, titel, zoeken, thema, avatar/menu; compacte focus/leesvariant
    Ribbon.tsx             Elf linttabbladen; Bestand opent FileMenu
    RibbonContent.tsx      Inhoud per tab (desktop en mobiel)
    EditorCanvas.tsx       Tiptap-editor, paginavellen, linialen, zoekbalk, drop/paste, spelling
    LeftSidebar.tsx        Navigatie (koppen), zoeken, paginaminiaturen
    RightSidebar.tsx       Opmaak, Element, Document, Review
    FileMenu.tsx           Backstage: info, nieuw, openen, recent, opslaan, exporteren, beveiligen, enz.
    MobileApp.tsx          Mobiele schil met bottom-sheetlint en bodemnavigatie
    ModalHost.tsx          Koppelt store.modal aan de juiste dialoog
    FindBar.tsx            Zoek- en vervangbalk
    TemplateGallery.tsx    Sjablonengalerij
    ui.tsx                 Popovermenu, knoppen, modal, tabs, schakelaar, kleurkiezer
    modals/                BasicDialogs, FormatDialogs, ReferenceDialogs, ToolDialogs
  lib/
    defaults.ts            Standaardpakket, stijlen, papierformaten, marges, eenheden
    editorSetup.ts         buildExtensions() (alle Tiptap-extensies), sanitizeUrl
    editorExtensions.ts    Eigen knopen: tabel, afbeelding, pagina-einde, tekstvak, vorm/grafiek, vergelijking, velden, noten, citaat, inhoudsopgave, index, mergeField, commentaar, wijzigingen
    editorUtils.ts         Document- en editorhulpfuncties (tekst, statistieken, inhoudsopgave, HTML, sporen, afbeeldingen)
    pagination.ts          Live paginering (spacers, keep-with-next, pagina-helpers)
    actions.ts             Editoracties voor lint en zijbalken
    fileActions.ts         Bestands-, bibliotheek-, herstel-, versie- en beveiligingsacties
    fileIO.ts              Native dialogen (browser, PWA, Tauri), downloaden, delen
    fileService.ts         Formaatdetectie en conversie
    storage.ts             IndexedDB (idb): documenten, versies, herstelpunten, eigen sjablonen
    docx/import.ts         OOXML-parser en ZIP-beveiliging
    docx/export.ts         OOXML-export en compatibiliteitsrapport
    pdf.ts                 PDF-layoutengine
    rtf.ts                 RTF- en TXT-conversie
    templates.ts           Ingebouwde sjablonen
    designPresets.ts       Vijf ontwerppresets
    spellcheck.ts          Hunspell via nspell, decoraties, grammaticaregels
    thesaurus.ts           Lokale synoniemenlijst
    diff.ts                Woord-voor-woordvergelijking
    accessibility.ts       Toegankelijkheidscontrole
    mailMerge.ts           CSV/Excel-parsing en personalisatie
    ai.ts                  Promptopbouw en OpenAI-compatibele client
    runtime.ts             Runtimewaarden voor NodeViews, citaat- en veldopmaak
  styles/index.css         Ontwerpsysteem (variabelen, licht/donker, lint, pagina's, modals, mobiel)
  test/setup.ts            Vitest-setup (jest-dom, fake-indexeddb, matchMedia)
  lib/__tests__/           Testbestanden
  lib/docx/smoke.test.ts   Rooktest DOCX/PDF
```

## Conventies

- **Nederlands** in de gebruikersinterface, foutmeldingen, toelichtingen en docs. Code, typen en bestandsnamen zijn Engels of Nederlands zoals bestaand.
- **Geen nepknoppen.** Een knop doet iets echts of is uitgeschakeld/met uitleg voorzien. Nieuwe functies horen een echte implementatie of een expliciete “nog niet beschikbaar”-melding te krijgen.
- **Naam en formaat.** De zichtbare naam van het project is **OpenWrite**. Het eigen bestandsformaat heet `.wrdpro` met formaat-id `openwrite`; bestanden met het oude id `word-rebuild-pro` worden nog steeds gelezen. De IndexedDB-databasenaam (`word-rebuild-pro`) en de localStorage-sleutels (`wrp-*`) zijn bewust niet hernoemd, zodat eerder opgeslagen documenten en instellingen behouden blijven.
- **Lokale verwerking.** Voeg geen netwerkverzoeken toe zonder expliciete gebruikersactie en toestemming.
- **Beveiliging.** Sanitiseer HTML, valideer URL's met `sanitizeUrl`, vertrouw nooit op bestandsnamen of zip-paden en voer nooit inhoud uit documenten uit.
- **Store-acties.** Wijzig documentinhoud via de editor en roep daarna `updateFromEditor(...)` aan (of gebruik de helpers in `actions.ts`). Wijzig pakketvelden via `updatePackage(...)`.
- **Paginering.** Na wijzigingen aan pagina-instellingen, stijlen of kop-/voetteksten herberekent `EditorCanvas` de layout automatisch via `layoutTick`. Roep dat niet handmatig aan vanuit nieuwe code.

## Iets toevoegen

### Een lintknop toevoegen

1. Voeg de knop toe in de juiste tabfunctie in `src/components/RibbonContent.tsx` (bijvoorbeeld `HomeTab`), binnen een `<Group label="…">`.
2. Gebruik `Btn`, `BigBtn`, `Col` of `Menu` uit `ui.tsx`. Voor een dialoog: `openModal('naam', payload)` en voeg de naam toe aan `ModalName` in `types.ts`.
3. Registreer de dialoog in `ModalHost.tsx`.
4. Mobiel gebruikt dezelfde `RibbonContent` met `mobile`; de CSS zet de groepen automatisch onder elkaar.

### Een Tiptap-extensie toevoegen

1. Maak de extensie in `src/lib/editorExtensions.ts` (of een eigen bestand) en voeg deze toe aan `buildExtensions()` in `src/lib/editorSetup.ts`.
2. Voeg opmaak toe aan `src/styles/index.css`.
3. Werk `docJsonToHtml` (`editorUtils.ts`), de DOCX-export/import, PDF-layout en de paginering bij waar nodig.
4. Voeg een test toe in `src/lib/__tests__/editor.test.ts` of `formats.test.ts`.

### Een dialoog toevoegen

1. Definieer het component in `src/components/modals/*.tsx` en gebruik `<Modal title=… onClose={close} footer=…>`.
2. Lees `modalPayload` uit de store voor parameters.
3. Koppel de naam in `ModalHost.tsx` en `ModalName`.

## Tests en kwaliteitscontrole

```bash
npm run typecheck
npm run test
npm run build
```

- `npm run test` draait alle tests in `src/**/*.test.{ts,tsx}` met jsdom en `fake-indexeddb`.
- `npm run fixtures` genereert de synthetische bestanden in `tests/fixtures/` opnieuw.
- De tests dekken onder meer: OOXML-import/export-round-trip, ZIP-beveiliging (path traversal, macro's), PDF, RTF, TXT, WRDPRO, bestandsservice, verzendlijsten (CSV/XLSX), Hunspell, grammatica, editoracties (stijlen, pagina-einde, tabel, inhoudsopgave, velden, commentaar, wijzigingen), IndexedDB, sjablonen, ontwerpstijlen, toegankelijkheid, AI-validatie en foutafhandeling, diff, thesaurus, URL-sanitatie en paginageometrie.

Zie [TESTING.md](TESTING.md) voor wat wél en niet is gecontroleerd.

## Native apps (Tauri)

De frontend detecteert Tauri via `window.__TAURI_INTERNALS__` (`isTauri()` in `fileIO.ts`). In Tauri gebruikt de app de dialoogplugin en twee eigen Rust-commando's:

- `read_binary_file(path) -> Vec<u8>` (max. 200 MB, alleen reguliere bestanden);
- `save_binary_file(path, data)` (max. 300 MB, maakt bovenliggende mappen aan).

De webview krijgt via `src-tauri/capabilities/default.json` alleen `core:default`, `dialog:allow-open` en `dialog:allow-save`. De CSP in `src-tauri/tauri.conf.json` staat alleen eigen bronnen, lokale devserver, IPC en HTTPS-verkeer (voor de optionele AI-provider) toe. De map `src-tauri/gen/android/` bevat het gegenereerde Gradle-project (inclusief de release-keystore en `keystore.properties`), `src-tauri/windows/installer.nsi` en `installer.wxs` zijn de scripts voor de NSIS- en MSI-installer, `public/downloads/` bevat de downloadkopieën voor de site en `release/windows/` en `release/android/` bevatten de gebouwde bestanden. Zie [TAURI_BUILD.md](TAURI_BUILD.md).

## Bekende beperkingen in de code

- De live editor splitst geen tabellen of extreem grote blokken over pagina's; PDF en DOCX doen dat wel.
- De lokale thesaurus is een beperkte lijst met veelvoorkomende woorden.
- De grammaticacontrole gebruikt regels (spaties, leestekens, dubbele woorden, hoofdletters), geen volwaardige taalparser.
- De optionele AI-client gaat uit van het OpenAI `chat/completions`-formaat.
- `mammoth` staat in de afhankelijkheden maar wordt niet gebruikt; de DOCX-import is een eigen parser.
- De RTF-import ondersteunt veelvoorkomende constructies (alinea's, opmaak, lijsten, tabellen in basisvorm, Unicode) maar niet elk RTF-commando.
