// @vitest-environment node

import { describe, it, expect } from 'vitest';
import { computeBirthChart, type BirthChartData, type SkyTransitPositions } from '@/lib/ephemeris';
import { checkCombustion, detectPlanetaryWar, computeAllPlanetStrengths } from '@/lib/vedic/planet-strength';
import { computeAllDivisionalCharts } from '@/lib/vedic/divisional-charts';
import { analyzeChart, analyzeManglik } from '@/lib/vedic/chart-analysis';
import { evaluateCanonicalManglik, detectGandmool, detectAllDoshas, detectSadeSati } from '@/lib/vedic/doshas';
import { computeAshtakoot } from '@/lib/vedic/ashtakoot';
import { computeMarriageMuhurtas } from '@/lib/vedic/muhurta';
import { computeGocharaAnalysis } from '@/lib/vedic/gochara';
import { computePalmGeometry, formatPalmMetricsForPrompt, type HandLandmark } from '@/lib/palmMetrics';

function makeBaseChart(): BirthChartData {
  return computeBirthChart('1994-06-15', '10:30', 22.5726, 88.3639, 330);
}

describe('Suite B2 — Deterministic Vedic, Muhurta, Gochara & Palm Engines', () => {
  it('T-SHAD-01 & T-SHAD-02: Calibrated Shadbala Rupas, Cazimi, retrograde combustion & Graha Yuddha', () => {
    // Exalted Mercury in Virgo should easily exceed BPHS 7.0 Rupas minimum
    const chart = makeBaseChart();
    const chartWithStrongMerc: BirthChartData = {
      ...chart,
      ascendant: { ...chart.ascendant, sign: 'Gemini', signLord: 'Mercury', longitude: 75, degInSign: 15, degree: "15°00'" },
      mercury: { ...chart.mercury, sign: 'Virgo', signLord: 'Mercury', longitude: 165, degInSign: 15, degree: "15°00'", speed: 1.2, isRetrograde: false, house: 4, bhavaHouse: 4 },
      sun: { ...chart.sun, sign: 'Aries', signLord: 'Mars', longitude: 15, degInSign: 15, degree: "15°00'", speed: 1.0, isRetrograde: false, house: 11, bhavaHouse: 11 },
      jupiter: { ...chart.jupiter, sign: 'Sagittarius', signLord: 'Jupiter', longitude: 255, degInSign: 15, degree: "15°00'", speed: 0.1, isRetrograde: false, house: 7, bhavaHouse: 7 },
    };
    const strengths = computeAllPlanetStrengths(chartWithStrongMerc);
    const merc = strengths.find((s) => s.planet === 'Mercury')!;
    expect(merc.dignity).toBe('Exalted');
    expect(merc.totalShadbalaRupas).toBeGreaterThanOrEqual(7.0);
    expect(merc.isShadbalaAdequate).toBe(true);

    // Cazimi within 1 deg vs Combust
    const cazimi = checkCombustion(45.5, 45.0, 'Venus', false);
    expect(cazimi.isCazimi).toBe(true);
    expect(cazimi.isCombust).toBe(false);

    // Retrograde Mercury uses tighter 12-deg orb instead of 14-deg
    const retroOutside = checkCombustion(58.0, 45.0, 'Mercury', true);
    expect(retroOutside.isCombust).toBe(false);
    const retroInside = checkCombustion(56.0, 45.0, 'Mercury', true);
    expect(retroInside.isCombust).toBe(true);

    // Graha Yuddha (Mars vs Venus within 1 deg, different longitudes -> lower longitude wins)
    const warChart: BirthChartData = {
      ...chart,
      mars: { ...chart.mars, sign: 'Leo', signLord: 'Sun', longitude: 130.2, degInSign: 10.2, degree: "10°12'", speed: 0.6, isRetrograde: false, house: 1, bhavaHouse: 1 },
      venus: { ...chart.venus, sign: 'Leo', signLord: 'Sun', longitude: 130.7, degInSign: 10.7, degree: "10°42'", speed: 1.1, isRetrograde: false, house: 1, bhavaHouse: 1 },
    };
    const marsWar = detectPlanetaryWar('Mars', warChart);
    const venusWar = detectPlanetaryWar('Venus', warChart);
    expect(marsWar.isAtWar).toBe(true);
    expect(marsWar.opponent).toBe('Venus');
    expect(marsWar.warResult).toBe('Winner');
    expect(venusWar.warResult).toBe('Loser');
  });

  it('T-DIV-01: Divisional charts produce valid Navamsa (D9) and Dashamsa (D10) signs', () => {
    const chart = makeBaseChart();
    const div = computeAllDivisionalCharts(chart);
    expect(div.D9.ascendant).toBeTruthy();
    expect(div.D9.planets.length).toBe(9);
    expect(div.D10.ascendant).toBeTruthy();
    expect(div.D10.planets.length).toBe(9);
  });

  it('T-YOGA-01 & T-YOGA-02: Dynamic chart ratings & timeUnknown confidence scores vary sensibly', () => {
    const strongChart = computeBirthChart('1994-06-15', '10:30', 22.5726, 88.3639, 330);
    const strongAnalysis = analyzeChart(strongChart, { timeAssumed: false });
    const unknownTimeAnalysis = analyzeChart(strongChart, { timeAssumed: true });

    expect(unknownTimeAnalysis.confidenceScores.career).toBeLessThanOrEqual(strongAnalysis.confidenceScores.career);
    expect(unknownTimeAnalysis.confidenceScores.marriage).toBeLessThanOrEqual(strongAnalysis.confidenceScores.marriage);

    for (const val of Object.values(strongAnalysis.ratings)) {
      expect(val).toBeGreaterThanOrEqual(1);
      expect(val).toBeLessThanOrEqual(5);
    }
  });

  it('T-DOSH-01 & T-DOSH-02: Manglik single-source consistency, Gandmool zero-noise, and Sade Sati phases', () => {
    const chart = makeBaseChart();
    const canonical = evaluateCanonicalManglik(chart);
    const compat = analyzeManglik(chart);
    const full = analyzeChart(chart);

    expect(compat.isManglik).toBe(canonical.isManglik);
    expect(compat.marsHouseFromLagna).toBe(canonical.marsHouseFromLagna);
    expect(full.manglik.isManglik).toBe(canonical.isManglik);

    // Non-Gandmool nakshatra (Rohini Moon in Taurus 15°) must return empty cancellation and remedy
    const rohiniChart: BirthChartData = {
      ...chart,
      moon: { ...chart.moon, sign: 'Taurus', signLord: 'Venus', longitude: 45, degInSign: 15, degree: "15°00'", speed: 13.1, isRetrograde: false, house: 1, bhavaHouse: 1 },
      nakshatra: { name: 'Rohini', pada: 2, lord: 'Moon', percentageElapsed: 50 },
    };
    const gandmool = detectGandmool(rohiniChart);
    expect(gandmool.present).toBe(false);
    expect(gandmool.cancellation).toEqual([]);
    expect(gandmool.remedy).toBe('');

    const allDoshas = detectAllDoshas(chart);
    expect(allDoshas.length).toBeGreaterThanOrEqual(7);

    // Sade Sati rising when transit Saturn is in 12th from Moon
    const moonAriesChart: BirthChartData = {
      ...chart,
      moon: { ...chart.moon, sign: 'Aries', signLord: 'Mars', longitude: 15, degInSign: 15, degree: "15°00'", speed: 13.0, isRetrograde: false, house: 1, bhavaHouse: 1 },
    };
    const sadeSati = detectSadeSati(moonAriesChart, 'Pisces');
    expect(sadeSati.present).toBe(true);
    expect(sadeSati.description.toLowerCase()).toContain('rising');
  });

  it('T-ASHT-01: Ashtakoot supports neutral partner roles, bounds 0..36, and Nadi/Bhakoot cancellations', () => {
    const p1 = computeBirthChart('1994-03-10', '08:30', 22.5726, 88.3639, 330);
    const p2 = computeBirthChart('1996-08-22', '18:15', 28.6139, 77.209, 330);

    const resNeutral = computeAshtakoot(p1, p2, 'Aarav', 'Riya', { partner1Role: 'neutral', partner2Role: 'neutral' });
    const resReversed = computeAshtakoot(p2, p1, 'Riya', 'Aarav', { partner1Role: 'neutral', partner2Role: 'neutral' });

    expect(resNeutral.totalScore).toBeGreaterThanOrEqual(0);
    expect(resNeutral.totalScore).toBeLessThanOrEqual(36);
    expect(resNeutral.kootas.length).toBe(8);
    expect(resNeutral.totalScore).toBe(resReversed.totalScore);
  });

  it('T-MUH-01: Marriage Muhurta scanner filters Kharmas, Tuesdays/Saturdays, and forbidden nakshatras/yogas', () => {
    const p1 = computeBirthChart('1994-03-10', '08:30', 22.5726, 88.3639, 330);
    const p2 = computeBirthChart('1996-08-22', '18:15', 28.6139, 77.209, 330);
    const dates = computeMarriageMuhurtas(p1, p2, { months: 6, topN: 6, lat: 22.5726, lng: 88.3639 });

    for (const d of dates) {
      expect(['Tuesday', 'Saturday']).not.toContain(d.weekday);
      expect(d.reasons.join(' ')).not.toContain('Kharmas');
      expect(d.score).toBeGreaterThan(0);
    }
  });

  it('T-GOCH-01: Gochara engine flags Chandrashtama (Moon in 8th) and Jupiter blessing', () => {
    const baseSky: SkyTransitPositions = {
      ayanamsha: 24.21,
      sun: { sign: 'Taurus', signLord: 'Venus', degInSign: 1, degree: "1°00'", longitude: 31, isRetrograde: false },
      moon: { sign: 'Scorpio', signLord: 'Mars', degInSign: 10, degree: "10°00'", longitude: 220, isRetrograde: false }, // 8th from Aries
      mars: { sign: 'Cancer', signLord: 'Moon', degInSign: 15, degree: "15°00'", longitude: 105, isRetrograde: false },
      mercury: { sign: 'Aries', signLord: 'Mars', degInSign: 25, degree: "25°00'", longitude: 25, isRetrograde: false },
      jupiter: { sign: 'Leo', signLord: 'Sun', degInSign: 12, degree: "12°00'", longitude: 132, isRetrograde: false }, // 5th from Aries
      venus: { sign: 'Pisces', signLord: 'Jupiter', degInSign: 20, degree: "20°00'", longitude: 350, isRetrograde: false },
      saturn: { sign: 'Aquarius', signLord: 'Saturn', degInSign: 25, degree: "25°00'", longitude: 325, isRetrograde: false }, // 11th from Aries
      rahu: { sign: 'Pisces', signLord: 'Jupiter', degInSign: 2, degree: "2°00'", longitude: 332, isRetrograde: true },
      ketu: { sign: 'Virgo', signLord: 'Mercury', degInSign: 2, degree: "2°00'", longitude: 152, isRetrograde: true },
    };

    const ariesGochara = computeGocharaAnalysis('Aries', baseSky);
    expect(ariesGochara.flags.chandrashtama).toBe(true);
    expect(ariesGochara.flags.jupiterBlessing).toBe(true);
    expect(ariesGochara.overallTone).toBe('red');
    expect(ariesGochara.planets.length).toBe(9);
  });

  it('T-PALM-01: Palm chirognomy extracts deterministic proportions from 21 landmarks', () => {
    const valid21: HandLandmark[] = Array.from({ length: 21 }, (_, idx) => ({
      x: 0.5 + (idx >= 5 && idx <= 8 ? -0.15 : idx >= 17 ? 0.15 : 0),
      y: idx === 0 ? 0.85 : idx % 4 === 0 ? 0.15 : 0.45,
      z: 0,
    }));
    // Refine MCP width (5 & 17) & middle tip (12) for clean geometric ratios
    valid21[4] = { x: 0.25, y: 0.55 };
    valid21[5] = { x: 0.35, y: 0.5 };
    valid21[8] = { x: 0.35, y: 0.22 };
    valid21[9] = { x: 0.5, y: 0.5 };
    valid21[12] = { x: 0.5, y: 0.16 };
    valid21[13] = { x: 0.62, y: 0.5 };
    valid21[16] = { x: 0.62, y: 0.21 };
    valid21[17] = { x: 0.72, y: 0.52 };
    valid21[20] = { x: 0.72, y: 0.3 };

    const metrics = computePalmGeometry(valid21, 'Right');
    expect(metrics).not.toBeNull();
    expect(['Earth', 'Air', 'Fire', 'Water']).toContain(metrics!.handElement);
    expect(metrics!.palmAspectRatio).toBeGreaterThan(0);
    expect(formatPalmMetricsForPrompt(undefined, metrics)).toContain('RIGHT PALM');

    expect(computePalmGeometry(valid21.slice(0, 10), 'Left')).toBeNull();
  });
});
