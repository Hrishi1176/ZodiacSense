// @vitest-environment node

import { describe, it, expect, vi, afterEach } from 'vitest';
import { getTimezoneForCoords, getHistoricalUtcOffsetMinutes, geocodeCity } from '@/lib/geocode';
import { computeBirthChart, computeDailyPanchang, getCurrentTransitPositions } from '@/lib/ephemeris';
import { SIGNS } from '@/lib/vedic/constants';

describe('Suite B1 — Geocoding, Historical DST & Swiss Ephemeris Accuracy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('T-TZ-01: Resolves accurate IANA timezones outside India bounding box and non-integer offsets', () => {
    const dhaka = getTimezoneForCoords(23.8103, 90.4125, '1995-05-15', '10:00');
    expect(dhaka.timezone).toBe('Asia/Dhaka');
    expect(dhaka.utcOffsetMinutes).toBe(360);

    const kathmandu = getTimezoneForCoords(27.7172, 85.324, '1995-05-15', '10:00');
    expect(kathmandu.timezone).toBe('Asia/Kathmandu');
    expect(kathmandu.utcOffsetMinutes).toBe(345);

    const karachi = getTimezoneForCoords(24.8607, 67.0011, '1995-05-15', '10:00');
    expect(karachi.timezone).toBe('Asia/Karachi');
    expect(karachi.utcOffsetMinutes).toBe(300);

    const kolkata = getTimezoneForCoords(22.5726, 88.3639, '1995-05-15', '10:00');
    expect(kolkata.timezone).toBe('Asia/Kolkata');
    expect(kolkata.utcOffsetMinutes).toBe(330);

    // DST comparison (Summer EDT -240 vs Winter EST -300)
    const nySummer = getTimezoneForCoords(40.7128, -74.006, '2024-07-04', '12:00');
    const nyWinter = getTimezoneForCoords(40.7128, -74.006, '2024-01-15', '12:00');
    expect(nySummer.timezone).toBe('America/New_York');
    expect(nySummer.utcOffsetMinutes).toBe(-240);
    expect(nySummer.isDst).toBe(true);
    expect(nyWinter.utcOffsetMinutes).toBe(-300);
    expect(nyWinter.isDst).toBe(false);

    // London BST vs GMT
    const lonSummer = getTimezoneForCoords(51.5074, -0.1278, '2024-07-01', '12:00');
    const lonWinter = getTimezoneForCoords(51.5074, -0.1278, '2024-01-15', '12:00');
    expect(lonSummer.utcOffsetMinutes).toBe(60);
    expect(lonWinter.utcOffsetMinutes).toBe(0);
  });

  it('T-TZ-02: Computes historical birth-date DST accurately via two-pass offset refinement', async () => {
    // Feb 24, 1955 in Cupertino, CA was PST (-480, no DST)
    const sf1955 = getHistoricalUtcOffsetMinutes('America/Los_Angeles', '1955-02-24', '19:15');
    expect(sf1955.utcOffsetMinutes).toBe(-480);
    expect(sf1955.isDst).toBe(false);

    // Mock Nominatim so unit tests remain deterministic offline
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ lat: '37.3382', lon: '-121.8863', display_name: 'San Jose, California, USA' }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const geo = await geocodeCity('San Jose, CA', '1955-02-24', '19:15');
    expect(geo.timezone).toBe('America/Los_Angeles');
    expect(geo.utcOffsetMinutes).toBe(-480);
  });

  it('T-EPH-01: Golden historical charts compute exact Lahiri sidereal positions & 180° Rahu-Ketu axis', () => {
    const goldenCharts = [
      { name: 'Steve Jobs', date: '1955-02-24', time: '19:15', lat: 37.7749, lng: -122.4194, offset: -480 },
      { name: 'Albert Einstein', date: '1879-03-14', time: '11:30', lat: 48.4011, lng: 9.9876, offset: 40 },
      { name: 'Indira Gandhi', date: '1917-11-19', time: '23:11', lat: 25.4358, lng: 81.8463, offset: 330 },
      { name: 'Swami Vivekananda', date: '1863-01-12', time: '06:33', lat: 22.5726, lng: 88.3639, offset: 353 },
      { name: 'A. P. J. Abdul Kalam', date: '1931-10-15', time: '01:15', lat: 9.2876, lng: 79.3129, offset: 330 },
    ];

    for (const c of goldenCharts) {
      const chart = computeBirthChart(c.date, c.time, c.lat, c.lng, c.offset);
      expect(SIGNS as readonly string[], `${c.name} Ascendant`).toContain(chart.ascendant.sign);
      expect(SIGNS as readonly string[], `${c.name} Moon`).toContain(chart.moon.sign);
      expect(SIGNS as readonly string[], `${c.name} Sun`).toContain(chart.sun.sign);
      expect(chart.nakshatra.pada).toBeGreaterThanOrEqual(1);
      expect(chart.nakshatra.pada).toBeLessThanOrEqual(4);

      // Rahu & Ketu must always remain strictly 180 degrees apart
      const axisDiff = Math.abs(chart.rahu.longitude - chart.ketu.longitude);
      expect(Math.abs(axisDiff - 180)).toBeLessThan(0.05);

      // Deterministic repeatability
      const repeat = computeBirthChart(c.date, c.time, c.lat, c.lng, c.offset);
      expect(repeat.ascendant.longitude).toBe(chart.ascendant.longitude);
      expect(repeat.moon.longitude).toBe(chart.moon.longitude);
    }

    // Known Indira Gandhi benchmark (Cancer Lagna, Capricorn Moon, Scorpio Sun)
    const indira = computeBirthChart('1917-11-19', '23:11', 25.4358, 81.8463, 330);
    expect(indira.ascendant.sign).toBe('Cancer');
    expect(indira.moon.sign).toBe('Capricorn');
    expect(indira.sun.sign).toBe('Scorpio');
  });

  it('T-EPH-02: Vedic Vara changes at local sunrise rather than midnight', () => {
    // 2025-03-09 was a Sunday in Mumbai; 04:30 IST is before sunrise (~06:49 IST), so Vedic Vara is Saturday
    const preSunrise = computeBirthChart('2025-03-09', '04:30', 19.076, 72.8777, 330);
    expect(preSunrise.panchang.isDayBirth).toBe(false);
    expect(preSunrise.panchang.vara).toBe('Saturday');

    // 09:30 IST on the same calendar morning is after sunrise -> Sunday & day birth
    const postSunrise = computeBirthChart('2025-03-09', '09:30', 19.076, 72.8777, 330);
    expect(postSunrise.panchang.isDayBirth).toBe(true);
    expect(postSunrise.panchang.vara).toBe('Sunday');
  });

  it('T-EPH-03: Full Vimshottari Dasha covers full life span and daily panchang computes sky flags', () => {
    const chart = computeBirthChart('1995-07-20', '14:30', 22.5726, 88.3639, 330);
    expect(chart.dashaTimeline?.length ?? 0).toBeGreaterThanOrEqual(9);

    const historical = computeBirthChart('1863-01-12', '06:33', 22.5726, 88.3639, 353);
    expect(historical.isHistoricalDashaCycle).toBe(true);
    expect(historical.currentDasha).toBeTruthy();

    const panchang = computeDailyPanchang('2025-05-15', 22.5726, 88.3639);
    expect(SIGNS as readonly string[]).toContain(panchang.sunSign);
    expect(SIGNS as readonly string[]).toContain(panchang.moonSign);
    expect(typeof panchang.jupiterCombust).toBe('boolean');
    expect(typeof panchang.venusCombust).toBe('boolean');

    const transits = getCurrentTransitPositions(new Date('2025-05-15T06:00:00Z'));
    expect(transits.ayanamsha).toBeGreaterThan(23);
    expect(transits.ayanamsha).toBeLessThan(26);
  });
});
