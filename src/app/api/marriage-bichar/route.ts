export const maxDuration = 90;

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { reserveQuota, refundQuota } from '@/lib/quota';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';
import { geocodeCity, getTimezoneForCoords } from '@/lib/geocode';
import { computeBirthChart } from '@/lib/ephemeris';
import { callGrokText, fillTemplate } from '@/lib/ai';
import { retrieveMarriageContext } from '@/lib/rag';
import { resolveLanguage } from '@/lib/language';
import { translateToLocale } from '@/lib/serverTranslate';
import { computeAshtakoot } from '@/lib/vedic/ashtakoot';
import { analyzeManglik } from '@/lib/vedic/chart-analysis';
import { computeMarriageMuhurtas } from '@/lib/vedic/muhurta';
import { buildMarriagePlainSummary } from '@/lib/plainSummary';
import { verifyResponse } from '@/lib/verify';
import marriageBicharPrompt from '@/config/prompts/marriage-bichar.prompt.json';

const DEFAULT_LAT = 20.5937;
const DEFAULT_LNG = 78.9629;
const DEFAULT_UTC_OFFSET = 330;

interface PartnerInput {
  name?: string;
  date?: string;
  time?: string;
  role?: 'groom' | 'bride' | 'neutral';
  location?: string;
  lat?: number;
  lng?: number;
}

interface PartnerGeo {
  lat: number;
  lng: number;
  displayName: string;
  timezone: string;
  utcOffsetMinutes: number;
  locationAssumed: boolean;
}

async function resolvePartnerGeo(partner: PartnerInput, dateStr: string, timeStr: string): Promise<PartnerGeo> {
  if (typeof partner.lat === 'number' && typeof partner.lng === 'number' && Number.isFinite(partner.lat) && Number.isFinite(partner.lng)) {
    const tz = getTimezoneForCoords(partner.lat, partner.lng, dateStr, timeStr);
    return {
      lat: partner.lat,
      lng: partner.lng,
      displayName: partner.location?.trim() || `${partner.lat.toFixed(3)}, ${partner.lng.toFixed(3)}`,
      timezone: tz.timezone,
      utcOffsetMinutes: tz.utcOffsetMinutes,
      locationAssumed: false,
    };
  }
  if (partner.location?.trim()) {
    const geo = await geocodeCity(partner.location, dateStr, timeStr);
    return {
      lat: geo.lat,
      lng: geo.lng,
      displayName: geo.displayName,
      timezone: geo.timezone,
      utcOffsetMinutes: geo.utcOffsetMinutes,
      locationAssumed: false,
    };
  }
  return {
    lat: DEFAULT_LAT,
    lng: DEFAULT_LNG,
    displayName: 'India (default)',
    timezone: 'Asia/Kolkata',
    utcOffsetMinutes: DEFAULT_UTC_OFFSET,
    locationAssumed: true,
  };
}

