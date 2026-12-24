const SYNONYMS: Record<string, string[]> = {
  belangrijk: ['essentieel', 'cruciaal', 'wezenlijk', 'van belang', 'significant'],
  goed: ['uitstekend', 'deugdelijk', 'solide', 'prima', 'doeltreffend'],
  slecht: ['zwak', 'gebrekkig', 'onvoldoende', 'matig', 'tekortschietend'],
  groot: ['omvangrijk', 'aanzienlijk', 'fors', 'uitgebreid', 'substantiëel'],
  klein: ['beperkt', 'gering', 'compact', 'bescheiden', 'miniem'],
  snel: ['vlot', 'rap', 'voortvarend', 'in korte tijd', 'spoedig'],
  mooi: ['fraai', 'aantrekkelijk', 'sierlijk', 'esthetisch', 'prachtig'],
  maken: ['vervaardigen', 'ontwikkelen', 'creëren', 'opstellen', 'realiseren'],
  gebruiken: ['toepassen', 'benutten', 'inzetten', 'hanteren', 'aanwenden'],
  verbeteren: ['optimaliseren', 'vernieuwen', 'aanscherpen', 'verfijnen', 'opwaarderen'],
  probleem: ['vraagstuk', 'knelpunt', 'uitdaging', 'obstakel', 'issue'],
  oplossing: ['antwoord', 'uitkomst', 'remedie', 'benadering', 'aanpak'],
  onderzoek: ['studie', 'analyse', 'verkenning', 'navorsing', 'peiling'],
  resultaat: ['uitkomst', 'effect', 'opbrengst', 'rendement', 'uitkomst'],
  doel: ['doelstelling', 'ambitie', 'streven', 'oogmerk', 'target'],
  plan: ['aanpak', 'strategie', 'blauwdruk', 'voornemen', 'programma', 'strategy', 'roadmap', 'approach', 'proposal'],
  klant: ['afnemer', 'opdrachtgever', 'consument', 'relatie', 'buyer'],
  medewerker: ['werknemer', 'collega', 'teamgenoot', 'personeelslid', 'kracht'],
  organisatie: ['instelling', 'onderneming', 'bedrijf', 'organisatieonderdeel', 'entiteit'],
  leuk: ['plezierig', 'aangenaam', 'interessant', 'boeiend', 'fijn'],
  zeggen: ['stellen', 'beweren', 'aangeven', 'opmerken', 'vermelden'],
  vinden: ['ontdekken', 'aantreffen', 'constateren', 'signaleren', 'achten'],
  denken: ['menen', 'veronderstellen', 'overwegen', 'redeneren', 'geloven'],
  beginnen: ['starten', 'aanvangen', 'aan de slag gaan', 'initiëren', 'openen'],
  eindigen: ['afsluiten', 'beëindigen', 'voltooien', 'stopzetten', 'rondmaken'],
  controleren: ['nagaan', 'verifiëren', 'toetsen', 'inspecteren', 'checken'],
  tonen: ['laten zien', 'weergeven', 'demonstreren', 'presenteren', 'illustreren'],
  duidelijk: ['helder', 'inzichtelijk', 'eenduidig', 'transparant', 'begrijpelijk'],
  moeilijk: ['lastig', 'complex', 'uitdagend', 'weerbarstig', 'ingewikkeld'],
  belangrijkste: ['voornaamste', 'hoofd-', 'kern-', 'centraal', 'dominant'],
  gebruiken2: [],
  information: ['data', 'details', 'gegevens', 'inlichtingen', 'kennis'],
  important: ['essential', 'crucial', 'vital', 'significant', 'key'],
  good: ['excellent', 'solid', 'effective', 'fine', 'strong'],
  bad: ['poor', 'weak', 'inadequate', 'substandard', 'flawed'],
  big: ['large', 'substantial', 'considerable', 'extensive', 'major'],
  small: ['limited', 'minor', 'compact', 'modest', 'slight'],
  fast: ['quick', 'rapid', 'swift', 'prompt', 'speedy'],
  make: ['create', 'build', 'develop', 'produce', 'form'],
  use: ['apply', 'employ', 'utilize', 'leverage', 'operate'],
  improve: ['enhance', 'optimize', 'refine', 'upgrade', 'strengthen'],
  problem: ['issue', 'challenge', 'difficulty', 'obstacle', 'concern'],
  solution: ['answer', 'remedy', 'approach', 'fix', 'resolution'],
  research: ['study', 'analysis', 'investigation', 'inquiry', 'review'],
  result: ['outcome', 'effect', 'finding', 'conclusion', 'output'],
  goal: ['objective', 'aim', 'target', 'purpose', 'ambition'],
  customer: ['client', 'buyer', 'consumer', 'patron', 'account'],
  employee: ['worker', 'staff member', 'colleague', 'team member', 'associate'],
  show: ['demonstrate', 'display', 'present', 'illustrate', 'reveal'],
  clear: ['obvious', 'evident', 'transparent', 'straightforward', 'plain'],
  difficult: ['hard', 'challenging', 'complex', 'tough', 'demanding'],
  start: ['begin', 'commence', 'launch', 'initiate', 'open'],
  finish: ['complete', 'conclude', 'end', 'finalize', 'wrap up'],
  check: ['verify', 'review', 'inspect', 'examine', 'validate'],
};

export function lookupSynonyms(input: string): string[] {
  const word = input.trim().toLowerCase().replace(/[.,;:!?]+$/g, '');
  if (!word) return [];
  const direct = SYNONYMS[word];
  if (direct) return direct;
  // For inflected verbs/nouns, try a simple stem (strip common Dutch/English suffixes).
  const stems = [
    word.replace(/(en|de|te|heid|ing|heid)$/i, ''),
    word.replace(/(ing|ed|s)$/i, ''),
  ].filter((s) => s.length >= 3 && s !== word);
  for (const stem of stems) {
    const found = SYNONYMS[stem] || Object.entries(SYNONYMS).find(([k]) => k.startsWith(stem) && Math.abs(k.length - stem.length) <= 2)?.[1];
    if (found) return found;
  }
  return [];
}

export function thesaurusSize(): number {
  return Object.keys(SYNONYMS).length;
}
