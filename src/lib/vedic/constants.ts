/** Shared Vedic astrology constants — BPHS single source of truth for deterministic analysis. */

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;

export type Sign = (typeof SIGNS)[number];

export const SIGN_LORDS: Record<Sign, string> = {
  Aries: 'Mars', Taurus: 'Venus', Gemini: 'Mercury', Cancer: 'Moon',
  Leo: 'Sun', Virgo: 'Mercury', Libra: 'Venus', Scorpio: 'Mars',
  Sagittarius: 'Jupiter', Capricorn: 'Saturn', Aquarius: 'Saturn', Pisces: 'Jupiter',
};

export const NAKSHATRA_NAMES = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra',
  'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni',
  'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
  'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishtha', 'Shatabhisha',
  'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
] as const;

export type NakshatraName = (typeof NAKSHATRA_NAMES)[number];

export const YOGAKARAKA_BY_LAGNA: Partial<Record<Sign, string>> = {
  Taurus: 'Saturn',
  Cancer: 'Mars',
  Leo: 'Mars',
  Libra: 'Saturn',
  Capricorn: 'Venus',
  Aquarius: 'Venus',
};

export function signIndex(sign: string): number {
  const idx = SIGNS.indexOf(sign as Sign);
  return idx >= 0 ? idx : 0;
}

export function nakshatraIndex(name: string): number {
  const idx = NAKSHATRA_NAMES.indexOf(name as NakshatraName);
  return idx >= 0 ? idx : 0;
}

export function houseDistance(fromSign: string, toSign: string): number {
  const from = signIndex(fromSign);
  const to = signIndex(toSign);
  return ((to - from + 12) % 12) + 1;
}

/** Classical Parashari whole-sign drishti (aspects) cast by a planet. */
export function getAspectDistances(planet: string): number[] {
  if (planet === 'Mars') return [4, 7, 8];
  if (planet === 'Jupiter' || planet === 'Rahu' || planet === 'Ketu') return [5, 7, 9];
  if (planet === 'Saturn') return [3, 7, 10];
  return [7];
}

export function doesPlanetAspectSign(planet: string, fromSign: string, targetSign: string): boolean {
  const dist = houseDistance(fromSign, targetSign);
  return getAspectDistances(planet).includes(dist);
}

// ─── Planetary Dignities (BPHS Standard) ─────────────────────────────────────

export type Dignity = 'Exalted' | 'Debilitated' | 'Own Sign' | 'Moolatrikona' | 'Great Friend' | 'Friend' | 'Neutral' | 'Enemy' | 'Great Enemy';

export const EXALTATION: Record<string, { sign: Sign; degree: number }> = {
  Sun: { sign: 'Aries', degree: 10 },
  Moon: { sign: 'Taurus', degree: 3 },
  Mars: { sign: 'Capricorn', degree: 28 },
  Mercury: { sign: 'Virgo', degree: 15 },
  Jupiter: { sign: 'Cancer', degree: 5 },
  Venus: { sign: 'Pisces', degree: 27 },
  Saturn: { sign: 'Libra', degree: 20 },
  Rahu: { sign: 'Taurus', degree: 15 },
  Ketu: { sign: 'Scorpio', degree: 15 },
};

export const DEBILITATION: Record<string, { sign: Sign; degree: number }> = {
  Sun: { sign: 'Libra', degree: 10 },
  Moon: { sign: 'Scorpio', degree: 3 },
  Mars: { sign: 'Cancer', degree: 28 },
  Mercury: { sign: 'Pisces', degree: 15 },
  Jupiter: { sign: 'Capricorn', degree: 5 },
  Venus: { sign: 'Virgo', degree: 27 },
  Saturn: { sign: 'Aries', degree: 20 },
  Rahu: { sign: 'Scorpio', degree: 15 },
  Ketu: { sign: 'Taurus', degree: 15 },
};

export const OWN_SIGNS: Record<string, Sign[]> = {
  Sun: ['Leo'],
  Moon: ['Cancer'],
  Mars: ['Aries', 'Scorpio'],
  Mercury: ['Gemini', 'Virgo'],
  Jupiter: ['Sagittarius', 'Pisces'],
  Venus: ['Taurus', 'Libra'],
  Saturn: ['Capricorn', 'Aquarius'],
  Rahu: ['Aquarius'],
  Ketu: ['Scorpio'],
};

