import type { BirthChartData } from '@/lib/ephemeris';
import { analyzeChart, getNakshatraGana } from './chart-analysis';
import {
  NAKSHATRA_NAMES, nakshatraIndex, SIGN_LORDS, getVarna, varnaScore,
  vashyaScore, taraScore, yoniScore, grahaMaitriScore, ganaScore,
  bhakootScore, nadiScore, getGana,
} from './constants';

export interface KootaResult {
  name: string;
  maxPoints: number;
  score: number;
  assessment: string;
}

export interface AshtakootOptions {
  partner1Role?: 'groom' | 'bride' | 'neutral';
  partner2Role?: 'groom' | 'bride' | 'neutral';
}

export interface AshtakootResult {
  kootas: KootaResult[];
  totalScore: number;
  maxScore: 36;
  verdict: 'Excellent' | 'Good' | 'Moderate' | 'Challenging';
  verdictDetail: string;
  nadiDosha: boolean;
  nadiCancelled: boolean;
  bhakootDosha: boolean;
  bhakootCancelled: boolean;
  cancellations: string[];
  manglik: {
    partner1: { isManglik: boolean; marsHouseFromLagna: number; severity: string };
    partner2: { isManglik: boolean; marsHouseFromLagna: number; severity: string };
    compatible: boolean;
    note: string;
  };
}

function verdictFromScore(total: number): AshtakootResult['verdict'] {
  if (total >= 33) return 'Excellent';
  if (total >= 25) return 'Good';
  if (total >= 18) return 'Moderate';
  return 'Challenging';
}

function verdictDetail(score: number): string {
  if (score >= 33) return 'Highly auspicious match (33+ guns) — strong harmony across mind, values, and daily life.';
  if (score >= 25) return 'Good compatibility (25–32 guns) — solid foundation with minor differences easily balanced.';
  if (score >= 18) return 'Moderate compatibility (18–24 guns) — workable with mutual understanding and patience.';
  return 'Below traditional threshold (under 18 guns) — clear differences in temperament; thoughtful discussion advised.';
}

