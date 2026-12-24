# DOCX-compatibiliteitsrapport

Dit rapport beschrijft hoe OpenWrite Office Open XML (`.docx`) leest en schrijft, welke beperkingen gelden en hoe dit is getest.

> **Verificatiestatus**
>
> - De import en export zijn geautomatiseerd getest met **synthetische OOXML-fixtures** en met round-trip-tests (import → bewerken → export → opnieuw importeren). Alle 51 tests slagen.
> - Er was in de ontwikkelomgeving **geen Microsoft Word, geen LibreOffice en geen Word Online** beschikbaar. Er is dus **niet** vastgesteld hoe echte Word- of LibreOffice-installaties de geëxporteerde bestanden openen. De OOXML-structuur volgt de specificatie (namenruimten, relaties, content types), maar praktijktests met die programma's worden aanbevolen.
> - De app zelf stelt na elke export een **compatibiliteitsrapport** op (zichtbaar via **Help → DOCX-compatibiliteitsrapport** en te downloaden als Markdown).

## Pakketstructuur

De export gebruikt de `docx`-bibliotheek (9.19) en schrijft een echt OOXML-pakket (ZIP). Afhankelijk van de inhoud bevat het pakket:

| Onderdeel | Inhoud |
| --- | --- |
| `[Content_Types].xml` | Overschrijvingen voor document, stijlen, nummering, instellingen, noten, kop-/voetteksten, afbeeldingen en documenteigenschappen. |
| `_rels/.rels` | Relaties naar het hoofddocument en de eigenschappen. |
| `word/document.xml` | Hoofdtekst met `<w:body>` en `<w:sectPr>` (paginagrootte, marges, kolommen, randen). |
| `word/styles.xml` | Alinea- en tekenstijlen, inclusief eigen stijlen uit de stijlenlijst. |
| `word/numbering.xml` | Nummering en opsommingen. |
| `word/settings.xml` | Instellingen, o.a. compatibiliteitsmodus en spellings-/grammaticavlaggen. |
| `word/_rels/document.xml.rels` | Relaties naar stijlen, nummering, noten, kop-/voetteksten, afbeeldingen en hyperlinks. |
| `word/header*.xml`, `word/footer*.xml` | Standaard-, eerste-pagina- en even-pagina-kop-/voetteksten. |
| `word/footnotes.xml`, `word/endnotes.xml` | Voet- en eindnoten. |
| `word/media/*` | Ingesloten afbeeldingen. |
| `docProps/core.xml`, `docProps/app.xml` | Titel, auteur, onderwerp, trefwoorden, datums en toepassingsnaam. |

Bij een **round-trip** (DOCX importeren en weer exporteren) worden niet-ondersteunde onderdelen uit het bronbestand die als `preservedParts` zijn bewaard, waar mogelijk teruggezet. Onbekende relaties en inhoud worden nooit uitgevoerd.

## Wat de import ondersteunt

| Onderdeel | Ondersteuning |
| --- | --- |
| Alinea's en koppen (Heading 1–9, Title, Subtitle) | Volledig, inclusief stijlnaamomzetting naar de interne stijlen. |
| Tekstopmaak | Vet, cursief, onderstrepen, doorhalen, subscript, superscript, kleine letters, hoofdletters, kleur, markering, lettertype, lettergrootte, tekenafstand. |
| Alinea-opmaak | Uitlijning, inspringing, regelafstand, ruimte ervoor/erna, arcering, randen, tabstops, lijstniveau. |
| Lijsten | Opsommingen en genummerde lijsten via `numbering.xml`, inclusief geneste niveaus en startwaarden. |
| Tabellen | Rijen, cellen, horizontale samenvoegingen (`gridSpan`), kolombreedtes, randen, arcering, uitlijning, kopregels (`tblHeader`), verticale uitlijning en tabelstijlen. Verticale samenvoegingen (`vMerge`) worden niet ondersteund en als gewone cellen gelezen. |
| Afbeeldingen | Inline- en verankerde afbeeldingen (drawing/Blip), grootte, alt-tekst, uitlijning; Word-vormen worden waar mogelijk als tekst of vorm overgenomen. |
| Hyperlinks | Externe relaties en interne ankers (`w:hyperlink`). |
| Kop- en voetteksten | Standaard, eerste pagina en even/oneven pagina's, inclusief velden (paginanummer, totaal, datum, titel, enz.). |
| Noten | Voet- en eindnoten met verwijzingen. |
| Inhoudsopgave | Bestaande TOC-velden en TOC-resultaten worden als inhoudsopgaveblok overgenomen; op verzoek bijgewerkt. |
| Pagina-instellingen | Papierformaat, liggend/staand, marges, kolommen, sectie-einden. |
| Eigenschappen | Titel, auteur, onderwerp, trefwoorden, maker, datums. |
| Wijzigingen bijhouden | Invoegingen en verwijderingen (`w:ins`/`w:del`) worden overgenomen als gemarkeerde wijzigingen; geaccepteerd/afgewezen volgens de keuze van de gebruiker. |
| Commentaar | Word-commentaar (`comments.xml`) wordt overgenomen waar aanwezig. |

