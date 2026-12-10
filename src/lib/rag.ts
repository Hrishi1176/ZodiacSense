/**
 * Hybrid RAG Engine for Vedic Astrology.
 *
 * Combines:
 * 1. Case-insensitive IDF-weighted tag matching for natal placements & doshas
 * 2. Intent & query-aware semantic bigram/unigram retrieval
 * 3. Entry weight & Jaccard diversity deduplication so top-K covers varied facets
 */

import vedicKnowledge from '@/data/vedicKnowledge.json';

export interface VedicEntry {
  tags: string[];
  weight: number;
  text: string;
}

export interface ChartPlanet {
  sign?: string;
  house?: number;
  degree?: string | number;
  isRetrograde?: boolean;
}

export interface ChartData {
  ascendant?: ChartPlanet;
  sun?: ChartPlanet;
  moon?: ChartPlanet;
  mars?: ChartPlanet;
  mercury?: ChartPlanet;
  jupiter?: ChartPlanet;
  venus?: ChartPlanet;
  saturn?: ChartPlanet;
  rahu?: ChartPlanet;
  ketu?: ChartPlanet;
  nakshatra?: { name?: string; pada?: number; lord?: string };
  currentDasha?: string;
  currentAntardasha?: string;
  dashaEndsAt?: string;
  manglikStatus?: string;
  yogas?: Array<{ name: string }>;
  doshas?: Array<{ name: string }>;
}

const allEntries: VedicEntry[] = vedicKnowledge.entries;

// ─── Case-Insensitive IDF Pre-computation ───────────────────────────────────

const tagDF = new Map<string, number>();
for (const entry of allEntries) {
  const uniqueLowerTags = new Set(entry.tags.map((t) => t.toLowerCase()));
  for (const tag of uniqueLowerTags) {
    tagDF.set(tag, (tagDF.get(tag) ?? 0) + 1);
  }
}
const N = allEntries.length;
const tagIDF = new Map<string, number>();
for (const [tag, df] of tagDF) {
  tagIDF.set(tag, Math.log((N + 1) / (df + 0.5)) + 1);
}

// ─── Text Tokenizer ─────────────────────────────────────────────────────────

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'in', 'of', 'to', 'and', 'or', 'can', 'be',
  'for', 'with', 'but', 'not', 'are', 'has', 'gives', 'may', 'strong',
  'this', 'that', 'from', 'by', 'on', 'at', 'it', 'as', 'was', 'will',
  'what', 'when', 'where', 'how', 'about', 'tell', 'me', 'my', 'your',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function bigrams(tokens: string[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    result.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return result;
}

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  if (n % 10 === 1) return 'st';
  if (n % 10 === 2) return 'nd';
  if (n % 10 === 3) return 'rd';
  return 'th';
}

// ─── Keyword & Tag Builder (Normalized Lowercase) ───────────────────────────

function buildKeywords(chart: ChartData, userQuery?: string): Set<string> {
  const keywords = new Set<string>();
  const add = (val: string) => {
    const trimmed = val.trim().toLowerCase();
    if (trimmed) keywords.add(trimmed);
  };

  const planets: Array<[string, ChartPlanet | undefined]> = [
    ['Sun', chart.sun],
    ['Moon', chart.moon],
    ['Mars', chart.mars],
    ['Mercury', chart.mercury],
    ['Jupiter', chart.jupiter],
    ['Venus', chart.venus],
    ['Saturn', chart.saturn],
    ['Rahu', chart.rahu],
    ['Ketu', chart.ketu],
  ];

  planets.forEach(([name, p]) => {
    if (!p) return;
    add(name);
    if (p.sign) {
      add(p.sign);
      add(`${name} in ${p.sign}`);
    }
    if (p.house) {
      const ord = `${p.house}${ordinalSuffix(p.house)}`;
      add(`${ord} house`);
      add(`${name} in ${ord} House`);
      add(`${ord} lord`);
    }
  });

  if (chart.ascendant?.sign) {
    add('1st house');
    add('Ascendant');
    add('Lagna');
    add(chart.ascendant.sign);
    add(`${chart.ascendant.sign} Lagna`);
  }

  if (chart.nakshatra?.name) {
    add(chart.nakshatra.name);
    add(`${chart.nakshatra.name} Nakshatra`);
  }

  if (chart.currentDasha) {
    const dashaLord = chart.currentDasha.split(' ')[0].replace('Mahadasha', '').trim();
    if (dashaLord) {
      add(dashaLord);
      add(`${dashaLord} Mahadasha`);
    }
    add('Dasha');
    add('Mahadasha');
  }

  if (chart.currentAntardasha) {
    add(chart.currentAntardasha);
    add('Antardasha');
  }

  if (chart.manglikStatus && /manglik/i.test(chart.manglikStatus) && !/non-manglik/i.test(chart.manglikStatus)) {
    add('Manglik');
    add('Mangal Dosha');
    add('Kuja Dosha');
    add('cancellation');
  }

  if (Array.isArray(chart.yogas)) {
    chart.yogas.forEach((y) => add(y.name));
  }
  if (Array.isArray(chart.doshas)) {
    chart.doshas.forEach((d) => add(d.name));
  }

  if (userQuery && userQuery.trim().length > 0) {
    const qTokens = tokenize(userQuery);
    qTokens.forEach((t) => add(t));

    if (/career|job|profession|promotion|work|business|karma|income/i.test(userQuery)) {
      ['Career', '10th house', 'Dashamsha D10 Chart', 'Profession'].forEach(add);
    }
    if (/marriage|spouse|husband|wife|partner|love|relationship|compatibility|wedding/i.test(userQuery)) {
      ['Marriage', '7th house', 'Ashtakoot', 'Compatibility', 'Venus'].forEach(add);
    }
    if (/wealth|money|finance|rich|earning|property|savings|debt/i.test(userQuery)) {
      ['Wealth', '2nd house', '11th house', 'Dhana Yoga', 'Finance'].forEach(add);
    }
    if (/health|disease|illness|recovery|surgery|immune|stress|peace/i.test(userQuery)) {
      ['Health', '6th house', 'Maha Mrityunjaya Mantra', 'Longevity'].forEach(add);
    }
    if (/remedy|gemstone|stone|mantra|puja|upaya|solution|worry/i.test(userQuery)) {
      ['Remedy', 'Gemstone', 'Mantra'].forEach(add);
    }
    if (/foreign|travel|abroad|visa|settlement/i.test(userQuery)) {
      ['12th house', '9th house', 'Foreign Residence & 12th House', 'Rahu'].forEach(add);
    }
    if (/sade sati|saturn|shani|delay/i.test(userQuery)) {
      ['Sade Sati', 'Saturn'].forEach(add);
    }
  }

  return keywords;
}

