export const maxDuration = 90;

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { getUserQuotaStatus } from '@/lib/quota';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';
import User from '@/models/User';
import { callGrokText, fillTemplate } from '@/lib/ai';
import { languageDirective, resolveLanguage } from '@/lib/language';
import dashboardPrompt from '@/config/prompts/dashboard-analytics.prompt.json';

const READING_TYPE_LABELS: Record<string, string> = {
  palm_reading: 'Palm Reading',
  birth_chart: 'Birth Chart',
  marriage_bichar: 'Marriage Compatibility',
  horoscope: 'Horoscope',
};

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = sessionUser.id;
    await connectToDatabase();
    const objId = new mongoose.Types.ObjectId(userId);

    const [quotaStatus, readings, groupedCounts, userDoc] = await Promise.all([
      getUserQuotaStatus(userId),
      Reading.find({ userId: objId }).sort({ createdAt: -1 }).limit(20).lean(),
      Reading.aggregate<{ _id: string; count: number }>([
        { $match: { userId: objId } },
        { $group: { _id: '$type', count: { $sum: 1 } } },
      ]),
      User.findById(userId).lean(),
    ]);

    const countsMap: Record<string, number> = {};
    let totalReadings = 0;
    for (const g of groupedCounts) {
      countsMap[g._id] = g.count;
      totalReadings += g.count;
    }

    const palmCount = countsMap.palm_reading ?? 0;
    const birthCount = countsMap.birth_chart ?? 0;
    const marriageCount = countsMap.marriage_bichar ?? 0;
    const horoscopeCount = countsMap.horoscope ?? 0;

    const latestId = readings[0]?._id ? String(readings[0]._id) : '';
    const latestType = readings[0]?.type
      ? (READING_TYPE_LABELS[readings[0].type] ?? readings[0].type)
      : 'None';

    const body = (await req.json().catch(() => ({}))) as { language?: string };
    const resolvedLang = resolveLanguage(body.language);
    const langDirective = languageDirective(resolvedLang);

    let aiSummary = '';

    if (totalReadings === 0) {
      aiSummary = `✨ **Welcome to ZodiacSense, ${session?.user?.name?.split(' ')[0] || 'Cosmic Seeker'}!**\n\nYour personalized **Life Summary & Guidance** will automatically appear here as soon as you generate your first **Horoscope**, **Birth Chart**, **Palm Scan**, or **Marriage Compatibility** report.`;
    } else {
      // Cache hit check: avoid redundant LLM calls if no new reading was created
      const cache = userDoc?.analyticsCache;
      const cachedSummary = cache?.summaryByLang?.[resolvedLang];
      if (
        cachedSummary &&
        cache?.lastReadingId === latestId &&
        cache?.readingCount === totalReadings
      ) {
        aiSummary = cachedSummary;
      } else {
        try {
          const readingSnippets = readings
            .slice(0, 3)
            .map((r, i) => {
              const label = READING_TYPE_LABELS[r.type] || r.type;
              const fullText = typeof r.result === 'string' ? r.result.slice(0, 2200) : '';
              return `--- READING #${i + 1} (${label}) ---\n${fullText}\n--- END ---`;
            })
            .join('\n\n');

          const userPrompt = fillTemplate(dashboardPrompt.userPromptTemplate, {
            userName: session?.user?.name || 'Cosmic Seeker',
            totalReadings,
            palmCount,
            birthCount,
            marriageCount,
            latestType,
            readingSnippets: readingSnippets || 'No previous text available.',
            language: langDirective,
          });

          const finalSystemPrompt = fillTemplate(dashboardPrompt.systemPrompt, {
            language: langDirective,
          });

          const aiResponse = await callGrokText(
            dashboardPrompt.model,
            finalSystemPrompt,
            userPrompt,
            dashboardPrompt.maxTokens,
            { temperature: 0.2, topP: 0.9 },
          );
          aiSummary = aiResponse.text;

          // Persist cached synthesis for this language
          await User.findByIdAndUpdate(userId, {
            $set: {
              'analyticsCache.lastReadingId': latestId,
              'analyticsCache.readingCount': totalReadings,
              'analyticsCache.updatedAt': new Date(),
              [`analyticsCache.summaryByLang.${resolvedLang}`]: aiSummary,
            },
          }).catch(() => {});
        } catch (aiErr) {
          console.warn('[dashboard] AI analytics generation failed:', aiErr);
          aiSummary = `✨ **Personal Overview for ${session?.user?.name?.split(' ')[0] || 'Cosmic Seeker'}**\n\nYou have completed **${totalReadings}** reading${totalReadings > 1 ? 's' : ''} (${birthCount} Birth Charts, ${palmCount} Palm Scans, ${marriageCount} Marriage Matches, ${horoscopeCount} Horoscopes). Open any reading below to read or listen to your summary!`;
        }
      }
    }

    return NextResponse.json({
      quotaStatus,
      readings,
      analytics: {
        totalReadings,
        summary: aiSummary,
        countsByType: {
          palm_reading: palmCount,
          birth_chart: birthCount,
          marriage_bichar: marriageCount,
          horoscope: horoscopeCount,
        },
      },
    });
  } catch (error: unknown) {
    console.error('[dashboard] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
