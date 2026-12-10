import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    const latestChart = await Reading.findOne(
      { userId: sessionUser.id, type: 'birth_chart' },
      { 'metadata.chart.moon': 1 },
      { sort: { createdAt: -1 } },
    ).lean();

    const chart = latestChart?.metadata?.chart as { moon?: { sign?: string } } | undefined;
    const moonSign: string | null = chart?.moon?.sign ?? null;

    return NextResponse.json({ rashi: moonSign });
  } catch (error: unknown) {
    console.error('[user/rashi] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