export const MOOLATRIKONA: Record<string, { sign: Sign; fromDeg: number; toDeg: number }> = {
  Sun: { sign: 'Leo', fromDeg: 0, toDeg: 20 },
  Moon: { sign: 'Taurus', fromDeg: 3, toDeg: 30 },
  Mars: { sign: 'Aries', fromDeg: 0, toDeg: 12 },
  Mercury: { sign: 'Virgo', fromDeg: 15, toDeg: 20 },
  Jupiter: { sign: 'Sagittarius', fromDeg: 0, toDeg: 10 },
  Venus: { sign: 'Libra', fromDeg: 0, toDeg: 15 },
  Saturn: { sign: 'Aquarius', fromDeg: 0, toDeg: 20 },
};

export function getDignity(planet: string, sign: string, degInSign = 15): Dignity {
  if (EXALTATION[planet]?.sign === sign) return 'Exalted';
  if (DEBILITATION[planet]?.sign === sign) return 'Debilitated';

  const mt = MOOLATRIKONA[planet];
  if (mt && mt.sign === sign && degInSign >= mt.fromDeg && degInSign <= mt.toDeg) {
    return 'Moolatrikona';
  }
  if (OWN_SIGNS[planet]?.includes(sign as Sign)) return 'Own Sign';

  const signLord = SIGN_LORDS[sign as Sign];
  if (signLord) {
    const rel = getNaturalFriendship(planet, signLord);
    if (rel === 'Friend') return 'Friend';
    if (rel === 'Enemy') return 'Enemy';
  }
  return 'Neutral';
}

// ─── Natural (Naisargika) Planetary Friendship (BPHS Standard) ───────────────

export type Friendship = 'Friend' | 'Enemy' | 'Neutral';

export const NATURAL_FRIENDSHIP: Record<string, Record<string, Friendship>> = {
  Sun:     { Moon: 'Friend', Mars: 'Friend', Jupiter: 'Friend', Mercury: 'Neutral', Venus: 'Enemy', Saturn: 'Enemy', Rahu: 'Enemy', Ketu: 'Enemy' },
  Moon:    { Sun: 'Friend', Mercury: 'Friend', Mars: 'Neutral', Jupiter: 'Neutral', Venus: 'Neutral', Saturn: 'Neutral', Rahu: 'Enemy', Ketu: 'Enemy' },
  Mars:    { Sun: 'Friend', Moon: 'Friend', Jupiter: 'Friend', Venus: 'Neutral', Saturn: 'Neutral', Mercury: 'Enemy', Rahu: 'Enemy', Ketu: 'Friend' },
  Mercury: { Sun: 'Friend', Venus: 'Friend', Mars: 'Neutral', Jupiter: 'Neutral', Saturn: 'Neutral', Moon: 'Enemy', Rahu: 'Friend', Ketu: 'Neutral' },
  Jupiter: { Sun: 'Friend', Moon: 'Friend', Mars: 'Friend', Saturn: 'Neutral', Mercury: 'Enemy', Venus: 'Enemy', Rahu: 'Enemy', Ketu: 'Friend' },
  Venus:   { Mercury: 'Friend', Saturn: 'Friend', Mars: 'Neutral', Jupiter: 'Neutral', Sun: 'Enemy', Moon: 'Enemy', Rahu: 'Friend', Ketu: 'Neutral' },
  Saturn:  { Mercury: 'Friend', Venus: 'Friend', Jupiter: 'Neutral', Sun: 'Enemy', Moon: 'Enemy', Mars: 'Enemy', Rahu: 'Friend', Ketu: 'Neutral' },
  Rahu:    { Mercury: 'Friend', Venus: 'Friend', Saturn: 'Friend', Jupiter: 'Neutral', Mars: 'Enemy', Sun: 'Enemy', Moon: 'Enemy' },
  Ketu:    { Mars: 'Friend', Jupiter: 'Friend', Mercury: 'Neutral', Venus: 'Neutral', Saturn: 'Neutral', Sun: 'Enemy', Moon: 'Enemy' },
};

