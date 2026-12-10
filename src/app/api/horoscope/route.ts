export const maxDuration = 90;

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { reserveQuota, refundQuota, type ServiceType } from '@/lib/quota';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';
import User from '@/models/User';
import HoroscopeCache from '@/models/HoroscopeCache';
import { callGrokText, fillTemplate } from '@/lib/ai';
import { resolveLanguage } from '@/lib/language';
import { translateToLocale } from '@/lib/serverTranslate';
import { computeBirthChart } from '@/lib/ephemeris';
import { getTimezoneForCoords } from '@/lib/geocode';
import { computeGocharaAnalysis } from '@/lib/vedic/gochara';
import { buildHoroscopePlainSummary } from '@/lib/plainSummary';
import { verifyResponse } from '@/lib/verify';
import { SIGNS } from '@/lib/vedic/constants';
import horoscopePrompt from '@/config/prompts/horoscope.prompt.json';

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
const VALID_TIMEFRAMES = new Set<Timeframe>(['daily', 'weekly', 'monthly', 'yearly', 'custom']);

function buildTimeframeInfo(timeframe: Timeframe, dateRange?: { start?: string; end?: string }) {
  const now = new Date();
  const isoDay = now.toISOString().split('T')[0];

  if (timeframe === 'weekly') {
    const dayOfWeek = now.getDay();
    const distanceToMon = (dayOfWeek + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - distanceToMon);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const monStr = monday.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    const sunStr = sunday.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    return {
      timeframeText: `This Week (${monStr} – ${sunStr})`,
      periodKey: monday.toISOString().split('T')[0],
      ttlMs: 7 * 24 * 60 * 60 * 1000,
    };
  }
  if (timeframe === 'monthly') {
    const monthName = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return {
      timeframeText: `${monthName} (1–${lastDay})`,
      periodKey: isoDay.slice(0, 7),
      ttlMs: 14 * 24 * 60 * 60 * 1000,
    };
  }
  if (timeframe === 'yearly') {
    const year = now.getFullYear();
    return {
      timeframeText: `Year ${year}`,
      periodKey: String(year),
      ttlMs: 30 * 24 * 60 * 60 * 1000,
    };
  }
  if (timeframe === 'custom' && dateRange?.start && dateRange?.end) {
    return {
      timeframeText: `${dateRange.start} to ${dateRange.end}`,
      periodKey: `${dateRange.start}_${dateRange.end}`,
      ttlMs: 24 * 60 * 60 * 1000,
    };
  }
  const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return {
    timeframeText: `Today (${dateStr})`,
    periodKey: isoDay,
    ttlMs: 24 * 60 * 60 * 1000,
  };
}