export async function POST(req: Request) {
  let reservedUserId: string | null = null;

  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Authentication required. Please log in to check compatibility.' },
        { status: 401 },
      );
    }
    const userId = sessionUser.id;

    const body = (await req.json().catch(() => ({}))) as {
      partner1?: PartnerInput;
      partner2?: PartnerInput;
      language?: string;
    };

    const partner1 = body.partner1;
    const partner2 = body.partner2;
    if (
      !partner1?.name?.trim() ||
      !partner1?.date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(partner1.date) ||
      !partner2?.name?.trim() ||
      !partner2?.date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(partner2.date)
    ) {
      return NextResponse.json(
        { error: 'Valid name and date of birth (YYYY-MM-DD) for both partners are required.' },
        { status: 400 },
      );
    }

    const quotaResult = await reserveQuota(userId, 'marriage_bichar');
    if (!quotaResult.allowed) {
      return NextResponse.json(
        { error: `Daily limit reached for Marriage Bichar. You have 0 of ${quotaResult.limit} readings left today.` },
        { status: 429 },
      );
    }
    reservedUserId = userId;

    const p1Time = partner1.time?.trim() || '12:00';
    const p2Time = partner2.time?.trim() || '12:00';

    const geo1 = await resolvePartnerGeo(partner1, partner1.date, p1Time);
    const geo2 = await resolvePartnerGeo(partner2, partner2.date, p2Time);

    const chart1 = computeBirthChart(partner1.date, p1Time, geo1.lat, geo1.lng, geo1.utcOffsetMinutes);
    const chart2 = computeBirthChart(partner2.date, p2Time, geo2.lat, geo2.lng, geo2.utcOffsetMinutes);

    const ashtakoot = computeAshtakoot(chart1, chart2, partner1.name.trim(), partner2.name.trim(), {
      partner1Role: partner1.role,
      partner2Role: partner2.role,
    });
    const manglik1 = analyzeManglik(chart1);
    const manglik2 = analyzeManglik(chart2);
    const brideMoonSign = partner1.role === 'bride' ? chart1.moon.sign : chart2.moon.sign;
    const muhurtas = computeMarriageMuhurtas(chart1, chart2, {
      months: 12,
      topN: 8,
      lat: geo1.lat,
      lng: geo1.lng,
      brideMoonSign,
    });

    const ashtakootTable = [
      '| Koota | Max | Score | Assessment |',
      '|---|---|---|---|',
      ...ashtakoot.kootas.map((k) => `| ${k.name} | ${k.maxPoints} | ${k.score} | ${k.assessment} |`),
    ].join('\n');

    const manglikLine = (name: string, m: typeof manglik1) =>
      `* ${name}: ${m.isManglik ? 'MANGLIK' : 'NON-MANGLIK'} (severity: ${m.severity}) — Mars in house ${m.marsHouseFromLagna} from Lagna and house ${m.marsHouseFromMoon} from Moon. ${m.cancellation}`;

    const manglikFacts = [
      manglikLine(partner1.name.trim(), manglik1),
      manglikLine(partner2.name.trim(), manglik2),
      `* Pair note: ${ashtakoot.manglik.note}`,
    ].join('\n');

    const doshaFlags = [
      `* Nadi Dosha: ${ashtakoot.nadiDosha ? 'PRESENT' : ashtakoot.nadiCancelled ? 'CANCELLED (Bhanga)' : 'absent'}`,
      `* Bhakoot Dosha: ${ashtakoot.bhakootDosha ? 'PRESENT' : ashtakoot.bhakootCancelled ? 'CANCELLED (Bhanga)' : 'absent'}`,
      ...(ashtakoot.cancellations.length > 0 ? [`* Classical Cancellations: ${ashtakoot.cancellations.join('; ')}`] : []),
    ].join('\n');

    const muhurtaList = muhurtas.length
      ? muhurtas
          .map((m) => `* ${m.date} (${m.weekday}) — ${m.tithi}, Moon in ${m.nakshatra} — score ${m.score}. Reasons: ${m.reasons.join('; ')}`)
          .join('\n')
      : 'No fully auspicious dates found in the next 12 months.';

    const vedicContext = retrieveMarriageContext(chart1, chart2, 4);

    const userPrompt = fillTemplate(marriageBicharPrompt.userPromptTemplate, {
      partner1Name: partner1.name.trim(),
      partner1Date: partner1.date,
      partner1Time: partner1.time || '12:00 (assumed)',
      partner1Location: geo1.displayName,
      partner1Sun: chart1.sun.sign,
      partner1Moon: chart1.moon.sign,
      partner1Nakshatra: chart1.nakshatra.name,
      partner1Pada: chart1.nakshatra.pada,
      partner1NakshatraLord: chart1.nakshatra.lord,
      partner1Ascendant: chart1.ascendant.sign,

      partner2Name: partner2.name.trim(),
      partner2Date: partner2.date,
      partner2Time: partner2.time || '12:00 (assumed)',
      partner2Location: geo2.displayName,
      partner2Sun: chart2.sun.sign,
      partner2Moon: chart2.moon.sign,
      partner2Nakshatra: chart2.nakshatra.name,
      partner2Pada: chart2.nakshatra.pada,
      partner2NakshatraLord: chart2.nakshatra.lord,
      partner2Ascendant: chart2.ascendant.sign,

      ashtakootTable,
      ashtakootTotal: ashtakoot.totalScore,
      ashtakootVerdict: `${ashtakoot.verdict} — ${ashtakoot.verdictDetail}`,
      manglikFacts,
      doshaFlags,
      muhurtaList,
    });

    const finalSystemPrompt = fillTemplate(marriageBicharPrompt.systemPrompt, { vedicContext });

    let englishText: string;
    let verification = { verified: true, status: 'verified' as 'verified' | 'corrected' | 'skipped', issues: [] as string[] };
    let tokenUsage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

    try {
      const aiResponse = await callGrokText(
        marriageBicharPrompt.model,
        finalSystemPrompt,
        userPrompt,
        marriageBicharPrompt.maxTokens,
        { temperature: 0.2, topP: 0.9 },
      );
      tokenUsage = aiResponse.usage;

      const groundTruthJSON = JSON.stringify({
        totalScore: ashtakoot.totalScore,
        verdict: ashtakoot.verdict,
        nadiDosha: ashtakoot.nadiDosha,
        bhakootDosha: ashtakoot.bhakootDosha,
        manglik: ashtakoot.manglik,
        muhurtas: muhurtas.map((m) => m.date),
      });
      const ver = await verifyResponse(aiResponse.text, groundTruthJSON, 'English');
      verification = { verified: ver.verified, status: ver.status, issues: ver.issues };
      englishText = ver.correctedText ?? aiResponse.text;
    } catch (aiErr) {
      console.warn('[marriage-bichar] AI failed, using deterministic compatibility fallback:', aiErr);
      englishText = [
        `## 💑 Compatibility Score: ${ashtakoot.totalScore}/36 (${ashtakoot.verdict})`,
        ashtakoot.verdictDetail,
        '',
        ashtakootTable,
        '',
        '## 🔥 Energy Balance (Mangal Dosha)',
        manglikFacts,
        '',
        '## 📅 Auspicious Marriage Dates (Next 12 Months)',
        muhurtaList,
      ].join('\n');
      await refundQuota(userId, 'marriage_bichar');
      reservedUserId = null;
    }

    const targetLocale = resolveLanguage(body.language);
    let finalText = englishText;
    if (targetLocale !== 'English') {
      try {
        finalText = await translateToLocale(englishText, targetLocale);
      } catch (translateError) {
        console.warn('[marriage-bichar] Translation failed — returning English report:', translateError);
      }
    }

    const plainSummary = buildMarriagePlainSummary(ashtakoot, partner1.name.trim(), partner2.name.trim(), targetLocale);

    const metadataCharts = {
      partner1Chart: {
        sun: chart1.sun.sign,
        moon: chart1.moon.sign,
        nakshatra: chart1.nakshatra.name,
        ascendant: chart1.ascendant.sign,
        timeAssumed: !partner1.time,
        locationAssumed: geo1.locationAssumed,
        location: geo1.displayName,
        geo: { lat: geo1.lat, lng: geo1.lng, timezone: geo1.timezone },
      },
      partner2Chart: {
        sun: chart2.sun.sign,
        moon: chart2.moon.sign,
        nakshatra: chart2.nakshatra.name,
        ascendant: chart2.ascendant.sign,
        timeAssumed: !partner2.time,
        locationAssumed: geo2.locationAssumed,
        location: geo2.displayName,
        geo: { lat: geo2.lat, lng: geo2.lng, timezone: geo2.timezone },
      },
    };

    await connectToDatabase();
    const newReading = new Reading({
      userId,
      type: 'marriage_bichar',
      inputData: { partner1, partner2 },
      result: finalText,
      metadata: {
        ...metadataCharts,
        translations: { [targetLocale]: finalText, English: englishText },
        ashtakoot: {
          totalScore: ashtakoot.totalScore,
          verdict: ashtakoot.verdict,
          nadiDosha: ashtakoot.nadiDosha,
          bhakootDosha: ashtakoot.bhakootDosha,
          cancellations: ashtakoot.cancellations,
          kootas: ashtakoot.kootas.map((k) => ({ name: k.name, maxPoints: k.maxPoints, score: k.score })),
        },
        manglik: ashtakoot.manglik,
        muhurtaDates: muhurtas,
        plainSummary,
        verification,
        tokens: tokenUsage,
      },
    });
    await newReading.save();

    return NextResponse.json({
      result: finalText,
      metadata: {
        partner1: {
          name: partner1.name.trim(),
          sunSign: chart1.sun.sign,
          moonSign: chart1.moon.sign,
          nakshatra: `${chart1.nakshatra.name} (Pada ${chart1.nakshatra.pada})`,
          ascendant: chart1.ascendant.sign,
          timeAssumed: !partner1.time,
          locationAssumed: geo1.locationAssumed,
          location: geo1.displayName,
        },
        partner2: {
          name: partner2.name.trim(),
          sunSign: chart2.sun.sign,
          moonSign: chart2.moon.sign,
          nakshatra: `${chart2.nakshatra.name} (Pada ${chart2.nakshatra.pada})`,
          ascendant: chart2.ascendant.sign,
          timeAssumed: !partner2.time,
          locationAssumed: geo2.locationAssumed,
          location: geo2.displayName,
        },
        ashtakoot: {
          totalScore: ashtakoot.totalScore,
          maxScore: ashtakoot.maxScore,
          verdict: ashtakoot.verdict,
          cancellations: ashtakoot.cancellations,
          kootas: ashtakoot.kootas.map((k) => ({ name: k.name, maxPoints: k.maxPoints, score: k.score })),
        },
        manglik: ashtakoot.manglik,
        muhurtaDates: muhurtas,
        plainSummary,
        verified: verification.verified,
        verificationStatus: verification.status,
      },
      remainingQuota: quotaResult.remaining,
      limit: quotaResult.limit,
    });
  } catch (error: unknown) {
    if (reservedUserId) {
      await refundQuota(reservedUserId, 'marriage_bichar');
    }
    console.error('[marriage-bichar] Error:', error);
    const message = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
