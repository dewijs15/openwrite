# Functiematrix en status

Legenda: **Werkt** = geïmplementeerd en aantoonbaar werkend (getest of in de browser waargenomen) · **Werkt, beperkt** = werkt met de genoemde beperking · **Gebouwd, niet gedraaid** = gecompileerd maar niet gestart · **Broncode gereed** = geschreven maar niet in deze omgeving gebouwd/gedraaid · **Niet aanwezig** = bewust niet geïmplementeerd.

## Platformen

| Platform | Status | Toelichting |
| --- | --- | --- |
| Webbrowser (desktop) | **Werkt** | Devserver en productiebuild; desktoplayout gecontroleerd op 1280 px. |
| Webbrowser (mobiel) | **Werkt** | Mobiele schil onder 820 px; gecontroleerd op 360 × 694 px. |
| PWA (installeerbaar + offline) | **Werkt** | Manifest, service worker en pictogrammen aanwezig; service worker alleen in productiebuild. Offline werking niet in de browser getest (zie TESTING.md). |
| Windows (Tauri 2) | **Gebouwd, niet gedraaid** | `release/windows/`: NSIS-installer, MSI-installer (gemaakt met wixl) en losse `openwrite.exe` (x64), cross-gecompileerd op Linux. Niet ondertekend en niet op Windows gestart; de MSI controleert WebView2 niet. |
| Android (Tauri 2) | **Gebouwd, niet gedraaid** | `release/android/OpenWrite_1.0.0_arm64.apk` (arm64-v8a, release, ondertekend met eigen sleutel). Niet op een toestel of emulator geïnstalleerd. |

## Bestand en opslag

| Functie | Status | Toelichting |
| --- | --- | --- |
| Startscherm met bestanden en sjablonen | **Werkt** | Verschijnt bij het opstarten en is altijd te openen via het merk (desktop en mobiel), **Bestand → Startscherm**, mobiel **Meer → Startscherm** of de PWA-snelkoppeling. Toont recente bestanden met zoeken, datum, woordentelling, openen en verwijderen; knoppen voor nieuw leeg document en bestand openen; downloadknoppen voor de Windows- en Android-app (`.exe`, `.msi`, `.apk`, niet in de native app zelf); 8 snelle sjablonen en de volledige sjabloongalerij (19 ingebouwde en eigen sjablonen). Gedeeld met 4 geautomatiseerde tests. |
| Nieuw bestand (altijd een nieuw, apart bestand) | **Werkt** | Plusknop in de topbalk (desktop en mobiel), **Bestand → Nieuw → Nieuw bestand**, mobiel **Meer → Nieuw bestand**, Ctrl+N en de PWA-snelkoppeling. Elke aanroep maakt een uniek genoemd bestand (`Nieuw document 1.wrdpro`, `Nieuw document 2.wrdpro`, …) met eigen id en slaat het direct op in de bibliotheek. Niet-opgeslagen wijzigingen van het huidige document worden eerst bewaard; bestaande bestanden blijven staan. Gedeeld met een geautomatiseerde test. |
| Nieuw, openen, opslaan, opslaan als, kopie opslaan | **Werkt** | Lokale bibliotheek (IndexedDB) plus bestandsdialoog/download. |
| Recente documenten | **Werkt** | Gesorteerd op laatst gewijzigd. |
| Automatisch opslaan | **Werkt** | Interval instelbaar (standaard 15 s); schrijft herstelpunt en slaat opgeslagen documenten stil bij. |
| Herstelpunten en crashherstel | **Werkt** | Bij opnieuw starten na niet-opgeslagen wijzigingen verschijnt de herstelvraag. |
| Versiegeschiedenis | **Werkt** | Per opgeslagen document; versies bekijken, terugzetten en verwijderen. |
| Sjablonen (ingebouwd) | **Werkt** | Meerdere categorieën: brieven, cv, rapport, factuur, projectplan, enz. |
| Eigen sjablonen | **Werkt** | Huidig document opslaan als sjabloon en verwijderen. |
| DOCX importeren/exporteren | **Werkt, beperkt** | Echte OOXML; zie [DOCX_COMPATIBILITY.md](DOCX_COMPATIBILITY.md). Niet tegen echt Word/LibreOffice getest. |
| PDF exporteren | **Werkt** | Eigen vectorlayoutengine; meerdere pagina's, liggend, marges, kop-/voetteksten. |
| RTF importeren/exporteren | **Werkt, beperkt** | Veelvoorkomende RTF-constructies; geen volledige RTF-specificatie. |
| TXT importeren/exporteren | **Werkt** | UTF-8. |
| `.wrdpro` (eigen formaat) | **Werkt** | JSON-pakket met alle documentgegevens. |
| Afdrukken | **Werkt** | Afdrukvoorbeeld; afdrukken verloopt via de gegenereerde PDF en het afdrukdialoog van de browser. |
| Delen | **Werkt** | Web Share API waar beschikbaar, anders download. |
| Bestanden naar het venster slepen | **Werkt** | Opent `.wrdpro`, `.docx`, `.rtf`, `.txt`; afbeeldingen worden in de editor ingevoegd. Niet in de cloudbrowser getest. |
| Beveiligen met wachtwoord | **Werkt, beperkt** | SHA-256 met zout; schrijfrechtbeperking in `.wrdpro`, **geen versleuteling** en geen DOCX-wachtwoord. |

