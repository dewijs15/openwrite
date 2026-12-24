import type { AIConfig } from '../types';

export type AIAction =
  | 'rewrite'
  | 'summarize'
  | 'spelling'
  | 'grammar'
  | 'tone-formal'
  | 'tone-casual'
  | 'expand'
  | 'shorten'
  | 'ideas'
  | 'structure'
  | 'headings'
  | 'doc-summary'
  | 'translate-nl'
  | 'translate-en'
  | 'ask';

export const AI_ACTIONS: { id: AIAction; label: string; description: string; needsText: boolean; group: string }[] = [
  { id: 'rewrite', label: 'Herschrijven', description: 'Herschrijf de tekst helderder en vloeiender.', needsText: true, group: 'Verbeteren' },
  { id: 'spelling', label: 'Spelling verbeteren', description: 'Corrigeer spelling en interpunctie.', needsText: true, group: 'Verbeteren' },
  { id: 'grammar', label: 'Grammatica verbeteren', description: 'Corrigeer grammatica en zinsbouw.', needsText: true, group: 'Verbeteren' },
  { id: 'tone-formal', label: 'Formele toon', description: 'Maak de tekst professioneler en formeler.', needsText: true, group: 'Toon' },
  { id: 'tone-casual', label: 'Informele toon', description: 'Maak de tekst toegankelijker en informeler.', needsText: true, group: 'Toon' },
  { id: 'summarize', label: 'Samenvatten', description: 'Vat de tekst beknopt samen.', needsText: true, group: 'Inkorten' },
  { id: 'shorten', label: 'Inkorten', description: 'Maak de tekst korter zonder kerninformatie te verliezen.', needsText: true, group: 'Inkorten' },
  { id: 'expand', label: 'Uitbreiden', description: 'Werk de tekst verder uit met voorbeelden en uitleg.', needsText: true, group: 'Uitbreiden' },
  { id: 'ideas', label: 'Ideeën genereren', description: 'Bedenk invalshoeken, argumenten of vervolgstappen.', needsText: true, group: 'Denken' },
  { id: 'structure', label: 'Documentstructuur voorstellen', description: 'Stel een logische hoofdstukindeling voor.', needsText: true, group: 'Denken' },
  { id: 'headings', label: 'Koppen genereren', description: 'Stel passende koppen voor bij de tekst.', needsText: true, group: 'Denken' },
  { id: 'translate-en', label: 'Vertalen naar Engels', description: 'Vertaal de tekst naar natuurlijk Engels.', needsText: true, group: 'Vertalen' },
  { id: 'translate-nl', label: 'Vertalen naar Nederlands', description: 'Vertaal de tekst naar natuurlijk Nederlands.', needsText: true, group: 'Vertalen' },
  { id: 'doc-summary', label: 'Document samenvatten', description: 'Vat het hele document samen.', needsText: true, group: 'Document' },
  { id: 'ask', label: 'Vraag stellen over het document', description: 'Stel een vraag op basis van de documenttekst.', needsText: false, group: 'Document' },
];

const SYSTEM_PROMPT = `Je bent een professionele schrijfassistent in OpenWrite. Antwoord in de taal van de gebruiker, tenzij om een vertaling wordt gevraagd. Geef alleen het gevraagde resultaat, zonder voorafgaande uitleg of meta-opmerkingen. Behoud feiten, namen en getallen. Verzin geen bronnen.`;