export function getNaturalFriendship(lord1: string, lord2: string): Friendship {
  if (lord1 === lord2) return 'Friend';
  return NATURAL_FRIENDSHIP[lord1]?.[lord2] ?? 'Neutral';
}

export function grahaMaitriScore(lord1: string, lord2: string): number {
  if (lord1 === lord2) return 5;
  const f1 = getNaturalFriendship(lord1, lord2);
  const f2 = getNaturalFriendship(lord2, lord1);
  if (f1 === 'Friend' && f2 === 'Friend') return 5;
  if ((f1 === 'Friend' && f2 === 'Neutral') || (f1 === 'Neutral' && f2 === 'Friend')) return 4;
  if (f1 === 'Neutral' && f2 === 'Neutral') return 3;
  if ((f1 === 'Friend' && f2 === 'Enemy') || (f1 === 'Enemy' && f2 === 'Friend')) return 1;
  if ((f1 === 'Neutral' && f2 === 'Enemy') || (f1 === 'Enemy' && f2 === 'Neutral')) return 0.5;
  return 0;
}

// ─── Gana (Deva / Manushya / Rakshasa) by Nakshatra Index ───────────────────

export function getGana(nakIdx: number): 'Deva' | 'Manushya' | 'Rakshasa' {
  const deva = [0, 4, 6, 7, 12, 14, 16, 21, 26];
  const manushya = [1, 3, 5, 10, 11, 19, 20, 24, 25];
  if (deva.includes(nakIdx)) return 'Deva';
  if (manushya.includes(nakIdx)) return 'Manushya';
  return 'Rakshasa';
}

export function ganaScore(g1: string, g2: string): number {
  if (g1 === g2) return 6;
  if ((g1 === 'Deva' && g2 === 'Manushya') || (g1 === 'Manushya' && g2 === 'Deva')) return 5;
  if ((g1 === 'Deva' && g2 === 'Rakshasa') || (g1 === 'Rakshasa' && g2 === 'Deva')) return 1;
  if ((g1 === 'Manushya' && g2 === 'Rakshasa') || (g1 === 'Rakshasa' && g2 === 'Manushya')) return 0;
  return 6;
}

// ─── Varna by Moon sign (Ashtakoot) ──────────────────────────────────────────

const VARNA_BY_SIGN: Record<Sign, number> = {
  Cancer: 4, Scorpio: 4, Pisces: 4,        // Brahmin (Water)
  Aries: 3, Leo: 3, Sagittarius: 3,        // Kshatriya (Fire)
  Taurus: 2, Virgo: 2, Capricorn: 2,       // Vaishya (Earth)
  Gemini: 1, Libra: 1, Aquarius: 1,        // Shudra (Air)
};

export function getVarna(moonSign: string): number {
  return VARNA_BY_SIGN[moonSign as Sign] ?? 1;
}

export function varnaScore(boyMoonSign: string, girlMoonSign: string, neutralRole = false): number {
  if (neutralRole) {
    return Math.abs(getVarna(boyMoonSign) - getVarna(girlMoonSign)) <= 1 ? 1 : 0;
  }
  return getVarna(boyMoonSign) >= getVarna(girlMoonSign) ? 1 : 0;
}

// ─── Vashya by Moon sign ─────────────────────────────────────────────────────

type VashyaGroup = 'Chatushpada' | 'Manava' | 'Jalachara' | 'Vanachara' | 'Keeta';

const VASHYA_BY_SIGN: Record<Sign, VashyaGroup> = {
  Aries: 'Chatushpada', Taurus: 'Chatushpada', Gemini: 'Manava', Cancer: 'Jalachara',
  Leo: 'Vanachara', Virgo: 'Manava', Libra: 'Manava', Scorpio: 'Keeta',
  Sagittarius: 'Chatushpada', Capricorn: 'Chatushpada', Aquarius: 'Manava', Pisces: 'Jalachara',
};

const VASHYA_MATRIX: Record<VashyaGroup, Partial<Record<VashyaGroup, number>>> = {
  Chatushpada: { Chatushpada: 2, Manava: 1, Jalachara: 1, Vanachara: 1.5, Keeta: 1 },
  Manava:      { Chatushpada: 1, Manava: 2, Jalachara: 1.5, Vanachara: 0, Keeta: 1 },
  Jalachara:   { Chatushpada: 1, Manava: 1.5, Jalachara: 2, Vanachara: 1, Keeta: 1 },
  Vanachara:   { Chatushpada: 1.5, Manava: 0, Jalachara: 1, Vanachara: 2, Keeta: 0 },
  Keeta:       { Chatushpada: 1, Manava: 1, Jalachara: 1, Vanachara: 0, Keeta: 2 },
};

