import type { DocJSON, DocNode, DocPackage, MarkJSON, PageSettings, StyleDef } from '../types';
import {
  DEFAULT_PAGE_SETTINGS,
  bulletList,
  createDefaultPackage,
  docField,
  h,
  listItem,
  orderedList,
  p,
  pageBreak,
  rawDoc,
  table,
  text as t,
} from './defaults';
import { getEditorOutline } from './editorUtils';

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  category: string;
  accent: string;
  build: () => DocPackage;
}

function applyAccent(pkg: DocPackage, accent: string): DocPackage {
  const styles = pkg.styles.map((s) => {
    if (s.id === 'title') return { ...s, color: accent };
    if (/^heading[1-4]$/.test(s.id)) return { ...s, color: accent };
    return s;
  });
  return { ...pkg, styles };
}

function make(id: string, name: string, description: string, category: string, accent: string, content: DocNode[], page?: Partial<PageSettings>): TemplateDef {
  return {
    id,
    name,
    description,
    category,
    accent,
    build: () => {
      const base = createDefaultPackage(`${name}.wrdpro`, rawDoc(content));
      base.metadata.title = name;
      base.metadata.subject = description;
      if (page) {
        base.pageSettings = {
          ...base.pageSettings,
          ...page,
          margins: { ...base.pageSettings.margins, ...(page.margins || {}) },
          pageBorder: { ...base.pageSettings.pageBorder, ...(page.pageBorder || {}) },
          watermark: { ...base.pageSettings.watermark, ...(page.watermark || {}) },
        };
      }
      return applyAccent(base, accent);
    },
  };
}

const ITALIC_GREY: MarkJSON[] = [{ type: 'italic' }, { type: 'textStyle', attrs: { color: '#64748b' } }];
const BOLD: MarkJSON[] = [{ type: 'bold' }];
const SMALL: MarkJSON[] = [{ type: 'fontSize', attrs: { size: 10 } }, { type: 'textStyle', attrs: { color: '#51607a' } }];

function pmNodeSize(node: DocNode): number {
  if (node.type === 'text') return (node.text || '').length;
  if (node.attrs?.type === 'docField' || node.attrs?.type === 'mergeField') return 1;
  if (node.type === 'docField' || node.type === 'mergeField' || node.type === 'noteRef' || node.type === 'citation' || node.type === 'crossRef' || node.type === 'equation' || node.type === 'iconNode' || node.type === 'image' || node.type === 'hardBreak' || node.type === 'pageBreak' || node.type === 'graphic' || node.type === 'toc' || node.type === 'indexBlock') return 1;
  return 2 + (node.content || []).reduce((sum, child) => sum + pmNodeSize(child), 0);
}

/** Build initial TOC entries without page numbers. */
function initialToc(content: DocNode[]): DocNode {
  const entries: { level: number; text: string; page?: number; pos: number }[] = [];
  let pos = 0;
  for (const node of content) {
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level) || 1;
      const text = (node.content || []).map((c) => (c.type === 'text' ? c.text || '' : '')).join('').trim();
      entries.push({ level, text: text || `Kop ${level}`, pos });
    }
    pos += pmNodeSize(node);
  }
  return { type: 'toc', attrs: { title: 'Inhoudsopgave', entries } };
}

function metaBlock(rows: [string, string][]): DocNode {
  return table([['Onderdeel', 'Gegevens'], ...rows], { header: true, style: 'striped' });
}

function totalTable(rows: [string, string][]): DocNode {
  return table([['Omschrijving', 'Bedrag'], ...rows], { header: true, style: 'accent' });
}

const reportContent = (): DocNode[] => [
  p('ZAKELIJK RAPPORT', { spaceAfter: 2 }, SMALL),
  h(1, 'Titel van het rapport'),
  p('Ondertitel of korte omschrijving van het onderzoek', { wrdStyle: 'subtitle' }),
  p('Auteur: [Naam]  ·  Organisatie: [Organisatie]  ·  Datum: [Datum]', {}, SMALL),
  p('', { spaceAfter: 10 }),
  h(2, 'Samenvatting'),
  p('Beschrijf in twee of drie alinea’s de aanleiding, de belangrijkste bevindingen en de conclusie van het rapport. Houd de samenvatting begrijpelijk voor lezers die het volledige rapport niet lezen.'),
  h(2, '1. Inleiding'),
  p('Beschrijf de context van het vraagstuk en waarom dit rapport nu nodig is. Formuleer daarna de centrale vraag en de deelvragen.'),
  bulletList([listItem('Wat is de aanleiding van dit rapport?'), listItem('Welke hoofdvraag wordt beantwoord?'), listItem('Welke afbakening geldt voor het onderzoek?')]),
  h(2, '2. Bevindingen'),
  p('Presenteer de resultaten overzichtelijk. Gebruik tabellen of grafieken wanneer cijfers een patroon laten zien.'),
  table(
    [
      ['Onderwerp', 'Resultaat', 'Toelichting'],
      ['Kwaliteit', '8,1', 'Ruim voldoende beoordeeld'],
      ['Doorlooptijd', '6 weken', 'Binnen de gestelde termijn'],
      ['Kosten', '€ 12.400', 'Binnen het budget'],
    ],
    { style: 'grid' },
  ),
  p(''),
  h(2, '3. Conclusie en aanbevelingen'),
  p('Vat de hoofdlijn samen en koppel deze aan de onderzoeksvraag. Geef daarna concrete, prioriteitsgestelde aanbevelingen.'),
  orderedList([listItem('Aanbeveling 1 — [beschrijving en eigenaar]'), listItem('Aanbeveling 2 — [beschrijving en eigenaar]'), listItem('Aanbeveling 3 — [beschrijving en eigenaar]')]),
  p(''),
  h(3, 'Bronnen'),
  p('Vermeld hier de gebruikte bronnen volgens een consistente stijl.', {}, ITALIC_GREY),
];

