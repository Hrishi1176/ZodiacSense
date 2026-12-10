export const maxDuration = 90;

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { reserveQuota, refundQuota } from '@/lib/quota';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';
import { callGrokVision, fillTemplate } from '@/lib/ai';
import { resolveLanguage } from '@/lib/language';
import { translateToLocale } from '@/lib/serverTranslate';
import { computeBirthChart, type BirthChartData } from '@/lib/ephemeris';
import { houseDistance } from '@/lib/vedic/constants';
import { formatPalmMetricsForPrompt, type PalmGeometryMetrics } from '@/lib/palmMetrics';
import palmReadingPrompt from '@/config/prompts/palm-reading.prompt.json';

const DEFAULT_LAT = 20.5937;
const DEFAULT_LNG = 78.9629;
const IST_OFFSET = 330;

function nowIST(): { date: string; time: string } {
  const ist = new Date(Date.now() + IST_OFFSET * 60000);
  return { date: ist.toISOString().slice(0, 10), time: ist.toISOString().slice(11, 16) };
}

function skySummary(chart: BirthChartData): string {
  const p = (label: string, pos: { sign: string; degree: string; isRetrograde?: boolean }) =>
    `${label}: ${pos.sign} ${pos.degree}${pos.isRetrograde ? ' (retrograde)' : ''}`;
  return [
    p('Sun', chart.sun), p('Moon', chart.moon), p('Mars', chart.mars),
    p('Mercury', chart.mercury), p('Venus', chart.venus), p('Jupiter', chart.jupiter),
    p('Saturn', chart.saturn), p('Rahu', chart.rahu), p('Ketu', chart.ketu),
  ].join(' | ');
}

async function buildTransitContext(userId: string): Promise<string> {
  const { date, time } = nowIST();

  const latest = await Reading.findOne({ userId, type: 'birth_chart' })
    .sort({ createdAt: -1 })
    .lean();

  const natal = latest?.metadata?.chart as
    | { ascendant?: { sign: string }; moon?: { sign: string }; nakshatra?: { name: string }; currentDasha?: string; dashaEndsAt?: string }
    | undefined;
  const geo = latest?.metadata?.geo as { lat?: number; lng?: number } | undefined;

  const transit = computeBirthChart(
    date,
    time,
    typeof geo?.lat === 'number' ? geo.lat : DEFAULT_LAT,
    typeof geo?.lng === 'number' ? geo.lng : DEFAULT_LNG,
    IST_OFFSET,
  );

  const lines: string[] = [`Date of analysis: ${date} ${time} IST`];

  if (natal?.moon?.sign) {
    const moonSign = natal.moon.sign;
    lines.push(
      `PERSONALIZED CONTEXT (user's saved birth chart): Natal Moon in ${moonSign}${natal.nakshatra?.name ? ` (${natal.nakshatra.name})` : ''}${natal.ascendant?.sign ? `, natal Ascendant ${natal.ascendant.sign}` : ''}${natal.currentDasha ? `, running Mahadasha: ${natal.currentDasha}${natal.dashaEndsAt ? ` (until ${natal.dashaEndsAt})` : ''}` : ''}.`,
      `Current sky: ${skySummary(transit)}`,
      `Key transits from natal Moon: Saturn is ${houseDistance(moonSign, transit.saturn.sign)}th from natal Moon, Jupiter is ${houseDistance(moonSign, transit.jupiter.sign)}th, Rahu is ${houseDistance(moonSign, transit.rahu.sign)}th, Mars is ${houseDistance(moonSign, transit.mars.sign)}th.`,
    );
  } else {
    lines.push(
      'GENERAL CONTEXT (no saved birth chart — give broad, approximate guidance only):',
      `Current sky: ${skySummary(transit)}`,
    );
  }

  lines.push(`Today's Panchang: Tithi ${transit.panchang.tithi}; Yoga ${transit.panchang.yoga}; Karana ${transit.panchang.karana}.`);
  return lines.join('\n');
}