export function vashyaScore(boyMoon: string, girlMoon: string): number {
  const b = VASHYA_BY_SIGN[boyMoon as Sign] ?? 'Manava';
  const g = VASHYA_BY_SIGN[girlMoon as Sign] ?? 'Manava';
  return VASHYA_MATRIX[b]?.[g] ?? 1;
}

// ─── Tara (Dina) Koot ─────────────────────────────────────────────────────────

export const TARA_NAMES = ['Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyari', 'Sadhaka', 'Vadha', 'Mitra', 'Param Mitra'];
const MALEFIC_TARA = new Set([3, 5, 7]); // Vipat, Pratyari, Vadha

function taraRemainder(fromNak: number, toNak: number): number {
  let count = toNak - fromNak;
  if (count <= 0) count += 27;
  return ((count - 1) % 9) + 1;
}

export function taraScore(boyNakIdx: number, girlNakIdx: number): { score: number; boyToGirl: string; girlToBoy: string } {
  const b2g = taraRemainder(girlNakIdx, boyNakIdx);
  const g2b = taraRemainder(boyNakIdx, girlNakIdx);
  const bOk = !MALEFIC_TARA.has(b2g);
  const gOk = !MALEFIC_TARA.has(g2b);
  let score = 0;
  if (bOk && gOk) score = 3;
  else if (bOk || gOk) score = 1.5;
  return {
    score,
    boyToGirl: TARA_NAMES[b2g - 1],
    girlToBoy: TARA_NAMES[g2b - 1],
  };
}

// ─── Yoni Koot ────────────────────────────────────────────────────────────────

export type YoniAnimal = 'Horse' | 'Elephant' | 'Sheep' | 'Serpent' | 'Dog' | 'Cat' | 'Rat' | 'Cow' | 'Buffalo' | 'Tiger' | 'Deer' | 'Monkey' | 'Mongoose' | 'Lion';

export const YONI_BY_NAK: YoniAnimal[] = [
  'Horse', 'Elephant', 'Sheep', 'Serpent', 'Serpent', 'Dog',
  'Cat', 'Sheep', 'Cat', 'Rat', 'Rat', 'Cow',
  'Buffalo', 'Tiger', 'Buffalo', 'Tiger', 'Deer', 'Deer',
  'Dog', 'Monkey', 'Mongoose', 'Monkey', 'Lion', 'Horse',
  'Lion', 'Cow', 'Elephant',
];

const YONI_ENEMIES: [YoniAnimal, YoniAnimal][] = [
  ['Horse', 'Buffalo'], ['Elephant', 'Lion'], ['Sheep', 'Monkey'],
  ['Serpent', 'Mongoose'], ['Dog', 'Deer'], ['Cat', 'Rat'],
  ['Cow', 'Tiger'],
];

function yoniCompatibility(a: YoniAnimal, b: YoniAnimal): number {
  if (a === b) return 4;
  for (const [x, y] of YONI_ENEMIES) {
    if ((a === x && b === y) || (a === y && b === x)) return 0;
  }
  const friendly: [YoniAnimal, YoniAnimal][] = [
    ['Horse', 'Elephant'], ['Cow', 'Buffalo'], ['Deer', 'Monkey'],
  ];
  for (const [x, y] of friendly) {
    if ((a === x && b === y) || (a === y && b === x)) return 3;
  }
  return 2;
}

export function yoniScore(boyNakIdx: number, girlNakIdx: number): { score: number; boyYoni: YoniAnimal; girlYoni: YoniAnimal } {
  const boyYoni = YONI_BY_NAK[boyNakIdx];
  const girlYoni = YONI_BY_NAK[girlNakIdx];
  return { score: yoniCompatibility(boyYoni, girlYoni), boyYoni, girlYoni };
}

// ─── Bhakoot Koot ─────────────────────────────────────────────────────────────

