export const maxDuration = 90;

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { reserveQuota, refundQuota } from '@/lib/quota';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';
import { callGrokText, fillTemplate } from '@/lib/ai';
import { retrieveVedicContext, type ChartData } from '@/lib/rag';
import { languageDirective, resolveLanguage } from '@/lib/language';
import { verifyResponse } from '@/lib/verify';
import chatPrompt from '@/config/prompts/birth-chart-chat.prompt.json';

interface StoredPlanet {
  sign?: string;
  degree?: string;
  house?: number;
  isRetrograde?: boolean;
}

interface StoredChartMeta {
  ascendant?: StoredPlanet;
  sun?: StoredPlanet;
  moon?: StoredPlanet;
  mars?: StoredPlanet;
  mercury?: StoredPlanet;
  venus?: StoredPlanet;
  jupiter?: StoredPlanet;
  saturn?: StoredPlanet;
  rahu?: StoredPlanet;
  ketu?: StoredPlanet;
  nakshatra?: { name?: string; pada?: number; lord?: string };
  currentDasha?: string;
  currentAntardasha?: string;
  dashaEndsAt?: string;
  ayanamsha?: number;
}

export async function POST(req: Request) {
  let reservedUserId: string | null = null;

  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = sessionUser.id;
    const body = (await req.json().catch(() => ({}))) as {
      readingId?: string;
      message?: string;
      history?: unknown;
      language?: string;
    };

    const readingId = typeof body.readingId === 'string' ? body.readingId.trim() : '';
    const trimmedMessage = typeof body.message === 'string' ? body.message.trim() : '';

    if (!readingId || !trimmedMessage) {
      return NextResponse.json({ error: 'Missing reading context or message.' }, { status: 400 });
    }

    await connectToDatabase();
    let reading;
    if (readingId === 'latest' || !/^[0-9a-fA-F]{24}$/.test(readingId)) {
      reading = await Reading.findOne({ userId, type: 'birth_chart' }).sort({ createdAt: -1 }).lean();
    } else {
      reading = await Reading.findOne({ _id: readingId, userId }).lean();
    }

    if (!reading) {
      return NextResponse.json({ error: 'No reading found to consult with.' }, { status: 404 });
    }

    // Reserve quota atomically ONLY after confirming reading ownership and input validity
    const quotaResult = await reserveQuota(userId, 'chatbot');
    if (!quotaResult.allowed) {
      return NextResponse.json(
        { error: `Daily limit reached for Astrologer Chat. You have 0 of ${quotaResult.limit} chats left today.` },
        { status: 429 },
      );
    }
    reservedUserId = userId;

    // If user opened chat on a horoscope reading, enrich with their latest birth chart if available
    let chartMeta = reading.metadata?.chart as StoredChartMeta | undefined;
    let structuredAnalysis = reading.metadata?.structuredAnalysis as Record<string, unknown> | undefined;

    if (!chartMeta && reading.type !== 'birth_chart') {
      const latestChartReading = await Reading.findOne({ userId, type: 'birth_chart' })
        .sort({ createdAt: -1 })
        .lean();
      if (latestChartReading?.metadata?.chart) {
        chartMeta = latestChartReading.metadata.chart as StoredChartMeta;
        structuredAnalysis = latestChartReading.metadata.structuredAnalysis as Record<string, unknown> | undefined;
      }
    }

    let historyStr = '';
    if (Array.isArray(body.history)) {
      historyStr = body.history
        .filter((msg: unknown): msg is { role: string; content: string } => {
          return (
            !!msg &&
            typeof msg === 'object' &&
            typeof (msg as { role?: unknown }).role === 'string' &&
            typeof (msg as { content?: unknown }).content === 'string'
          );
        })
        .slice(-6)
        .map((msg) => `${msg.role === 'user' ? 'User' : 'Astrologer'}: ${msg.content.trim()}`)
        .join('\n');
    }

    const planetLine = (label: string, p?: StoredPlanet) =>
      p ? `${label}: ${p.sign ?? 'N/A'} ${p.degree || ''} (House ${p.house ?? '?'})${p.isRetrograde ? ' (R)' : ''}` : '';

    const contextSections: string[] = [];
    if (chartMeta) {
      contextSections.push(
        [
          '--- GROUND-TRUTH CHART DATA ---',
          `Ascendant: ${chartMeta.ascendant?.sign || 'N/A'}`,
          planetLine('Sun', chartMeta.sun),
          planetLine('Moon', chartMeta.moon),
          planetLine('Mars', chartMeta.mars),
          planetLine('Mercury', chartMeta.mercury),
          planetLine('Venus', chartMeta.venus),
          planetLine('Jupiter', chartMeta.jupiter),
          planetLine('Saturn', chartMeta.saturn),
          planetLine('Rahu', chartMeta.rahu),
          planetLine('Ketu', chartMeta.ketu),
          `Nakshatra: ${chartMeta.nakshatra?.name || 'N/A'} (Pada ${chartMeta.nakshatra?.pada || '?'}, Lord: ${chartMeta.nakshatra?.lord || '?'})`,
          `Active Dasha: ${chartMeta.currentDasha || 'N/A'} Mahadasha / ${chartMeta.currentAntardasha || 'Self'} Antardasha (until ${chartMeta.dashaEndsAt || 'N/A'})`,
          `Ayanamsha: ${chartMeta.ayanamsha || 'N/A'}`,
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }

    if (structuredAnalysis) {
      contextSections.push(`--- STRUCTURED YOGAS, DOSHAS & RATINGS ---\n${JSON.stringify(structuredAnalysis)}`);
    } else if (reading.result) {
      contextSections.push(`--- READING EXCERPT ---\n${reading.result.slice(0, 1800)}`);
    }

    const chartContext = contextSections.join('\n\n');
    const vedicContext = retrieveVedicContext((chartMeta ?? {}) as ChartData, trimmedMessage, 8);
    const resolvedLang = resolveLanguage(body.language);
    const preferredLanguage = languageDirective(resolvedLang);

    const finalSystemPrompt = fillTemplate(chatPrompt.systemPrompt, {
      language: preferredLanguage,
      vedicContext,
    });

    const userPrompt = fillTemplate(chatPrompt.userPromptTemplate, {
      chartData: chartContext || 'No natal chart saved yet — give cautious general guidance.',
      timeContext: new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      history: historyStr || 'None',
      query: trimmedMessage,
      language: preferredLanguage,
    });

    const aiResponse = await callGrokText(
      chatPrompt.model,
      finalSystemPrompt,
      userPrompt,
      chatPrompt.maxTokens,
      { temperature: 0.2, topP: 0.9 },
    );

    let finalReply = aiResponse.text;
    if (chartMeta) {
      const ver = await verifyResponse(aiResponse.text, JSON.stringify({ chartMeta, structuredAnalysis }), resolvedLang);
      if (ver.correctedText) finalReply = ver.correctedText;
    }

    return NextResponse.json({
      reply: finalReply,
      remainingQuota: quotaResult.remaining,
      limit: quotaResult.limit,
    });
  } catch (error: unknown) {
    if (reservedUserId) {
      await refundQuota(reservedUserId, 'chatbot');
    }
    console.error('[chatbot] Error:', error);
    const message = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