## Wat de import bewust niet doet

- **Macro's worden nooit uitgevoerd.** Een `vbaProject.bin` of ander macro-onderdeel wordt genegeerd en gemeld in het compatibiliteitsrapport.
- OLE-objecten, ActiveX, embedded uitvoerbare inhoud en externe programma-aanroepen (DDE/VELD `INCLUDETEXT` op externe paden) worden niet uitgevoerd of geladen; ze verschijnen als waarschuwing of als platte tekst.
- Lettertypen worden niet ingesloten of geïnstalleerd; de app gebruikt de lokaal beschikbare of webveilige vervanging.
- Geavanceerde Word-functies zoals inhoudsbesturingselementen (content controls), slimme kaarten, 3D-modellen, SVG-iconen, voetnootopmaak in tabellen, formuliervelden en complexe tekstomloop rond afbeeldingen worden beperkt of als tekst overgenomen. Deze verschijnen in het compatibiliteitsrapport.

## Wat de export schrijft

| Element in OpenWrite | In DOCX |
| --- | --- |
| Koppen, titel, ondertitel, citaat, bijschrift, normale tekst | Alinea's met bijbehorende stijl (Heading 1–9, Title, Subtitle, Quote, Caption, Normal, eigen stijlen). |
| Tekstopmaak | `w:rPr` met `w:b`, `w:i`, `w:u`, `w:strike`, `w:vertAlign`, `w:color`, `w:shd`, `w:rFonts`, `w:sz`, `w:spacing`. |
| Uitlijning, inspringing, regelafstand, ruimte, randen, arcering | `w:pPr`-eigenschappen. |
| Opsommingen en genummerde lijsten | `numbering.xml` met `w:numPr`. |
| Tabellen | `w:tbl` met `w:tblPr`, `w:tblGrid`, `w:tr`, `w:tc`; stijl, breedte, randen, arcering, horizontale en verticale samenvoegingen (`gridSpan`/`vMerge` via `columnSpan`/`rowSpan`) en kopregels (`tblHeader`). |
| Pagina-einde en sectie-einde | `w:br w:type="page"` en/of sectiewissel met `w:sectPr`. |
| Afbeeldingen | Inline of verankerd (`wp:inline`/`wp:anchor`) met `a:blip`, grootte, alt-tekst; uitsnede en rotatie voor zover ondersteund. |
| Hyperlinks | `w:hyperlink` met externe relatie of anker. |
| Kop-/voetteksten en paginanummers | `header*.xml`/`footer*.xml` met velden (`PAGE`, `NUMPAGES`, `DATE`, `TITLE`, enz.). |
| Voet- en eindnoten | `footnotes.xml`/`endnotes.xml` met `w:footnoteReference`/`w:endnoteReference`. |
| Inhoudsopgave | Inhoudsopgaveblok met kopjes en paginanummers (als opgemaakte tekst/veldinstructie). |
| Bronnen, citaten, bibliografie | Citaten en bibliografie als tekst in de gekozen stijl (APA, MLA, Chicago, IEEE). |
| Vergelijkingen (KaTeX) | Als tekst/OMSCHRIJVING; niet als native Word-vergelijkingsobject. |
| Grafieken | **Als tabel met de grafiekgegevens** (met waarschuwing in het rapport). |
| Vormen en pictogrammen | **Als tekst/omschrijving** of eenvoudige opmaak (met waarschuwing). Native Word-vormen worden niet gegenereerd. |
| Tekstvakken | Als omlijnde/gearceerde alinea's; niet als native tekstvak. |
| Handtekeningveld | Als tekst met een handtekeninglijn en datum. |
| Opmerkingen | Word-commentaar (`comments.xml`) waar ondersteund. |
| Wijzigingen bijhouden | `w:ins`/`w:del` in het document. |
| Watermerk | Vorm- of tekstwatermerk in de koptekst (`VML`/tekst), voor zover door de `docx`-bibliotheek ondersteund; anders als waarschuwing in het rapport. |
| Paginarand | `w:pgBorders` in `w:sectPr`. |
| Kolommen | `w:cols` in `w:sectPr`. |
| Lijnnummers | `w:lnNumType` in `w:sectPr`. |

## Bekende beperkingen en verschillen