export function bhakootScore(
  boyMoonSign: string,
  girlMoonSign: string,
): { score: number; distance: number; dosha: boolean; cancelled: boolean; cancellationReason?: string } {
  const dist = houseDistance(girlMoonSign, boyMoonSign);
  const diff = Math.min(dist - 1, 12 - (dist - 1));
  const doshaPairs = new Set([1, 5]); // 2/12 and 6/8 positions
  const isNineFive = dist === 5 || dist === 9;
  const rawDosha = doshaPairs.has(diff) || isNineFive;

  if (!rawDosha) {
    return { score: 7, distance: dist, dosha: false, cancelled: false };
  }

  // Classical Bhakoot cancellation: same sign lord or mutual natural friendship between Moon lords
  const lord1 = SIGN_LORDS[boyMoonSign as Sign];
  const lord2 = SIGN_LORDS[girlMoonSign as Sign];
  if (lord1 && lord2) {
    if (lord1 === lord2) {
      return { score: 7, distance: dist, dosha: false, cancelled: true, cancellationReason: `Same Moon sign lord (${lord1}) cancels Bhakoot Dosha` };
    }
    if (getNaturalFriendship(lord1, lord2) === 'Friend' && getNaturalFriendship(lord2, lord1) === 'Friend') {
      return { score: 7, distance: dist, dosha: false, cancelled: true, cancellationReason: `Mutual friendship between Moon lords (${lord1} & ${lord2}) cancels Bhakoot Dosha` };
    }
  }

  return { score: 0, distance: dist, dosha: true, cancelled: false };
}

// ─── Nadi Koot ────────────────────────────────────────────────────────────────

export type Nadi = 'Adi' | 'Madhya' | 'Antya';

export const NADI_BY_NAK: Nadi[] = [
  'Adi', 'Madhya', 'Antya', 'Adi', 'Madhya', 'Antya',
  'Adi', 'Madhya', 'Antya', 'Adi', 'Madhya', 'Antya',
  'Adi', 'Madhya', 'Antya', 'Adi', 'Madhya', 'Antya',
  'Adi', 'Madhya', 'Antya', 'Adi', 'Madhya', 'Antya',
  'Adi', 'Madhya', 'Antya',
];

export function nadiScore(
  boyNakIdx: number,
  girlNakIdx: number,
  context?: { boyMoonSign?: string; girlMoonSign?: string; boyPada?: number; girlPada?: number },
): { score: number; boyNadi: Nadi; girlNadi: Nadi; dosha: boolean; cancelled: boolean; cancellationReason?: string } {
  const boyNadi = NADI_BY_NAK[boyNakIdx];
  const girlNadi = NADI_BY_NAK[girlNakIdx];
  const sameNadi = boyNadi === girlNadi;
  if (!sameNadi) {
    return { score: 8, boyNadi, girlNadi, dosha: false, cancelled: false };
  }

  // Classical Nadi Dosha Bhanga (cancellation) rules:
  // 1) Same Moon sign (Rashi) with different Nakshatras
  if (context?.boyMoonSign && context?.girlMoonSign && context.boyMoonSign === context.girlMoonSign && boyNakIdx !== girlNakIdx) {
    return {
      score: 8,
      boyNadi,
      girlNadi,
      dosha: false,
      cancelled: true,
      cancellationReason: `Same Moon sign (${context.boyMoonSign}) with different Nakshatras cancels Nadi Dosha`,
    };
  }
  // 2) Same Nakshatra with different Moon signs
  if (boyNakIdx === girlNakIdx && context?.boyMoonSign && context?.girlMoonSign && context.boyMoonSign !== context.girlMoonSign) {
    return {
      score: 8,
      boyNadi,
      girlNadi,
      dosha: false,
      cancelled: true,
      cancellationReason: 'Same Nakshatra in different Moon signs cancels Nadi Dosha',
    };
  }
  // 3) Same Nakshatra with different Padas (partial/accepted mitigation)
  if (boyNakIdx === girlNakIdx && context?.boyPada && context?.girlPada && context.boyPada !== context.girlPada) {
    return {
      score: 4,
      boyNadi,
      girlNadi,
      dosha: false,
      cancelled: true,
      cancellationReason: `Same Nakshatra in different Padas (${context.boyPada} vs ${context.girlPada}) mitigates Nadi Dosha`,
    };
  }

  return { score: 0, boyNadi, girlNadi, dosha: true, cancelled: false };
}

