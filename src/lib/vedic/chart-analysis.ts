/**
 * Chart Analysis Engine — Deterministic Vedic Chart Interpretation & Classical Yogas.
 *
 * Implements classical Parashari rules:
 * - Pancha Mahapurusha Yogas (Ruchaka, Bhadra, Hamsa, Malavya, Sasa) with combustion guards
 * - Major Raja Yogas, Dharma-Karmadhipati (Sambandha & Yogakaraka) & Parivartana Yogas
 * - Vipareeta Raja Yogas (Harsha, Sarala, Vimala)
 * - Dhana Yogas (1st, 2nd, 5th, 9th, 11th lord links)
 * - Neechabhanga Raja Yoga (multi-condition cancellation of debilitation)
 * - Solar & Lunar Yogas (Sunapha, Anapha, Durudhara)
 * - Saraswati, Lakshmi, Amala, Gaja Kesari, Budhaditya (combustion-aware), Chandra-Mangal Yogas
 * - Dynamic 6-Area Life Ratings & Birth-Time Sensitivity Confidence Scores
 */

import type { BirthChartData, PlanetPosition } from '@/lib/ephemeris';
import {
  SIGNS, signIndex, houseDistance, getDignity, doesPlanetAspectSign,
  HOUSE_THEMES, PLANET_REMEDIES, SIGN_LORDS, EXALTATION, YOGAKARAKA_BY_LAGNA,
  nakshatraIndex, getGana,
  type Dignity, type Sign,
} from './constants';
import { evaluateCanonicalManglik } from './doshas';
import { checkCombustion, computeAllPlanetStrengths, type PlanetStrength } from './planet-strength';

export interface PlanetAnalysis {
  planet: string;
  sign: string;
  house: number;
  bhavaHouse?: number;
  dignity: Dignity;
  isRetrograde: boolean;
  isCombust: boolean;
  isRashiSandhi?: boolean;
  degree: string;
  speed?: number;
}

export interface ManglikAnalysis {
  isManglik: boolean;
  marsHouseFromLagna: number;
  marsHouseFromMoon: number;
  cancellation: string;
  severity: 'None' | 'Partial' | 'Full';
}

export interface YogaResult {
  name: string;
  description: string;
  strength: 'Strong' | 'Moderate' | 'Weak';
  confidence: number; // 0–100
}

export { HOUSE_THEMES };

export interface ChartAnalysis {
  planets: PlanetAnalysis[];
  manglik: ManglikAnalysis;
  yogas: YogaResult[];
  houseLords: Record<number, string>;
  kendraPlanets: string[];
  trikonaPlanets: string[];
  dusthanaPlanets: string[];
  afflictedPlanets: string[];
  remedies: string[];
  ratings: Record<string, number>;
  confidenceScores: Record<string, number>;
}

const PLANET_KEYS = ['sun', 'moon', 'mars', 'mercury', 'venus', 'jupiter', 'saturn', 'rahu', 'ketu'] as const;
const PLANET_LABELS: Record<string, string> = {
  sun: 'Sun', moon: 'Moon', mars: 'Mars', mercury: 'Mercury',
  venus: 'Venus', jupiter: 'Jupiter', saturn: 'Saturn', rahu: 'Rahu', ketu: 'Ketu',
};

const KENDRA = [1, 4, 7, 10];
const TRIKONA = [1, 5, 9];
const DUSTHANA = [6, 8, 12];

export function analyzeManglik(chart: BirthChartData): ManglikAnalysis {
  const m = evaluateCanonicalManglik(chart);
  return {
    isManglik: m.isManglik,
    marsHouseFromLagna: m.marsHouseFromLagna,
    marsHouseFromMoon: m.marsHouseFromMoon,
    cancellation: m.cancellation,
    severity: m.severity,
  };
}

// ─── Classical Vedic Yoga Detection Engine ───────────────────────────────────