const cvContent = (): DocNode[] => [
  h(1, 'Voor- en achternaam'),
  p('Functietitel of professionele omschrijving', { wrdStyle: 'subtitle' }),
  p('Straatnaam 1, 1234 AB Plaats  ·  +31 6 12 34 56 78  ·  naam@email.nl  ·  linkedin.com/in/naam', {}, SMALL),
  p('', { spaceAfter: 6 }),
  h(2, 'Profiel'),
  p('Ervaren professional met aantoonbare resultaten op het gebied van [vakgebied]. Combineert analytisch inzicht met daadkracht en weet mensen en processen in beweging te krijgen.'),
  h(2, 'Werkervaring'),
  p('Functietitel — Organisatie', { spaceAfter: 0 }, BOLD),
  p('2022 – heden  ·  Plaats', {}, SMALL),
  bulletList([listItem('Verantwoordelijk voor [taak of resultaat].'), listItem('Behaalde [concreet resultaat] door [aanpak].'), listItem('Samenwerkte met [afdelingen] aan [project].')]),
  p('Functietitel — Organisatie', { spaceAfter: 0, spaceBefore: 4 }, BOLD),
  p('2019 – 2022  ·  Plaats', {}, SMALL),
  bulletList([listItem('Beschrijving van kernactiviteiten en resultaten.'), listItem('Verbeterde [proces] met [meetbaar effect].')]),
  h(2, 'Opleiding'),
  table(
    [
      ['Jaar', 'Opleiding', 'Instelling'],
      ['2015 – 2019', 'Bachelor [opleiding]', 'Naam hogeschool of universiteit'],
      ['2013 – 2015', 'Propedeuse [opleiding]', 'Naam hogeschool'],
    ],
    { style: 'minimal' },
  ),
  p(''),
  h(2, 'Vaardigheden'),
  bulletList([listItem('Vakinhoudelijk: [vaardigheid 1], [vaardigheid 2], [vaardigheid 3]'), listItem('Tools: [software], [software], [software]'), listItem('Talen: Nederlands (moedertaal), Engels (vloeiend)')]),
  h(2, 'Referenties'),
  p('Beschikbaar op verzoek.', {}, ITALIC_GREY),
];

const letterContent = (): DocNode[] => [
  p('[Naam afzender]\n[Straat en huisnummer]\n[Postcode en plaats]\n[Telefoonnummer]\n[E-mailadres]', { spaceAfter: 18 }),
  p('[Naam ontvanger]\n[Organisatie]\n[Straat en huisnummer]\n[Postcode en plaats]', { spaceAfter: 18 }),
  p('[Plaats], [datum]', { textAlign: 'right', spaceAfter: 24 }),
  p('Betreft: [onderwerp van de brief]', { spaceAfter: 18 }, BOLD),
  p('Geachte [heer/mevrouw] [achternaam],'),
  p('In de eerste alinea maakt u kennis met de lezer. Leg kort uit waarom u schrijft en waar het antwoord of besluit betrekking op heeft. Houd deze alinea bondig en helder.'),
  p('In de tweede alinea licht u uw verzoek of standpunt toe. Gebruik concrete voorbeelden of argumenten. Eén idee per alinea maakt de brief prettig leesbaar.'),
  p('In de derde alinea geeft u aan wat u van de ontvanger verwacht en binnen welke termijn. Sluit af met een vriendelijke groet.'),
  p('Ik zie uw reactie graag tegemoet.', { spaceAfter: 20 }),
  p('Met vriendelijke groet,'),
  p('', { spaceAfter: 22 }),
  p('[Naam afzender]', {}, BOLD),
  p('Bijlagen: [bijlage 1], [bijlage 2]', { spaceBefore: 16 }, SMALL),
];

