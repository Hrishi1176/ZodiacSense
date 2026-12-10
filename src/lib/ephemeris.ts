/**
 * Vedic Ephemeris — High-Precision Planetary Positions using `sweph` (Swiss Ephemeris / NASA JPL).
 * Implements Chitrapaksha/Lahiri Ayanamsha, astronomical sunrise/sunset Vara,
 * Whole-Sign & Bhava Chalit houses, Rashi Sandhi flags, Vimshottari Dasha,
 * Panchanga, and Solar/Lunar transit mechanics.
 */

import sw from 'sweph';
import path from 'path';

// Initialize Swiss Ephemeris path
try {
  sw.set_ephe_path(path.join(process.cwd(), 'node_modules', 'sweph', 'ephe'));
} catch (e) {
  console.warn('[ephemeris] Could not set sweph ephe path, falling back to default/Moshier:', e);
}

// SE_SIDM_LAHIRI = 1 (Chitrapaksha / Lahiri Sidereal Ayanamsha)
sw.set_sid_mode(1, 0, 0);

// ─── Constants ───────────────────────────────────────────────────────────────

const SEFLG_SWIEPH = 2;
const SEFLG_SPEED = 256;
const SEFLG_SIDEREAL = 64 * 1024;
const FLAGS = SEFLG_SWIEPH | SEFLG_SPEED | SEFLG_SIDEREAL;
const SE_CALC_RISE = 1;
const SE_CALC_SET = 2;

// Sidereal solar year length in days for Vimshottari Dasha
const SIDEREAL_YEAR_DAYS = 365.256363;

export const SE_SUN = 0;
export const SE_MOON = 1;
export const SE_MERCURY = 2;
export const SE_VENUS = 3;
export const SE_MARS = 4;
export const SE_JUPITER = 5;
export const SE_SATURN = 6;
export const SE_URANUS = 7;
export const SE_NEPTUNE = 8;
export const SE_PLUTO = 9;
export const SE_MEAN_NODE = 10;
export const SE_TRUE_NODE = 11; // True Rahu

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;

export type Sign = (typeof SIGNS)[number];

export const SIGN_LORDS = [
  'Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury',
  'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter',
];

export const NAKSHATRA_NAMES = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra',
  'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni',
  'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
  'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishtha', 'Shatabhisha',
  'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
] as const;

export const NAKSHATRA_LORDS = [
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
];

export const DASHA_PERIODS: Record<string, number> = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7,
  Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
};

export const DASHA_ORDER = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];

// ─── Utility Functions ────────────────────────────────────────────────────────

export function normDeg(d: number): number {
  return ((d % 360) + 360) % 360;
}

export function degreeToSignInfo(siderealDeg: number): {
  sign: string;
  signLord: string;
  degree: string;
  longitude: number;
  degInSign: number;
  isRashiSandhi: boolean;
} {
  const norm = normDeg(siderealDeg);
  const signIdx = Math.floor(norm / 30) % 12;
  const degInSign = norm - signIdx * 30;
  const d = Math.floor(degInSign);
  const m = Math.floor((degInSign - d) * 60);
  const s = Math.floor(((degInSign - d) * 60 - m) * 60);
  const isRashiSandhi = degInSign < 1.0 || degInSign > 29.0;
  return {
    sign: SIGNS[signIdx],
    signLord: SIGN_LORDS[signIdx],
    degree: `${d}°${m.toString().padStart(2, '0')}'${s > 0 ? s.toString().padStart(2, '0') + '"' : ''}`,
    longitude: parseFloat(norm.toFixed(4)),
    degInSign: parseFloat(degInSign.toFixed(4)),
    isRashiSandhi,
  };
}

export function nakshatraInfo(moonSiderealDeg: number): {
  name: string;
  lord: string;
  pada: number;
  longitude: number;
  degreesElapsed: number;
  percentageElapsed: number;
} {
  const NAK_SPAN = 360 / 27; // 13.333333°
  const norm = normDeg(moonSiderealDeg);
  const nakIdx = Math.floor(norm / NAK_SPAN) % 27;
  const posInNak = norm % NAK_SPAN;
  const pada = Math.floor(posInNak / (NAK_SPAN / 4)) + 1;
  return {
    name: NAKSHATRA_NAMES[nakIdx],
    lord: NAKSHATRA_LORDS[nakIdx],
    pada,
    longitude: parseFloat(norm.toFixed(4)),
    degreesElapsed: parseFloat(posInNak.toFixed(4)),
    percentageElapsed: parseFloat(((posInNak / NAK_SPAN) * 100).toFixed(2)),
  };
}

