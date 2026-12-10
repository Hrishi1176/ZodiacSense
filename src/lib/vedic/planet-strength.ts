/**
 * Planet Strength Engine — Deterministic Vedic Shadbala & Planetary Dignity Engine.
 *
 * Implements classical Brihat Parashara Hora Shastra (BPHS) Sixfold Strength:
 * 1. Sthana Bala (Positional Strength)
 * 2. Dig Bala (Directional Strength)
 * 3. Kala Bala (Temporal Strength — Diurnal/Nocturnal & Lunar Phase)
 * 4. Chesta Bala (Motional Strength — Retrogression / Speed)
 * 5. Naisargika Bala (Natural Inherent Strength)
 * 6. Drik Bala (Aspectual Strength from Natural Benefics/Malefics)
 *
 * Also computes Combustion (Asta) with retrograde-aware orbs and Planetary War (Graha Yuddha).
 */

import type { BirthChartData, PlanetPosition } from '@/lib/ephemeris';
import { getDignity, doesPlanetAspectSign, type Dignity } from './constants';

export interface PlanetStrength {
  planet: string;
  sign: string;
  house: number;
  dignity: Dignity;
  dignityScore: number;       // 0–10
  isCombust: boolean;
  combustionScore: number;    // 0–10 (10 = not combust)
  isRetrograde: boolean;
  retrogradeScore: number;    // 0–10
  digbalaScore: number;       // 0–10
  sthanaBalaScore: number;    // 0–10
  kalaBalaScore: number;      // 0–10
  chestaBalaScore: number;    // 0–10
  drikBalaScore: number;      // 0–10
  isAtWar?: boolean;
  warResult?: 'Winner' | 'Loser' | 'None';
  totalShadbalaRupas: number; // ~3.5 to 9.5 Rupas (calibrated to BPHS minimums)
  isShadbalaAdequate: boolean;
  compositeScore: number;     // 0–100 weighted normalized score
  summary: string;
}

// ─── Classical Combustion Thresholds (Asta) ──────────────────────────────────

const COMBUSTION_ORBS_DIRECT: Record<string, number> = {
  Moon: 12,
  Mars: 17,
  Mercury: 14,
  Venus: 10,
  Jupiter: 11,
  Saturn: 15,
};

const COMBUSTION_ORBS_RETRO: Record<string, number> = {
  Mercury: 12,
  Venus: 8,
};

export function checkCombustion(
  planetLongitude: number,
  sunLongitude: number,
  planetName: string,
  isRetrograde = false,
): { isCombust: boolean; distance: number; severelyCombust: boolean; isCazimi: boolean } {
  if (['Sun', 'Rahu', 'Ketu'].includes(planetName)) {
    return { isCombust: false, distance: 180, severelyCombust: false, isCazimi: false };
  }

  const orb = (isRetrograde && COMBUSTION_ORBS_RETRO[planetName]) || COMBUSTION_ORBS_DIRECT[planetName] || 15;
  let diff = Math.abs(planetLongitude - sunLongitude);
  if (diff > 180) diff = 360 - diff;

  const isCazimi = diff <= 1.0; // Heart of the Sun
  const isCombust = !isCazimi && diff <= orb;
  const severelyCombust = isCombust && diff <= orb / 2;

  return {
    isCombust,
    distance: parseFloat(diff.toFixed(2)),
    severelyCombust,
    isCazimi,
  };
}

// ─── Planetary War (Graha Yuddha) ────────────────────────────────────────────

const WAR_PLANETS = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'] as const;

export function detectPlanetaryWar(
  planetName: string,
  chart: BirthChartData,
): { isAtWar: boolean; warResult: 'Winner' | 'Loser' | 'None'; opponent?: string } {
  if (!WAR_PLANETS.includes(planetName as (typeof WAR_PLANETS)[number])) {
    return { isAtWar: false, warResult: 'None' };
  }

  const targetPos = chart[planetName.toLowerCase() as keyof BirthChartData] as PlanetPosition | undefined;
  if (!targetPos) return { isAtWar: false, warResult: 'None' };

  for (const other of WAR_PLANETS) {
    if (other === planetName) continue;
    const otherPos = chart[other.toLowerCase() as keyof BirthChartData] as PlanetPosition | undefined;
    if (!otherPos) continue;

    let diff = Math.abs(targetPos.longitude - otherPos.longitude);
    if (diff > 180) diff = 360 - diff;
    if (diff <= 1.0) {
      // Lower sidereal longitude generally leads northern/disc precedence approximation when latitude is unavailable
      const won = targetPos.longitude <= otherPos.longitude;
      return {
        isAtWar: true,
        warResult: won ? 'Winner' : 'Loser',
        opponent: other,
      };
    }
  }

  return { isAtWar: false, warResult: 'None' };
}

// ─── Directional Strength (Digbala) ──────────────────────────────────────────

const DIGBALA_PEAK: Record<string, number> = {
  Sun: 10, Moon: 4, Mars: 10, Mercury: 1,
  Jupiter: 1, Venus: 4, Saturn: 7,
  Rahu: 7, Ketu: 1,
};