export function buildPrompt(action: AIAction, text: string, question?: string, language = 'nl-NL'): { system: string; user: string } {
  const lang = language.startsWith('en') ? 'Engels' : 'Nederlands';
  const base = `Instructietaal: ${lang}.\n\nTekst:\n"""\n${text}\n"""`;
  switch (action) {
    case 'rewrite':
      return { system: SYSTEM_PROMPT, user: `Herschrijf de onderstaande tekst zodat deze helder, natuurlijk en prettig leesbaar is. Behoud de betekenis en structuur. Geef alleen de herschreven tekst.\n\n${base}` };
    case 'spelling':
      return { system: SYSTEM_PROMPT, user: `Corrigeer uitsluitend spelling, interpunctie en duidelijke typefouten in de onderstaande tekst. Verander de formulering niet onnodig. Geef alleen de gecorrigeerde tekst.\n\n${base}` };
    case 'grammar':
      return { system: SYSTEM_PROMPT, user: `Corrigeer grammaticale fouten en onhandige zinsbouw in de onderstaande tekst. Behoud de betekenis. Geef alleen de verbeterde tekst.\n\n${base}` };
    case 'tone-formal':
      return { system: SYSTEM_PROMPT, user: `Herschrijf de onderstaande tekst in een professionele, formele toon. Geef alleen de nieuwe tekst.\n\n${base}` };
    case 'tone-casual':
      return { system: SYSTEM_PROMPT, user: `Herschrijf de onderstaande tekst in een toegankelijke, informele maar respectvolle toon. Geef alleen de nieuwe tekst.\n\n${base}` };
    case 'summarize':
      return { system: SYSTEM_PROMPT, user: `Vat de onderstaande tekst samen in maximaal 20% van de oorspronkelijke lengte. Gebruik eventueel kernpunten. Geef alleen de samenvatting.\n\n${base}` };
    case 'shorten':
      return { system: SYSTEM_PROMPT, user: `Maak de onderstaande tekst korter en bondiger zonder belangrijke informatie te verliezen. Geef alleen de ingekorte tekst.\n\n${base}` };
    case 'expand':
      return { system: SYSTEM_PROMPT, user: `Werk de onderstaande tekst verder uit met relevante uitleg en concrete voorbeelden, zonder nieuwe feiten te verzinnen. Geef alleen de uitgebreide tekst.\n\n${base}` };
    case 'ideas':
      return { system: SYSTEM_PROMPT, user: `Genereer 5 concrete ideeën, invalshoeken of vervolgstappen op basis van de onderstaande tekst. Gebruik een korte genummerde lijst.\n\n${base}` };
    case 'structure':
      return { system: SYSTEM_PROMPT, user: `Stel een logische documentstructuur voor op basis van de onderstaande tekst. Gebruik een genummerde lijst met koppen en een korte toelichting per onderdeel.\n\n${base}` };
    case 'headings':
      return { system: SYSTEM_PROMPT, user: `Stel 5 tot 8 pakkende, informatieve koppen voor bij de onderstaande tekst. Geef ze als genummerde lijst.\n\n${base}` };
    case 'translate-en':
      return { system: SYSTEM_PROMPT, user: `Vertaal de onderstaande tekst naar natuurlijk, professioneel Engels. Geef alleen de vertaling.\n\n${base}` };
    case 'translate-nl':
      return { system: SYSTEM_PROMPT, user: `Vertaal de onderstaande tekst naar natuurlijk, professioneel Nederlands. Geef alleen de vertaling.\n\n${base}` };
    case 'doc-summary':
      return { system: SYSTEM_PROMPT, user: `Vat het onderstaande document samen in een korte alinea en 3 tot 5 kernpunten. Geef alleen de samenvatting.\n\n${base}` };
    case 'ask':
    default:
      return { system: SYSTEM_PROMPT, user: `Beantwoord de vraag van de gebruiker op basis van het onderstaande document. Als het antwoord niet in het document staat, zeg dat dan duidelijk.\n\nVraag: ${question || 'Waar gaat dit document over?'}\n\n${base}` };
  }
}

export function validateAiConfig(config: AIConfig): string | null {
  if (!config.enabled) return 'De AI-module is niet ingeschakeld. Schakel deze eerst in via Bestand → Instellingen → AI.';
  if (!config.baseUrl) return 'Vul een API-basis-URL in (bijvoorbeeld https://api.openai.com/v1).';
  if (!/^https:\/\//i.test(config.baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(config.baseUrl)) return 'De API-URL moet met https:// beginnen (lokaal http://localhost is toegestaan).';
  if (!config.model) return 'Vul een modelnaam in.';
  if (!config.apiKey) return 'Vul een API-sleutel in. De sleutel wordt alleen lokaal in deze browser bewaard.';
  return null;
}

export async function runAiAction(config: AIConfig, action: AIAction, text: string, question?: string, language = 'nl-NL', signal?: AbortSignal): Promise<string> {
  const err = validateAiConfig(config);
  if (err) throw new Error(err);
  const { system, user } = buildPrompt(action, text, question, language);
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: action === 'spelling' || action === 'grammar' ? 0.1 : 0.5,
      }),
      signal,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('De AI-opdracht is geannuleerd.');
    throw new Error('De AI-provider is niet bereikbaar. Controleer je internetverbinding en de API-URL.');
  }
  if (!res.ok) {
    let detail = '';
    try {
      const data = await res.json();
      detail = data?.error?.message || data?.message || '';
    } catch {
      /* ignore */
    }
    if (res.status === 401) throw new Error('De AI-provider weigerde de API-sleutel (401). Controleer de sleutel in Instellingen.');
    if (res.status === 429) throw new Error('De AI-provider gaf een limiet- of quotumfout (429). Probeer het later opnieuw.');
    throw new Error(`De AI-provider gaf een fout (${res.status})${detail ? `: ${detail}` : '.'}`);
  }
  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new Error('Het antwoord van de AI-provider kon niet worden gelezen.');
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.map((c: any) => (typeof c === 'string' ? c : c?.text || '')).join('').trim();
  }
  throw new Error('Het antwoord van de AI-provider bevatte geen tekst.');
}
