---
name: astrology-accuracy
description: Enforces deterministic astronomical, Vedic, Gochara, and MediaPipe palm accuracy across ZodiacSense engines and prohibits ungrounded LLM calculations.
---

# Skill: ZodiacSense Astrology & Palmistry Accuracy

## Core Invariant: Compute First, AI Explains Only
Never ask an LLM to calculate planetary positions, house numbers, Nakshatras, Dashas, Ashtakoot scores, Muhurta dates, or Gochara transit houses. Every factual number and placement must come from deterministic TypeScript/C++ engines (`sweph`, `tz-lookup`, `src/lib/vedic/*`, MediaPipe landmarks).

## Mandatory Rules When Editing Calculation Files

1. **Timezone & Historical DST (`src/lib/geocode.ts`):**
   - Never rely on rectangular lat/lng bounding boxes or raw longitude math `(lng / 15) * 60`.
   - Always resolve `(lat, lng)` to an IANA timezone ID via polygon lookup and compute historical UTC offset for the exact `(date, time)` birth moment.
2. **Swiss Ephemeris (`src/lib/ephemeris.ts`):**
   - Use Lahiri/Chitrapaksha (`SE_SIDM_LAHIRI = 1`) and True Node (`SE_TRUE_NODE`) consistently.
   - Compute `isDayBirth` and Vedic `vara` using local astronomical sunrise/sunset (`sw.rise_trans`), never `getUTCDay()` or fixed `6..18` hours.
   - Guard Dasha calculations for historical charts older than 120 years and flag Rashi Sandhi (`< 1°` or `> 29°`) / Bhava Chalit house shifts.
3. **Single Source of Truth in `src/lib/vedic/*`:**
   - Manglik analysis must have one canonical implementation across `chart-analysis.ts`, `doshas.ts`, and `ashtakoot.ts`.
   - Shadbala Rupas must align with `MINIMUM_SHADBALA_RUPAS` (exalted planets in Digbala houses must pass `isShadbalaAdequate`).
   - Yogas must respect combustion (`checkCombustion`) and planetary dignity; `ratings` (`1..5`) and `confidenceScores` must be computed dynamically (no hardcoded `3` or `80`).
   - Muhurta scanning must reject Kharmas, Chaturmas, and Guru/Shukra Tara Asta (combust Jupiter/Venus) using local sunrise panchang.
4. **Palmistry (`CameraCapture.tsx`, `src/app/api/analyze-palm/route.ts`):**
   - Preserve crisp capture resolution (`>= 1024px`) with blur/brightness gating and MediaPipe `multiHandedness` validation.
   - Extract 21-landmark chirognomy ratios (`handMetrics`) before sending explicitly labeled `LEFT PALM` and `RIGHT PALM` images.
   - Reject non-palm or unreadable frames before consuming quota.
5. **Real Grounded Verification (`src/lib/verify.ts`):**
   - Never pass non-existent model IDs (`'verification-model'`) or swallow verification failures as `verified: true`.
   - Never use `text.includes('VERIFIED')`; parse strict structured JSON `{ verified, issues }`.

## Required Verification After Changes
Run `npm run typecheck`, `npm run test:unit`, and verify all golden historical chart tests (`T-EPH-01`, `T-TZ-01..02`, `T-SHAD-01`, `T-ASHT-01`) pass.
