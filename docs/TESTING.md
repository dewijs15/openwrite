# Testrapport en teststrategie

## Samenvatting

| Controle | Resultaat |
| --- | --- |
| `npm run typecheck` (`tsc -b --pretty false`) | Geslaagd (0 fouten). |
| `npm run test` (Vitest, 6 bestanden) | **58 tests geslaagd, 0 mislukt.** |
| `npm run build` (`tsc -b && vite build`) | Geslaagd; productiebestanden in `dist/`. |
| Devserver + cloudbrowser (mobiel, 360 × 694 px) | App rendert; lint-sheet, spellingdialoog en statusbalk gecontroleerd. |
| Desktoplayout (1280 × 760 px in iframe) | 11 linttabbladen, beide zijbalken, 2 paginavellen, statusbalk; Bestand-backstage, tabwissel, spellingdialoog en afdrukvoorbeeld (2 pagina's) gecontroleerd. |
| Echte Microsoft Word / LibreOffice | **Niet uitgevoerd** (niet beschikbaar in deze omgeving). |
| Native Windows- en Androidbuild | **Gebouwd, niet gedraaid**: Windows x64 (NSIS-installer, MSI en losse `.exe`) en Android arm64 (ondertekende APK). Niet op Windows of Android gestart; `cargo test` niet gedraaid. |

## Tests draaien

```bash
npm run fixtures     # eenmalig of na wijzigingen in scripts/generate-fixtures.mjs
npm run test         # alle tests eenmalig
npm run test:watch   # watchmodus
npx vitest run src/lib/__tests__/formats.test.ts   # één bestand
```

De testomgeving gebruikt `jsdom`, `fake-indexeddb/auto` en `@testing-library/jest-dom` (zie `src/test/setup.ts`). De Hunspell-woordenlijsten worden in de tests rechtstreeks uit `node_modules/dictionary-nl` gelezen; in de app uit `public/dictionaries/`.

## Tests per categorie

### 1. DOCX-import van synthetische fixtures — `src/lib/__tests__/formats.test.ts`

- `kwartaalrapport.docx`: kop (Heading 1), vette tekst, tabel met drie rijen, euroteken, alinea's en documenteigenschappen worden correct gelezen.
- `leeg.docx`: geldig leeg document levert een geldige lege documentstructuur op.
- `macro-test.docx`: tekst wordt gelezen, macro-onderdeel wordt gemeld en **niets wordt uitgevoerd**.
- `path-traversal.docx`: pakket met `../`-paden wordt geweigerd met een duidelijke fout.
- `ongeldig.docx`: tekst met `.docx`-extensie geeft een nette DOCX-fout.

### 2. DOCX-round-trip — `formats.test.ts`

- Import → bewerken (alinea toevoegen, tabelcel wijzigen) → export → opnieuw importeren.
- Gecontroleerd: koppen, vette/cursieve tekst, opsomming, genummerde lijst, tabel, pagina-einde, uitlijning, speciale tekens, voet- en eindnoten, kop- en voetteksten.
- De export bevat `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, `word/styles.xml`, `word/numbering.xml`, `word/settings.xml`, `word/_rels/document.xml.rels`, noten-, kop- en voettekstonderdelen; `document.xml` bevat echte WordprocessingML (`w:tbl`, `w:t`).
- De kwartaalrapport-fixture wordt opnieuw geëxporteerd en geïmporteerd; het compatibiliteitsrapport bevat items.

### 3. PDF-export — `formats.test.ts`

- Geldige `%PDF-`-header, `%%EOF`, meerdere pagina's, bestandsnaam `.pdf`.
- Liggende pagina met aangepaste marges (inclusief ontbrekende header/footer-waarden) faalt niet.

### 4. RTF en TXT — `formats.test.ts`

- RTF-import uit fixture: koppen, vet, euroteken (`\u8364?`) en alinea's.
- RTF-export → opnieuw importeren; niet-ASCII wordt als `\u…?` geëscaleerd.
- TXT-import/export met tabs, euroteken en accenten.

### 5. WRDPRO en bestandsservice — `formats.test.ts`

- Serialiseren en parsen van `.wrdpro`; ongeldige inhoud wordt geweigerd.
- `parseOpenedFile` herkent RTF, DOCX en TXT; onbekende extensies (`.exe`) worden geweigerd.
- Bestandsnaamhelpers (`baseName`, `withExtension`).

### 6. Samenvoegen — `src/lib/__tests__/features.test.ts`

- Kolomaliassen en lege ontvangers.
- CSV-fixture met puntkomma's; kommagescheiden CSV met aanhalingstekens en nieuwe regels.
- Echt XLSX-werkblad maken en uitlezen.
- Samenvoegvelden vervangen, pakket personaliseren (origineel blijft ongewijzigd), CSV-export en herimport.

### 7. Thesaurus — `features.test.ts`

- Synoniemen vinden, hoofdletterongevoelig, onbekende en lege woorden geven een lege lijst.

### 8. Vergelijken (diff) — `features.test.ts`

- Toevoegingen/verwijderingen, reconstructie van oude en nieuwe tekst, identieke tekst, afkapping bij zeer grote tekst en hunk-groepering.

### 9. Toegankelijkheid — `features.test.ts`

- Ontbrekende alt-tekst (fout), overgeslagen kopniveau, vage linktekst.
- Net document met beschrijvende alt-tekst geeft geen alt-fout.

### 10. AI-module — `features.test.ts`

- Configuratievalidatie: uitgeschakeld, onveilige `http://`-URL, lokale `http://localhost` toegestaan, ontbrekende sleutel/model.
- Promptopbouw voor herschrijven, vraag stellen en vertalen.
- `runAiAction` met gemockte `fetch`: juiste URL, POST, Authorization-header, model en berichten; antwoord wordt getrimd.
- Foutafhandeling: 401, 429 en netwerkfout geven begrijpelijke meldingen.

### 11. Sjablonen, presets en hulpfuncties — `features.test.ts`

- Elk ingebouwd sjabloon bouwt een geldig pakket; onbekend id geeft `null`.
- Ontwerpstijlen per preset; `applyDesignPreset` werkt zonder fouten.
- `sanitizeUrl` blokkeert `javascript:`, `data:` en `vbscript:`.
- Paginageometrie (A4/papier, liggend, marges, lijnen schatten).
- Citaten en bibliografieën in meerdere stijlen.

### 12. Lokale opslag (IndexedDB) — `src/lib/__tests__/storage.test.ts`

- Documenten bewaren, sorteren op laatst gewijzigd, bijwerken, lezen en verwijderen.
- Herstelpunten bewaren, schoon markeren en wissen.
- Versiegeschiedenis per document, verwijderen van een versie.
- Eigen sjablonen bewaren en verwijderen.
- Een pakket uit de bibliotheek exporteren naar DOCX en terug importeren.
- Nieuw bestand: `createNewFileAction()` maakt bij elke aanroep een nieuw bestand (`Nieuw document 1.wrdpro`, `Nieuw document 2.wrdpro`, `Nieuw document 3.wrdpro`), met eigen id en direct opgeslagen. Het vorige concept en latere wijzigingen blijven bewaard; echte bestanden worden nooit overschreven. Ook getest: `nextNewDocumentName` in `formats.test.ts`.

### 13. Tiptap-editorschema — `src/lib/__tests__/editor.test.ts`

- Alle extensies laden, inclusief tabel, tabelrij, tabelcel, tabelkop, lijsten, samenvoegveld, veld, nootverwijzing, vorm/grafiek, vergelijking, inhoudsopgave en pagina-einde. (Deze test ving een ontbrekende `TableRow`-extensie die de app anders bij het starten liet crashen.)
- Inhoud invoegen en teruglezen.

### 14. Hunspell-spelling — `editor.test.ts`

- Echte Nederlandse woordenlijst: `huis` en `De` correct, `huiz` fout met suggesties.
- `findSpellingIssues` in de editor: fout gevonden met positie en suggesties; eigen woorden en negeerlijst laten het woord weg.

### 15. Grammaticaregels — `editor.test.ts`

- Dubbele spatie, spatie vóór leesteken, ontbrekende spatie na leesteken, dubbel woord, kleine `ik` en hoofdletter aan het begin van een zin.
- Posities liggen binnen het document; nette zinnen geven geen valse positieven (behalve het hoofdletterthema).

### 16. Editoracties — `editor.test.ts`

- Stijl toepassen via `applyStyleById` (alinea wordt kop, `wrdStyle` en selectie in de store kloppen).
- Pagina-einde, veld, tabel (2 × 3) en inhoudsopgave invoegen; inhoudsopgave bijwerken en koppenoverzicht. (Deze test ving een fout waarbij een tweede `insertContent` in dezelfde chain het zojuist ingevoegde pagina-einde of de inhoudsopgave verving.)
- Commentaar toevoegen op een selectie: commentaar in de store, tekst gemarkeerd met de commentaarmark.
- Wijzigingen bijhouden in-/uitschakelen en accepteren zonder sporen.

### 17. Startscherm — `src/lib/__tests__/startscreen.test.tsx`

- Recente bestanden: het startscherm toont "Welkom terug", de bestandskaart met naam, datum en woordentelling; klikken opent het bestand uit de bibliotheek en sluit het startscherm.
- Lege toestand: "Begin met schrijven" en "Nog geen bestanden"; schakelen naar **Sjablonen** toont de galerij met zoekveld en sjablonen (Zakelijk rapport, Curriculum vitae); terug naar **Start** toont weer het overzicht.
- **Nieuw leeg document** maakt `Nieuw document 1.wrdpro` aan, sluit het startscherm en bewaart het bestand in de bibliotheek.
- **Sjablonen kiezen** en een sjabloon aanklikken (Factuur) opent dat sjabloon als nieuw document en sluit het startscherm.

### 18. Rooktest — `src/lib/docx/smoke.test.ts`

- Bestond al en draait mee: OOXML-pakket round-trip en PDF met meerdere pagina's.

## Fixtures

`npm run fixtures` voert `scripts/generate-fixtures.mjs` uit en schrijft:

| Bestand | Inhoud |
| --- | --- |
| `kwartaalrapport.docx` | Met de hand opgebouwd OOXML-pakket: Heading 1, vette run, tabel 3 × 2, alinea's, documenteigenschappen. |
| `macro-test.docx` | Geldig DOCX met een `vbaProject.bin`-blob (nooit uitgevoerd). |
| `path-traversal.docx` | DOCX met entries `../buitenmap/…` en `word/../../…`. |
| `ongeldig.docx` | Platte tekst met `.docx`-extensie. |
| `leeg.docx` | Geldig leeg document. |
| `voorbeeld.rtf` | RTF met koppen, vet, euroteken en meerdere alinea's. |
| `voorbeeld.txt` | Platte tekst met tabs. |
| `ontvangers.csv` | Drie ontvangers met puntkomma's en Nederlandse kolomkoppen. |

De fixtures zijn synthetisch. Ze zijn niet met Microsoft Word of LibreOffice gemaakt of gevalideerd.

## Handmatige browsercontroles (uitgevoerd)

De devserver (`npm run dev`, poort 3000) is via de cloudpreview in een browser met een viewport van **360 × 694 px** geopend. Daarbij is het volgende waargenomen:

- De app laadt zonder JavaScript-fouten in de console (alleen 403-meldingen voor `manifest.webmanifest` door de authenticatieproxy van de preview; dat is een eigenschap van de previewomgeving, niet van de app).
- Het welkomstdocument rendert met twee `.page-sheet`-pagina's; de editor is 932 px hoog bij zoom 41% (automatisch passend gemaakt); geen horizontale pagina-overloop.
- De mobiele schil verbergt de zijbalken bij het starten en toont de bodemnavigatie (Bestand, Start, Invoegen, Controleren, Beeld, Meer) en de statusstrip (380 woorden, pagina 1/2, 24 spelfouten, 41%).
- Tikken op **Start** opent het bottom-sheetlint met vijf groepen (Lettertype, Alinea, Stijlen, Klembord, Bewerken), 36 knoppen en zonder horizontale overloop.
- De Hunspell-woordenlijst is in de browser geladen; de spellingdialoog toonde 24 mogelijke spelfouten met suggesties (o.a. “Rebuild”, “Pro” en “Gebuild”).
- Het linttabblad **Controleren** toont de groepen Controle, Commentaar, Bijhouden en Vergelijken en beveiligen.
- **Bestand** opent de backstage met alle secties (Info, Nieuw, Openen, Recent geopend, Opslaan, Opslaan als, Kopie opslaan, Exporteren, Importeren, Afdrukken, Delen, Documenteigenschappen, Beveiligen, Herstelbeheer, Versies, Sjablonen, Instellingen, Afsluiten).
- Het **afdrukvoorbeeld** is geopend via de knop in de werkbalk: twee voorbeeldpagina's met 15 en 11 blokken, labels “Pagina 1 van 2” en “Pagina 2 van 2”.

Startscherm (gepubliceerde preview, 360 × 694 px): bij een schone start verscheen het startscherm met “Begin met schrijven”, de lege toestand “Nog geen bestanden”, de knoppen **Nieuw leeg document**, **Bestand openen** en **Sjablonen kiezen**, en acht snelle sjablonen; geen horizontale overloop. **Nieuw leeg document** sloot het startscherm en opende `Nieuw document 1` (1 pagina, 0 woorden, opgeslagen). Via het merk W heropende het startscherm met “Welkom terug”, de bestandskaart “Nieuw document 1” (datum, 0 woorden, zoekveld, teller 1) en de knop **Verder met “Nieuw document 1”**. De tab **Sjablonen** toonde de galerij met 19 sjablonen, zoekveld en categorieknoppen (Alle, Basis, Zakelijk, Persoonlijk, Brieven, Onderwijs, Marketing, Creatief, Eigen sjablonen), zonder overloop. Een klik op het sjabloon **Factuur** sloot het startscherm en opende het factuur sjabloon met de verwachte inhoud (1 pagina).

Voor de desktoplayout is in dezelfde browser een iframe van 1280 × 760 px geladen. Waargenomen: de app-shell met lint (11 tabbladen), beide zijbalken, twee paginavellen, statusbalk en zoom 80%; geen documentbrede horizontale overloop. In dat iframe is ook het startscherm gecontroleerd: zijbalk 218 px, hoofdgebied 1062 px, bestandsraster met 3 kolommen, sjablonenraster met 5 kolommen, geen overloop. **Verder met …** sloot het startscherm; het merk W heropende het; **Bestand → Startscherm** sloot de backstage en opende het startscherm. De schermafbeeldingen in `docs/screenshots/` komen hieruit (desktop is verkleind weergegeven).

## Niet geautomatiseerd of niet uitgevoerd

- **Echte bestandsdialogen en downloads in de browser**: het openen van een lokaal bestand via de systeemdialoog, het opslaan via File System Access API en het downloaden van exports zijn in de cloudbrowser niet end-to-end getest. De onderliggende conversies en serialisatie zijn wel met tests gedekt; de UI-rookcontrole van het afdrukvoorbeeld en de spellingdialoog wel.
- **PWA-installatie en offline werken**: de service worker is niet in een productiebuild in de browser getest; de manifestfetch werd in de previewproxy geblokkeerd (403). De app-shell en bestanden zijn aanwezig in `public/` en `dist/`.
- **Sleep-en-neerzetten van bestanden**, **delen** via de Web Share API, **volledig scherm** en **klembordbewerkingen** zijn niet in de browser getest.
- **Visuele controle van elke dialoog en elk linttabblad**: alleen de hierboven genoemde onderdelen en de Start- en Controleren-tabs zijn visueel of via de DOM gecontroleerd.
- **Toegankelijkheid met een echte schermlezer**: niet uitgevoerd. De ingebouwde controle controleert regels; dat is geen vervanging voor handmatige tests.
- **Prestaties en grote documenten** (duizenden pagina's, zeer grote afbeeldingen): niet gemeten.
- **Echte AI-provider**: niet aangeroepen; alleen met een gemockte `fetch` getest.
- **Windows/Android/Tauri**: de Rust-bibliotheek en apps zijn gecompileerd voor Windows x64 en Android arm64. De APK is gecontroleerd met `aapt2` en `apksigner`; de MSI met `msiinfo` en `msiextract` (zelfde exe-hash) en de NSIS-installer met `file`/`makensis`. De apps zijn **niet gestart** op Windows, Android of een emulator; de Windows-installers en de APK zijn niet in de praktijk getest. De twee Rust-unittests zijn niet gedraaid (de Linux-host mist GTK/WebKit-ontwikkelbibliotheken). Zie [TAURI_BUILD.md](TAURI_BUILD.md).
- **Microsoft Word/LibreOffice**: niet beschikbaar; zie [DOCX_COMPATIBILITY.md](DOCX_COMPATIBILITY.md).

## Gevonden en opgelost tijdens het testen

| Probleem | Oorzaak | Oplossing |
| --- | --- | --- |
| App bleef leeg bij het starten | De Tabel-extensie vereiste een `tableRow`-knoop, maar `TableRow` was niet geregistreerd. | `@tiptap/extension-table-row` toegevoegd aan `buildExtensions()`. |
| DOCX-import weigerde elk JSZip-bestand | Mapentries zoals `word/` eindigen op `/` en werden als onveilig pad gezien. | Mapentries worden overgeslagen na padcontrole; `sanitizeZipPath` blijft `..` en absolute paden weigeren. |
| PDF-export crashte bij standaardkop-/voetteksten | Een lege teksttoken werd aan `jsPDF.text('')` doorgegeven; ontbrekende `header`/`footer`-marges gaven `NaN`. | Lege tokens worden overgeslagen; marges vallen terug op standaardwaarden. |
| RTF-openen via `parseOpenedFile` faalde | RTF begint met `{\rtf`, wat als JSON werd herkend. | RTF expliciet uitgesloten van de JSON-detectie. |
| Pagina-einde en inhoudsopgave verdwenen na invoegen | Twee `insertContent`-aanroepen in dezelfde chain lieten de tweede het eerste element vervangen. | Beide acties voegen nu in één keer een array met beide knopen in. |
| Mobiel lint liep horizontaal uit het scherm | De lintgroepen gebruikten de desktop-flexindeling en een geneste `.ribbon-page`. | Mobiele CSS-overrides voor geneste pagina, groepen en knoppen. |
| Zijbalken bedekten op mobiel direct de editor | Standaardwaarde `showLeft`/`showRight` stond aan. | `MobileApp` sluit beide panelen bij het starten. |
