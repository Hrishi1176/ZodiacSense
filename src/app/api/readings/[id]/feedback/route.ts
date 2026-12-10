import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import Reading from '@/models/Reading';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Reading not found' }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as { isAccurate?: unknown };
    if (typeof body.isAccurate !== 'boolean') {
      return NextResponse.json({ error: 'Invalid feedback' }, { status: 400 });
    }

    await connectToDatabase();

    const reading = await Reading.findOneAndUpdate(
      { _id: id, userId: sessionUser.id },
      { $set: { isAccurate: body.isAccurate } },
      { new: true },
    );

    if (!reading) {
      return NextResponse.json({ error: 'Reading not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('[feedback] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
