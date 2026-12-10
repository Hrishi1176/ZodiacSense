import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import User from '@/models/User';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(sessionUser.id).lean();
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({ birthDetails: user.birthDetails || null });
  } catch (error: unknown) {
    console.error('[profile] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      name?: unknown;
      date?: unknown;
      time?: unknown;
      timeUnknown?: unknown;
      location?: unknown;
      lat?: unknown;
      lng?: unknown;
    };

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const timeUnknown = Boolean(body.timeUnknown);
    const time = timeUnknown ? '12:00' : (typeof body.time === 'string' ? body.time.trim() : '');
    const location = typeof body.location === 'string' ? body.location.trim() : '';

    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (!timeUnknown && !/^\d{1,2}:\d{2}$/.test(time)) || !location) {
      return NextResponse.json({ error: 'Valid name, date, time, and location are required.' }, { status: 400 });
    }

    const birthDetails: {
      name: string;
      date: string;
      time: string;
      timeUnknown: boolean;
      location: string;
      lat?: number;
      lng?: number;
    } = { name, date, time, timeUnknown, location };

    if (
      typeof body.lat === 'number' &&
      typeof body.lng === 'number' &&
      Number.isFinite(body.lat) &&
      Number.isFinite(body.lng) &&
      body.lat >= -90 &&
      body.lat <= 90 &&
      body.lng >= -180 &&
      body.lng <= 180
    ) {
      birthDetails.lat = body.lat;
      birthDetails.lng = body.lng;
    }

    await connectToDatabase();
    const user = await User.findByIdAndUpdate(
      sessionUser.id,
      { $set: { birthDetails } },
      { new: true },
    );

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, birthDetails: user.birthDetails });
  } catch (error: unknown) {
    console.error('[profile] Error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
