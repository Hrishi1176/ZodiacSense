import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import ConsultationSession from '@/models/ConsultationSession';
import AstrologerProfile from '@/models/AstrologerProfile';
import AstrologerPlanQuota from '@/models/AstrologerPlanQuota';
import UserPlanSubscription from '@/models/UserPlanSubscription';
import BillingLedger from '@/models/BillingLedger';
import Reading from '@/models/Reading';
import { getISTDayKey, getISTMonthKey, publishRealtimeEvent } from '@/lib/consultations';

async function loadAuthorizedSession(sessionId: string, viewerUserId: string) {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) return null;
  const sessionDoc = await ConsultationSession.findById(sessionId);
  if (!sessionDoc) return null;

  const astro = await AstrologerProfile.findById(sessionDoc.astrologerId);
  const isUser = sessionDoc.userId.toString() === viewerUserId;
  const isAstrologer = astro?.userId.toString() === viewerUserId;

  if (!isUser && !isAstrologer) return null;
  return { sessionDoc, astro, viewerRole: isAstrologer ? ('astrologer' as const) : ('user' as const) };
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
    const ctx = await loadAuthorizedSession(id, sessionUser.id);
    if (!ctx) {
      return NextResponse.json({ error: 'Consultation not found' }, { status: 404 });
    }

    let attachedReading: { type?: string; result?: string; metadata?: unknown } | null = null;
    if (ctx.sessionDoc.readingId) {
      attachedReading = await Reading.findById(ctx.sessionDoc.readingId)
        .select('type result metadata')
        .lean();
    }

    return NextResponse.json({
      consultation: ctx.sessionDoc,
      astrologer: ctx.astro
        ? {
            id: ctx.astro._id.toString(),
            displayName: ctx.astro.displayName,
            languages: ctx.astro.languages,
            ratingAvg: ctx.astro.ratingAvg,
          }
        : null,
      viewerRole: ctx.viewerRole,
      attachedReading,
    });
  } catch (error: unknown) {
    console.error('[consultations/[id] GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load consultation' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getServerSession(authOptions);
    const sessionUser = auth?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: 'accept' | 'decline' | 'complete' | 'rate' | 'extend';
      rating?: number;
      addMinutes?: number;
    };

    await connectToDatabase();
    const ctx = await loadAuthorizedSession(id, sessionUser.id);
    if (!ctx) {
      return NextResponse.json({ error: 'Consultation not found' }, { status: 404 });
    }

    const { sessionDoc, astro, viewerRole } = ctx;

    if (body.action === 'accept') {
      if (viewerRole !== 'astrologer') {
        return NextResponse.json({ error: 'Only the assigned astrologer can accept.' }, { status: 403 });
      }
      if (sessionDoc.status !== 'pending_accept') {
        return NextResponse.json({ error: 'Session is no longer awaiting acceptance.' }, { status: 400 });
      }
      const now = new Date();
      sessionDoc.status = 'active';
      sessionDoc.startedAt = now;
      sessionDoc.endsAt = new Date(now.getTime() + sessionDoc.durationMinutes * 60 * 1000);
      await sessionDoc.save();

      if (astro) {
        await AstrologerProfile.updateOne({ _id: astro._id }, { $inc: { totalConsultations: 1 } });
      }
      await publishRealtimeEvent(`consultation:${id}`, 'status_change', {
        status: 'active',
        endsAt: sessionDoc.endsAt.toISOString(),
      });
      return NextResponse.json({ success: true, consultation: sessionDoc });
    }

    if (body.action === 'decline') {
      if (sessionDoc.status !== 'pending_accept') {
        return NextResponse.json({ error: 'Only pending consultations can be refunded/cancelled.' }, { status: 400 });
      }
      sessionDoc.status = 'refunded';
      await sessionDoc.save();

      // Refund user minutes
      const refundField =
        sessionDoc.fundingSource === 'subscription'
          ? sessionDoc.mode === 'chat'
            ? 'includedChatMinutesRemaining'
            : 'includedVideoMinutesRemaining'
          : sessionDoc.mode === 'chat'
            ? 'topupChatMinutes'
            : 'topupVideoMinutes';

      await UserPlanSubscription.updateOne(
        { userId: sessionDoc.userId },
        { $inc: { [refundField]: sessionDoc.durationMinutes } },
      );

      // Restore astrologer daily/monthly user slot if same day/month
      if (astro) {
        const dayKey = getISTDayKey();
        const monthKey = getISTMonthKey();
        await AstrologerPlanQuota.updateOne(
          { astrologerId: astro._id, dayKey, monthKey, dailyUsersUsed: { $gt: 0 }, monthlyUsersUsed: { $gt: 0 } },
          { $inc: { dailyUsersUsed: -1, monthlyUsersUsed: -1 } },
        );
      }

      await BillingLedger.create({
        userId: sessionDoc.userId,
        astrologerId: sessionDoc.astrologerId,
        kind: 'refund',
        amountPaise: sessionDoc.grossAmountPaise,
        currency: 'INR',
        provider: 'demo',
        idempotencyKey: `refund_${sessionDoc._id.toString()}`,
        metadata: { durationMinutes: sessionDoc.durationMinutes },
      }).catch(() => {});

      return NextResponse.json({ success: true, consultation: sessionDoc });
    }

    if (body.action === 'complete') {
      if (sessionDoc.status !== 'active') {
        return NextResponse.json({ error: 'Only active sessions can be completed.' }, { status: 400 });
      }
      sessionDoc.status = 'completed';
      sessionDoc.endsAt = new Date();
      await sessionDoc.save();

      if (astro && sessionDoc.astrologerEarningPaise > 0) {
        await AstrologerProfile.updateOne(
          { _id: astro._id },
          { $inc: { totalEarningsPaise: sessionDoc.astrologerEarningPaise } },
        );
        await BillingLedger.create({
          userId: sessionDoc.userId,
          astrologerId: astro._id,
          kind: 'session_payout',
          amountPaise: sessionDoc.astrologerEarningPaise,
          currency: 'INR',
          provider: 'demo',
          idempotencyKey: `payout_${sessionDoc._id.toString()}`,
          metadata: { durationMinutes: sessionDoc.durationMinutes },
        }).catch(() => {});
      }

      await publishRealtimeEvent(`consultation:${id}`, 'status_change', { status: 'completed' });
      return NextResponse.json({ success: true, consultation: sessionDoc });
    }

    if (body.action === 'extend') {
      if (viewerRole !== 'user') {
        return NextResponse.json({ error: 'Only the user can extend session minutes.' }, { status: 403 });
      }
      const addMinutes = Number(body.addMinutes);
      if (addMinutes !== 15 && addMinutes !== 30) {
        return NextResponse.json({ error: 'Extension must be 15 or 30 minutes.' }, { status: 400 });
      }
      if (sessionDoc.durationMinutes + addMinutes > 120) {
        return NextResponse.json({ error: 'Maximum session duration is 2 hours (120 minutes).' }, { status: 400 });
      }

      const incField = sessionDoc.mode === 'chat' ? 'includedChatMinutesRemaining' : 'includedVideoMinutesRemaining';
      const topupField = sessionDoc.mode === 'chat' ? 'topupChatMinutes' : 'topupVideoMinutes';

      const subDebit = await UserPlanSubscription.findOneAndUpdate(
        { userId: sessionDoc.userId, [incField]: { $gte: addMinutes } },
        { $inc: { [incField]: -addMinutes } },
      );
      if (!subDebit) {
        const topDebit = await UserPlanSubscription.findOneAndUpdate(
          { userId: sessionDoc.userId, [topupField]: { $gte: addMinutes } },
          { $inc: { [topupField]: -addMinutes } },
        );
        if (!topDebit) {
          return NextResponse.json({ error: 'Insufficient minutes for extension. Please top up first.' }, { status: 402 });
        }
      }

      sessionDoc.durationMinutes += addMinutes;
      const baseEnd = sessionDoc.endsAt ? sessionDoc.endsAt.getTime() : Date.now();
      sessionDoc.endsAt = new Date(baseEnd + addMinutes * 60 * 1000);
      await sessionDoc.save();

      await publishRealtimeEvent(`consultation:${id}`, 'status_change', {
        status: sessionDoc.status,
        endsAt: sessionDoc.endsAt.toISOString(),
        durationMinutes: sessionDoc.durationMinutes,
      });

      return NextResponse.json({ success: true, consultation: sessionDoc });
    }

    if (body.action === 'rate') {
      if (viewerRole !== 'user') {
        return NextResponse.json({ error: 'Only the user can submit a rating.' }, { status: 403 });
      }
      const rating = Number(body.rating);
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return NextResponse.json({ error: 'Rating must be between 1 and 5.' }, { status: 400 });
      }
      if (sessionDoc.userRating) {
        return NextResponse.json({ error: 'Rating already submitted.' }, { status: 400 });
      }
      sessionDoc.userRating = Math.round(rating);
      await sessionDoc.save();

      if (astro) {
        const newCount = (astro.ratingCount || 0) + 1;
        const totalScore = (astro.ratingAvg || 4.8) * (astro.ratingCount || 0) + sessionDoc.userRating;
        astro.ratingCount = newCount;
        astro.ratingAvg = parseFloat((totalScore / newCount).toFixed(2));
        await astro.save();
      }
      return NextResponse.json({ success: true, consultation: sessionDoc });
    }

    return NextResponse.json({ error: `Unsupported action (${crypto.randomUUID().slice(0, 4)})` }, { status: 400 });
  } catch (error: unknown) {
    console.error('[consultations/[id] PATCH] Error:', error);
    return NextResponse.json({ error: 'Failed to update consultation' }, { status: 500 });
  }
}
