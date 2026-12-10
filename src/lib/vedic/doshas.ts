/**
 * Dosha Engine — Single Source of Truth for Classical Vedic Doshas & Transit Afflictions.
 *
 * Implements:
 * - Canonical Mangal Dosha (from Lagna, Moon, and Venus + BPHS cancellations)
 * - Kaal Sarp Dosha (12 variations)
 * - Pitra Dosha (Sun / 9th house / 9th lord affliction)
 * - Grahan Dosha (Solar / Lunar Eclipse combinations)
 * - Guru Chandal Dosha (Jupiter-Rahu / Jupiter-Ketu)
 * - Shrapit Dosha (Saturn-Rahu conjunction)
 * - Gandmool Dosha (junction nakshatras)
 * - Kemdrum Dosha & Kemdrum Bhanga
 * - Sade Sati & Dhaiya (live Saturn transit vs natal Moon)
 */

import { getCurrentTransitPositions, type BirthChartData, type PlanetPosition } from '@/lib/ephemeris';
import {
  SIGNS, signIndex, houseDistance, SIGN_LORDS, getDignity, doesPlanetAspectSign, type Sign,
} from './constants';

export interface DoshaResult {
  name: string;
  present: boolean;
  severity: 'None' | 'Mild' | 'Moderate' | 'Severe';
  description: string;
  cancellation: string[];
  remedy: string;
}

export interface CanonicalManglikResult {
  isManglik: boolean;
  marsHouseFromLagna: number;
  marsHouseFromMoon: number;
  marsHouseFromVenus: number;
  fromLagna: boolean;
  fromMoon: boolean;
  fromVenus: boolean;
  cancellations: string[];
  cancellation: string;
  severity: 'None' | 'Partial' | 'Full';
  doshaSeverity: DoshaResult['severity'];
}

function getPlanetSign(chart: BirthChartData, key: string): string {
  return (chart[key as keyof BirthChartData] as PlanetPosition)?.sign ?? '';
}

function getPlanetLongitude(chart: BirthChartData, key: string): number {
  return (chart[key as keyof BirthChartData] as PlanetPosition)?.longitude ?? 0;
}

function getPlanetHouse(chart: BirthChartData, key: string): number {
  return (chart[key as keyof BirthChartData] as PlanetPosition)?.house ?? 1;
}

// ─── 1. Canonical Mangal Dosha (Single Source of Truth) ───────────────────────

const MANGLIK_HOUSES = [1, 2, 4, 7, 8, 12];

export function evaluateCanonicalManglik(chart: BirthChartData): CanonicalManglikResult {
  const lagna = chart.ascendant.sign;
  const moonSign = chart.moon.sign;
  const venusSign = chart.venus.sign;
  const marsSign = chart.mars.sign;

  const marsHouseFromLagna = houseDistance(lagna, marsSign);
  const marsHouseFromMoon = houseDistance(moonSign, marsSign);
  const marsHouseFromVenus = houseDistance(venusSign, marsSign);

  const fromLagna = MANGLIK_HOUSES.includes(marsHouseFromLagna);
  const fromMoon = MANGLIK_HOUSES.includes(marsHouseFromMoon);
  const fromVenus = MANGLIK_HOUSES.includes(marsHouseFromVenus);

  const isManglik = fromLagna || fromMoon;
  const cancellations: string[] = [];

  if (isManglik || fromVenus) {
    if (marsHouseFromLagna === 1 && marsSign === 'Aries') cancellations.push('Mars in Aries in 1st house');
    if (marsHouseFromLagna === 4 && (marsSign === 'Scorpio' || marsSign === 'Aries')) cancellations.push('Mars in own sign in 4th house');
    if (marsHouseFromLagna === 7 && (marsSign === 'Capricorn' || marsSign === 'Pisces')) cancellations.push('Mars exalted or in Pisces in 7th');
    if (marsHouseFromLagna === 8 && (marsSign === 'Cancer' || marsSign === 'Sagittarius')) cancellations.push('Mars in Cancer/Sagittarius in 8th');
    if (marsHouseFromLagna === 12 && (marsSign === 'Taurus' || marsSign === 'Libra')) cancellations.push('Mars in Venus sign in 12th');
    if (marsHouseFromLagna === 2 && (marsSign === 'Gemini' || marsSign === 'Virgo')) cancellations.push('Mars in Mercury sign in 2nd');
    if (chart.mars.sign === chart.jupiter.sign) cancellations.push('Mars conjunct Jupiter');
    if (chart.mars.sign === chart.moon.sign) cancellations.push('Mars conjunct Moon');
    if (getDignity('Mars', marsSign) === 'Exalted' && !cancellations.some((c) => c.includes('exalted'))) {
      cancellations.push('Mars exalted');
    }
    if (doesPlanetAspectSign('Jupiter', chart.jupiter.sign, marsSign) && chart.jupiter.sign !== marsSign) {
      cancellations.push('Jupiter aspects Mars');
    }
  }

  let severity: CanonicalManglikResult['severity'] = 'None';
  let doshaSeverity: DoshaResult['severity'] = 'None';

  if (isManglik) {
    severity = fromLagna && fromMoon ? 'Full' : 'Partial';
    if (cancellations.length >= 2) {
      doshaSeverity = 'Mild';
    } else if (cancellations.length === 1) {
      doshaSeverity = fromLagna && fromMoon ? 'Moderate' : 'Mild';
    } else {
      doshaSeverity = fromLagna && fromMoon ? 'Severe' : 'Moderate';
    }
  } else if (fromVenus && cancellations.length === 0) {
    doshaSeverity = 'Mild';
  }

  const cancellation = !isManglik
    ? 'Not applicable'
    : cancellations.length > 0
      ? `Mitigated: ${cancellations.join('; ')}`
      : 'Active Manglik factors present without standard classical cancellation';

  return {
    isManglik,
    marsHouseFromLagna,
    marsHouseFromMoon,
    marsHouseFromVenus,
    fromLagna,
    fromMoon,
    fromVenus,
    cancellations,
    cancellation,
    severity,
    doshaSeverity,
  };
}