// ─── Astronomical Planetary Computation ──────────────────────────────────────

export interface PlanetPosition {
  sign: string;
  signLord: string;
  degree: string;
  longitude: number;
  degInSign: number;
  house?: number;
  bhavaHouse?: number;
  speed?: number;
  isRetrograde?: boolean;
  isRashiSandhi?: boolean;
}

interface SwephHousesLike {
  data?: { points?: number[]; houses?: number[] };
  points?: number[];
  ascendant?: number;
  houses?: number[];
}

function getPlanet(jd: number, planetId: number): PlanetPosition {
  const res = sw.calc_ut(jd, planetId, FLAGS);
  const lon = normDeg(res.data[0]);
  const speed = res.data[3];
  const isRetrograde = speed < 0;

  return {
    ...degreeToSignInfo(lon),
    speed: parseFloat(speed.toFixed(5)),
    isRetrograde,
  };
}

// ─── Ascendant (Lagna) & Houses ───────────────────────────────────────────────

function computeAscendant(jd: number, lat: number, lng: number): PlanetPosition {
  const res = sw.houses_ex(jd, FLAGS, lat, lng, 'W') as unknown as SwephHousesLike;
  const ascLon = normDeg(
    res.data?.points?.[0] ?? res.points?.[0] ?? res.ascendant ?? res.data?.houses?.[0] ?? 0
  );
  return {
    ...degreeToSignInfo(ascLon),
    isRetrograde: false,
  };
}

function computeBhavaCusps(jd: number, lat: number, lng: number): number[] {
  try {
    // Try Sripathi / Porphyry ('O') or Placidus ('P') sidereal cusps; falls back cleanly at extreme latitudes
    const res = sw.houses_ex(jd, FLAGS, lat, lng, 'P') as unknown as SwephHousesLike;
    const cusps = res.data?.houses || res.houses || [];
    if (cusps.length >= 12) {
      return cusps.slice(0, 12).map((c) => normDeg(c));
    }
  } catch {
    // Fallback to whole sign cusps
  }
  const asc = computeAscendant(jd, lat, lng);
  const ascSignIdx = SIGNS.indexOf(asc.sign as Sign);
  return Array.from({ length: 12 }, (_, i) => ((ascSignIdx + i) % 12) * 30);
}

function findBhavaHouse(longitude: number, cusps: number[]): number {
  if (!cusps || cusps.length < 12) return 1;
  const lon = normDeg(longitude);
  for (let i = 0; i < 12; i++) {
    const start = cusps[i];
    const end = cusps[(i + 1) % 12];
    if (start <= end) {
      if (lon >= start && lon < end) return i + 1;
    } else {
      if (lon >= start || lon < end) return i + 1;
    }
  }
  return 1;
}

// ─── Astronomical Sunrise / Sunset & Vedic Day ───────────────────────────────

