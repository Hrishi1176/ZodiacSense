import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import ConsultationSession from '@/models/ConsultationSession';
import AstrologerProfile from '@/models/AstrologerProfile';
import ConsultationMessage from '@/models/ConsultationMessage';
import { publishRealtimeEvent, sanitizeChatMessage } from '@/lib/consultations';

async function authorizeParticipant(sessionId: string, viewerUserId: string) {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) return null;
  const sessionDoc = await ConsultationSession.findById(sessionId);
  if (!sessionDoc) return null;

  const astro = await AstrologerProfile.findById(sessionDoc.astrologerId);
  const isUser = sessionDoc.userId.toString() === viewerUserId;
  const isAstrologer = astro?.userId.toString() === viewerUserId;
  if (!isUser && !isAstrologer) return null;

  return { sessionDoc, role: isAstrologer ? ('astrologer' as const) : ('user' as const) };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getServerSession(authOptions);
    const sessionUser = auth?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();
    const ctx = await authorizeParticipant(id, sessionUser.id);
    if (!ctx) {
      return NextResponse.json({ error: 'Consultation not found' }, { status: 404 });
    }

    const messages = await ConsultationMessage.find({ sessionId: ctx.sessionDoc._id })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    return NextResponse.json({ messages });
  } catch (error: unknown) {
    console.error('[consultations/[id]/messages GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load messages' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getServerSession(authOptions);
    const sessionUser = auth?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      body?: string;
      type?: 'text' | 'audio' | 'chart_ref';
      mediaUrl?: string;
    };

    await connectToDatabase();
    const ctx = await authorizeParticipant(id, sessionUser.id);
    if (!ctx) {
      return NextResponse.json({ error: 'Consultation not found' }, { status: 404 });
    }

    if (ctx.sessionDoc.status !== 'active' && ctx.sessionDoc.status !== 'pending_accept') {
      return NextResponse.json({ error: 'This consultation has already ended.' }, { status: 400 });
    }

    const mod = sanitizeChatMessage(typeof body.body === 'string' ? body.body : '');
    if (!mod.allowed) {
      return NextResponse.json({ error: mod.reason || 'Invalid message' }, { status: 400 });
    }

    const created = await ConsultationMessage.create({
      sessionId: ctx.sessionDoc._id,
      senderId: new mongoose.Types.ObjectId(sessionUser.id),
      senderRole: ctx.role,
      type: body.type === 'audio' || body.type === 'chart_ref' ? body.type : 'text',
      body: mod.cleanText,
      mediaUrl: typeof body.mediaUrl === 'string' ? body.mediaUrl : undefined,
    });

    await publishRealtimeEvent(`consultation:${id}`, 'message', {
      id: created._id.toString(),
      senderRole: ctx.role,
      body: created.body,
      type: created.type,
      createdAt: created.createdAt.toISOString(),
    });

    return NextResponse.json({ success: true, message: created }, { status: 201 });
  } catch (error: unknown) {
    console.error('[consultations/[id]/messages POST] Error:', error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}