export function computeDigbala(planetName: string, house: number): number {
  const peak = DIGBALA_PEAK[planetName] ?? 1;
  const dist = Math.min(
    Math.abs(house - peak),
    12 - Math.abs(house - peak),
  );
  return Math.max(1, 10 - dist * 1.5);
}

// ─── Positional Strength (Sthana Bala) ───────────────────────────────────────

export function computeSthanaBala(planet: string, sign: string, degInSign: number, house: number): number {
  let score = 5;
  const dignity = getDignity(planet, sign, degInSign);

  switch (dignity) {
    case 'Exalted': score = 10; break;
    case 'Moolatrikona': score = 9; break;
    case 'Own Sign': score = 8; break;
    case 'Friend': score = 6.5; break;
    case 'Neutral': score = 5; break;
    case 'Enemy': score = 3; break;
    case 'Debilitated': score = 1; break;
  }

  if ([1, 4, 7, 10].includes(house)) score = Math.min(10, score + 1.5);
  else if ([3, 6, 9, 12].includes(house)) score = Math.max(1, score - 0.5);

  return parseFloat(score.toFixed(2));
}

// ─── Temporal Strength (Kala Bala) ───────────────────────────────────────────

export function computeKalaBala(planet: string, isDayBirth: boolean, paksha: string, tithiElapsedPercent: number): number {
  let score = 5;
  if (isDayBirth) {
    if (['Sun', 'Jupiter', 'Venus'].includes(planet)) score = 8.5;
    else if (['Moon', 'Mars', 'Saturn'].includes(planet)) score = 4.0;
    else score = 7.5;
  } else {
    if (['Moon', 'Mars', 'Saturn'].includes(planet)) score = 8.5;
    else if (['Sun', 'Jupiter', 'Venus'].includes(planet)) score = 4.0;
    else score = 7.5;
  }

  // Paksha Bala: Moon & natural benefics gain strength in Shukla Paksha (waxing)
  const isWaxing = paksha === 'Shukla Paksha';
  if (planet === 'Moon' || planet === 'Jupiter' || planet === 'Venus') {
    const pakshaBonus = isWaxing ? 1.5 : -0.5;
    score += pakshaBonus * (0.5 + (tithiElapsedPercent / 100) * 0.5);
  }

  return parseFloat(Math.min(10, Math.max(1, score)).toFixed(2));
}

// ─── Motional Strength (Chesta Bala) ─────────────────────────────────────────

export function computeChestaBala(planet: string, isRetrograde: boolean, speed?: number): number {
  if (planet === 'Sun' || planet === 'Moon') return 7.0;
  if (planet === 'Rahu' || planet === 'Ketu') return 6.0;
  if (isRetrograde) return 9.5;
  if (speed !== undefined && speed > 0.9) return 8.0;
  return 5.5;
}

// ─── Aspectual Strength (Drik Bala) ──────────────────────────────────────────

export function computeDrikBala(planetName: string, targetSign: string, chart: BirthChartData): number {
  let score = 5.5;
  const naturalBenefics = ['Jupiter', 'Venus', 'Mercury', 'Moon'];
  const naturalMalefics = ['Saturn', 'Mars', 'Rahu', 'Ketu', 'Sun'];

  for (const key of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'] as const) {
    const label = key.charAt(0).toUpperCase() + key.slice(1);
    if (label === planetName) continue;
    const pos = chart[key] as PlanetPosition | undefined;
    if (!pos) continue;

    if (doesPlanetAspectSign(label, pos.sign, targetSign)) {
      if (label === 'Jupiter') score += 1.8;
      else if (naturalBenefics.includes(label)) score += 1.0;
      else if (naturalMalefics.includes(label)) score -= 0.9;
    }
  }

  return parseFloat(Math.min(10, Math.max(1, score)).toFixed(2));
}

// ─── Naisargika (Natural) Inherent Strength (BPHS) ───────────────────────────

const NAISARGIKA_BALA: Record<string, number> = {
  Sun: 1.0,
  Moon: 0.857,
  Venus: 0.714,
  Jupiter: 0.571,
  Mercury: 0.428,
  Mars: 0.285,
  Saturn: 0.143,
  Rahu: 0.333,
  Ketu: 0.333,
};

// Classical minimum Shadbala requirements in Rupas
const MINIMUM_SHADBALA_RUPAS: Record<string, number> = {
  Sun: 6.5, Moon: 6.0, Mars: 5.0, Mercury: 7.0, Jupiter: 6.5, Venus: 5.5, Saturn: 5.0,
  Rahu: 5.0, Ketu: 5.0,
};

// ─── Single Planet Strength Computation ──────────────────────────────────────