function computeSolarDayContext(
  jd: number,
  lat: number,
  lng: number,
  utcOffsetMinutes: number,
  fallbackLocalHour: number,
): { isDayBirth: boolean; localVedicWeekday: number; sunriseUsed: boolean } {
  try {
    const geopos: [number, number, number] = [lng, lat, 0];
    const sr1 = sw.rise_trans(jd - 1.1, SE_SUN, null, SEFLG_SWIEPH, SE_CALC_RISE, geopos, 1013.25, 20);

    if (sr1.flag >= 0 && typeof sr1.data === 'number' && sr1.data > 0) {
      let latestSunrise = sr1.data;
      const sr2 = sw.rise_trans(latestSunrise + 0.01, SE_SUN, null, SEFLG_SWIEPH, SE_CALC_RISE, geopos, 1013.25, 20);
      if (sr2.flag >= 0 && typeof sr2.data === 'number' && sr2.data <= jd) {
        latestSunrise = sr2.data;
      }

      const ss = sw.rise_trans(latestSunrise, SE_SUN, null, SEFLG_SWIEPH, SE_CALC_SET, geopos, 1013.25, 20);
      const isDayBirth =
        ss.flag >= 0 && typeof ss.data === 'number'
          ? jd >= latestSunrise && jd < ss.data
          : fallbackLocalHour >= 6 && fallbackLocalHour < 18;

      // Weekday of the local Vedic day that started at `latestSunrise` (0 = Sunday .. 6 = Saturday)
      const localDayNumber = Math.floor(latestSunrise + 0.5 + utcOffsetMinutes / 1440);
      const localVedicWeekday = ((localDayNumber + 1) % 7 + 7) % 7;

      return { isDayBirth, localVedicWeekday, sunriseUsed: true };
    }
  } catch {
    // Polar circle / fallback
  }

  const localDayNumber = Math.floor(jd + 0.5 + utcOffsetMinutes / 1440);
  const localWeekday = ((localDayNumber + 1) % 7 + 7) % 7;
  return {
    isDayBirth: fallbackLocalHour >= 6 && fallbackLocalHour < 18,
    localVedicWeekday: localWeekday,
    sunriseUsed: false,
  };
}

// ─── Vimshottari Dasha Engine (Maha, Antar, Pratyantar) ──────────────────────

export interface DashaSpan {
  planet: string;
  startDate: string;
  endDate: string;
  antardashas?: Array<{
    planet: string;
    startDate: string;
    endDate: string;
  }>;
}

export interface DetailedDashaResult {
  currentDasha: string;
  currentAntardasha: string;
  currentPratyantardasha: string;
  lord: string;
  endsAt: string;
  isHistoricalCycle?: boolean;
  timeline: DashaSpan[];
}

function computeDetailedDasha(moonSiderealDeg: number, birthDateObj: Date): DetailedDashaResult {
  const NAK_SPAN = 360 / 27;
  const nakIdx = Math.floor(moonSiderealDeg / NAK_SPAN) % 27;
  const birthNakLord = NAKSHATRA_LORDS[nakIdx];
  const posInNak = moonSiderealDeg % NAK_SPAN;
  const fractionRemaining = 1 - posInNak / NAK_SPAN;

  const birthLordTotalYears = DASHA_PERIODS[birthNakLord];
  const balanceYears = birthLordTotalYears * fractionRemaining;
  const now = new Date();
  const msPerYear = SIDEREAL_YEAR_DAYS * 86400000;

  // For historical charts older than 120 years, wrap `now` into the 120-year Vimshottari cycle
  const cycleMs = 120 * msPerYear;
  const elapsedSinceBirth = now.getTime() - birthDateObj.getTime();
  const isHistoricalCycle = elapsedSinceBirth >= cycleMs;
  const targetTime = isHistoricalCycle
    ? new Date(birthDateObj.getTime() + (elapsedSinceBirth % cycleMs))
    : now;

  const startOrder = DASHA_ORDER.indexOf(birthNakLord);
  let cursor = new Date(birthDateObj.getTime());
  const timeline: DashaSpan[] = [];

  let currentMaha = birthNakLord;
  let currentAntar = birthNakLord;
  let currentPrat = birthNakLord;
  let currentMahaEnd = '';

  for (let i = 0; i < DASHA_ORDER.length; i++) {
    const mahaLord = DASHA_ORDER[(startOrder + i) % DASHA_ORDER.length];
    const mahaYears = i === 0 ? balanceYears : DASHA_PERIODS[mahaLord];
    const mahaEnd = new Date(cursor.getTime() + mahaYears * msPerYear);

    const mahaSpan: DashaSpan = {
      planet: mahaLord,
      startDate: cursor.toISOString().split('T')[0],
      endDate: mahaEnd.toISOString().split('T')[0],
      antardashas: [],
    };

    let antarCursor = new Date(cursor.getTime());
    const mahaTotalPeriod = DASHA_PERIODS[mahaLord];
    const antarStartIdx = DASHA_ORDER.indexOf(mahaLord);

    for (let j = 0; j < DASHA_ORDER.length; j++) {
      const antarLord = DASHA_ORDER[(antarStartIdx + j) % DASHA_ORDER.length];
      const antarEffectiveYears = i === 0
        ? (balanceYears / birthLordTotalYears) * ((mahaTotalPeriod * DASHA_PERIODS[antarLord]) / 120)
        : (mahaTotalPeriod * DASHA_PERIODS[antarLord]) / 120;

      const antarEnd = new Date(antarCursor.getTime() + antarEffectiveYears * msPerYear);

      mahaSpan.antardashas!.push({
        planet: antarLord,
        startDate: antarCursor.toISOString().split('T')[0],
        endDate: antarEnd.toISOString().split('T')[0],
      });

      if (targetTime >= antarCursor && targetTime < antarEnd) {
        currentMaha = mahaLord;
        currentAntar = antarLord;
        currentMahaEnd = mahaEnd.toISOString().split('T')[0];

        let pratCursor = new Date(antarCursor.getTime());
        const pratStartIdx = DASHA_ORDER.indexOf(antarLord);
        for (let k = 0; k < DASHA_ORDER.length; k++) {
          const pratLord = DASHA_ORDER[(pratStartIdx + k) % DASHA_ORDER.length];
          const pratYears = (antarEffectiveYears * DASHA_PERIODS[pratLord]) / 120;
          const pratEnd = new Date(pratCursor.getTime() + pratYears * msPerYear);
          if (targetTime >= pratCursor && targetTime < pratEnd) {
            currentPrat = pratLord;
            break;
          }
          pratCursor = pratEnd;
        }
      }

      antarCursor = antarEnd;
    }

    timeline.push(mahaSpan);
    cursor = mahaEnd;
  }

  if (!currentMahaEnd) {
    currentMahaEnd = timeline[timeline.length - 1]?.endDate || timeline[0]?.endDate || '2030-01-01';
  }

  return {
    currentDasha: currentMaha,
    currentAntardasha: currentAntar,
    currentPratyantardasha: currentPrat,
    lord: currentMaha,
    endsAt: currentMahaEnd,
    isHistoricalCycle,
    timeline,
  };
}

