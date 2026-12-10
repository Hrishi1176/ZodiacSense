export const maxDuration = 90;

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { reserveQuota, refundQuota } from '@/lib/quota';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';
import User from '@/models/User';
import { geocodeCity, getTimezoneForCoords } from '@/lib/geocode';
import { computeBirthChart, formatChartForPrompt } from '@/lib/ephemeris';
import { callGrokText, fillTemplate } from '@/lib/ai';
import { retrieveVedicContext } from '@/lib/rag';
import { buildStructuredAnalysis, buildAnalysisJSON } from '@/lib/vedic/structured-analysis';
import { analyzeChart } from '@/lib/vedic/chart-analysis';
import { buildBirthChartReport } from '@/lib/vedic/reports/birth-chart-report';
import { buildBirthChartPlainSummary } from '@/lib/plainSummary';
import { verifyResponse } from '@/lib/verify';
import { resolveLanguage } from '@/lib/language';
import { translateToLocale } from '@/lib/serverTranslate';
import birthChartPrompt from '@/config/prompts/birth-chart.prompt.json';

interface BirthChartRequestBody {
  name?: string;
  date?: string;
  time?: string;
  timeUnknown?: boolean;
  location?: string;
  lat?: number;
  lng?: number;
  language?: string;
}

export async function POST(req: Request) {
  let reservedUserId: string | null = null;

  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Authentication required. Please log in to generate your birth chart.' },
        { status: 401 },
      );
    }
    const userId = sessionUser.id;

    // 1. Parse & validate inputs BEFORE reserving quota
    const body = (await req.json().catch(() => ({}))) as BirthChartRequestBody;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const timeUnknown = Boolean(body.timeUnknown);
    const rawTime = typeof body.time === 'string' ? body.time.trim() : '';
    const time = timeUnknown ? '12:00' : rawTime;
    const location = typeof body.location === 'string' ? body.location.trim() : '';
    const { lat, lng, language } = body;

    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (!timeUnknown && !/^\d{1,2}:\d{2}$/.test(time)) || !location) {
      return NextResponse.json(
        { error: 'Valid name, date (YYYY-MM-DD), time, and birth place are required.' },
        { status: 400 },
      );
    }

    // 2. Atomically reserve quota after input validation passes
    const quotaResult = await reserveQuota(userId, 'birth_chart');
    if (!quotaResult.allowed) {
      return NextResponse.json(
        { error: `Daily limit reached for Birth Chart. You have 0 of ${quotaResult.limit} readings left today.` },
        { status: 429 },
      );
    }
    reservedUserId = userId;

    // 3. Historical timezone & coordinate resolution
    let geo;
    if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
      const tz = getTimezoneForCoords(lat, lng, date, time);
      geo = { lat, lng, displayName: location, timezone: tz.timezone, utcOffsetMinutes: tz.utcOffsetMinutes };
    } else {
      geo = await geocodeCity(location, date, time);
    }

    // 4. Compute Swiss Ephemeris chart & deterministic Vedic engines
    const chart = computeBirthChart(date, time, geo.lat, geo.lng, geo.utcOffsetMinutes);
    const chartData = formatChartForPrompt(
      chart,
      name,
      date,
      timeUnknown ? '12:00 (approximate)' : time,
      geo.displayName || location,
    );

    const analysis = buildStructuredAnalysis(chart, { timeAssumed: timeUnknown });
    const analysisJSON = buildAnalysisJSON(analysis);
    const vedicContext = retrieveVedicContext(chart);

    const ratingTable = Object.entries(analysis.ratings)
      .map(([area, score]) => `| ${area.charAt(0).toUpperCase() + area.slice(1)} | ${'⭐'.repeat(score)} (${score}/5) |`)
      .join('\n');

    const userPrompt = fillTemplate(birthChartPrompt.userPromptTemplate, {
      name,
      date,
      time: timeUnknown ? '12:00 (Approximate)' : time,
      location: geo.displayName || location,
      chartData,
      yogaSection: analysis.formatted.yogaSection,
      doshaSection: analysis.formatted.doshaSection,
      planetStrengthTable: analysis.formatted.planetStrengthTable,
      navamsaAscendant: analysis.navamsa.ascendant,
      vargottamaPlanets: analysis.navamsa.vargottamaPlanets.length > 0
        ? analysis.navamsa.vargottamaPlanets.join(', ')
        : 'None',
      marriageStrength: `${analysis.navamsa.marriageStrength.score}/5 (Venus: ${analysis.navamsa.marriageStrength.venusDignity}, 7th lord: ${analysis.navamsa.marriageStrength.seventhLordDignity})`,
      dashamsaAscendant: analysis.dashamsa.ascendant,
      careerStrength: `${analysis.dashamsa.careerStrength.score}/5 (Sun: ${analysis.dashamsa.careerStrength.sunDignity}, 10th lord: ${analysis.dashamsa.careerStrength.tenthLordDignity}, Saturn: ${analysis.dashamsa.careerStrength.saturnDignity})`,
      houseTable: analysis.formatted.houseTable,
      ratingTable,
      confidenceTable: analysis.formatted.confidenceTable,
      currentDasha: chart.currentDasha,
      dashaEndsAt: chart.dashaEndsAt,
    });

    const finalSystemPrompt = fillTemplate(birthChartPrompt.systemPrompt, {
      vedicContext,
      structuredAnalysis: analysisJSON,
    });

    // 5. AI Explanation with deterministic report fallback so users never hit dead ends
    let englishReport: string;
    let verification = { verified: true, status: 'verified' as 'verified' | 'corrected' | 'skipped', issues: [] as string[] };
    let tokenUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
    let usedFallback = false;

    try {
      const aiResponse = await callGrokText(
        birthChartPrompt.model,
        finalSystemPrompt,
        userPrompt,
        birthChartPrompt.maxTokens,
        { temperature: 0.2, topP: 0.9 },
      );
      tokenUsage = aiResponse.usage;
      const ver = await verifyResponse(aiResponse.text, analysisJSON, 'English');
      verification = { verified: ver.verified, status: ver.status, issues: ver.issues };
      englishReport = ver.correctedText ?? aiResponse.text;
    } catch (aiErr) {
      console.warn('[birth-chart] AI generation failed, serving deterministic report:', aiErr);
      usedFallback = true;
      const baseAnalysis = analyzeChart(chart, { timeAssumed: timeUnknown });
      englishReport = buildBirthChartReport(chart, baseAnalysis, name, date, time, geo.displayName || location);
      verification = { verified: true, status: 'verified', issues: [] };
      // Refund quota when upstream AI failed and deterministic fallback served
      await refundQuota(userId, 'birth_chart');
      reservedUserId = null;
    }

    // 6. Localize full report & build plain-language summary
    const targetLocale = resolveLanguage(language);
    let finalText = englishReport;
    if (targetLocale !== 'English') {
      try {
        finalText = await translateToLocale(englishReport, targetLocale);
      } catch (translateError) {
        console.warn('[birth-chart] Translation failed — returning English report:', translateError);
      }
    }

    const plainSummary = buildBirthChartPlainSummary(analysis, name, targetLocale);

    // 7. Store reading in MongoDB
    await connectToDatabase();
    const newReading = new Reading({
      userId,
      type: 'birth_chart',
      inputData: { name, date, time, timeUnknown, location },
      result: finalText,
      metadata: {
        geo: { lat: geo.lat, lng: geo.lng, timezone: geo.timezone, utcOffsetMinutes: geo.utcOffsetMinutes },
        translations: { [targetLocale]: finalText, English: englishReport },
        chart: {
          ayanamsha: chart.ayanamsha,
          ascendant: chart.ascendant,
          sun: chart.sun,
          moon: chart.moon,
          mars: chart.mars,
          mercury: chart.mercury,
          jupiter: chart.jupiter,
          venus: chart.venus,
          saturn: chart.saturn,
          rahu: chart.rahu,
          ketu: chart.ketu,
          houses: chart.houses,
          nakshatra: chart.nakshatra,
          currentDasha: chart.currentDasha,
          currentAntardasha: chart.currentAntardasha,
          currentPratyantardasha: chart.currentPratyantardasha,
          dashaEndsAt: chart.dashaEndsAt,
          panchang: chart.panchang,
        },
        structuredAnalysis: {
          yogas: analysis.yogas,
          doshas: analysis.doshas,
          ratings: analysis.ratings,
          confidenceScores: analysis.confidenceScores,
          navamsa: analysis.navamsa,
          dashamsa: analysis.dashamsa,
          planetCount: analysis.planets.length,
        },
        plainSummary,
        verification: {
          verified: verification.verified,
          status: verification.status,
          issueCount: verification.issues.length,
        },
        fallbackMode: usedFallback,
        tokens: tokenUsage,
      },
    });
    await newReading.save();

    // 8. Auto-save birth details to user profile
    try {
      await User.findByIdAndUpdate(userId, {
        $set: {
          birthDetails: {
            name,
            date,
            time,
            timeUnknown,
            location: geo.displayName || location,
            lat: geo.lat,
            lng: geo.lng,
            timezone: geo.timezone,
          },
        },
      });
    } catch (profileError) {
      console.warn('[birth-chart] Failed to auto-save birth details:', profileError);
    }

    return NextResponse.json({
      id: newReading._id.toString(),
      result: finalText,
      metadata: {
        ascendant: chart.ascendant.sign,
        sunSign: chart.sun.sign,
        moonSign: chart.moon.sign,
        nakshatra: `${chart.nakshatra.name} (Pada ${chart.nakshatra.pada})`,
        currentDasha: chart.currentDasha,
        ayanamsha: chart.ayanamsha,
        geocodedLocation: geo.displayName,
        timezone: geo.timezone,
        timeAssumed: timeUnknown,
        ascendantIsSandhi: chart.ascendant.isRashiSandhi,
        planets: analysis.planets.map((p) => ({
          planet: p.planet,
          sign: p.sign,
          house: p.house,
          bhavaHouse: p.bhavaHouse,
          dignity: p.dignity,
          isRetrograde: p.isRetrograde,
          isCombust: p.isCombust,
        })),
        yogas: analysis.yogas.map((y) => ({ name: y.name, strength: y.strength, confidence: y.confidence, description: y.description })),
        doshas: analysis.doshas.map((d) => ({ name: d.name, severity: d.severity, description: d.description, cancellation: d.cancellation, remedy: d.remedy })),
        ratings: analysis.ratings,
        confidenceScores: analysis.confidenceScores,
        plainSummary,
        verified: verification.verified,
        verificationStatus: verification.status,
      },
      remainingQuota: quotaResult.remaining,
      limit: quotaResult.limit,
    });
  } catch (error: unknown) {
    if (reservedUserId) {
      await refundQuota(reservedUserId, 'birth_chart');
    }
    console.error('[birth-chart] Error:', error);
    const message = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
