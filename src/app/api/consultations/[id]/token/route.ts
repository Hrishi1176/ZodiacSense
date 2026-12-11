import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import ConsultationSession from '@/models/ConsultationSession';
import AstrologerProfile from '@/models/AstrologerProfile';
import { mintLiveKitToken } from '@/lib/consultations';

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getServerSession(authOptions);
    const sessionUser = auth?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Consultation not found' }, { status: 404 });
    }

    await connectToDatabase();
    const sessionDoc = await ConsultationSession.findById(id);
    if (!sessionDoc) {
      return NextResponse.json({ error: 'Consultation not found' }, { status: 404 });
    }

    const astro = await AstrologerProfile.findById(sessionDoc.astrologerId);
    const isUser = sessionDoc.userId.toString() === sessionUser.id;
    const isAstrologer = astro?.userId.toString() === sessionUser.id;

    if (!isUser && !isAstrologer) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const remainingMs = sessionDoc.endsAt
      ? Math.max(60_000, sessionDoc.endsAt.getTime() - Date.now())
      : sessionDoc.durationMinutes * 60_000;
    const ttlSeconds = Math.ceil(remainingMs / 1000) + 300; // + 5 min reconnect grace

    const livekit = mintLiveKitToken({
      roomName: sessionDoc.livekitRoomName,
      identity: `${isAstrologer ? 'astro' : 'user'}_${sessionUser.id}`,
      name: isAstrologer ? (astro?.displayName || 'Astrologer') : (sessionUser.name || 'Seeker'),
      ttlSeconds,
    });

    return NextResponse.json({
      roomName: sessionDoc.livekitRoomName,
      token: livekit?.token ?? null,
      serverUrl: livekit?.serverUrl ?? null,
      fallbackMode: !livekit,
      endsAt: sessionDoc.endsAt ?? null,
    });
  } catch (error: unknown) {
    console.error('[consultations/[id]/token POST] Error:', error);
    return NextResponse.json({ error: 'Failed to create room token' }, { status: 500 });
  }
}