1. **Live editor versus export.** De live editor splitst tabellen en te grote blokken niet over pagina's; de PDF- en DOCX-export doen dat wel (tabellen met herhaalde kopregel). Het aantal pagina's in de editor kan daardoor afwijken van het geëxporteerde bestand.
2. **Grafieken, vormen en pictogrammen** worden niet als native Word-objecten geëxporteerd. Ze blijven herkenbaar als tabel of tekst, maar verliezen hun interactieve of vectorkarakter. Het compatibiliteitsrapport meldt dit per exemplaar.
3. **Vergelijkingen** worden als leesbare tekst geëxporteerd, niet als Word Equation (OMML).
4. **Inhoudsopgave** is geen automatisch bijwerkbaar Word-veld in alle gevallen; de opgeslagen inhoud en paginanummers zijn zichtbaar als tekst. Werk de inhoudsopgave vóór export bij via **Verwijzingen → Inhoudsopgave bijwerken**.
5. **Lettertypen** worden niet ingesloten. Als een lettertype ontbreekt, gebruikt Word of LibreOffice een vervanger.
6. **Complexe tekstomloop** (achter/over tekst, vierkant, smal, doorlopend) wordt bij export vereenvoudigd tot inline of eenvoudig verankerd.
7. **Kolommen** worden in de editor als één doorlopende kolom getoond; de kolomindeling wordt wel in `sectPr` geëxporteerd en in PDF toegepast.
8. **Eigen stijlen** worden geëxporteerd als alineastijlen met dezelfde naam; hiërarchie en voorwaardelijke opmaak uit Word gaan deels verloren.
9. **Secties** met afwijkende kop-/voetteksten per sectie worden beperkt ondersteund (de app kent één set kop-/voetteksten per document).
10. **Geen versleutelde DOCX.** Wachtwoordbeveiliging in OpenWrite is een schrijfrechtbeperking in het eigen `.wrdpro`-formaat; bij DOCX-export wordt deze niet als Word-wachtwoord meegenomen.

## Beveiliging bij import

`validateDocxZip` in `src/lib/docx/import.ts` controleert vóór het parsen:

- geldige ZIP-signatuur en minimaal 60 MB-grens (groter wordt geweigerd);
- maximaal aantal zip-onderdelen;
- elk pad: geen absolute paden, geen stationsletters, geen `..` of `.`-segmenten, geen dubbele slashes; mapentries zijn toegestaan;
- maximale uitgepakte grootte per onderdeel en in totaal (180 MB), zodat zip-bommen worden geweigerd;
- aanwezigheid van `word/document.xml` en een Word-contenttype in `[Content_Types].xml`.

Alleen expliciet bekende onderdelen (`word/document.xml`, stijlen, nummering, noten, kop-/voetteksten, relaties, media, instellingen, commentaar) worden gelezen. Onbekende of buiten het pakket wijzende paden worden nooit naar schijf geschreven of uitgevoerd. De parser gebruikt de browser-DOMParser en vertrouwt geen XML-externe entiteiten.

## Hoe de app zelf rapporteert

Na import en export stelt de app een `CompatibilityReport` op met items per categorie (behouden, aangepast, niet ondersteund, waarschuwing). Je vindt dit rapport via **Help → DOCX-compatibiliteitsrapport** en via **Bestand → Info**. Met de knop in dat venster download je het rapport als Markdown.

## Testbewijs

- `tests/fixtures/kwartaalrapport.docx`: met de hand opgebouwd OOXML-pakket (kop, vette tekst, tabel, alinea's). De import leest alle inhoud en de tabel; de export levert opnieuw een geldig pakket op.
- `tests/fixtures/macro-test.docx`: bevat een `vbaProject.bin`-blob. De import leest de tekst en meldt de genegeerde macro.
- `tests/fixtures/path-traversal.docx`: bevat entries met `../`. De import weigert het pakket met een duidelijke fout.
- `tests/fixtures/ongeldig.docx`: tekst met een `.docx`-extensie. De import geeft een nette foutmelding.
- Round-triptest in `src/lib/__tests__/formats.test.ts`: import → bewerken (alinea toevoegen, tabelcel wijzigen) → export → opnieuw importeren, inclusief lijsten, tabel, voet- en eindnoten, kop- en voetteksten.
- Rooktest in `src/lib/docx/smoke.test.ts`: controleert de aanwezigheid van de belangrijkste pakketonderdelen en relaties.

**Niet uitgevoerd:** openen in echte Microsoft Word-versies (2016/2019/365), LibreOffice Writer, Google Docs of Word Online; printopmaak in die programma's; round-trip met door Word gemaakte bestanden met complexe inhoud (inhoudsbesturingselementen, SmartArt, OMML, SVG).