export function computeAshtakoot(
  chart1: BirthChartData,
  chart2: BirthChartData,
  partner1Name: string,
  partner2Name: string,
  options?: AshtakootOptions,
): AshtakootResult {
  const swapForVarna = options?.partner1Role === 'bride' && options?.partner2Role === 'groom';
  const neutralVarna = options?.partner1Role === 'neutral' || options?.partner2Role === 'neutral';

  const boy = swapForVarna ? chart2 : chart1;
  const girl = swapForVarna ? chart1 : chart2;
  const boyName = swapForVarna ? partner2Name : partner1Name;
  const girlName = swapForVarna ? partner1Name : partner2Name;

  const boyNakIdx = nakshatraIndex(boy.nakshatra.name);
  const girlNakIdx = nakshatraIndex(girl.nakshatra.name);

  const varna = varnaScore(boy.moon.sign, girl.moon.sign, neutralVarna);
  const vashya = vashyaScore(boy.moon.sign, girl.moon.sign);
  const tara = taraScore(boyNakIdx, girlNakIdx);
  const yoni = yoniScore(boyNakIdx, girlNakIdx);
  const boyLord = SIGN_LORDS[boy.moon.sign as keyof typeof SIGN_LORDS];
  const girlLord = SIGN_LORDS[girl.moon.sign as keyof typeof SIGN_LORDS];
  const grahaMaitri = grahaMaitriScore(boyLord, girlLord);
  const boyGana = getGana(boyNakIdx);
  const girlGana = getGana(girlNakIdx);
  const gana = ganaScore(boyGana, girlGana);
  const bhakoot = bhakootScore(boy.moon.sign, girl.moon.sign);
  const nadi = nadiScore(boyNakIdx, girlNakIdx, {
    boyMoonSign: boy.moon.sign,
    girlMoonSign: girl.moon.sign,
    boyPada: boy.nakshatra.pada,
    girlPada: girl.nakshatra.pada,
  });

  const cancellations: string[] = [];
  if (bhakoot.cancelled && bhakoot.cancellationReason) cancellations.push(bhakoot.cancellationReason);
  if (nadi.cancelled && nadi.cancellationReason) cancellations.push(nadi.cancellationReason);

  const kootas: KootaResult[] = [
    {
      name: 'Varna (Values & Outlook)',
      maxPoints: 1,
      score: varna,
      assessment: `${boyName} rank ${getVarna(boy.moon.sign)} vs ${girlName} ${getVarna(girl.moon.sign)} — ${varna ? 'compatible' : 'different pace'}.`,
    },
    {
      name: 'Vashya (Mutual Attraction)',
      maxPoints: 2,
      score: vashya,
      assessment: `Moon signs ${boy.moon.sign} & ${girl.moon.sign} — harmony score ${vashya}/2.`,
    },
    {
      name: 'Tara (Well-being & Fortune)',
      maxPoints: 3,
      score: tara.score,
      assessment: `Birth stars: ${boyName}→${girlName} (${tara.boyToGirl}); reverse (${tara.girlToBoy}).`,
    },
    {
      name: 'Yoni (Intimacy & Nature)',
      maxPoints: 4,
      score: yoni.score,
      assessment: `${boyName} (${yoni.boyYoni}) & ${girlName} (${yoni.girlYoni}) — ${yoni.score}/4.`,
    },
    {
      name: 'Graha Maitri (Mental Friendship)',
      maxPoints: 5,
      score: grahaMaitri,
      assessment: `Moon lords ${boyLord} & ${girlLord} — friendship score ${grahaMaitri}/5.`,
    },
    {
      name: 'Gana (Daily Temperament)',
      maxPoints: 6,
      score: gana,
      assessment: `${boyName} (${boyGana}) & ${girlName} (${girlGana}) — ${gana}/6.`,
    },
    {
      name: 'Bhakoot (Emotional Flow)',
      maxPoints: 7,
      score: bhakoot.score,
      assessment: bhakoot.cancelled
        ? `${bhakoot.cancellationReason} (${bhakoot.score}/7).`
        : bhakoot.dosha
          ? `Moons ${bhakoot.distance} houses apart — emotional adjustment needed (0/7).`
          : `Moons placed harmoniously (${bhakoot.score}/7).`,
    },
    {
      name: 'Nadi (Health & Family Bond)',
      maxPoints: 8,
      score: nadi.score,
      assessment: nadi.cancelled
        ? `${nadi.cancellationReason} (${nadi.score}/8).`
        : nadi.dosha
          ? `Same ${nadi.boyNadi} nadi — health check & care advised (0/8).`
          : `Different nadis (${nadi.boyNadi} & ${nadi.girlNadi}) — ${nadi.score}/8.`,
    },
  ];

  const totalScore = kootas.reduce((sum, k) => sum + k.score, 0);

  const analysis1 = analyzeChart(chart1);
  const analysis2 = analyzeChart(chart2);

  const bothManglik = analysis1.manglik.isManglik && analysis2.manglik.isManglik;
  const oneManglik = analysis1.manglik.isManglik !== analysis2.manglik.isManglik;
  const mitigatedSingle = oneManglik && (
    (analysis1.manglik.isManglik && analysis1.manglik.cancellation.startsWith('Mitigated:')) ||
    (analysis2.manglik.isManglik && analysis2.manglik.cancellation.startsWith('Mitigated:'))
  );

  let manglikNote = 'Neither partner has Mangal Dosha.';
  if (bothManglik) manglikNote = 'Both partners share Manglik energy — naturally balanced.';
  else if (mitigatedSingle) manglikNote = 'One partner has Manglik placement, and it is naturally softened/mitigated by planetary support.';
  else if (oneManglik) manglikNote = 'One partner has Manglik placement — calm communication and simple patience practices help.';

  return {
    kootas,
    totalScore: Math.round(totalScore * 10) / 10,
    maxScore: 36,
    verdict: verdictFromScore(totalScore),
    verdictDetail: verdictDetail(totalScore),
    nadiDosha: nadi.dosha,
    nadiCancelled: nadi.cancelled,
    bhakootDosha: bhakoot.dosha,
    bhakootCancelled: bhakoot.cancelled,
    cancellations,
    manglik: {
      partner1: {
        isManglik: analysis1.manglik.isManglik,
        marsHouseFromLagna: analysis1.manglik.marsHouseFromLagna,
        severity: analysis1.manglik.severity,
      },
      partner2: {
        isManglik: analysis2.manglik.isManglik,
        marsHouseFromLagna: analysis2.manglik.marsHouseFromLagna,
        severity: analysis2.manglik.severity,
      },
      compatible: !oneManglik || bothManglik || mitigatedSingle,
      note: manglikNote,
    },
  };
}

export { getNakshatraGana, NAKSHATRA_NAMES };