export async function POST(req: Request) {
  let reservedUserId: string | null = null;
  let reservedQuotaKey: ServiceType = 'horoscope_daily';

  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = sessionUser.id;

    const body = (await req.json().catch(() => ({}))) as {
      rashi?: string;
      language?: string;
      timeframe?: string;
      dateRange?: { start?: string; end?: string };
    };

    const rashi = typeof body.rashi === 'string' ? body.rashi.trim() : '';
    const timeframe = (VALID_TIMEFRAMES.has(body.timeframe as Timeframe) ? body.timeframe : 'daily') as Timeframe;
    if (!rashi || !SIGNS.includes(rashi as (typeof SIGNS)[number])) {
      return NextResponse.json({ error: 'Please select a valid Zodiac Sign (Rashi).' }, { status: 400 });
    }
    if (timeframe === 'custom' && (!body.dateRange?.start || !body.dateRange?.end)) {
      return NextResponse.json({ error: 'Start and end dates are required for custom timeframe.' }, { status: 400 });
    }

    const quotaKey = `horoscope_${timeframe}` as ServiceType;
    reservedQuotaKey = quotaKey;

    const quotaStatus = await reserveQuota(userId, quotaKey);
    if (!quotaStatus.allowed) {
      return NextResponse.json(
        { error: `Limit reached for ${timeframe} horoscope.` },
        { status: 429 },
      );
    }
    reservedUserId = userId;

    await connectToDatabase();
    const targetLocale = resolveLanguage(body.language);
    const { timeframeText, periodKey, ttlMs } = buildTimeframeInfo(timeframe, body.dateRange);
    const gochara = computeGocharaAnalysis(rashi);
    const plainSummary = buildHoroscopePlainSummary(gochara, timeframeText, targetLocale);

    const userDoc = await User.findById(userId).lean();
    const hasPersonalBirth = Boolean(userDoc?.birthDetails?.date);

    // 1. Check HoroscopeCache for generic sign-based predictions (0 LLM cost!)
    const cacheKey = `${rashi}:${timeframe}:${periodKey}:${targetLocale}`;
    if (!hasPersonalBirth && timeframe !== 'custom') {
      const cached = await HoroscopeCache.findOne({ cacheKey, expiresAt: { $gt: new Date() } }).lean();
      if (cached) {
        const savedReading = await new Reading({
          userId,
          type: 'horoscope',
          inputData: { rashi, timeframe, dateRange: body.dateRange },
          result: cached.result,
          metadata: { language: targetLocale, timeframeText, plainSummary, fromCache: true },
        }).save();

        return NextResponse.json({
          success: true,
          readingId: savedReading._id.toString(),
          result: cached.result,
          plainSummary,
          quotaStatus,
        });
      }
    }

    // 2. Build personalized natal context if saved
    let birthContext = `General Gochara transit prediction for ${rashi} Rashi.`;
    if (hasPersonalBirth && userDoc?.birthDetails?.date) {
      const b = userDoc.birthDetails;
      const lat = typeof b.lat === 'number' ? b.lat : 20.5937;
      const lng = typeof b.lng === 'number' ? b.lng : 78.9629;
      const bTime = b.time || '12:00';
      const tz = getTimezoneForCoords(lat, lng, b.date, bTime);
      const natal = computeBirthChart(b.date, bTime, lat, lng, tz.utcOffsetMinutes);
      birthContext = `PERSONALIZED NATAL CONTEXT for ${b.name || 'User'}:
Natal Ascendant: ${natal.ascendant.sign} | Natal Moon: ${natal.moon.sign} (${natal.nakshatra.name})
Active Dasha: ${natal.currentDasha} Mahadasha / ${natal.currentAntardasha} Antardasha (until ${natal.dashaEndsAt})`;
    }

    const userPrompt = fillTemplate(horoscopePrompt.userPromptTemplate, {
      timeframe: timeframeText,
      rashi,
      gocharaSummary: gochara.summaryText,
      birthContext,
    });
    const systemPrompt = fillTemplate(horoscopePrompt.systemPrompt, { timeframe: timeframeText });

    let englishText: string;
    try {
      const aiResponse = await callGrokText(
        horoscopePrompt.model,
        systemPrompt,
        userPrompt,
        horoscopePrompt.maxTokens,
        { temperature: 0.2, topP: 0.9 },
      );
      const ver = await verifyResponse(aiResponse.text, JSON.stringify(gochara), 'English');
      englishText = ver.correctedText ?? aiResponse.text;
    } catch (aiErr) {
      console.warn('[horoscope] AI failed, serving deterministic Gochara summary:', aiErr);
      englishText = [
        `# 🌟 ${rashi} Horoscope — ${timeframeText}`,
        '',
        `## 🔮 Overview`,
        plainSummary.headline,
        '',
        '## ✅ Helpful Focus',
        ...plainSummary.doList.map((d) => `* ${d}`),
        '',
        '## ⚠️ Gentle Caution',
        ...plainSummary.avoidList.map((a) => `* ${a}`),
        '',
        '## 🙏 Free & Simple Remedy',
        `* ${plainSummary.freeRemedy}`,
      ].join('\n');
      await refundQuota(userId, quotaKey);
      reservedUserId = null;
    }

    let finalText = englishText;
    if (targetLocale !== 'English') {
      try {
        finalText = await translateToLocale(englishText, targetLocale);
      } catch (translateErr) {
        console.warn('[horoscope] Translation failed — returning English report:', translateErr);
      }
    }

    // Store generic horoscope in cache for subsequent users
    if (!hasPersonalBirth && timeframe !== 'custom') {
      await HoroscopeCache.updateOne(
        { cacheKey },
        {
          $set: {
            cacheKey,
            rashi,
            timeframe,
            periodKey,
            language: targetLocale,
            result: finalText,
            plainSummary,
            expiresAt: new Date(Date.now() + ttlMs),
          },
        },
        { upsert: true },
      ).catch(() => {});
    }

    const savedReading = await new Reading({
      userId,
      type: 'horoscope',
      inputData: { rashi, timeframe, dateRange: body.dateRange },
      result: finalText,
      metadata: {
        language: targetLocale,
        translations: { [targetLocale]: finalText, English: englishText },
        timeframeText,
        plainSummary,
      },
    }).save();

    return NextResponse.json({
      success: true,
      readingId: savedReading._id.toString(),
      result: finalText,
      plainSummary,
      quotaStatus,
    });
  } catch (error: unknown) {
    if (reservedUserId) {
      await refundQuota(reservedUserId, reservedQuotaKey);
    }
    console.error('Horoscope API error:', error);
    const message = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