// ─── Panchanga Computations ──────────────────────────────────────────────────

export const TITHI_NAMES = [
  'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami',
  'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi',
  'Purnima (Full Moon)', 'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami',
  'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi',
  'Amavasya (New Moon)',
];

export const YOGA_NAMES = [
  'Vishkumbha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti',
  'Shula', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi',
  'Vyatipata', 'Variyana', 'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla',
  'Brahma', 'Indra', 'Vaidhriti',
];

export const KARANA_NAMES = [
  'Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti',
  'Shakuni', 'Chatushpada', 'Naga', 'Kintughna',
];

const VARA_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const VARA_LORDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

function getGana(nakshatraIdx: number): 'Deva' | 'Manushya' | 'Rakshasa' {
  const deva = [0, 4, 6, 7, 12, 14, 16, 21, 26];
  const manushya = [1, 3, 5, 10, 11, 19, 20, 24, 25];
  if (deva.includes(nakshatraIdx)) return 'Deva';
  if (manushya.includes(nakshatraIdx)) return 'Manushya';
  return 'Rakshasa';
}

export interface PanchangData {
  tithi: string;
  tithiIndex: number;
  paksha: 'Shukla Paksha' | 'Krishna Paksha';
  tithiElapsedPercent: number;
  yoga: string;
  yogaIndex: number;
  karana: string;
  karanaIndex: number;
  gana: string;
  vara: string;
  varaLord: string;
  isDayBirth: boolean;
}