export function detectManglikDosha(chart: BirthChartData): DoshaResult {
  const m = evaluateCanonicalManglik(chart);
  const present = m.isManglik;

  return {
    name: 'Mangal Dosha (Kuja Dosha)',
    present,
    severity: m.doshaSeverity,
    description: present
      ? `Mars is placed in house ${m.marsHouseFromLagna} from Lagna and house ${m.marsHouseFromMoon} from Moon (${m.severity}). This indicates high energy and assertiveness in close partnerships.`
      : 'No standard Manglik placement detected.',
    cancellation: present ? m.cancellations : [],
    remedy: present
      ? 'Practice calm communication during disagreements, recite Hanuman Chalisa on Tuesdays, or match with a compatible Mars placement.'
      : '',
  };
}

// ─── 2. Kaal Sarp Dosha (12 Types) ──────────────────────────────────────────

const KAAL_SARP_NAMES = [
  'Anant Kaal Sarp (1st/7th axis)',
  'Kulik Kaal Sarp (2nd/8th axis)',
  'Vasuki Kaal Sarp (3rd/9th axis)',
  'Shankhapal Kaal Sarp (4th/10th axis)',
  'Padma Kaal Sarp (5th/11th axis)',
  'Mahapadma Kaal Sarp (6th/12th axis)',
  'Takshak Kaal Sarp (7th/1st axis)',
  'Karkotak Kaal Sarp (8th/2nd axis)',
  'Shankhachur Kaal Sarp (9th/3rd axis)',
  'Ghatak Kaal Sarp (10th/4th axis)',
  'Vishdhar Kaal Sarp (11th/5th axis)',
  'Sheshnag Kaal Sarp (12th/6th axis)',
];