## Editor en opmaak

| Functie | Status | Toelichting |
| --- | --- | --- |
| Rijke tekstopmaak (vet, cursief, onderstrepen, doorhalen, sub/superscript, kleur, markering, lettertype, grootte) | **Werkt** | Tiptap-extensies en eigen lint. |
| Alinea-opmaak (uitlijning, inspringing, regelafstand, ruimte, randen, arcering, tabstops) | **Werkt** | Dialogen en directe knoppen. |
| Stijlen (Kop 1–9, Titel, Ondertitel, Citaat, Bijschrift, Normaal, eigen stijlen) | **Werkt** | Stijlenlijst, stijleditor en ontwerppresets. |
| Live A4-paginering | **Werkt, beperkt** | Echte paginavellen, marges, keep-with-next, pagina-/sectie-einden. Grote blokken en tabellen worden in de editor niet over pagina's gesplitst. |
| Weergaven: Afdruk, Web, Concept, Leesmodus, Focusmodus | **Werkt** | Eigen weergavemodi; lees- en focusmodus verbergen het lint. |
| Enkelvoudige paginaweergave / doorlopende weergave | **Werkt** | `viewLayout` enkele pagina (met paginanavigatie) of doorlopende stapel. |
| Linialen, raster, zoom (40–250%), passend maken, volledig scherm | **Werkt** | Statusbalk en Beeld-tab. |
| Kolommen | **Werkt, beperkt** | In te stellen en geëxporteerd naar DOCX/PDF; de live editor toont één kolom. |
| Kop- en voetteksten (standaard, eerste pagina, even pagina's) | **Werkt** | Mini-editor in de dialoog; velden zoals paginanummer en totaal. |
| Watermerk, paginarand, paginakleur, lijnnummers | **Werkt** | Live op de vellen, in afdrukvoorbeeld en export. |
| Tabellen | **Werkt** | Invoegen, rijen/kolommen, cellen samenvoegen en splitsen, stijl, arcering, randen, kopregel, breedte. |
| Afbeeldingen | **Werkt** | Invoegen vanaf apparaat, slepen, plakken; grootte, rotatie, doorschijnendheid, uitsnede, tekstomloop, alt-tekst. |
| Vormen, grafieken, handtekeningveld | **Werkt, beperkt** | Live en in PDF als vector/tekst; DOCX-export vereenvoudigt ze (tabel/tekst). |
| Tekstvakken | **Werkt, beperkt** | Live en in PDF; DOCX-export als omlijnde alinea's. |
| Symbolen en pictogrammen | **Werkt** | Symbolenlijst en Lucide-pictogrammen. |
| Vergelijkingen | **Werkt, beperkt** | Weergave met KaTeX; DOCX-export als tekst. |
| Opmaak kopiëren/plakken (format painter) | **Werkt** | In het lint. |
| Zoeken en vervangen | **Werkt** | Zoekbalk met markering, hoofdlettergevoelig, vooruit/achteruit, vervangen en alles vervangen. |
| Sneltoetsen | **Werkt** | Ctrl/Cmd+S, Shift+S, O, N (nieuw bestand), P, F, H, K, Shift+G, Shift+V (plakken zonder opmaak), Ctrl+Enter (pagina-einde), Ctrl+/−/0 (zoom), F7 (spelling), F1/Ctrl+/ (sneltoetsen), Alt+F (Bestand), Esc. |

## Verwijzingen en verzendlijsten

| Functie | Status | Toelichting |
| --- | --- | --- |
| Inhoudsopgave invoegen en bijwerken | **Werkt** | Neemt koppen met paginanummers over; bijwerken na paginering. |
| Voet- en eindnoten | **Werkt** | Invoegen, bewerken, verwijderen; nummering en weergave onderaan de pagina; export naar DOCX en PDF. |
| Bronnenbeheer | **Werkt** | Boek, artikel, website, rapport; toevoegen, bewerken, verwijderen. |
| Citaten en bibliografie | **Werkt** | Stijlen APA, MLA, Chicago en IEEE. |
| Bijschriften (afbeelding, figuur, tabel, formule, listing) | **Werkt** | Automatische nummering. |
| Kruisverwijzingen | **Werkt** | Verwijzing naar bijschriften en koppen. |
| Index | **Werkt** | Trefwoorden markeren, indexblok invoegen/bijwerken. |
| Verzendlijsten: ontvangers beheren | **Werkt** | Handmatig, voorbeeldontvangers, CSV (komma/puntkomma/tab) en Excel (.xlsx/.xls). |
| Samenvoegvelden invoegen en voorbeeld bekijken | **Werkt** | «Veldnaam»-knopen; voorbeeld per ontvanger. |
| Samenvoegen naar DOCX/PDF | **Werkt** | ZIP met één bestand per ontvanger; gegenereerd met name en ontvanger in de bestandsnaam. |
| E-mail verzenden vanuit verzendlijsten | **Niet aanwezig** | De app verstuurt zelf geen e-mail. |

## Controleren en samenwerken

| Functie | Status | Toelichting |
| --- | --- | --- |
| Spellingcontrole | **Werkt** | Echte Hunspell-woordenlijsten (nl_NL, en_US, en_GB), offline; persoonlijke woordenlijst en negeerlijst; automatische rode golven. |
| Grammaticacontrole | **Werkt, beperkt** | Lokale regels (dubbele spaties, leestekens, dubbele woorden, hoofdletters, kleine “ik”). Geen volwaardige taalparser. |
| Synoniemen (thesaurus) | **Werkt, beperkt** | Ingebouwde offline lijst met veelvoorkomende Nederlandse en Engelse woorden. |
| Woordentelling | **Werkt** | Woorden, tekens met/zonder spaties, alinea's, pagina's, leestijd. |
| Commentaar | **Werkt** | Toevoegen bij selectie, alle commentaar bekijken, navigeren, oplossen/heropenen, verwijderen. |
| Wijzigingen bijhouden | **Werkt** | Invoegingen en verwijderingen markeren; accepteren of afwijzen; import/export in DOCX. |
| Documenten vergelijken | **Werkt, beperkt** | Woord-voor-woordvergelijking op platte tekst tegen een gekozen bestand. |
| Toegankelijkheidscontrole | **Werkt** | Automatische regels voor alt-tekst, koppen, tabellen, links, contrast, titel en taal. Geen vervanging voor handmatige tests. |
| Echt gelijktijdig samenwerken | **Niet aanwezig** | Geen server, account of realtime-synchronisatie. |

## Optionele AI

| Functie | Status | Toelichting |
| --- | --- | --- |
| Herschrijven, samenvatten, inkorten, uitbreiden, toon, ideeën, structuur, koppen, vertalen, spelling/grammatica verbeteren, vragen over het document | **Werkt** | Alleen via een eigen OpenAI-compatibele provider. |
| Toestemming en privacy | **Werkt** | Standaard uit; toestemming in instellingen én per verzoek; tekst wordt alleen dan verstuurd. |
| Ingebouwde AI-sleutel of gratis AI | **Niet aanwezig** | Bewust niet: de gebruiker levert eigen URL, model en sleutel. |
| Echte provideraanroep getest | **Nee** | Alleen met gemockte `fetch` getest. |

## Toegankelijkheid en UX

| Functie | Status | Toelichting |
| --- | --- | --- |
| Licht/donker/systeemthema | **Werkt** | Ook `theme-color` voor de browserbalk. |
| UI-schaal (90–125%) en beweging verminderen | **Werkt** | Instellingen. |
| Toetsenbordnavigatie in lint, menu's en modals | **Werkt** | Popovers sluiten met Escape; modals vangen Tab op. |
| Schermlezerlabels | **Werkt** | Knoppen en velden hebben Nederlandse `aria-label`s; documentgebied is gelabeld. |
| Responsief ontwerp | **Werkt** | Desktop boven 820 px, mobiele schil daaronder. |

## Bewust niet aanwezig

- Microsoft Word-macro's, ActiveX, OLE en add-ins uitvoeren of maken.
- Volledige Word-compatibiliteit voor inhoudsbesturingselementen, SmartArt, 3D-modellen, native Word-vergelijkingen en native Word-grafieken.
- Versleutelde documenten of digitale ondertekening met certificaten.
- E-mailverzending, cloudopslag, accounts, realtime samenwerking en telemetrie.
- Ingebouwde AI zonder eigen provider.