function computePanchang(
  sunLon: number,
  moonLon: number,
  nakshatraIdx: number,
  solarDay: { isDayBirth: boolean; localVedicWeekday: number },
): PanchangData {
  const diff = normDeg(moonLon - sunLon);
  const sum = normDeg(moonLon + sunLon);

  const tithiIdx = Math.floor(diff / 12);
  const posInTithi = diff % 12;
  const paksha = tithiIdx < 15 ? 'Shukla Paksha' : 'Krishna Paksha';
  const tithiName = `${paksha} ${TITHI_NAMES[tithiIdx]}`;

  const yogaIdx = Math.floor(sum / (360 / 27)) % 27;
  const yogaName = YOGA_NAMES[yogaIdx];

  const karanaVal = Math.floor(diff / 6);
  let karanaIdx: number;
  if (karanaVal === 0) karanaIdx = 10; // Kintughna
  else if (karanaVal >= 57) karanaIdx = karanaVal - 50; // Shakuni, Chatushpada, Naga
  else karanaIdx = (karanaVal - 1) % 7;
  const karanaName = KARANA_NAMES[karanaIdx] || 'Bava';

  const gana = getGana(nakshatraIdx);
  const weekdayIdx = solarDay.localVedicWeekday;
  const vara = VARA_NAMES[weekdayIdx];
  const varaLord = VARA_LORDS[weekdayIdx];

  return {
    tithi: tithiName,
    tithiIndex: tithiIdx,
    paksha,
    tithiElapsedPercent: parseFloat(((posInTithi / 12) * 100).toFixed(2)),
    yoga: yogaName,
    yogaIndex: yogaIdx,
    karana: karanaName,
    karanaIndex: karanaIdx,
    gana,
    vara,
    varaLord,
    isDayBirth: solarDay.isDayBirth,
  };
}

// ─── Public API ──────────────────────────────────────────────────────────────

export interface BirthChartData {
  julianDay: number;
  ayanamsha: number;
  ascendant: PlanetPosition;
  sun: PlanetPosition;
  moon: PlanetPosition & { nakshatra: string; nakshatraLord: string; pada: number; degreesElapsed: number };
  mars: PlanetPosition;
  mercury: PlanetPosition;
  venus: PlanetPosition;
  jupiter: PlanetPosition;
  saturn: PlanetPosition;
  rahu: PlanetPosition;
  ketu: PlanetPosition;
  uranus?: PlanetPosition;
  neptune?: PlanetPosition;
  pluto?: PlanetPosition;
  nakshatra: { name: string; lord: string; pada: number; percentageElapsed: number };
  currentDasha: string;
  currentAntardasha: string;
  currentPratyantardasha: string;
  dashaEndsAt: string;
  isHistoricalDashaCycle?: boolean;
  dashaTimeline?: DashaSpan[];
  houses: string[];
  bhavaCusps?: number[];
  panchang: PanchangData;
}

/**
 * Birth Chart Computation using Swiss Ephemeris.
 * Translates Local Time & Historical UTC Offset to True UTC Julian Day.
 */