export function detectKaalSarp(chart: BirthChartData): DoshaResult {
  const rahuLon = getPlanetLongitude(chart, 'rahu');
  const ketuLon = getPlanetLongitude(chart, 'ketu');
  const rahuHouse = getPlanetHouse(chart, 'rahu');

  const planetLons = ['sun', 'moon', 'mars', 'mercury', 'venus', 'jupiter', 'saturn'].map((k) =>
    getPlanetLongitude(chart, k),
  );

  const isBetween = (lon: number, start: number, end: number): boolean => {
    if (start < end) return lon > start && lon < end;
    return lon > start || lon < end;
  };

  const allInArc1 = planetLons.every((lon) => isBetween(lon, rahuLon, ketuLon));
  const allInArc2 = planetLons.every((lon) => isBetween(lon, ketuLon, rahuLon));
  const present = allInArc1 || allInArc2;

  const cancellations: string[] = [];
  if (present) {
    for (const key of ['sun', 'moon', 'mars', 'mercury', 'venus', 'jupiter', 'saturn']) {
      const sign = getPlanetSign(chart, key);
      if (sign === chart.rahu.sign || sign === chart.ketu.sign) {
        cancellations.push(`${key.toUpperCase()} conjunct nodal axis (creates partial break)`);
      }
    }
    const jupHouse = getPlanetHouse(chart, 'jupiter');
    if ([1, 4, 7, 10, 5, 9].includes(jupHouse)) {
      cancellations.push('Jupiter placed in Kendra/Trikona mitigates Kaal Sarp severity');
    }
  }

  const doshaName = KAAL_SARP_NAMES[(rahuHouse - 1) % 12] || 'Kaal Sarp Dosha';

  return {
    name: `Kaal Sarp Dosha (${doshaName})`,
    present,
    severity: present ? (cancellations.length > 0 ? 'Mild' : 'Moderate') : 'None',
    description: present
      ? `All seven classical planets lie between the Rahu–Ketu nodal axis (${doshaName}). Steady effort brings strong rise after early life lessons.`
      : 'No Kaal Sarp alignment detected.',
    cancellation: cancellations,
    remedy: present ? 'Pray peacefully on Mondays, help needy elders, and focus on consistent daily routines.' : '',
  };
}

// ─── 3. Pitra Dosha ─────────────────────────────────────────────────────────

export function detectPitraDosha(chart: BirthChartData): DoshaResult {
  const sunSign = chart.sun.sign;
  const rahuSign = chart.rahu.sign;
  const ketuSign = chart.ketu.sign;
  const saturnSign = chart.saturn.sign;

  const ninthSign = chart.houses?.[8] ?? SIGNS[(signIndex(chart.ascendant.sign) + 8) % 12];
  const ninthLord = SIGN_LORDS[ninthSign as Sign];
  const ninthLordPos = chart[ninthLord.toLowerCase() as keyof BirthChartData] as PlanetPosition | undefined;

  const sunAfflicted = sunSign === rahuSign || sunSign === ketuSign || sunSign === saturnSign;
  const ninthHouseAfflicted = rahuSign === ninthSign || ketuSign === ninthSign || (saturnSign === ninthSign && sunSign === ninthSign);
  const ninthLordAfflicted = ninthLordPos ? (ninthLordPos.sign === rahuSign || ninthLordPos.sign === ketuSign) : false;

  const present = sunAfflicted || ninthHouseAfflicted || ninthLordAfflicted;
  const cancellations: string[] = [];

  if (present) {
    if (getDignity('Sun', sunSign) === 'Exalted') cancellations.push('Sun is exalted in Aries (mitigates Pitra Dosha)');
    if (chart.jupiter.sign === sunSign || doesPlanetAspectSign('Jupiter', chart.jupiter.sign, sunSign)) {
      cancellations.push('Jupiter aspect on Sun provides protective relief');
    }
  }

  return {
    name: 'Pitra Dosha',
    present,
    severity: present ? (cancellations.length > 0 ? 'Mild' : 'Moderate') : 'None',
    description: present
      ? 'Sun or the 9th house of heritage is influenced by Rahu, Ketu, or Saturn, emphasizing gratitude toward parents and ancestors.'
      : 'No Pitra Dosha detected.',
    cancellation: cancellations,
    remedy: present ? 'Honor parents and elders, water a Peepal tree on Saturdays, and donate meals to the needy.' : '',
  };
}

// ─── 4. Grahan Dosha ────────────────────────────────────────────────────────

export function detectGrahanDosha(chart: BirthChartData): DoshaResult {
  const sunSign = chart.sun.sign;
  const moonSign = chart.moon.sign;
  const rahuSign = chart.rahu.sign;
  const ketuSign = chart.ketu.sign;

  const isSolarEclipse = sunSign === rahuSign || sunSign === ketuSign;
  const isLunarEclipse = moonSign === rahuSign || moonSign === ketuSign;
  const present = isSolarEclipse || isLunarEclipse;

  const cancellations: string[] = [];
  if (present) {
    if (isSolarEclipse && getDignity('Sun', sunSign) === 'Exalted') cancellations.push('Sun exalted');
    if (isLunarEclipse && getDignity('Moon', moonSign) === 'Exalted') cancellations.push('Moon exalted');
  }

  return {
    name: 'Grahan Dosha (Eclipse Combination)',
    present,
    severity: present ? (cancellations.length > 0 ? 'Mild' : 'Moderate') : 'None',
    description: present
      ? `${isSolarEclipse ? 'Sun' : ''}${isSolarEclipse && isLunarEclipse ? ' & ' : ''}${isLunarEclipse ? 'Moon' : ''} shares a sign with the nodal axis, creating occasional swings in confidence or mood.`
      : 'No Grahan Dosha present.',
    cancellation: cancellations,
    remedy: present ? 'Practice calm morning breathing or Gayatri Mantra, and share food or water kindly.' : '',
  };
}

