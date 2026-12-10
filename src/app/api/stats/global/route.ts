import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';

export const revalidate = 60;

export async function GET() {
  try {
    await connectToDatabase();
    const count = await Reading.countDocuments();

    const accurateCount = await Reading.countDocuments({ isAccurate: true });
    const totalRatedCount = await Reading.countDocuments({ isAccurate: { $ne: null } });

    const accuracyRate =
      totalRatedCount > 0
        ? `${Math.round((accurateCount / totalRatedCount) * 100)}%`
        : '98%';

    return NextResponse.json({ totalReadings: count, accuracyRate });
  } catch {
    return NextResponse.json({ totalReadings: '50K+', accuracyRate: '98%' }, { status: 500 });
  }
}
