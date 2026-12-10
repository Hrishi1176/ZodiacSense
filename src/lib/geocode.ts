/**
 * Geocoding & Historical Timezone Resolver.
 * Uses OpenStreetMap Nominatim for place lookup, `tz-lookup` for exact offline
 * IANA polygon resolution, and `Intl.DateTimeFormat` for birth-date-specific
 * historical & DST UTC offsets.
 */

import tzLookup from 'tz-lookup';
import { getTimeZones } from '@vvo/tzdb';

export interface GeoLocation {
  lat: number;
  lng: number;
  displayName: string;
  timezone: string;         // IANA timezone e.g. "Asia/Kolkata", "Asia/Dhaka", "Asia/Kathmandu"
  utcOffsetMinutes: number; // Historical offset on birth date/time e.g. 330 for IST (+5:30)
  isDst?: boolean;
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'ZodiacSense/2.0 (contact@zodiacsense.app)';

const DEFAULT_LOCATION: GeoLocation = {
  lat: 20.5937,
  lng: 78.9629,
  displayName: 'India',
  timezone: 'Asia/Kolkata',
  utcOffsetMinutes: 330,
  isDst: false,
};

function parseZonedOffsetAtInstant(utcMs: number, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(utcMs))) {
    parts[part.type] = part.value;
  }
  const hour = parts.hour === '24' ? 0 : Number(parts.hour);
  const zonedAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    hour,
    Number(parts.minute),
    Number(parts.second),
  );
  return Math.round((zonedAsUtc - utcMs) / 60000);
}

/**
 * Resolve exact UTC offset in minutes for a local wall-clock date/time in an IANA timezone.
 * Uses two-pass refinement to handle DST boundary hours accurately.
 */
export function getHistoricalUtcOffsetMinutes(
  timeZone: string,
  dateStr?: string,
  timeStr?: string,
): { utcOffsetMinutes: number; isDst: boolean } {
  try {
    const now = new Date();
    let utcGuess: number;

    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [y, m, d] = dateStr.split('-').map(Number);
      const [hh, mm] = (timeStr && /^\d{1,2}:\d{2}/.test(timeStr) ? timeStr : '12:00')
        .split(':')
        .map(Number);
      utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0);
    } else {
      utcGuess = now.getTime();
    }

    const pass1 = parseZonedOffsetAtInstant(utcGuess, timeZone);
    const refined = dateStr ? parseZonedOffsetAtInstant(utcGuess - pass1 * 60000, timeZone) : pass1;

    // Detect DST by comparing against Jan 1 and Jul 1 standard baseline in the same year
    const refYear = dateStr ? Number(dateStr.slice(0, 4)) : now.getUTCFullYear();
    const janOffset = parseZonedOffsetAtInstant(Date.UTC(refYear, 0, 1, 12, 0, 0), timeZone);
    const julOffset = parseZonedOffsetAtInstant(Date.UTC(refYear, 6, 1, 12, 0, 0), timeZone);
    const standardOffset = Math.min(janOffset, julOffset);
    const isDst = janOffset !== julOffset && refined > standardOffset;

    return { utcOffsetMinutes: refined, isDst };
  } catch {
    return { utcOffsetMinutes: 0, isDst: false };
  }
}

/**
 * Fallback longitude heuristic when coordinates fall on international waters or invalid points.
 */
function fallbackTimezoneForCoords(lng: number): { timezone: string; utcOffsetMinutes: number } {
  const timezones = getTimeZones();
  const approxOffsetFromLng = (lng / 15) * 60;
  let bestTz = 'UTC';
  let bestOffset = 0;
  let bestDist = Infinity;

  for (const tz of timezones) {
    const diff = Math.abs(tz.rawOffsetInMinutes - approxOffsetFromLng);
    if (diff < bestDist) {
      bestDist = diff;
      bestTz = tz.name;
      bestOffset = tz.rawOffsetInMinutes;
    }
  }
  return { timezone: bestTz, utcOffsetMinutes: bestOffset };
}

/**
 * Find the exact IANA timezone name and birth-date-aware UTC offset for coordinates.
 */
export function getTimezoneForCoords(
  lat: number,
  lng: number,
  dateStr?: string,
  timeStr?: string,
): { timezone: string; utcOffsetMinutes: number; isDst: boolean } {
  try {
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      const ianaTz = tzLookup(lat, lng);
      if (ianaTz) {
        const { utcOffsetMinutes, isDst } = getHistoricalUtcOffsetMinutes(ianaTz, dateStr, timeStr);
        return { timezone: ianaTz, utcOffsetMinutes, isDst };
      }
    }
  } catch {
    // Fall through to tzdb heuristic
  }

  const fb = fallbackTimezoneForCoords(Number.isFinite(lng) ? lng : 0);
  const { utcOffsetMinutes, isDst } = getHistoricalUtcOffsetMinutes(fb.timezone, dateStr, timeStr);
  return {
    timezone: fb.timezone,
    utcOffsetMinutes: utcOffsetMinutes || fb.utcOffsetMinutes,
    isDst,
  };
}

/**
 * Geocode a free-text location string to lat/lng + historical birth-date timezone.
 */
export async function geocodeCity(
  location: string,
  dateStr?: string,
  timeStr?: string,
): Promise<GeoLocation> {
  if (!location || location.trim().length < 2) {
    return DEFAULT_LOCATION;
  }

  try {
    const params = new URLSearchParams({
      q: location,
      format: 'json',
      limit: '1',
      addressdetails: '1',
    });

    const res = await fetch(`${NOMINATIM_URL}?${params}`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);

    const results: Array<{ lat: string; lon: string; display_name: string }> = await res.json();
    if (!results.length) return DEFAULT_LOCATION;

    const { lat: latStr, lon: lngStr, display_name } = results[0];
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);

    const { timezone, utcOffsetMinutes, isDst } = getTimezoneForCoords(lat, lng, dateStr, timeStr);
    return { lat, lng, displayName: display_name, timezone, utcOffsetMinutes, isDst };
  } catch (err) {
    console.warn(`[geocode] Failed for "${location}":`, err);
    return DEFAULT_LOCATION;
  }
}