export function evaluatePlanetStrength(
  planetName: string,
  chart: BirthChartData,
): PlanetStrength {
  const planetPos = (chart[planetName.toLowerCase() as keyof BirthChartData] as PlanetPosition) || {
    sign: 'Aries',
    longitude: 0,
    degInSign: 0,
    house: 1,
    isRetrograde: false,
  };

  const sign = planetPos.sign;
  const house = planetPos.house || 1;
  const degInSign = planetPos.degInSign || 0;
  const isRetrograde = !!planetPos.isRetrograde;
  const dignity = getDignity(planetName, sign, degInSign);

  const combustion = checkCombustion(planetPos.longitude, chart.sun.longitude, planetName, isRetrograde);
  let combustionScore = 10;
  if (combustion.isCazimi) combustionScore = 10;
  else if (combustion.severelyCombust) combustionScore = 2;
  else if (combustion.isCombust) combustionScore = 5;

  const digbalaScore = computeDigbala(planetName, house);
  const sthanaBalaScore = computeSthanaBala(planetName, sign, degInSign, house);
  const kalaBalaScore = computeKalaBala(
    planetName,
    chart.panchang.isDayBirth,
    chart.panchang.paksha,
    chart.panchang.tithiElapsedPercent,
  );
  const chestaBalaScore = computeChestaBala(planetName, isRetrograde, planetPos.speed);
  const drikBalaScore = computeDrikBala(planetName, sign, chart);
  const war = detectPlanetaryWar(planetName, chart);

  let dignityScore = 5;
  switch (dignity) {
    case 'Exalted': dignityScore = 10; break;
    case 'Moolatrikona': dignityScore = 9; break;
    case 'Own Sign': dignityScore = 8; break;
    case 'Friend': dignityScore = 6.5; break;
    case 'Neutral': dignityScore = 5; break;
    case 'Enemy': dignityScore = 3; break;
    case 'Debilitated': dignityScore = 1; break;
  }

  const retrogradeScore = isRetrograde ? 9 : 5;

  // Calibrated sixfold Shadbala in Rupas (1.0 Rupa = 60 Virupas; typical range 3.5–9.5 Rupas)
  const rawRupas =
    sthanaBalaScore * 0.28 +
    digbalaScore * 0.16 +
    kalaBalaScore * 0.16 +
    chestaBalaScore * 0.16 +
    drikBalaScore * 0.12 +
    (NAISARGIKA_BALA[planetName] ?? 0.5) * 1.6 +
    (war.isAtWar ? (war.warResult === 'Winner' ? 0.4 : -0.6) : 0) -
    (combustion.severelyCombust ? 1.0 : combustion.isCombust ? 0.5 : 0);

  const totalShadbalaRupas = parseFloat(Math.max(1.5, rawRupas).toFixed(2));
  const minRequired = MINIMUM_SHADBALA_RUPAS[planetName] || 5.5;
  const isShadbalaAdequate = totalShadbalaRupas >= minRequired;

  const composite = Math.min(
    100,
    Math.max(
      10,
      Math.round(
        sthanaBalaScore * 3.2 +
          digbalaScore * 1.8 +
          kalaBalaScore * 1.3 +
          chestaBalaScore * 1.3 +
          drikBalaScore * 1.0 +
          combustionScore * 1.4 -
          (war.warResult === 'Loser' ? 8 : 0),
      ),
    ),
  );

  let summary = `${planetName} in ${sign} (${house}th House) is ${dignity}`;
  if (combustion.isCazimi) summary += ', in Cazimi (brilliant alignment with Sun)';
  else if (combustion.isCombust) summary += `, combust within ${combustion.distance}° of Sun`;
  if (isRetrograde) summary += ', retrograde (high Chesta Bala)';
  if (war.isAtWar) summary += `, in Graha Yuddha with ${war.opponent} (${war.warResult})`;
  summary += `. Shadbala: ${totalShadbalaRupas} Rupas (${isShadbalaAdequate ? 'Strong & Adequate' : 'Needs Astrological Support'}).`;

  return {
    planet: planetName,
    sign,
    house,
    dignity,
    dignityScore,
    isCombust: combustion.isCombust,
    combustionScore,
    isRetrograde,
    retrogradeScore,
    digbalaScore,
    sthanaBalaScore,
    kalaBalaScore,
    chestaBalaScore,
    drikBalaScore,
    isAtWar: war.isAtWar,
    warResult: war.warResult,
    totalShadbalaRupas,
    isShadbalaAdequate,
    compositeScore: composite,
    summary,
  };
}

// ─── Public API: Compute All Planet Strengths ────────────────────────────────

export const CORE_PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];

export function computeAllPlanetStrengths(chart: BirthChartData): PlanetStrength[] {
  return CORE_PLANETS.map((p) => evaluatePlanetStrength(p, chart));
}

export function formatPlanetStrengths(strengths: PlanetStrength[]): string {
  const header = '| Planet | Sign | House | Dignity | Retro | Combust | Digbala | Shadbala (Rupas) | Score |';
  const divider = '|---|---|---|---|---|---|---|---|---|';
  const rows = strengths.map(
    (s) =>
      `| ${s.planet} | ${s.sign} | ${s.house} | ${s.dignity} | ${s.isRetrograde ? 'Yes' : 'No'} | ${s.isCombust ? 'Yes' : 'No'} | ${s.digbalaScore}/10 | ${s.totalShadbalaRupas} (${s.isShadbalaAdequate ? '✅' : '⚠️'}) | ${s.compositeScore}/100 |`,
  );
  return [header, divider, ...rows].join('\n');
}