function detectYogas(
  chart: BirthChartData,
  planets: PlanetAnalysis[],
  houseLords: Record<number, string>,
): YogaResult[] {
  const yogas: YogaResult[] = [];
  const lagnaSign = chart.ascendant.sign as Sign;

  const planetOf = (p: string) => planets.find((x) => x.planet === p);
  const signOf = (p: string) => planetOf(p)?.sign ?? '';
  const houseOf = (p: string) => planetOf(p)?.house ?? 0;
  const dignityOf = (p: string) => planetOf(p)?.dignity ?? 'Neutral';
  const isCombustOf = (p: string) => !!planetOf(p)?.isCombust;

  const hasMutualSambandha = (p1: string, p2: string): boolean => {
    if (!p1 || !p2) return false;
    if (p1 === p2) return true;
    const s1 = signOf(p1);
    const s2 = signOf(p2);
    if (!s1 || !s2) return false;
    if (s1 === s2) return true; // Conjunction
    if (doesPlanetAspectSign(p1, s1, s2) && doesPlanetAspectSign(p2, s2, s1)) return true; // Mutual aspect
    // Sign exchange (Parivartana)
    const lord1SignOwned = Object.entries(SIGN_LORDS).filter(([, l]) => l === p1).map(([sg]) => sg);
    const lord2SignOwned = Object.entries(SIGN_LORDS).filter(([, l]) => l === p2).map(([sg]) => sg);
    if (lord1SignOwned.includes(s2) && lord2SignOwned.includes(s1)) return true;
    return false;
  };

  // 1. Pancha Mahapurusha Yogas
  const mahapurusha = [
    { planet: 'Mars', yoga: 'Ruchaka Yoga', desc: 'Mars in Kendra in Aries, Scorpio, or Capricorn. Grants courage, leadership, stamina, and administrative strength.' },
    { planet: 'Mercury', yoga: 'Bhadra Yoga', desc: 'Mercury in Kendra in Gemini or Virgo. Grants sharp intellect, clear speech, business sense, and learning.' },
    { planet: 'Jupiter', yoga: 'Hamsa Yoga', desc: 'Jupiter in Kendra in Cancer, Sagittarius, or Pisces. Bestows wisdom, fairness, spiritual dignity, and respect.' },
    { planet: 'Venus', yoga: 'Malavya Yoga', desc: 'Venus in Kendra in Taurus, Libra, or Pisces. Grants aesthetic sense, happy relationships, creativity, and comfort.' },
    { planet: 'Saturn', yoga: 'Sasa Yoga', desc: 'Saturn in Kendra in Libra, Capricorn, or Aquarius. Grants patience, organizational authority, and lasting stability.' },
  ];

  for (const m of mahapurusha) {
    const h = houseOf(m.planet);
    const d = dignityOf(m.planet);
    if (KENDRA.includes(h) && (d === 'Exalted' || d === 'Own Sign' || d === 'Moolatrikona')) {
      const combust = isCombustOf(m.planet);
      yogas.push({
        name: m.yoga,
        description: combust ? `${m.desc} (Note: slightly softened by closeness to the Sun.)` : m.desc,
        strength: combust ? 'Moderate' : 'Strong',
        confidence: combust ? 72 : 95,
      });
    }
  }

  // 2. Gaja Kesari Yoga (Jupiter in Kendra from Moon)
  const moonHouse = houseOf('Moon');
  const jupHouse = houseOf('Jupiter');
  const kendraFromMoon = ((jupHouse - moonHouse + 12) % 12) + 1;
  if ([1, 4, 7, 10].includes(kendraFromMoon)) {
    const isJupStrong = dignityOf('Jupiter') !== 'Debilitated' && !isCombustOf('Jupiter');
    yogas.push({
      name: 'Gaja Kesari Yoga',
      description: `Jupiter is in Kendra (${kendraFromMoon}th position) from Moon. Bestows wisdom, social respect, and resilience in hardships.`,
      strength: isJupStrong ? 'Strong' : 'Moderate',
      confidence: isJupStrong ? 90 : 70,
    });
  }

  // 3. Budhaditya Yoga (Sun + Mercury in same sign — checks severe combustion)
  if (signOf('Sun') === signOf('Mercury')) {
    const comb = checkCombustion(chart.mercury.longitude, chart.sun.longitude, 'Mercury', !!chart.mercury.isRetrograde);
    const isMercGood = dignityOf('Mercury') !== 'Debilitated' && !comb.severelyCombust;
    yogas.push({
      name: 'Budhaditya Yoga',
      description: comb.severelyCombust
        ? `Sun and Mercury share ${signOf('Sun')} (${houseOf('Sun')}th House), though Mercury is very close to the Sun (${comb.distance}°), giving quick thinking that benefits from calm focus.`
        : `Sun and Mercury combine clearly in ${signOf('Sun')} (${houseOf('Sun')}th House). Bestows analytical clarity, communication skill, and practical intelligence.`,
      strength: comb.severelyCombust ? 'Weak' : isMercGood ? 'Strong' : 'Moderate',
      confidence: comb.severelyCombust ? 55 : isMercGood ? 85 : 68,
    });
  }

  // 4. Chandra-Mangal Yoga
  const marsHouse = houseOf('Mars');
  if (signOf('Moon') === signOf('Mars') || ((marsHouse - moonHouse + 12) % 12) === 6) {
    yogas.push({
      name: 'Chandra-Mangal Yoga',
      description: 'Moon and Mars form an active combination. Inspires enterprise, financial drive, and self-made progress.',
      strength: dignityOf('Mars') === 'Debilitated' || dignityOf('Moon') === 'Debilitated' ? 'Moderate' : 'Strong',
      confidence: 85,
    });
  }

  // 5. Dharma-Karmadhipati Raja Yoga (true Sambandha or single Yogakaraka in Kendra/Trikona)
  const lord9 = houseLords[9];
  const lord10 = houseLords[10];
  const yogakaraka = YOGAKARAKA_BY_LAGNA[lagnaSign];
  if (yogakaraka && (KENDRA.includes(houseOf(yogakaraka)) || TRIKONA.includes(houseOf(yogakaraka)))) {
    yogas.push({
      name: `Dharma-Karmadhipati Raja Yoga (${yogakaraka} Yogakaraka)`,
      description: `${yogakaraka} rules both a Kendra and Trikona for ${lagnaSign} Lagna and sits well-placed in House ${houseOf(yogakaraka)}, uniting luck and career rise.`,
      strength: dignityOf(yogakaraka) === 'Debilitated' ? 'Moderate' : 'Strong',
      confidence: 92,
    });
  } else if (lord9 && lord10 && lord9 !== lord10 && hasMutualSambandha(lord9, lord10)) {
    yogas.push({
      name: 'Dharma-Karmadhipati Raja Yoga',
      description: `9th lord (${lord9}) and 10th lord (${lord10}) form a direct Raja Yoga link between fortune and career.`,
      strength: 'Strong',
      confidence: 95,
    });
  }

  // 6. Lakshmi Yoga
  const venusDignity = dignityOf('Venus');
  const lord9Dignity = dignityOf(lord9);
  if (
    TRIKONA.includes(houseOf(lord9)) &&
    ['Exalted', 'Own Sign', 'Moolatrikona'].includes(lord9Dignity) &&
    ['Exalted', 'Own Sign', 'Moolatrikona'].includes(venusDignity)
  ) {
    yogas.push({
      name: 'Lakshmi Yoga',
      description: '9th lord and Venus are both strong in auspicious placements, supporting steady prosperity and goodwill.',
      strength: 'Strong',
      confidence: 90,
    });
  }

  // 7. Saraswati Yoga (Jupiter, Venus, Mercury in 1,2,4,5,7,9,10 AND at least 2 dignified)
  const jupH = houseOf('Jupiter');
  const venH = houseOf('Venus');
  const merH = houseOf('Mercury');
  const validHouses = [1, 2, 4, 5, 7, 9, 10];
  const strongCount = ['Jupiter', 'Venus', 'Mercury'].filter((p) =>
    ['Exalted', 'Own Sign', 'Moolatrikona', 'Friend'].includes(dignityOf(p)),
  ).length;
  if (validHouses.includes(jupH) && validHouses.includes(venH) && validHouses.includes(merH) && strongCount >= 2) {
    yogas.push({
      name: 'Saraswati Yoga',
      description: 'Jupiter, Venus, and Mercury occupy favorable houses with solid strength, supporting learning, arts, wisdom, and eloquence.',
      strength: strongCount === 3 ? 'Strong' : 'Moderate',
      confidence: strongCount === 3 ? 92 : 80,
    });
  }

  // 8. Vipareeta Raja Yogas
  const lord6 = houseLords[6];
  const lord8 = houseLords[8];
  const lord12 = houseLords[12];
  if (lord6 && DUSTHANA.includes(houseOf(lord6)) && houseOf(lord6) !== 6) {
    yogas.push({
      name: 'Harsha Vipareeta Raja Yoga',
      description: `6th lord (${lord6}) in House ${houseOf(lord6)} builds resilience, helping overcome competition and recover from setbacks.`,
      strength: 'Moderate',
      confidence: 80,
    });
  }
  if (lord8 && DUSTHANA.includes(houseOf(lord8)) && houseOf(lord8) !== 8) {
    yogas.push({
      name: 'Sarala Vipareeta Raja Yoga',
      description: `8th lord (${lord8}) in House ${houseOf(lord8)} grants calm courage during life changes and hidden support.`,
      strength: 'Moderate',
      confidence: 80,
    });
  }
  if (lord12 && DUSTHANA.includes(houseOf(lord12)) && houseOf(lord12) !== 12) {
    yogas.push({
      name: 'Vimala Vipareeta Raja Yoga',
      description: `12th lord (${lord12}) in House ${houseOf(lord12)} promotes financial independence and wise control of expenses.`,
      strength: 'Moderate',
      confidence: 80,
    });
  }

  // 9. Neechabhanga Raja Yoga (Multi-condition)
  for (const p of planets) {
    if (p.dignity === 'Debilitated') {
      const debSign = p.sign as Sign;
      const debLord = SIGN_LORDS[debSign];
      const exaltSignOfDebSign = Object.entries(EXALTATION).find(([, v]) => v.sign === debSign)?.[0];
      const debLordHouse = houseOf(debLord);
      const debLordDig = dignityOf(debLord);
      const exaltLordInKendra = exaltSignOfDebSign ? KENDRA.includes(houseOf(exaltSignOfDebSign)) : false;
      const debLordFromMoon = ((houseOf(debLord) - moonHouse + 12) % 12) + 1;

      if (
        KENDRA.includes(debLordHouse) ||
        KENDRA.includes(debLordFromMoon) ||
        debLordDig === 'Exalted' ||
        debLordDig === 'Own Sign' ||
        exaltLordInKendra
      ) {
        yogas.push({
          name: `Neechabhanga Raja Yoga (${p.planet})`,
          description: `${p.planet}'s challenging placement in ${debSign} is balanced and turned into growth through supportive planetary lords.`,
          strength: 'Strong',
          confidence: 88,
        });
      }
    }
  }

  // 10. Amala Yoga
  const beneficPlanets = ['Jupiter', 'Venus', 'Mercury'];
  for (const b of beneficPlanets) {
    if (houseOf(b) === 10 || ((houseOf(b) - moonHouse + 12) % 12) === 9) {
      yogas.push({
        name: `Amala Yoga (${b})`,
        description: `Helpful planet ${b} influences the 10th house of work and public image, supporting honest reputation and career goodwill.`,
        strength: dignityOf(b) === 'Debilitated' ? 'Moderate' : 'Strong',
        confidence: 85,
      });
      break;
    }
  }

  // 11. Lunar Yogas: Sunapha, Anapha, Durudhara
  const moonSignIdx = signIndex(chart.moon.sign);
  const secondSign = SIGNS[(moonSignIdx + 1) % 12];
  const twelfthSign = SIGNS[(moonSignIdx + 11) % 12];
  const checkGrahas = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  const hasIn2nd = checkGrahas.filter((g) => signOf(g) === secondSign);
  const hasIn12th = checkGrahas.filter((g) => signOf(g) === twelfthSign);

  if (hasIn2nd.length > 0 && hasIn12th.length > 0) {
    yogas.push({
      name: 'Durudhara Yoga',
      description: `Planets surround the Moon (${hasIn2nd.join(', ')} ahead; ${hasIn12th.join(', ')} behind), bringing emotional steadiness and practical resources.`,
      strength: 'Strong',
      confidence: 85,
    });
  } else if (hasIn2nd.length > 0) {
    yogas.push({
      name: 'Sunapha Yoga',
      description: `${hasIn2nd.join(', ')} in the 2nd house from Moon supports self-earned income and practical intelligence.`,
      strength: 'Moderate',
      confidence: 80,
    });
  } else if (hasIn12th.length > 0) {
    yogas.push({
      name: 'Anapha Yoga',
      description: `${hasIn12th.join(', ')} in the 12th house from Moon supports self-respect, good health, and generosity.`,
      strength: 'Moderate',
      confidence: 80,
    });
  }

  // 12. Dhana Yogas (1, 2, 5, 9, 11 lord connections)
  const lord1 = houseLords[1];
  const lord2 = houseLords[2];
  const lord5 = houseLords[5];
  const lord11 = houseLords[11];
  if (lord2 && lord11 && hasMutualSambandha(lord2, lord11)) {
    yogas.push({
      name: 'Dhana Yoga (2nd & 11th Lords)',
      description: `Wealth lord (${lord2}) and Gains lord (${lord11}) connect directly, strengthening earning and saving potential.`,
      strength: 'Strong',
      confidence: 90,
    });
  } else if (lord5 && lord9 && lord5 !== lord9 && hasMutualSambandha(lord5, lord9)) {
    yogas.push({
      name: 'Dhana Yoga (5th & 9th Lords)',
      description: `5th lord (${lord5}) and 9th lord (${lord9}) link luck and wisdom for long-term prosperity.`,
      strength: 'Strong',
      confidence: 88,
    });
  } else if (lord1 && lord2 && lord1 !== lord2 && hasMutualSambandha(lord1, lord2)) {
    yogas.push({
      name: 'Dhana Yoga (Lagna & 2nd Lord)',
      description: `1st lord (${lord1}) and 2nd lord (${lord2}) unite personal effort with steady savings.`,
      strength: 'Moderate',
      confidence: 84,
    });
  }

  // 13. Parivartana Yoga (Sign Exchange)
  for (let hA = 1; hA <= 12; hA++) {
    const lA = houseLords[hA];
    const sA = signOf(lA);
    const lASign = SIGNS[(signIndex(lagnaSign) + hA - 1) % 12];
    const hB = houseDistance(lagnaSign, sA);
    if (hB <= hA) continue;
    const lB = houseLords[hB];
    if (!lA || !lB || lA === lB) continue;
    const sB = signOf(lB);
    if (sB === lASign) {
      const hasDusthana = DUSTHANA.includes(hA) || DUSTHANA.includes(hB);
      const kind = hasDusthana ? 'Dainya Parivartana Yoga' : 'Maha Parivartana Yoga';
      yogas.push({
        name: `${kind} (Houses ${hA} ↔ ${hB})`,
        description: hasDusthana
          ? `${lA} and ${lB} exchange signs between Houses ${hA} and ${hB}, asking for extra patience before results stabilize.`
          : `${lA} and ${lB} exchange signs between auspicious Houses ${hA} and ${hB}, mutually strengthening both life areas.`,
        strength: hasDusthana ? 'Weak' : 'Strong',
        confidence: 88,
      });
    }
  }

  return yogas;
}