export function computeBirthChart(
  dateStr: string,
  timeStr: string,
  lat: number,
  lng: number,
  utcOffsetMinutes: number,
): BirthChartData {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = (timeStr || '12:00').split(':').map(Number);

  const localEpochMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  const utcEpochMs = localEpochMs - utcOffsetMinutes * 60 * 1000;
  const utcDate = new Date(utcEpochMs);

  const utcYear = utcDate.getUTCFullYear();
  const utcMonth = utcDate.getUTCMonth() + 1;
  const utcDay = utcDate.getUTCDate();
  const utcHourDec = utcDate.getUTCHours() + utcDate.getUTCMinutes() / 60.0 + utcDate.getUTCSeconds() / 3600.0;

  const jd = sw.julday(utcYear, utcMonth, utcDay, utcHourDec, 1);
  const ayanamsha = sw.get_ayanamsa_ut(jd);

  const sunInfo = getPlanet(jd, SE_SUN);
  const moonRes = getPlanet(jd, SE_MOON);
  const nakInfo = nakshatraInfo(moonRes.longitude);
  const moonInfo = {
    ...moonRes,
    nakshatra: nakInfo.name,
    nakshatraLord: nakInfo.lord,
    pada: nakInfo.pada,
    degreesElapsed: nakInfo.degreesElapsed,
  };

  const marsInfo = getPlanet(jd, SE_MARS);
  const mercInfo = getPlanet(jd, SE_MERCURY);
  const venusInfo = getPlanet(jd, SE_VENUS);
  const jupInfo = getPlanet(jd, SE_JUPITER);
  const satInfo = getPlanet(jd, SE_SATURN);

  const rahuRes = getPlanet(jd, SE_TRUE_NODE);
  const rahuInfo = { ...rahuRes };
  const ketuLon = normDeg(rahuRes.longitude + 180);
  const ketuInfo: PlanetPosition = {
    ...degreeToSignInfo(ketuLon),
    speed: rahuRes.speed,
    isRetrograde: rahuRes.isRetrograde,
  };

  const uranusInfo = getPlanet(jd, SE_URANUS);
  const neptuneInfo = getPlanet(jd, SE_NEPTUNE);
  const plutoInfo = getPlanet(jd, SE_PLUTO);

  const asc = computeAscendant(jd, lat, lng);
  const ascSignIdx = SIGNS.indexOf(asc.sign as Sign);
  const houses = SIGNS.map((_, i) => SIGNS[(ascSignIdx + i) % 12]);
  const bhavaCusps = computeBhavaCusps(jd, lat, lng);

  const assignHouse = (p: PlanetPosition) => {
    const sIdx = SIGNS.indexOf(p.sign as Sign);
    p.house = ((sIdx - ascSignIdx + 12) % 12) + 1;
    p.bhavaHouse = findBhavaHouse(p.longitude, bhavaCusps);
  };
  [asc, sunInfo, moonInfo, marsInfo, mercInfo, venusInfo, jupInfo, satInfo, rahuInfo, ketuInfo, uranusInfo, neptuneInfo, plutoInfo].forEach(assignHouse);

  const dasha = computeDetailedDasha(moonRes.longitude, utcDate);

  const NAK_SPAN = 360 / 27;
  const nakIdx = Math.floor(moonRes.longitude / NAK_SPAN) % 27;
  const solarDay = computeSolarDayContext(jd, lat, lng, utcOffsetMinutes, hour);
  const panchang = computePanchang(sunInfo.longitude, moonRes.longitude, nakIdx, solarDay);

  return {
    julianDay: parseFloat(jd.toFixed(5)),
    ayanamsha: parseFloat(ayanamsha.toFixed(4)),
    ascendant: asc,
    sun: sunInfo,
    moon: moonInfo,
    mars: marsInfo,
    mercury: mercInfo,
    venus: venusInfo,
    jupiter: jupInfo,
    saturn: satInfo,
    rahu: rahuInfo,
    ketu: ketuInfo,
    uranus: uranusInfo,
    neptune: neptuneInfo,
    pluto: plutoInfo,
    nakshatra: {
      name: nakInfo.name,
      lord: nakInfo.lord,
      pada: nakInfo.pada,
      percentageElapsed: nakInfo.percentageElapsed,
    },
    currentDasha: dasha.currentDasha,
    currentAntardasha: dasha.currentAntardasha,
    currentPratyantardasha: dasha.currentPratyantardasha,
    dashaEndsAt: dasha.endsAt,
    isHistoricalDashaCycle: dasha.isHistoricalCycle,
    dashaTimeline: dasha.timeline,
    houses,
    bhavaCusps,
    panchang,
  };
}

// ─── Daily Panchang (for Muhurta scanning) ───────────────────────────────────

export interface DailyPanchang {
  date: string;
  weekday: number;
  moonSign: string;
  moonNakshatra: string;
  tithiIndex: number;
  tithiName: string;
  yogaName: string;
  sunSign: string;
  jupiterSign: string;
  venusSign: string;
  jupiterCombust: boolean;
  venusCombust: boolean;
}

function angularSeparation(lon1: number, lon2: number): number {
  let diff = Math.abs(normDeg(lon1) - normDeg(lon2));
  if (diff > 180) diff = 360 - diff;
  return diff;
}