// ─── House Themes & Planetary Remedies ────────────────────────────────────────

export const HOUSE_THEMES: Record<number, string> = {
  1: 'Self, personality, physical body, vitality, and life direction',
  2: 'Wealth, financial reserves, family values, speech, and food habits',
  3: 'Courage, willpower, younger siblings, short journeys, communication, and skills',
  4: 'Home environment, mother, landed assets, vehicles, peace of mind, and domestic happiness',
  5: 'Intellect, children, past life merits (Purvapunya), creative expression, and education',
  6: 'Daily routine, service, overcoming enemies/debts, health resilience, and litigation',
  7: 'Spouse, marriage, business partnerships, open interactions, and public dealings',
  8: 'Longevity, transformations, deep research, hidden assets, occult, and sudden shifts',
  9: 'Dharma, fortune, father, spiritual preceptors (Guru), higher learning, and pilgrimages',
  10: 'Career, profession, social authority, government honors, reputation, and public status',
  11: 'Gains, liquid wealth, fulfilling desires, elder siblings, and elite networks',
  12: 'Moksha, spirituality, foreign residence/travels, investments, and expenditure',
};

export const PLANET_REMEDIES: Record<string, string[]> = {
  Sun: [
    'Offer water to the rising Sun daily with gratitude and honest conduct toward father and elders',
    'Donate wheat, jaggery, or clean drinking water on Sundays',
    'Show deep respect to father, mentors, and elders',
    'Optional traditional belief: Ruby (Manikya) only if Sun is a functional benefic',
  ],
  Moon: [
    'Practice 5 minutes of calm deep breathing and seek blessings from mother or elder women on Mondays',
    'Donate rice, milk, water, or white food to people in need',
    'Keep sleep schedule steady and avoid emotional decisions late at night',
    'Optional traditional belief: Natural Pearl (Moti) or Moonstone',
  ],
  Mars: [
    'Channel physical energy into daily exercise or walking and recite Hanuman Chalisa on Tuesdays',
    'Donate red lentils (masoor dal) or food to helpers on Tuesdays',
    'Pause for 10 seconds before replying during disagreements to avoid hasty anger',
    'Optional traditional belief: Red Coral (Moonga) after verifying chart balance',
  ],
  Mercury: [
    'Speak clearly and honestly; help students with books, pens, or learning on Wednesdays',
    'Donate green vegetables or green moong dal on Wednesdays',
    'Keep written notes for financial agreements and daily plans',
    'Optional traditional belief: Emerald (Panna)',
  ],
  Jupiter: [
    'Respect teachers and elders; share knowledge or donate yellow lentils/turmeric on Thursdays',
    'Cultivate honesty, fairness, and patience in decisions',
    'Support education or charitable kitchens whenever possible',
    'Optional traditional belief: Yellow Sapphire (Pukhraj)',
  ],
  Venus: [
    'Keep your living space clean, speak warmly with family, and donate white sweets or curd on Fridays',
    'Practice fairness and gratitude in marriage and partnerships',
    'Avoid impulse luxury spending during stressful days',
    'Optional traditional belief: Opal or White Sapphire',
  ],
  Saturn: [
    'Be punctual, treat workers and elderly people with kindness, and donate mustard oil or food on Saturdays',
    'Cultivate steady daily discipline instead of shortcuts',
    'Assist laborers or needy elders with essentials on Saturdays',
    'Optional traditional belief: Blue Sapphire (Neelam) only after careful trial',
  ],
  Rahu: [
    'Stay grounded in daily routine, avoid gambling or risky shortcuts, and feed birds or stray animals',
    'Donate blankets or warm meals to people in need on Saturdays',
    'Double-check promises, contracts, and online offers before trusting',
    'Optional traditional belief: Hessonite (Gomed)',
  ],
  Ketu: [
    'Practice quiet meditation or gratitude each morning and feed stray dogs kindly on Tuesdays',
    'Donate food or sesame seeds to charitable shelters',
    'Focus on learning skills rather than worrying about past mistakes',
    'Optional traditional belief: Cat\'s Eye (Lehsunia) under guidance',
  ],
};