// ─── House Lords & Dynamic Life Area Scoring ────────────────────────────────

function computeHouseLords(chart: BirthChartData): Record<number, string> {
  const ascIdx = signIndex(chart.ascendant.sign);
  const lords: Record<number, string> = {};
  for (let i = 1; i <= 12; i++) {
    const houseSign = SIGNS[(ascIdx + i - 1) % 12];
    lords[i] = SIGN_LORDS[houseSign];
  }
  return lords;
}

function clampRating(val: number): number {
  return Math.max(1, Math.min(5, Math.round(val)));
}

function strengthDelta(strength?: PlanetStrength): number {
  if (!strength) return 0;
  if (strength.compositeScore >= 75) return 1.0;
  if (strength.compositeScore >= 60) return 0.5;
  if (strength.compositeScore <= 35) return -0.9;
  if (strength.compositeScore <= 45) return -0.4;
  return 0;
}

function computeRatingsAndConfidence(
  chart: BirthChartData,
  planets: PlanetAnalysis[],
  strengths: PlanetStrength[],
  yogas: YogaResult[],
  houseLords: Record<number, string>,
  options?: { timeAssumed?: boolean; navamsaScore?: number; dashamsaScore?: number },
): { ratings: Record<string, number>; confidenceScores: Record<string, number> } {
  const strOf = (name: string) => strengths.find((s) => s.planet === name);
  const planetOf = (name: string) => planets.find((p) => p.planet === name);

  const lord1 = houseLords[1];
  const lord2 = houseLords[2];
  const lord4 = houseLords[4];
  const lord5 = houseLords[5];
  const lord6 = houseLords[6];
  const lord7 = houseLords[7];
  const lord8 = houseLords[8];
  const lord9 = houseLords[9];
  const lord10 = houseLords[10];
  const lord11 = houseLords[11];

  // Career (10th lord + Saturn + Sun + D10 + Raja/Amala Yogas)
  let career = 3.0 + strengthDelta(strOf(lord10)) + 0.5 * strengthDelta(strOf('Sun')) + 0.5 * strengthDelta(strOf('Saturn'));
  if (options?.dashamsaScore) career += (options.dashamsaScore - 3) * 0.45;
  if (yogas.some((y) => /Raja Yoga|Bhadra|Hamsa|Amala|Ruchaka|Sasa/i.test(y.name))) career += 0.6;

  // Wealth (2nd + 11th lords + Jupiter + Venus + Dhana/Lakshmi Yogas)
  let wealth = 3.0 + 0.7 * strengthDelta(strOf(lord2)) + 0.7 * strengthDelta(strOf(lord11)) + 0.5 * strengthDelta(strOf('Jupiter'));
  if (yogas.some((y) => /Dhana Yoga|Lakshmi|Chandra-Mangal|Durudhara/i.test(y.name))) wealth += 0.6;

  // Marriage (7th lord + Venus + Jupiter + D9)
  let marriage = 3.0 + 0.8 * strengthDelta(strOf(lord7)) + 0.7 * strengthDelta(strOf('Venus'));
  if (options?.navamsaScore) marriage += (options.navamsaScore - 3) * 0.45;
  if (yogas.some((y) => /Malavya/i.test(y.name))) marriage += 0.5;

  // Health (1st lord + Sun + Moon + 6th/8th house pressure)
  let health = 3.0 + strengthDelta(strOf(lord1)) + 0.5 * strengthDelta(strOf('Sun')) + 0.5 * strengthDelta(strOf('Moon'));
  if (DUSTHANA.includes(planetOf(lord1)?.house ?? 1)) health -= 0.6;
  if (planetOf(lord6)?.dignity === 'Debilitated' || planetOf(lord8)?.dignity === 'Debilitated') health -= 0.3;

  // Intellect & Education (5th lord + 4th lord + Mercury + Jupiter + Saraswati/Budhaditya)
  let intellect = 3.0 + 0.7 * strengthDelta(strOf(lord5)) + 0.4 * strengthDelta(strOf(lord4)) + 0.7 * strengthDelta(strOf('Mercury'));
  if (yogas.some((y) => /Saraswati|Budhaditya|Bhadra|Gaja Kesari/i.test(y.name) && y.strength !== 'Weak')) intellect += 0.6;

  // Spirituality & Inner Peace (9th lord + Jupiter + Ketu + Moon)
  let spirituality = 3.0 + 0.7 * strengthDelta(strOf(lord9)) + 0.6 * strengthDelta(strOf('Jupiter')) + 0.4 * strengthDelta(strOf('Ketu'));
  if (yogas.some((y) => /Hamsa|Gaja Kesari|Vimala/i.test(y.name))) spirituality += 0.5;

  const ratings: Record<string, number> = {
    career: clampRating(career),
    wealth: clampRating(wealth),
    marriage: clampRating(marriage),
    health: clampRating(health),
    intellect: clampRating(intellect),
    spirituality: clampRating(spirituality),
  };

  // Confidence reflects birth-time certainty and ascendant cusp proximity
  const timePenalty = options?.timeAssumed ? 24 : 0;
  const sandhiPenalty = chart.ascendant.isRashiSandhi ? 12 : 0;
  const baseConf = Math.max(52, 92 - timePenalty - sandhiPenalty);
  const moonConf = Math.max(65, 94 - (options?.timeAssumed ? 10 : 0) - (chart.moon.isRashiSandhi ? 8 : 0));

  const confidenceScores: Record<string, number> = {
    career: baseConf,
    wealth: baseConf,
    marriage: Math.max(55, baseConf - 2),
    health: baseConf,
    intellect: moonConf,
    spirituality: moonConf,
  };

  return { ratings, confidenceScores };
}