// ─── 5. Guru Chandal Dosha ──────────────────────────────────────────────────

export function detectGuruChandal(chart: BirthChartData): DoshaResult {
  const jupSign = chart.jupiter.sign;
  const rahuSign = chart.rahu.sign;
  const ketuSign = chart.ketu.sign;
  const present = jupSign === rahuSign || jupSign === ketuSign;

  const cancellations: string[] = [];
  if (present) {
    const dig = getDignity('Jupiter', jupSign);
    if (dig === 'Exalted' || dig === 'Own Sign') {
      cancellations.push('Jupiter in own/exaltation sign weakens the Chandal defect');
    }
  }

  return {
    name: 'Guru Chandal Dosha',
    present,
    severity: present ? (cancellations.length > 0 ? 'Mild' : 'Moderate') : 'None',
    description: present
      ? 'Jupiter shares a sign with Rahu or Ketu, giving unconventional thinking and questioning of traditions.'
      : 'No Guru Chandal Dosha detected.',
    cancellation: cancellations,
    remedy: present ? 'Seek wise mentors, read thoughtfully, and donate yellow lentils on Thursdays.' : '',
  };
}

// ─── 6. Shrapit Dosha ───────────────────────────────────────────────────────

export function detectShrapitDosha(chart: BirthChartData): DoshaResult {
  const saturnSign = chart.saturn.sign;
  const rahuSign = chart.rahu.sign;
  const present = saturnSign === rahuSign;

  return {
    name: 'Shrapit Dosha (Saturn-Rahu Conjunction)',
    present,
    severity: present ? 'Moderate' : 'None',
    description: present
      ? 'Saturn and Rahu share a sign, asking for extra patience, persistence, and honest steady effort.'
      : 'No Shrapit Dosha detected.',
    cancellation: [],
    remedy: present ? 'Be fair and helpful toward workers and elderly people on Saturdays.' : '',
  };
}

// ─── 7. Gandmool Dosha ──────────────────────────────────────────────────────

const GANDMOOL_NAKSHATRAS = ['Ashwini', 'Ashlesha', 'Magha', 'Jyeshtha', 'Mula', 'Revati'];

export function detectGandmool(chart: BirthChartData): DoshaResult {
  const nakName = chart.nakshatra.name;
  const present = GANDMOOL_NAKSHATRAS.includes(nakName);

  return {
    name: 'Gandmool Dosha',
    present,
    severity: present ? 'Mild' : 'None',
    description: present
      ? `Born under ${nakName} nakshatra at a junction of zodiac elements, bringing deep intuition and unique life turns.`
      : 'Born in a regular non-Gandmool nakshatra.',
    cancellation: present ? ['Natural maturation after childhood and simple peace prayers'] : [],
    remedy: present ? 'Offer prayers or charity on the day the Moon visits your birth star.' : '',
  };
}

// ─── 8. Kemdrum Dosha ───────────────────────────────────────────────────────