// ─── Hybrid Scoring ─────────────────────────────────────────────────────────

function scoreEntry(
  entry: VedicEntry,
  keywords: Set<string>,
  queryTokens: string[],
  userQueryTokens: string[],
): number {
  let tagScore = 0;
  let tagMatches = 0;
  for (const rawTag of entry.tags) {
    const tag = rawTag.toLowerCase();
    if (keywords.has(tag)) {
      const idf = tagIDF.get(tag) ?? 1.5;
      tagScore += idf;
      tagMatches += 1;
    }
  }
  if (tagMatches === 0 && userQueryTokens.length === 0) return 0;

  const entryTokens = tokenize(entry.text);
  const entryBigrams = new Set(bigrams(entryTokens));
  const entryTokenSet = new Set(entryTokens);

  let queryBigramMatches = 0;
  let queryUnigramMatches = 0;

  const activeTokens = userQueryTokens.length > 0 ? userQueryTokens : queryTokens;
  const activeBigrams = bigrams(activeTokens);
  for (const bg of activeBigrams) {
    if (entryBigrams.has(bg)) queryBigramMatches += 1;
  }
  for (const qt of activeTokens) {
    if (entryTokenSet.has(qt)) queryUnigramMatches += 1;
  }

  const textSimScore =
    (queryBigramMatches * 3 + queryUnigramMatches * 1.5) / Math.max(1, activeTokens.length);
  const weightBonus = (entry.weight || 2) / 3;
  const intentBoost = userQueryTokens.length > 0 && queryUnigramMatches > 0 ? 10 : 0;

  return tagScore * 5 + textSimScore * 4 + weightBonus * 2 + intentBoost;
}

function jaccardSimilarity(tokensA: Set<string>, tokensB: Set<string>): number {
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  return intersection / (tokensA.size + tokensB.size - intersection);
}

// ─── Public API ─────────────────────────────────────────────────────────────

export function retrieveVedicContext(
  chart: ChartData,
  userQueryOrTopK?: string | number,
  topK = 12,
): string {
  let query = '';
  let limit = topK;

  if (typeof userQueryOrTopK === 'string') {
    query = userQueryOrTopK;
  } else if (typeof userQueryOrTopK === 'number') {
    limit = userQueryOrTopK;
  }

  const keywords = buildKeywords(chart, query);
  const queryTokens = [...keywords].flatMap((k) => tokenize(k));
  const userQueryTokens = query ? tokenize(query) : [];

  const scored = allEntries
    .map((entry) => ({
      entry,
      tokens: new Set(tokenize(entry.text)),
      score: scoreEntry(entry, keywords, queryTokens, userQueryTokens),
    }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  const selected: Array<{ entry: VedicEntry; tokens: Set<string> }> = [];
  for (const candidate of scored) {
    if (selected.length >= limit) break;
    const tooSimilar = selected.some((prev) => jaccardSimilarity(prev.tokens, candidate.tokens) > 0.72);
    if (!tooSimilar) {
      selected.push({ entry: candidate.entry, tokens: candidate.tokens });
    }
  }

  if (selected.length === 0) {
    return 'No specific reference rules needed. Use classical Brihat Parashara Hora Shastra principles.';
  }

  return selected.map((s, i) => `${i + 1}. ${s.entry.text}`).join('\n');
}

export function retrieveMarriageContext(
  chart1: ChartData,
  chart2: ChartData,
  topKPerChart = 6,
): string {
  const ctx1 = retrieveVedicContext(chart1, 'marriage compatibility synastry', topKPerChart);
  const ctx2 = retrieveVedicContext(chart2, 'marriage compatibility synastry', topKPerChart);

  return `### Partner 1 Vedic Influences:\n${ctx1}\n\n### Partner 2 Vedic Influences:\n${ctx2}`;
}