export function computeDailyPanchang(dateISO: string, lat = 20.5937, lng = 78.9629): DailyPanchang {
  const [year, month, day] = dateISO.split('-').map(Number);
  const baseJd = sw.julday(year, month, day, 0, 1);

  // Use astronomical sunrise at location when available, else ~06:00 local solar time
  let jd = baseJd + (6 - lng / 15) / 24;
  try {
    const sr = sw.rise_trans(baseJd, SE_SUN, null, SEFLG_SWIEPH, SE_CALC_RISE, [lng, lat, 0], 1013.25, 20);
    if (sr.flag >= 0 && typeof sr.data === 'number' && sr.data > baseJd && sr.data < baseJd + 1.2) {
      jd = sr.data;
    }
  } catch {
    // Keep solar-approx 6am JD
  }

  const sunInfo = getPlanet(jd, SE_SUN);
  const moonRes = getPlanet(jd, SE_MOON);
  const jupiterInfo = getPlanet(jd, SE_JUPITER);
  const venusInfo = getPlanet(jd, SE_VENUS);

  const NAK_SPAN = 360 / 27;
  const nakIdx = Math.floor(moonRes.longitude / NAK_SPAN) % 27;

  const diff = normDeg(moonRes.longitude - sunInfo.longitude);
  const tithiIdx = Math.floor(diff / 12);
  const paksha = tithiIdx < 15 ? 'Shukla Paksha' : 'Krishna Paksha';

  const sum = normDeg(moonRes.longitude + sunInfo.longitude);
  const yogaIdx = Math.floor(sum / (13 + 1 / 3)) % 27;

  // Guru & Shukra Tara Asta (combustion orbs: Jupiter 11 deg, Venus 10 deg or 8 deg retrograde)
  const jupSep = angularSeparation(jupiterInfo.longitude, sunInfo.longitude);
  const venSep = angularSeparation(venusInfo.longitude, sunInfo.longitude);
  const jupiterCombust = jupSep <= 11;
  const venusCombust = venSep <= (venusInfo.isRetrograde ? 8 : 10);

  return {
    date: dateISO,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
    moonSign: moonRes.sign,
    moonNakshatra: NAKSHATRA_NAMES[nakIdx],
    tithiIndex: tithiIdx,
    tithiName: `${paksha} ${TITHI_NAMES[tithiIdx]}`,
    yogaName: YOGA_NAMES[yogaIdx],
    sunSign: sunInfo.sign,
    jupiterSign: jupiterInfo.sign,
    venusSign: venusInfo.sign,
    jupiterCombust,
    venusCombust,
  };
}

export function formatChartForPrompt(
  chart: BirthChartData,
  name: string,
  date: string,
  time: string,
  location: string,
): string {
  const p = (info: PlanetPosition & { isRetrograde?: boolean }) =>
    `${info.sign} ${info.degree} (${info.house ? `${info.house}th House` : 'Lagna'}${info.bhavaHouse && info.bhavaHouse !== info.house ? `, Bhava ${info.bhavaHouse}` : ''})${info.isRetrograde ? ' [Retrograde]' : ''}${info.isRashiSandhi ? ' [Sandhi]' : ''}`;

  const ascIdx = SIGNS.indexOf(chart.ascendant.sign as Sign);
  const moonIdx = SIGNS.indexOf(chart.moon.sign as Sign);
  const marsIdx = SIGNS.indexOf(chart.mars.sign as Sign);

  const marsHouseFromAsc = ((marsIdx - ascIdx + 12) % 12) + 1;
  const marsHouseFromMoon = ((marsIdx - moonIdx + 12) % 12) + 1;
  const manglikHouses = [1, 2, 4, 7, 8, 12];
  const isManglik = manglikHouses.includes(marsHouseFromAsc) || manglikHouses.includes(marsHouseFromMoon);
  const manglikStatus = isManglik
    ? `Manglik (Mars in ${marsHouseFromAsc}th house from Lagna, ${marsHouseFromMoon}th from Moon)`
    : `Non-Manglik (Mars in ${marsHouseFromAsc}th house from Lagna)`;

  return `Person: ${name}
Date of Birth: ${date}
Time of Birth: ${time}
Location: ${location}

ASTRONOMICAL SATELLITE EPHEMERIS DATA (Swiss Ephemeris, Chitrapaksha/Lahiri Ayanamsha: ${chart.ayanamsha.toFixed(4)}°)

Ascendant (Lagna): ${p(chart.ascendant)}
Sun (Surya):       ${p(chart.sun)}
Moon (Chandra):    ${p(chart.moon)}
Mars (Mangal):     ${p(chart.mars)}
Mercury (Budha):   ${p(chart.mercury)}
Venus (Shukra):    ${p(chart.venus)}
Jupiter (Guru):    ${p(chart.jupiter)}
Saturn (Shani):    ${p(chart.saturn)}
Rahu (N. Node):    ${p(chart.rahu)}
Ketu (S. Node):    ${p(chart.ketu)}

Moon Nakshatra: ${chart.nakshatra.name} (Pada ${chart.nakshatra.pada}, Lord: ${chart.nakshatra.lord})
Current Dasha: ${chart.currentDasha} Mahadasha / ${chart.currentAntardasha} Antardasha / ${chart.currentPratyantardasha} Pratyantardasha (Mahadasha ends: ${chart.dashaEndsAt})

PANCHANGA & CORE ATTRIBUTES:
Tithi: ${chart.panchang.tithi} (${chart.panchang.tithiElapsedPercent}% elapsed)
Vara (Day): ${chart.panchang.vara} (Lord: ${chart.panchang.varaLord})
Yoga: ${chart.panchang.yoga}
Karana: ${chart.panchang.karana}
Gana: ${chart.panchang.gana}
Birth Type: ${chart.panchang.isDayBirth ? 'Day Birth (Diurnal)' : 'Night Birth (Nocturnal)'}
Manglik Status: ${manglikStatus}

Whole-Sign Houses (1st = ${chart.houses[0]}):
${chart.houses.map((h, i) => `  ${i + 1}th House: ${h}`).join('\n')}`;
}

