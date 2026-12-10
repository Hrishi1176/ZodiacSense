/**
 * Vivah Muhurta engine — deterministic auspicious marriage date scanner.
 *
 * Scans the next N months day by day using Swiss Ephemeris sunrise panchang,
 * filtering out:
 * - Rejected tithis (Rikta 4/9/14, Ashtami, Purnima, Amavasya)
 * - Inauspicious Nitya yogas (Vyatipata, Vaidhriti)
 * - Tuesday & Saturday
 * - Kharmas (Sun in Sagittarius or Pisces)
 * - Guru & Shukra Tara Asta (Jupiter or Venus combust)
 * - Weak Chandrabala & Tara Bala for either partner
 */

import { computeDailyPanchang, type BirthChartData } from '@/lib/ephemeris';
import { houseDistance, nakshatraIndex } from './constants';

export interface MuhurtaDate {
  date: string;       // YYYY-MM-DD
  weekday: string;    // e.g. "Thursday"
  tithi: string;      // e.g. "Shukla Paksha Dwitiya"
  nakshatra: string;  // Moon nakshatra of the day
  score: number;
  reasons: string[];
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const REJECTED_TITHIS = new Set([3, 8, 13, 18, 23, 28, 7, 22, 14, 29]);
const REJECTED_YOGAS = new Set(['Vyatipata', 'Vaidhriti']);
const REJECTED_WEEKDAYS = new Set([2, 6]);
const FAVORED_WEEKDAYS = new Set([1, 3, 4, 5]);
const KHARMAS_SUN_SIGNS = new Set(['Sagittarius', 'Pisces']);

const MARRIAGE_NAKSHATRAS = new Set([
  'Rohini', 'Mrigashira', 'Magha', 'Uttara Phalguni', 'Hasta', 'Swati',
  'Anuradha', 'Mula', 'Uttara Ashadha', 'Uttara Bhadrapada', 'Revati',
]);

const WEAK_CHANDRA_BALA = new Set([4, 6, 8, 12]);
const WEAK_TARA_REMAINDERS = new Set([0, 2, 4, 6, 8]);
const GOOD_GURU_BALA = new Set([2, 5, 7, 9, 11]);
const GOOD_VENUS_BALA = new Set([1, 2, 3, 5, 9, 11]);

function toISO(d: Date): string {
  return d.toISOString().split('T')[0];
}

export function computeMarriageMuhurtas(
  chart1: BirthChartData,
  chart2: BirthChartData,
  options?: { months?: number; topN?: number; lat?: number; lng?: number; brideMoonSign?: string },
): MuhurtaDate[] {
  const months = options?.months ?? 12;
  const topN = options?.topN ?? 8;

  const p1MoonSign = chart1.moon.sign;
  const p2MoonSign = chart2.moon.sign;
  const brideMoonSign = options?.brideMoonSign ?? p2MoonSign;
  const p1NakIdx = nakshatraIndex(chart1.nakshatra.name);
  const p2NakIdx = nakshatraIndex(chart2.nakshatra.name);

  const results: MuhurtaDate[] = [];

  const start = new Date();
  start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + months);

  for (const cursor = new Date(start); cursor < end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const panchang = computeDailyPanchang(toISO(cursor), options?.lat, options?.lng);
    const reasons: string[] = [];
    let score = 0;
    let rejected = false;

    if (REJECTED_TITHIS.has(panchang.tithiIndex)) rejected = true;
    if (REJECTED_YOGAS.has(panchang.yogaName)) rejected = true;
    if (REJECTED_WEEKDAYS.has(panchang.weekday)) rejected = true;
    if (KHARMAS_SUN_SIGNS.has(panchang.sunSign)) rejected = true;
    if (panchang.jupiterCombust || panchang.venusCombust) rejected = true;

    const cb1 = houseDistance(p1MoonSign, panchang.moonSign);
    const cb2 = houseDistance(p2MoonSign, panchang.moonSign);
    if (WEAK_CHANDRA_BALA.has(cb1) || WEAK_CHANDRA_BALA.has(cb2)) rejected = true;

    const tara1 = ((nakshatraIndex(panchang.moonNakshatra) - p1NakIdx + 27) % 27) + 1;
    const tara2 = ((nakshatraIndex(panchang.moonNakshatra) - p2NakIdx + 27) % 27) + 1;
    if (WEAK_TARA_REMAINDERS.has(tara1 % 9) || WEAK_TARA_REMAINDERS.has(tara2 % 9)) rejected = true;

    if (rejected) continue;

    if (MARRIAGE_NAKSHATRAS.has(panchang.moonNakshatra)) {
      score += 3;
      reasons.push(`Marriage nakshatra ${panchang.moonNakshatra}`);
    }
    if (FAVORED_WEEKDAYS.has(panchang.weekday)) {
      score += 2;
      reasons.push(`Favorable weekday (${WEEKDAY_NAMES[panchang.weekday]})`);
    }
    if (panchang.tithiIndex < 15) {
      score += 1;
      reasons.push('Shukla Paksha (waxing Moon)');
    }

    const guruBala = houseDistance(brideMoonSign, panchang.jupiterSign);
    if (GOOD_GURU_BALA.has(guruBala)) {
      score += 2;
      reasons.push(`Guru Bala — Jupiter ${guruBala}th from Moon`);
    }
    const venusBala = houseDistance(brideMoonSign, panchang.venusSign);
    if (GOOD_VENUS_BALA.has(venusBala)) {
      score += 1;
      reasons.push(`Venus Bala — Venus ${venusBala}th from Moon`);
    }
    reasons.push(`Strong Chandrabala (${cb1}th & ${cb2}th from Moons) and Tara Bala for both partners`);

    results.push({
      date: panchang.date,
      weekday: WEEKDAY_NAMES[panchang.weekday],
      tithi: panchang.tithiName,
      nakshatra: panchang.moonNakshatra,
      score,
      reasons,
    });
  }

  results.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
  return results.slice(0, topN).sort((a, b) => a.date.localeCompare(b.date));
}