const templatesList: TemplateDef[] = [
  make('leeg', 'Leeg document', 'Een schone A4-pagina om direct aan de slag te gaan.', 'Basis', '#1f3f99', [p('')]),
  make('zakelijk-rapport', 'Zakelijk rapport', 'Professioneel rapport met samenvatting, bevindingen en aanbevelingen.', 'Zakelijk', '#1f3f99', reportContent()),
  make('cv', 'Curriculum vitae', 'Overzichtelijk cv met profiel, werkervaring, opleiding en vaardigheden.', 'Persoonlijk', '#0f5f73', cvContent(), { margins: { ...DEFAULT_PAGE_SETTINGS.margins, top: 19, bottom: 19 } }),
  make('sollicitatiebrief', 'Sollicitatiebrief', 'Heldere brief met adresblok, betreft-regel en drie alinea’s.', 'Brieven', '#1f3f99', [
    ...letterContent().map((n) => (n.type === 'paragraph' && n.content?.[0]?.text?.startsWith('Betreft:') ? { ...n, content: [{ type: 'text', text: 'Betreft: Sollicitatie naar de functie van [functietitel]', marks: BOLD }] } : n)),
  ]),
  make('schoolverslag', 'Schoolverslag', 'Verslag met onderzoeksvraag, aanpak, resultaten en conclusie.', 'Onderwijs', '#6d28d9', [
    h(1, 'Schoolverslag: [onderwerp]'),
    p('Naam: [Naam]  ·  Klas: [Klas]  ·  Vak: [Vak]  ·  Docent: [Docent]  ·  Datum: [Datum]', {}, SMALL),
    p('', { spaceAfter: 8 }),
    h(2, 'Inleiding'),
    p('Waar gaat dit verslag over en waarom heb je voor dit onderwerp gekozen? Beschrijf kort wat de lezer kan verwachten.'),
    h(2, 'Onderzoeksvraag'),
    p('Wat wil je precies te weten komen? Formuleer één duidelijke hoofdvraag en eventueel een paar deelvragen.', { shading: '#f5f3ff', border: true, borderColor: '#ddd6fe' }),
    h(2, 'Aanpak'),
    orderedList([listItem('Wat heb je voorbereid?'), listItem('Welke stappen heb je uitgevoerd?'), listItem('Welke materialen of bronnen heb je gebruikt?')]),
    h(2, 'Resultaten'),
    p('Beschrijf wat je hebt gevonden. Gebruik cijfers, voorbeelden of een tabel om je resultaten te onderbouwen.'),
    table([['Deelvraag', 'Antwoord', 'Bron'], ['Deelvraag 1', '[kort antwoord]', '[bron]'], ['Deelvraag 2', '[kort antwoord]', '[bron]']], { style: 'grid' }),
    p(''),
    h(2, 'Conclusie'),
    p('Geef antwoord op de hoofdvraag. Klopt je verwachting? Welke nieuwe vragen kwamen naar voren?'),
    h(2, 'Bronnenlijst'),
    bulletList([listItem('[Achternaam, A.] ([jaar]). Titel van de bron. Uitgever.'), listItem('[Website/organisatie]. (z.d.). Titel van de pagina. Geraadpleegd op [datum], van [URL]')]),
  ]),
  make('onderzoeksverslag', 'Onderzoeksverslag', 'Uitgebreid verslag met methode, resultaten, discussie en bronnen.', 'Onderwijs', '#1d4ed8', [
    p('ONDERZOEKSVERSLAG', { spaceAfter: 2 }, SMALL),
    h(1, 'Titel van het onderzoek'),
    p('Een heldere ondertitel die de vraag en doelgroep benoemt', { wrdStyle: 'subtitle' }),
    p('[Auteur]  ·  [Opleiding of organisatie]  ·  [Datum]', {}, SMALL),
    p('', { spaceAfter: 8 }),
    h(2, 'Samenvatting'),
    p('Geef in maximaal 150 woorden de vraag, methode, belangrijkste resultaten en conclusie weer.'),
    h(2, '1. Inleiding en probleemstelling'),
    p('Schets de maatschappelijke of organisatorische context. Beschrijf de kennisleemte en leid daar de hoofdvraag uit af.'),
    p('Hoofdvraag: [formuleer hier de centrale onderzoeksvraag].', { wrdStyle: 'quote' }),
    h(2, '2. Methode'),
    p('Beschrijf het onderzoeksontwerp, de onderzoekspopulatie, de meetinstrumenten en de analyseaanpak. Licht toe hoe je de betrouwbaarheid en validiteit hebt geborgd.'),
    h(2, '3. Resultaten'),
    p('Rapporteer de resultaten zonder deze al te uitgebreid te interpreteren. Verwijs naar tabellen en figuren.'),
    table(
      [
        ['Variabele', 'Gemiddelde', 'Standaardafwijking', 'N'],
        ['Tevredenheid', '7,8', '1,2', '84'],
        ['Betrokkenheid', '6,9', '1,5', '84'],
        ['Werkdruk', '5,4', '1,7', '84'],
      ],
      { style: 'grid' },
    ),
    p(''),
    h(2, '4. Discussie'),
    p('Interpreteer de bevindingen in het licht van de literatuur. Benoem beperkingen van het onderzoek en suggesties voor vervolgonderzoek.'),
    h(2, '5. Conclusie en aanbevelingen'),
    p('Beantwoord de hoofdvraag en vertaal de uitkomsten naar concrete aanbevelingen voor de praktijk.'),
    h(2, 'Literatuur'),
    p('[Auteur, A. (jaar). Titel van het werk. Uitgever.]', {}, ITALIC_GREY),
  ]),
  make('werkstuk', 'Werkstuk', 'Werkstuk met inhoudsopgave, hoofdstukken, conclusie en bronnenlijst.', 'Onderwijs', '#0f766e', (() => {
    const body: DocNode[] = [
      h(1, 'Werkstuk: [onderwerp]'),
      p('Naam: [Naam]  ·  Klas: [Klas]  ·  Begeleider: [Naam]  ·  Inleverdatum: [Datum]', {}, SMALL),
      p('', { spaceAfter: 12 }),
      h(2, 'Hoofdstuk 1 — Inleiding'),
      p('Introduceer het onderwerp en maak duidelijk waarom het relevant is. Sluit af met de vraag die in het werkstuk centraal staat.'),
      h(2, 'Hoofdstuk 2 — Theoretisch kader'),
      p('Behandel de belangrijkste begrippen en theorieën. Gebruik eigen woorden en verwijs naar je bronnen.'),
      h(3, '2.1 Kernbegrippen'),
      p('Licht de begrippen toe die nodig zijn om de centrale vraag te beantwoorden.'),
      h(3, '2.2 Eerder onderzoek'),
      p('Vat kort samen wat anderen al over dit onderwerp hebben geschreven en waar nog vragen openstaan.'),
      h(2, 'Hoofdstuk 3 — Analyse'),
      p('Pas de theorie toe op je casus of materiaal. Onderbouw elke bewering met een voorbeeld of bron.'),
      h(2, 'Hoofdstuk 4 — Conclusie'),
      p('Geef een duidelijk antwoord op de centrale vraag en reflecteer op het proces.'),
      h(2, 'Bronnenlijst'),
      bulletList([listItem('[Bron 1 — volledige verwijzing]'), listItem('[Bron 2 — volledige verwijzing]'), listItem('[Bron 3 — volledige verwijzing]')]),
    ];
    return [body[0], body[1], initialToc(body), ...body.slice(2)];
  })(), { margins: { ...DEFAULT_PAGE_SETTINGS.margins, left: 30, right: 30 } }),
  make('projectplan', 'Projectplan', 'Projectplan met doel, afbakening, planning, deliverables en risico’s.', 'Zakelijk', '#b45309', [
    p('PROJECTPLAN', { spaceAfter: 2 }, SMALL),
    h(1, 'Projectnaam'),
    p('Versie 1.0  ·  [Projectleider]  ·  [Datum]', { wrdStyle: 'subtitle' }),
    h(2, '1. Aanleiding en doel'),
    p('Beschrijf waarom het project nodig is en welk meetbaar resultaat aan het einde moet zijn behaald.'),
    h(2, '2. Afbakening'),
    table([['Binnen scope', 'Buiten scope'], ['[onderdeel 1]', '[onderdeel 1]'], ['[onderdeel 2]', '[onderdeel 2]'], ['[onderdeel 3]', '[onderdeel 3]']], { style: 'grid' }),
    p(''),
    h(2, '3. Resultaten en mijlpalen'),
    table(
      [
        ['Mijlpaal', 'Resultaat', 'Deadline', 'Eigenaar'],
        ['M1', 'Plan van aanpak vastgesteld', 'Week 2', '[Naam]'],
        ['M2', 'Ontwerp goedgekeurd', 'Week 6', '[Naam]'],
        ['M3', 'Oplevering en evaluatie', 'Week 12', '[Naam]'],
      ],
      { style: 'accent' },
    ),
    p(''),
    h(2, '4. Planning'),
    orderedList([listItem('Fase 1 — Initiatief en analyse (week 1–2)'), listItem('Fase 2 — Ontwerp en voorbereiding (week 3–6)'), listItem('Fase 3 — Uitvoering (week 7–10)'), listItem('Fase 4 — Oplevering en evaluatie (week 11–12)')]),
    h(2, '5. Risico’s en maatregelen'),
    table([['Risico', 'Kans', 'Impact', 'Maatregel'], ['Vertraging door capaciteit', 'Midden', 'Hoog', 'Reservecapaciteit inplannen'], ['Wijzigende eisen', 'Midden', 'Midden', 'Strak wijzigingsproces']], { style: 'grid' }),
    p(''),
    h(2, '6. Organisatie en communicatie'),
    p('Beschrijf rollen, verantwoordelijkheden en het overlegritme. Leg vast hoe besluiten worden genomen en vastgelegd.'),
  ]),
  make('handleiding', 'Handleiding', 'Stapsgewijze handleiding met vereisten, instructies en tips.', 'Zakelijk', '#0369a1', [
    h(1, 'Handleiding: [product of proces]'),
    p('Leer in een paar stappen hoe je [doel] bereikt.', { wrdStyle: 'subtitle' }),
    h(2, 'Voordat je begint'),
    p('Controleer of je beschikt over de juiste toegang en materialen.'),
    bulletList([listItem('Een account of toegang tot [systeem]'), listItem('De nieuwste versie van [software]'), listItem('Ongeveer [tijd] om de stappen uit te voeren')]),
    h(2, 'Stap voor stap'),
    orderedList([
      listItem('Open [applicatie] en log in met je gegevens.', [orderedList([listItem('Kies ‘Inloggen’.'), listItem('Vul je e-mailadres en wachtwoord in.')])]),
      listItem('Ga naar [menu] en kies [optie].'),
      listItem('Vul de gevraagde gegevens in en controleer ze.'),
      listItem('Klik op [knop] om de actie te voltooien.'),
    ]),
    h(2, 'Tips bij veelvoorkomende problemen'),
    table([['Probleem', 'Oorzaak', 'Oplossing'], ['[Probleem 1]', '[Oorzaak]', '[Oplossing]'], ['[Probleem 2]', '[Oorzaak]', '[Oplossing]']], { style: 'grid' }),
    p(''),
    h(2, 'Meer hulp'),
    p('Neem contact op met [supportafdeling] via [e-mailadres] of raadpleeg [website].'),
  ]),
  make('factuur', 'Factuur', 'Factuur met afzender, klantgegevens, factuurregels en totaalbedrag.', 'Zakelijk', '#0f766e', [
    h(1, '[Bedrijfsnaam]'),
    p('[Straat en huisnummer]  ·  [Postcode en plaats]  ·  [KVK-nummer]  ·  [BTW-nummer]', {}, SMALL),
    p('', { spaceAfter: 10 }),
    p('FACTUUR', { spaceAfter: 4 }, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#0f766e' } }, { type: 'fontSize', attrs: { size: 22 } }]),
    table(
      [
        ['Factuurgegevens', 'Factuuradres'],
        ['Factuurnummer: 2026-001\nFactuurdatum: [datum]\nVervaldatum: [datum + 14 dagen]', '[Klantnaam]\n[Contactpersoon]\n[Straat en huisnummer]\n[Postcode en plaats]'],
      ],
      { header: true, style: 'plain' },
    ),
    p('', { spaceAfter: 6 }),
    table(
      [
        ['Omschrijving', 'Aantal', 'Tarief', 'Bedrag'],
        ['[Dienst of product 1]', '1', '€ 450,00', '€ 450,00'],
        ['[Dienst of product 2]', '2', '€ 125,00', '€ 250,00'],
        ['[Dienst of product 3]', '1', '€ 95,00', '€ 95,00'],
      ],
      { style: 'grid' },
    ),
    p('', { spaceAfter: 4 }),
    totalTable([
      ['Subtotaal', '€ 795,00'],
      ['BTW 21%', '€ 166,95'],
      ['Totaal te betalen', '€ 961,95'],
    ]),
    p(''),
    h(2, 'Betaalgegevens'),
    p('Gelieve het totaalbedrag binnen 14 dagen te voldoen op IBAN [NL00 BANK 0123 4567 89] ten name van [Bedrijfsnaam], onder vermelding van factuurnummer 2026-001.'),
    p('Met vriendelijke groet,\n[Naam]', { spaceBefore: 10 }),
  ], { margins: { ...DEFAULT_PAGE_SETTINGS.margins, top: 19, right: 19, bottom: 19, left: 19 } }),
  make('brief', 'Brief', 'Algemene brief met juiste adresopmaak en afsluiting.', 'Brieven', '#334155', letterContent()),
  make('notulen', 'Notulen', 'Notulen met deelnemers, besluiten en actiepunten.', 'Zakelijk', '#7c3aed', [
    h(1, 'Notulen van [overleg]'),
    metaBlock([
      ['Datum en tijd', '[datum], [tijd] uur'],
      ['Locatie', '[locatie of videovergadering]'],
      ['Voorzitter', '[Naam]'],
      ['Notulist', '[Naam]'],
    ]),
    p(''),
    h(2, 'Deelnemers'),
    bulletList([listItem('Aanwezig: [namen]'), listItem('Afwezig: [namen]'), listItem('Genodigd: [namen]')]),
    h(2, '1. Opening en vaststelling agenda'),
    p('De voorzitter opent de vergadering om [tijd] uur. De agenda wordt zonder wijzigingen vastgesteld. De notulen van de vorige vergadering worden goedgekeurd.'),
    h(2, '2. Besprekingspunten'),
    p('Punt 1 — [onderwerp]. Beschrijf kort de bespreking, de verschillende standpunten en het genomen besluit.', { spaceAfter: 4 }, BOLD),
    p('Punt 2 — [onderwerp]. Beschrijf kort de bespreking en het genomen besluit.', { spaceAfter: 8 }, BOLD),
    h(2, '3. Besluiten en actiepunten'),
    table(
      [
        ['Actie', 'Eigenaar', 'Deadline', 'Status'],
        ['[Actie 1]', '[Naam]', '[datum]', 'Open'],
        ['[Actie 2]', '[Naam]', '[datum]', 'Open'],
        ['[Actie 3]', '[Naam]', '[datum]', 'Open'],
      ],
      { style: 'accent' },
    ),
    p(''),
    h(2, '4. Rondvraag en sluiting'),
    p('Er zijn geen vragen meer. De voorzitter sluit de vergadering om [tijd] uur. De volgende vergadering is op [datum en tijd].'),
  ]),
  make('agenda', 'Agenda', 'Overzichtelijke vergaderagenda met tijdsblokken.', 'Zakelijk', '#1f3f99', [
    p('AGENDA', { spaceAfter: 2 }, SMALL),
    h(1, 'Vergadering [naam overleg]'),
    p('[Datum]  ·  [tijd] – [tijd] uur  ·  [locatie of link]', { wrdStyle: 'subtitle' }),
    h(2, 'Doel van de vergadering'),
    p('Aan het einde van deze vergadering hebben we [gezamenlijk besluit genomen over …].'),
    h(2, 'Agendapunten'),
    table(
      [
        ['Tijd', 'Onderwerp', 'Toelichting', 'Wie'],
        ['09:00', 'Opening en mededelingen', 'Vaststellen agenda', 'Voorzitter'],
        ['09:10', 'Terugblik vorige acties', 'Status actiepunten', 'Projectleider'],
        ['09:25', 'Voortgang en knelpunten', 'Bespreking voortgang', 'Team'],
        ['09:50', 'Besluiten en acties', 'Afspraken vastleggen', 'Notulist'],
        ['10:00', 'Rondvraag en sluiting', '—', 'Voorzitter'],
      ],
      { style: 'accent' },
    ),
    p(''),
    h(2, 'Voorbereiding'),
    bulletList([listItem('Lees de notulen van de vorige vergadering door.'), listItem('Werk je actiepunten bij vóór [datum].'), listItem('Meld eventuele agendapunten uiterlijk [datum] aan de voorzitter.')]),
  ]),
  make('nieuwsbrief', 'Nieuwsbrief', 'Nieuwsbrief met koppen, korte artikelen en een duidelijke oproep.', 'Marketing', '#be123c', [
    p('NIEUWSBRIEF  ·  [MAAND JAAR]', { spaceAfter: 2 }, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#be123c' } }, { type: 'fontSize', attrs: { size: 10 } }]),
    h(1, 'Het laatste nieuws van [organisatie]'),
    p('Blijf op de hoogte van onze projecten, tips en bijeenkomsten.', { wrdStyle: 'subtitle' }),
    h(2, 'Uitgelicht: [onderwerp van de maand]'),
    p('Begin met het belangrijkste nieuws. Vertel in twee of drie korte alinea’s wat er is gebeurd, waarom het belangrijk is en wat de lezer ermee kan. Houd de toon persoonlijk en uitnodigend.'),
    p('“Een korte, pakkende quote van een klant of medewerker maakt het verhaal herkenbaar.”', { wrdStyle: 'quote' }),
    h(2, 'Kort nieuws'),
    bulletList([listItem('[Nieuwtje 1] — één of twee zinnen met de kern.'), listItem('[Nieuwtje 2] — één of twee zinnen met de kern.'), listItem('[Nieuwtje 3] — één of twee zinnen met de kern.')]),
    h(2, 'Agenda'),
    table([['Datum', 'Activiteit', 'Locatie'], ['[datum]', '[naam activiteit]', '[locatie]'], ['[datum]', '[naam activiteit]', '[locatie]']], { style: 'minimal' }),
    p(''),
    p('Vragen of ideeën? Antwoord op deze nieuwsbrief of neem contact op via [e-mailadres].', { shading: '#fff1f3', border: true, borderColor: '#fecdd3' }),
    p('Met vriendelijke groet,\nHet team van [organisatie]', { spaceBefore: 8 }, ITALIC_GREY),
  ]),
  make('portfolio', 'Portfolio', 'Portfolio met profiel, projecten en contactgegevens.', 'Persoonlijk', '#6d28d9', [
    h(1, '[Naam] — Portfolio'),
    p('Ontwerper, ontwikkelaar en maker van [specialisme]', { wrdStyle: 'subtitle' }),
    p('Ik vertaal ideeën naar heldere, doordachte oplossingen. Hieronder vind je een selectie van mijn werk.', { spaceAfter: 14 }),
    h(2, 'Over mij'),
    p('Stel jezelf in een korte alinea voor: wat doe je, voor wie en wat maakt jouw aanpak anders? Benoem je achtergrond en drijfveren.'),
    h(2, 'Project 1 — [naam project]'),
    p('[Korte omschrijving van de opdracht, jouw rol en het resultaat.]', { spaceAfter: 4 }),
    bulletList([listItem('Rol: [rol]'), listItem('Periode: [jaar]'), listItem('Resultaat: [concreet resultaat]')]),
    h(2, 'Project 2 — [naam project]'),
    p('[Korte omschrijving van de opdracht, jouw rol en het resultaat.]', { spaceAfter: 4 }),
    bulletList([listItem('Rol: [rol]'), listItem('Periode: [jaar]'), listItem('Resultaat: [concreet resultaat]')]),
    h(2, 'Project 3 — [naam project]'),
    p('[Korte omschrijving van de opdracht, jouw rol en het resultaat.]'),
    h(2, 'Contact'),
    p('Wil je samenwerken of meer weten? Mail naar [e-mailadres] of bezoek [website].', { shading: '#f5f3ff', border: true, borderColor: '#ddd6fe' }),
  ]),
  make('boek', 'Boek', 'Boekopzet met titelpagina, inhoudsopgave en voorbeeldhoofdstukken.', 'Creatief', '#3f3f46', (() => {
    const head: DocNode[] = [
      p('', { spaceAfter: 80 }),
      p('BOEK', { textAlign: 'center', spaceAfter: 8 }, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#71717a' } }]),
      h(1, 'De titel van je boek', { textAlign: 'center', spaceBefore: 10, spaceAfter: 8 }),
      p('Een pakkende ondertitel die nieuwsgierig maakt', { wrdStyle: 'subtitle', textAlign: 'center', spaceAfter: 90 }),
      p('[Auteursnaam]', { textAlign: 'center', spaceAfter: 8 }, BOLD),
      p('[Uitgeverij of imprint]', { textAlign: 'center' }, SMALL),
    ];
    const main: DocNode[] = [
      h(1, 'Hoofdstuk 1 — Het begin'),
      p('De eerste zin van een boek zet de toon. Neem de lezer mee naar een plek, een gevoel of een vraag. Laat zien wat er op het spel staat en waarom het belangrijk is om verder te lezen.'),
      p('Gebruik alinea’s met variatie in lengte. Korte zinnen brengen tempo; langere zinnen geven ruimte aan beschrijving en reflectie.'),
      h(2, 'Een nieuw hoofdstuk'),
      p('Elk hoofdstuk draait om één ontwikkeling of idee. Sluit af met een kleine cliffhanger of een vraag die de lezer nieuwsgierig maakt naar het vervolg.'),
      p('Zo bouw je stap voor stap aan een verhaal dat de lezer niet meer weglegt.', {}, ITALIC_GREY),
      pageBreak('page'),
      h(1, 'Hoofdstuk 2 — De ontwikkeling'),
      p('Verdiep het conflict of de centrale vraag. Laat personages of ideeën tegen elkaar schuren en zorg voor voortgang in elke scène.'),
      h(2, 'Schrijftip'),
      p('Lees je tekst hardop voor. Waar je struikelt, loopt de zin waarschijnlijk niet soepel.', { wrdStyle: 'quote' }),
      p('Sluit het hoofdstuk af met een gebeurtenis die de richting van het verhaal verandert.'),
    ];
    return [...head, pageBreak('page'), initialToc([...head, ...main]), pageBreak('page'), ...main];
  })(), { margins: { ...DEFAULT_PAGE_SETTINGS.margins, left: 32, right: 32, top: 28, bottom: 28 } }),
  make('e-book', 'E-book', 'Kort e-book met pakkende hoofdstukken en een oproep tot actie.', 'Marketing', '#0e7490', [
    p('E-BOOK', { spaceAfter: 2 }, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#0e7490' } }, { type: 'fontSize', attrs: { size: 10 } }]),
    h(1, 'De gids voor [onderwerp]'),
    p('Praktische inzichten waarmee je vandaag nog aan de slag gaat', { wrdStyle: 'subtitle' }),
    h(2, 'Inleiding'),
    p('Leg uit voor wie dit e-book is en welk probleem het oplost. Beloof een concreet resultaat en nodig de lezer uit om door te lezen.'),
    h(2, 'Hoofdstuk 1 — De basis'),
    p('Introduceer de belangrijkste begrippen en waarom ze ertoe doen. Houd de uitleg praktisch en gebruik herkenbare voorbeelden.'),
    bulletList([listItem('Kernidee 1 met korte toelichting.'), listItem('Kernidee 2 met korte toelichting.'), listItem('Kernidee 3 met korte toelichting.')]),
    h(2, 'Hoofdstuk 2 — De aanpak'),
    orderedList([listItem('Stap 1 — Breng de uitgangssituatie in kaart.'), listItem('Stap 2 — Kies één helder doel en een meetbare uitkomst.'), listItem('Stap 3 — Voer de eerste actie vandaag nog uit.'), listItem('Stap 4 — Evalueer en stel bij.')]),
    p('“Je hoeft niet alles tegelijk te veranderen. Eén goede gewoonte verslaat tien goede voornemens.”', { wrdStyle: 'quote' }),
    h(2, 'Hoofdstuk 3 — Volhouden'),
    p('Deel praktische tips om momentum te bewaren, obstakels te herkennen en hulp in te schakelen wanneer dat nodig is.'),
    h(2, 'Volgende stap'),
    p('Klaar om te beginnen? Ga naar [website] en download de checklist, of mail naar [e-mailadres] voor een vrijblijvend gesprek.', { shading: '#ecfeff', border: true, borderColor: '#a5f3fc' }),
    p('Bedankt voor het lezen!', { spaceBefore: 8 }, ITALIC_GREY),
  ]),
  make('voorblad', 'Voorblad', 'Professioneel voorblad voor elk rapport of verslag.', 'Basis', '#14265c', [
    p('', { spaceAfter: 90 }),
    p('[ORGANISATIE]', { textAlign: 'center', spaceAfter: 6 }, [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#3766f0' } }, { type: 'fontSize', attrs: { size: 11 } }]),
    h(1, 'Titel van het document', { textAlign: 'center', spaceBefore: 8, spaceAfter: 10 }),
    p('Ondertitel of korte beschrijving van het onderwerp', { wrdStyle: 'subtitle', textAlign: 'center', spaceAfter: 120 }),
    p('Auteur: [Naam]', { textAlign: 'center', spaceAfter: 4 }, BOLD),
    p('Opleiding of afdeling: [Naam]', { textAlign: 'center', spaceAfter: 4 }, SMALL),
    p('Datum: [Datum]  ·  Versie: 1.0', { textAlign: 'center' }, SMALL),
    pageBreak('page'),
    p(''),
  ]),
  make('brochure', 'Brochure', 'Drie kolommen op A4 met pakkende secties en contactinformatie.', 'Marketing', '#c2410c', [
    h(1, '[Naam organisatie]'),
    p('Kort en krachtig: waar staan jullie voor?', { wrdStyle: 'subtitle' }),
    h(2, 'Wat we doen'),
    p('Beschrijf in twee korte alinea’s jullie aanbod en voor wie het bedoeld is. Gebruik taal die de doelgroep direct aanspreekt.'),
    h(2, 'Waarom wij'),
    bulletList([listItem('Persoonlijke aandacht en korte lijnen.'), listItem('Aantoonbare resultaten.'), listItem('Duidelijke afspraken over tijd en prijs.')]),
    h(2, 'Aanbod'),
    table([['Dienst', 'Voor wie', 'Vanaf'], ['[Dienst 1]', '[doelgroep]', '€ [prijs]'], ['[Dienst 2]', '[doelgroep]', '€ [prijs]'], ['[Dienst 3]', '[doelgroep]', '€ [prijs]']], { style: 'grid' }),
    p(''),
    h(2, 'Aan de slag'),
    orderedList([listItem('Plan een kennismaking.'), listItem('Ontvang een voorstel op maat.'), listItem('Start binnen [termijn].')]),
    h(2, 'Contact'),
    p('[Straat en huisnummer]\n[Postcode en plaats]\n[Telefoonnummer]\n[E-mailadres]\n[Website]', { shading: '#fff7ed', border: true, borderColor: '#fed7aa' }),
  ], { columns: 3, columnSpacing: 10, margins: { ...DEFAULT_PAGE_SETTINGS.margins, top: 20, bottom: 20, left: 18, right: 18 } }),
];

export const TEMPLATES: TemplateDef[] = templatesList;

export const TEMPLATE_CATEGORIES = ['Alle', ...Array.from(new Set(TEMPLATES.map((t) => t.category)))];

export function buildTemplate(id: string): DocPackage | null {
  const def = TEMPLATES.find((t) => t.id === id);
  return def ? def.build() : null;
}