export interface SkyTransitPositions {
  ayanamsha: number;
  sun: PlanetPosition;
  moon: PlanetPosition;
  mars: PlanetPosition;
  mercury: PlanetPosition;
  venus: PlanetPosition;
  jupiter: PlanetPosition;
  saturn: PlanetPosition;
  rahu: PlanetPosition;
  ketu: PlanetPosition;
}

export function getCurrentTransitPositions(refDate = new Date()): SkyTransitPositions {
  const year = refDate.getUTCFullYear();
  const month = refDate.getUTCMonth() + 1;
  const day = refDate.getUTCDate();
  const hourDec = refDate.getUTCHours() + refDate.getUTCMinutes() / 60.0 + refDate.getUTCSeconds() / 3600.0;

  const jd = sw.julday(year, month, day, hourDec, 1);
  const ayanamsha = sw.get_ayanamsa_ut(jd);

  const sun = getPlanet(jd, SE_SUN);
  const moon = getPlanet(jd, SE_MOON);
  const mars = getPlanet(jd, SE_MARS);
  const mercury = getPlanet(jd, SE_MERCURY);
  const venus = getPlanet(jd, SE_VENUS);
  const jupiter = getPlanet(jd, SE_JUPITER);
  const saturn = getPlanet(jd, SE_SATURN);
  const rahu = getPlanet(jd, SE_TRUE_NODE);
  const ketuLon = normDeg(rahu.longitude + 180);
  const ketu: PlanetPosition = {
    ...degreeToSignInfo(ketuLon),
    speed: rahu.speed,
    isRetrograde: rahu.isRetrograde,
  };

  return { ayanamsha, sun, moon, mars, mercury, venus, jupiter, saturn, rahu, ketu };
}

export function computeCurrentTransits(): string {
  const { ayanamsha, sun, moon, mars, mercury, venus, jupiter, saturn, rahu, ketu } = getCurrentTransitPositions();

  return `LIVE PLANETARY TRANSITS (Swiss Ephemeris / Lahiri Ayanamsha: ${ayanamsha.toFixed(4)}°):
Sun: ${sun.sign} ${sun.degree}${sun.isRetrograde ? ' [Retrograde]' : ''}
Moon: ${moon.sign} ${moon.degree}${moon.isRetrograde ? ' [Retrograde]' : ''}
Mars: ${mars.sign} ${mars.degree}${mars.isRetrograde ? ' [Retrograde]' : ''}
Mercury: ${mercury.sign} ${mercury.degree}${mercury.isRetrograde ? ' [Retrograde]' : ''}
Venus: ${venus.sign} ${venus.degree}${venus.isRetrograde ? ' [Retrograde]' : ''}
Jupiter: ${jupiter.sign} ${jupiter.degree}${jupiter.isRetrograde ? ' [Retrograde]' : ''}
Saturn: ${saturn.sign} ${saturn.degree}${saturn.isRetrograde ? ' [Retrograde]' : ''}
Rahu: ${rahu.sign} ${rahu.degree}${rahu.isRetrograde ? ' [Retrograde]' : ''}
Ketu: ${ketu.sign} ${ketu.degree}`;
}