export function detectKemdrum(chart: BirthChartData): DoshaResult {
  const moonSign = chart.moon.sign;
  const secondFromMoon = SIGNS[(signIndex(moonSign) + 1) % 12];
  const twelfthFromMoon = SIGNS[(signIndex(moonSign) + 11) % 12];

  const planetsToCheck = ['sun', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
  const hasInSecond = planetsToCheck.some((k) => (chart[k as keyof BirthChartData] as PlanetPosition)?.sign === secondFromMoon);
  const hasInTwelfth = planetsToCheck.some((k) => (chart[k as keyof BirthChartData] as PlanetPosition)?.sign === twelfthFromMoon);

  const present = !hasInSecond && !hasInTwelfth;
  const cancellations: string[] = [];

  if (present) {
    const moonHouse = chart.moon.house || 1;
    if ([1, 4, 7, 10].includes(moonHouse)) cancellations.push('Moon in Kendra from Lagna cancels Kemdrum Dosha (Kemdrum Bhanga)');
    const hasPlanetInKendraFromMoon = planetsToCheck.some((k) => {
      const pSign = (chart[k as keyof BirthChartData] as PlanetPosition)?.sign;
      return [1, 4, 7, 10].includes(houseDistance(moonSign, pSign));
    });
    if (hasPlanetInKendraFromMoon) cancellations.push('Planets in Kendra from Moon form Kemdrum Bhanga');
  }

  return {
    name: 'Kemdrum Dosha',
    present,
    severity: present ? (cancellations.length > 0 ? 'None' : 'Mild') : 'None',
    description: present
      ? (cancellations.length > 0
          ? 'Kemdrum condition is balanced by supporting Kendra placements (Kemdrum Bhanga).'
          : 'Moon is alone in neighboring signs, encouraging self-reliance and quiet reflection.')
      : 'Moon has supportive flanking planets.',
    cancellation: cancellations,
    remedy: present && cancellations.length === 0 ? 'Stay connected with supportive family and practice calm evening routines.' : '',
  };
}

// ─── 9. Sade Sati & Dhaiya (Current Saturn Transit vs Natal Moon) ───────────

export function detectSadeSati(chart: BirthChartData, transitSaturnSign?: string): DoshaResult {
  const saturnSign = transitSaturnSign ?? getCurrentTransitPositions().saturn.sign;
  const houseFromMoon = houseDistance(chart.moon.sign, saturnSign);

  const isSadeSati = [12, 1, 2].includes(houseFromMoon);
  const isDhaiya = [4, 8].includes(houseFromMoon);
  const present = isSadeSati || isDhaiya;

  const phaseLabel =
    houseFromMoon === 12
      ? 'Rising Phase (12th from Moon)'
      : houseFromMoon === 1
        ? 'Peak Phase (over natal Moon)'
        : houseFromMoon === 2
          ? 'Setting Phase (2nd from Moon)'
          : houseFromMoon === 4 || houseFromMoon === 8
            ? `Dhaiya (${houseFromMoon}th from Moon)`
            : 'Inactive';

  const saturnDignity = getDignity('Saturn', chart.saturn.sign, chart.saturn.degInSign);
  const cancellations: string[] = [];
  if (present && (saturnDignity === 'Exalted' || saturnDignity === 'Own Sign' || saturnDignity === 'Moolatrikona')) {
    cancellations.push(`Natal Saturn is ${saturnDignity}, softening transit pressure`);
  }

  return {
    name: isDhaiya ? 'Shani Dhaiya (Saturn Transit)' : `Sade Sati (${phaseLabel})`,
    present,
    severity: !present ? 'None' : houseFromMoon === 1 && cancellations.length === 0 ? 'Moderate' : 'Mild',
    description: present
      ? `Saturn is currently transiting ${saturnSign} (${phaseLabel} from your Moon in ${chart.moon.sign}), calling for steady discipline, patience, and careful budgeting.`
      : `Saturn is currently in ${saturnSign} (${houseFromMoon}th from your Moon) — outside Sade Sati and Dhaiya.`,
    cancellation: cancellations,
    remedy: present ? 'Keep expenses simple, stay patient with family, and help elderly or working people on Saturdays.' : '',
  };
}

// ─── Public API: Detect All Doshas ──────────────────────────────────────────

export function detectAllDoshas(chart: BirthChartData, transitSaturnSign?: string): DoshaResult[] {
  return [
    detectManglikDosha(chart),
    detectKaalSarp(chart),
    detectPitraDosha(chart),
    detectGrahanDosha(chart),
    detectGuruChandal(chart),
    detectShrapitDosha(chart),
    detectGandmool(chart),
    detectKemdrum(chart),
    detectSadeSati(chart, transitSaturnSign),
  ];
}

export function getActiveDoshas(doshas: DoshaResult[]): DoshaResult[] {
  return doshas.filter((d) => d.present && d.severity !== 'None');
}

export function formatDoshas(doshas: DoshaResult[]): string {
  const active = getActiveDoshas(doshas);
  if (active.length === 0) {
    return 'No active doshas detected. The chart is clear of major classical afflictions.';
  }
  return active
    .map((d) => {
      let text = `### ${d.name} (${d.severity} Severity)\n${d.description}`;
      if (d.cancellation.length > 0) {
        text += `\n* **Cancellations / Mitigations**: ${d.cancellation.join('; ')}`;
      }
      if (d.remedy) {
        text += `\n* **Prescribed Remedy**: ${d.remedy}`;
      }
      return text;
    })
    .join('\n\n');
}
