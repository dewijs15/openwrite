# OpenWrite

Een complete, lokale en cross-platform tekstverwerker voor **Windows, Android en moderne browsers**. Gebouwd met React 18, TypeScript, Vite, Tailwind, Zustand en Tiptap. De interface is geïnspireerd op moderne tekstverwerkers, maar gebruikt volledig een eigen merk en eigen pictogrammen.

**Online gebruiken:** <https://openwrite-e8343z-preview.freebuff.site> — de gepubliceerde preview van de productiebuild (PWA, service worker en offline-cache actief). Hosting: `sites.manifest.json` + `worker/index.js` (Freebuff Sites/Cloudflare Workers); lokaal testen kan met `wrangler dev` en `wrangler.toml`.

**Native apps downloaden:** [Windows-installer (.exe)](https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_x64-setup.exe) · [Windows (.msi)](https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_x64_en-US.msi) · [losse Windows-app](https://openwrite-e8343z-preview.freebuff.site/downloads/openwrite-portable.exe) · [Android-APK (arm64)](https://openwrite-e8343z-preview.freebuff.site/downloads/OpenWrite_1.0.0_arm64.apk)

> **Eerlijke status in één oogopslag**
>
> | Onderdeel | Status |
> | --- | --- |
> | Webbrowser / PWA (desktop + mobiel) | **Werkend**. Productiebuild (`npm run build`) en devserver zijn gedraaid; de app is in een cloudbrowser gecontroleerd op mobiele breedte (360 px) en op een desktopbreedte van 1280 px (in een iframe). |
> | Windows-app (Tauri 2) | **Gebouwd, niet gedraaid**. `release/windows/OpenWrite_1.0.0_x64-setup.exe` (NSIS), `release/windows/OpenWrite_1.0.0_x64_en-US.msi` (MSI) en `release/windows/openwrite.exe` (los, x64), cross-gecompileerd op Linux. Niet ondertekend en niet op Windows gestart. |
> | Android-app (Tauri 2) | **Gebouwd, niet gedraaid**. `release/android/OpenWrite_1.0.0_arm64.apk` (arm64-v8a, release, ondertekend met eigen sleutel). Niet op een toestel of emulator geïnstalleerd. |
> | Echte Microsoft Word/LibreOffice-compatibiliteit | **Niet live getest**. De DOCX-import en -export zijn getest tegen synthetische OOXML-fixtures en round-trip-tests. Er was geen Word of LibreOffice beschikbaar. |
> | Geautomatiseerde tests | **58 tests in 6 bestanden, allemaal geslaagd** (`npm run test`). |
>
> Zie [docs/FEATURES.md](docs/FEATURES.md) voor de volledige functiematrix met beperkingen per functie.

## Belangrijkste functies

- **Startscherm**: bij het openen van de app verschijnt een startscherm zoals bij Word. Je ziet daar al je opgeslagen bestanden (met datum, woordentelling, zoeken en verwijderen), knoppen voor een nieuw leeg document, bestand openen, **downloadknoppen voor de Windows- en Android-apps** (`.exe`, `.msi` en `.apk`) en de volledige sjabloongalerij (19 ingebouwde sjablonen en eigen sjablonen). Je keert er altijd naar terug via het merk linksboven, **Bestand → Startscherm** of op mobiel **Meer → Startscherm**.
- **Editor en lint**: 11 tabbladen (Bestand, Start, Invoegen, Indeling, Verwijzingen, Verzendlijsten, Controleren, Beeld, Ontwerpen, Tekenen, Help) met werkende knoppen, sneltoetsen, linialen, contextmenu's en een statusbalk.
- **Echte A4-paginering**: de live editor toont echte pagina's met marges, kop- en voetteksten, paginanummers, watermerken, paginaranden, kolommen, lijnnummers en voetnoten. In PDF en DOCX worden grote tabellen gesplitst met herhaalde kopregels.
- **Bestanden**: altijd een nieuw bestand aanmaken met één klik op het pluspictogram, via **Bestand → Nieuw → Nieuw bestand** of met Ctrl+N. Elk nieuw bestand krijgt een eigen naam (`Nieuw document 1.wrdpro`, `Nieuw document 2.wrdpro`, …), een eigen id en wordt direct in de bibliotheek opgeslagen; het huidige document en niet-opgeslagen wijzigingen blijven bewaard. Verder: DOCX importeren en exporteren via echte Office Open XML (`word/document.xml`, relaties, stijlen, nummering, noten, kop-/voetteksten, instellingen), PDF (eigen vectorlayout-engine), RTF, TXT en het eigen `.wrdpro`-formaat.
- **Opmaak**: stijlen (Kop 1–9, Titel, Citaat, Bijschrift, eigen stijlen), lettertypen, kleuren, alinea-instellingen, tabstops, randen en arcering, kolommen, ontwerpthema's.
- **Objecten**: tabellen, afbeeldingen (uitlijnen, bijsnijden, rotatie, alt-tekst), vormen, grafieken, handtekeningvelden, tekstvakken, pictogrammen, symbolen, vergelijkingen (KaTeX).
- **Verwijzingen**: inhoudsopgave, voet- en eindnoten, bronnenbeheer, citaten (APA, MLA, Chicago, IEEE), bibliografie, bijschriften, kruisverwijzingen, index.
- **Verzendlijsten**: ontvangers beheren, CSV/Excel importeren, samenvoegvelden invoegen, voorbeeld bekijken en DOCX- of PDF-documenten per ontvanger als ZIP genereren.
- **Controleren**: Hunspell-spellingcontrole (Nederlands en Engels, offline), grammaticaregels, synoniemen, woordentelling, commentaar, wijzigingen bijhouden, vergelijken, toegankelijkheidscontrole.
- **Optionele AI**: standaard uit; werkt alleen met een eigen OpenAI-compatibele provider, na expliciete toestemming in de instellingen én per verzoek.
- **Lokaal en offline**: PWA met service worker en installeerbaar, IndexedDB-bibliotheek, automatisch opslaan, herstelpunten, versiegeschiedenis, eigen sjablonen, back-up en herstel.
- **Beveiliging**: wachtwoordbeveiliging (SHA-256 met zout), invoervalidatie, limieten op bestandsgrootte en uitgepakte ZIP-grootte, weigering van path-traversal, gesanitiseerde HTML-plak en nooit uitgevoerde macro's.

## Snel starten

Vereist **Node.js 20 of nieuwer** (getest met Node 24) en npm.

```bash
npm install
npm run dev        # http://localhost:3000 (bindt op 0.0.0.0)
npm run build      # typecheck + productiebuild naar dist/
npm run preview    # productiebuild bekijken op http://localhost:4173
npm run test       # 58 tests met Vitest
npm run fixtures   # testfixtures opnieuw genereren in tests/fixtures
```

De productie-PWA staat na `npm run build` in `dist/`. Zie [docs/INSTALL.md](docs/INSTALL.md) voor installatie als PWA en voor het bouwen van de Windows- en Android-app.

## Documentatie

| Document | Inhoud |
| --- | --- |
| [docs/INSTALL.md](docs/INSTALL.md) | Installatie in de browser/PWA, Windows- en Androidbuilds, probleemoplossing. |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Architectuur, mappenstructuur, datastromen en uitbreidingspunten. |
| [docs/FEATURES.md](docs/FEATURES.md) | Functiematrix: wat werkt, wat gedeeltelijk is en wat bewust ontbreekt. |
| [docs/DOCX_COMPATIBILITY.md](docs/DOCX_COMPATIBILITY.md) | Wat er bij DOCX-import en -export wordt ondersteund en welke beperkingen gelden. |
| [docs/TAURI_BUILD.md](docs/TAURI_BUILD.md) | Windows- en Androidbuilds met Tauri 2, inclusief vereisten en commando's. |
| [docs/TESTING.md](docs/TESTING.md) | Teststrategie, dekkingscategorieën, fixtures en wat niet geautomatiseerd is getest. |

## Schermafbeeldingen

Startscherm op mobiel (nieuw, nog geen bestanden):

![Startscherm mobiel](docs/screenshots/startscherm-mobiel.png)

Sjabloongalerij op mobiel:

![Sjablonen mobiel](docs/screenshots/startscherm-sjablonen-mobiel.png)

Startscherm op desktop (1280 px, verkleind weergegeven):

![Startscherm desktop](docs/screenshots/startscherm-desktop-small.png)

Mobiele weergave (360 px, welkomstdocument):

![Mobiele weergave](docs/screenshots/mobile-welkom.png)

Mobiel lint (Start) als bottom sheet:

![Mobiel lint](docs/screenshots/mobile-start.png)

Desktopoverzicht (1280 px, verkleind weergegeven in de cloudbrowser):

![Desktopoverzicht](docs/screenshots/desktop-overview-small.png)

Afdrukvoorbeeld:

![Afdrukvoorbeeld](docs/screenshots/desktop-printpreview-small.png)

## Projectstructuur

```
src/
  App.tsx                 Hoofdcomponent: thema, sneltoetsen, autosave, responsive schakelaar
  components/             TopBar, Ribbon, EditorCanvas, zijbalken, FileMenu, MobileApp, ModalHost, StartScreen
  components/modals/      Alle dialogen (Basis, Opmaak, Verwijzingen, Tools)
  lib/                    Acties, paginering, opslag, bestandsformaten, DOCX, PDF, RTF, AI, spelling…
  lib/__tests__/          Vitest-tests
  store/useAppStore.ts    Zustand-store en pakketnormalisatie
  styles/index.css        Volledig eigen ontwerpsysteem (licht/donker, lint, pagina's, mobiel)
  types.ts                Alle gedeelde TypeScript-typen
public/                   Manifest, service worker, pictogrammen, Hunspell-woordenlijsten, downloads/ (installatiebestanden)
src-tauri/                Tauri 2-broncode (Rust, configuratie, capabilities, pictogrammen)
src-tauri/windows/        NSIS-script voor de Windows-installer
src-tauri/gen/android/    Gegenereerd Android-project (Gradle, Kotlin, release-keystore)
release/                  Gebouwde Windows- en Android-bestanden
scripts/                  Fixture- en pictogramgeneratoren
tests/fixtures/           Synthetische testbestanden
docs/                     Documentatie
```

## Beveiliging en privacy

- Alle documenten, herstelpunten, versies en sjablonen blijven lokaal (IndexedDB/localStorage). Er is geen account, server of telemetrie.
- DOCX-import weigert pakketten groter dan 60 MB, te veel onderdelen, te grote uitgepakte inhoud en onveilige paden (`..`, absolute paden). Alleen bekende onderdelen worden gelezen; er wordt niets naar schijf geëxtraheerd.
- Ingesloten HTML wordt gesanitiseerd; koppelingen staan alleen `http(s)`, `mailto` en `tel` toe.
- **Macro's worden nooit uitgevoerd.** Een `vbaProject.bin` in een DOCX wordt genegeerd en gemeld in het compatibiliteitsrapport.
- De AI-module verstuurt pas tekst na inschakelen, configureren, toestemming in de instellingen én een aparte bevestiging per verzoek. De API-sleutel staat alleen lokaal in de browser.
- Wachtwoordbeveiliging is een schrijfrechtbeperking met SHA-256-hash en zout; het is **geen** versleuteling van het bestand.

## Licentie en merken

Dit is een onafhankelijk project. Microsoft Word en LibreOffice zijn merken van hun respectieve eigenaren; er zijn geen logo's, sjablonen of handelsmerken van derden gebruikt.
