/**
 * Deterministic Gochara (Transit) Engine for Horoscope Predictions.
 *
 * Maps live Swiss Ephemeris positions into exact Gochara houses (1..12)
 * from the user's Rashi (Moon sign), eliminating LLM zodiac-sign math errors.
 */

import { getCurrentTransitPositions, type SkyTransitPositions } from '@/lib/ephemeris';
import { houseDistance, HOUSE_THEMES } from './constants';

export interface GocharaPlanetFact {
  planet: string;
  transitSign: string;
  degree: string;
  isRetrograde: boolean;
  houseFromRashi: number;
  houseArea: string;
  nature: 'favorable' | 'neutral' | 'cautious';
  plainNote: string;
}

export interface GocharaAnalysis {
  rashi: string;
  ayanamsha: number;
  planets: GocharaPlanetFact[];
  flags: {
    chandrashtama: boolean; // Moon in 8th from Rashi
    sadeSatiPhase: string | null; // Rising (12), Peak (1), Setting (2)
    dhaiya: boolean; // Saturn in 4 or 8
    jupiterBlessing: boolean; // Jupiter in 2, 5, 7, 9, 11
  };
  overallTone: 'green' | 'yellow' | 'red';
  summaryText: string;
}

const FAVORABLE_GOCHARA: Record<string, Set<number>> = {
  Sun: new Set([3, 6, 10, 11]),
  Moon: new Set([1, 3, 6, 7, 10, 11]),
  Mars: new Set([3, 6, 11]),
  Mercury: new Set([2, 4, 6, 8, 10, 11]),
  Jupiter: new Set([2, 5, 7, 9, 11]),
  Venus: new Set([1, 2, 3, 4, 5, 8, 9, 11, 12]),
  Saturn: new Set([3, 6, 11]),
  Rahu: new Set([3, 6, 11]),
  Ketu: new Set([3, 6, 11]),
};

const CAUTIOUS_GOCHARA: Record<string, Set<number>> = {
  Moon: new Set([8, 12]),
  Saturn: new Set([1, 2, 4, 8, 12]),
  Mars: new Set([1, 4, 7, 8, 12]),
  Sun: new Set([8, 12]),
};

export function computeGocharaAnalysis(
  rashi: string,
  transitsOverride?: SkyTransitPositions,
): GocharaAnalysis {
  const sky = transitsOverride ?? getCurrentTransitPositions();
  const entries = [
    ['Sun', sky.sun],
    ['Moon', sky.moon],
    ['Mars', sky.mars],
    ['Mercury', sky.mercury],
    ['Jupiter', sky.jupiter],
    ['Venus', sky.venus],
    ['Saturn', sky.saturn],
    ['Rahu', sky.rahu],
    ['Ketu', sky.ketu],
  ] as const;

  const planets: GocharaPlanetFact[] = entries.map(([name, pos]) => {
    const houseFromRashi = houseDistance(rashi, pos.sign);
    const isFav = FAVORABLE_GOCHARA[name]?.has(houseFromRashi);
    const isCaut = CAUTIOUS_GOCHARA[name]?.has(houseFromRashi);
    const nature: GocharaPlanetFact['nature'] = isFav ? 'favorable' : isCaut ? 'cautious' : 'neutral';
    const houseArea = HOUSE_THEMES[houseFromRashi] ?? '';

    const plainNote =
      nature === 'favorable'
        ? `${name} helps your House ${houseFromRashi} (${houseArea.split(',')[0].toLowerCase()})`
        : nature === 'cautious'
          ? `${name} asks for patience in House ${houseFromRashi} (${houseArea.split(',')[0].toLowerCase()})`
          : `${name} brings steady routine energy in House ${houseFromRashi}`;

    return {
      planet: name,
      transitSign: pos.sign,
      degree: pos.degree,
      isRetrograde: !!pos.isRetrograde,
      houseFromRashi,
      houseArea,
      nature,
      plainNote,
    };
  });

  const moonH = planets.find((p) => p.planet === 'Moon')?.houseFromRashi ?? 1;
  const satH = planets.find((p) => p.planet === 'Saturn')?.houseFromRashi ?? 1;
  const jupH = planets.find((p) => p.planet === 'Jupiter')?.houseFromRashi ?? 1;

  const chandrashtama = moonH === 8;
  const sadeSatiPhase =
    satH === 12
      ? 'Rising Sade Sati (12th from Moon)'
      : satH === 1
        ? 'Peak Sade Sati (1st over Moon)'
        : satH === 2
          ? 'Setting Sade Sati (2nd from Moon)'
          : null;
  const dhaiya = satH === 4 || satH === 8;
  const jupiterBlessing = FAVORABLE_GOCHARA.Jupiter.has(jupH);

  const favCount = planets.filter((p) => p.nature === 'favorable').length;
  const cautCount = planets.filter((p) => p.nature === 'cautious').length;
  let overallTone: 'green' | 'yellow' | 'red' = 'yellow';
  if (chandrashtama || cautCount >= 4) overallTone = 'red';
  else if (favCount >= 4 && !chandrashtama) overallTone = 'green';

  const summaryLines = [
    `GOCHARA TRANSITS RELATIVE TO ${rashi.toUpperCase()} RASHI (Ayanamsha ${sky.ayanamsha.toFixed(2)}°):`,
    ...planets.map(
      (p) =>
        `- ${p.planet}: in ${p.transitSign} ${p.degree}${p.isRetrograde ? ' [R]' : ''} → ${p.houseFromRashi}th from ${rashi} (${p.nature.toUpperCase()}) — ${p.plainNote}`,
    ),
    `KEY FLAGS: Chandrashtama=${chandrashtama ? 'YES (Moon in 8th — stay calm, avoid major risks)' : 'No'}; Sade Sati=${sadeSatiPhase ?? 'Inactive'}; Dhaiya=${dhaiya ? `Yes (Saturn ${satH}th)` : 'No'}; Jupiter Blessing=${jupiterBlessing ? `YES (Jupiter ${jupH}th)` : `Neutral (${jupH}th)`}.`,
  ];

  return {
    rashi,
    ayanamsha: sky.ayanamsha,
    planets,
    flags: { chandrashtama, sadeSatiPhase, dhaiya, jupiterBlessing },
    overallTone,
    summaryText: summaryLines.join('\n'),
  };
}