// ─── Public API: Analyze Chart ──────────────────────────────────────────────

export function analyzeChart(
  chart: BirthChartData,
  options?: { timeAssumed?: boolean; navamsaScore?: number; dashamsaScore?: number },
): ChartAnalysis {
  const strengths = computeAllPlanetStrengths(chart);
  const planets: PlanetAnalysis[] = PLANET_KEYS.map((key) => {
    const data = chart[key] as PlanetPosition;
    const label = PLANET_LABELS[key];
    const house = data.house || houseDistance(chart.ascendant.sign, data.sign);
    const str = strengths.find((s) => s.planet === label);
    return {
      planet: label,
      sign: data.sign,
      house,
      bhavaHouse: data.bhavaHouse,
      dignity: getDignity(label, data.sign, data.degInSign),
      isRetrograde: !!data.isRetrograde,
      isCombust: !!str?.isCombust,
      isRashiSandhi: !!data.isRashiSandhi,
      degree: data.degree,
      speed: data.speed,
    };
  });

  const houseLords = computeHouseLords(chart);
  const manglik = analyzeManglik(chart);
  const yogas = detectYogas(chart, planets, houseLords);

  const kendraPlanets = planets.filter((p) => KENDRA.includes(p.house)).map((p) => p.planet);
  const trikonaPlanets = planets.filter((p) => TRIKONA.includes(p.house)).map((p) => p.planet);
  const dusthanaPlanets = planets.filter((p) => DUSTHANA.includes(p.house)).map((p) => p.planet);

  const remedies: string[] = [];
  for (const p of planets) {
    if (p.dignity === 'Debilitated' || (DUSTHANA.includes(p.house) && !['Rahu', 'Ketu'].includes(p.planet))) {
      const r = PLANET_REMEDIES[p.planet];
      if (r && r[0]) remedies.push(`${p.planet} (${p.dignity} in ${p.house}th House): ${r[0]}`);
    }
  }
  if (remedies.length === 0) {
    remedies.push('Maintain daily gratitude, honest speech, and kindness toward family and helpers.');
  }

  const afflictedPlanets = planets
    .filter((p) => p.dignity === 'Debilitated' || p.isCombust || (DUSTHANA.includes(p.house) && !['Rahu', 'Ketu'].includes(p.planet)))
    .map((p) => `${p.planet} (${p.dignity}${p.isCombust ? ', Combust' : ''} in ${p.house}th House)`);

  const { ratings, confidenceScores } = computeRatingsAndConfidence(
    chart,
    planets,
    strengths,
    yogas,
    houseLords,
    options,
  );

  return {
    planets,
    manglik,
    yogas,
    houseLords,
    kendraPlanets,
    trikonaPlanets,
    dusthanaPlanets,
    afflictedPlanets,
    remedies,
    ratings,
    confidenceScores,
  };
}

export function getNakshatraGana(nakshatraName: string): string {
  const idx = nakshatraIndex(nakshatraName);
  return getGana(idx);
}