export async function POST(req: Request) {
  let reservedUserId: string | null = null;

  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json(
        { error: 'Authentication required. Please log in to get your reading.' },
        { status: 401 },
      );
    }
    const userId = sessionUser.id;

    const body = (await req.json().catch(() => ({}))) as {
      leftHand?: string;
      rightHand?: string;
      leftMetrics?: PalmGeometryMetrics | null;
      rightMetrics?: PalmGeometryMetrics | null;
      language?: string;
    };

    const { leftHand, rightHand, leftMetrics, rightMetrics, language } = body;

    if (!leftHand || !rightHand) {
      return NextResponse.json({ error: 'Both left and right hand images are required.' }, { status: 400 });
    }

    const isValidImage = (img: string) =>
      typeof img === 'string' &&
      (img.startsWith('data:image/') || img.startsWith('http://') || img.startsWith('https://'));

    if (!isValidImage(leftHand) || !isValidImage(rightHand)) {
      return NextResponse.json(
        { error: 'Invalid image format. Images must be base64 data URLs or public image URLs.' },
        { status: 400 },
      );
    }

    // Reserve quota atomically ONLY after validating inputs
    const quotaResult = await reserveQuota(userId, 'palm_reading');
    if (!quotaResult.allowed) {
      return NextResponse.json(
        { error: `Daily limit reached for Palm Reading. You have 0 of ${quotaResult.limit} readings left today.` },
        { status: 429 },
      );
    }
    reservedUserId = userId;

    await connectToDatabase();
    let transitContext = 'Transit data unavailable — give general guidance only.';
    try {
      transitContext = await buildTransitContext(userId);
    } catch (transitError) {
      console.warn('[analyze-palm] Transit context failed — continuing without it:', transitError);
    }

    const handMetrics = formatPalmMetricsForPrompt(leftMetrics, rightMetrics);
    const userPrompt = fillTemplate(palmReadingPrompt.userPromptTemplate, {
      transitContext,
      handMetrics,
    });

    const aiResponse = await callGrokVision(
      palmReadingPrompt.model,
      palmReadingPrompt.systemPrompt,
      userPrompt,
      [
        { label: 'Image 1: LEFT PALM (Natural Potential)', url: leftHand },
        { label: 'Image 2: RIGHT PALM (Active Effort & Destiny)', url: rightHand },
      ],
      palmReadingPrompt.maxTokens,
      { temperature: 0.2, topP: 0.9 },
    );

    // Reject non-palm / unreadable photos cleanly and refund quota
    if (aiResponse.text.trim().startsWith('INVALID_PALM_IMAGE:')) {
      await refundQuota(userId, 'palm_reading');
      reservedUserId = null;
      const reason = aiResponse.text.replace(/^INVALID_PALM_IMAGE:\s*/i, '').trim();
      return NextResponse.json(
        { error: reason || 'Please upload clear, well-lit photos of both open palms.' },
        { status: 422 },
      );
    }

    const targetLocale = resolveLanguage(language);
    let finalText = aiResponse.text;
    if (targetLocale !== 'English') {
      try {
        finalText = await translateToLocale(finalText, targetLocale);
      } catch (translateError) {
        console.warn('[analyze-palm] Translation failed — returning English report:', translateError);
      }
    }

    const newReading = new Reading({
      userId,
      type: 'palm_reading',
      inputData: {
        leftHandLength: leftHand.length,
        rightHandLength: rightHand.length,
        leftElement: leftMetrics?.handElement,
        rightElement: rightMetrics?.handElement,
        format: leftHand.startsWith('data:') ? 'base64' : 'url',
      },
      result: finalText,
      metadata: {
        model: aiResponse.model,
        tokens: aiResponse.usage,
        translations: { [targetLocale]: finalText, English: aiResponse.text },
        leftMetrics: leftMetrics ?? null,
        rightMetrics: rightMetrics ?? null,
        transitContextUsed: transitContext.split('\n')[0],
      },
    });
    await newReading.save();

    return NextResponse.json({
      result: finalText,
      handMetrics: { left: leftMetrics ?? null, right: rightMetrics ?? null },
      remainingQuota: quotaResult.remaining,
      limit: quotaResult.limit,
    });
  } catch (error: unknown) {
    if (reservedUserId) {
      await refundQuota(reservedUserId, 'palm_reading');
    }
    console.error('[analyze-palm] Error:', error);
    const message = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
