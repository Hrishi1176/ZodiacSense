import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import UserPlanSubscription from '@/models/UserPlanSubscription';
import AstrologerProfile from '@/models/AstrologerProfile';
import AstrologerPlanQuota from '@/models/AstrologerPlanQuota';
import ConsultationSession from '@/models/ConsultationSession';
import consultationsConfig from '@/config/consultations.config.json';
import {
  calculateConsultationPrice,
  getISTDayKey,
  getISTMonthKey,
  isValidDurationMinutes,
  publishRealtimeEvent,
  type ConsultationMode,
} from '@/lib/consultations';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();
    const userObjId = new mongoose.Types.ObjectId(sessionUser.id);
    const list = await ConsultationSession.find({ userId: userObjId })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('astrologerId', 'displayName languages ratingAvg')
      .lean();

    return NextResponse.json({ consultations: list });
  } catch (error: unknown) {
    console.error('[consultations GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load consultations' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      astrologerId?: string;
      mode?: ConsultationMode;
      durationMinutes?: number;
      readingId?: string;
    };

    const astrologerId = typeof body.astrologerId === 'string' ? body.astrologerId.trim() : '';
    const mode = body.mode;
    const durationMinutes = Number(body.durationMinutes);

    if (!mongoose.Types.ObjectId.isValid(astrologerId)) {
      return NextResponse.json({ error: 'Valid astrologerId is required.' }, { status: 400 });
    }
    if (mode !== 'chat' && mode !== 'video') {
      return NextResponse.json({ error: 'Mode must be chat or video.' }, { status: 400 });
    }
    if (!isValidDurationMinutes(durationMinutes)) {
      return NextResponse.json(
        { error: 'Consultation duration must be between 15 and 120 minutes (15, 30, 45, 60, 90, 120).' },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const userObjId = new mongoose.Types.ObjectId(sessionUser.id);
    const astroObjId = new mongoose.Types.ObjectId(astrologerId);

    const astro = await AstrologerProfile.findById(astroObjId);
    if (!astro || astro.kycStatus !== 'approved') {
      return NextResponse.json({ error: 'Astrologer not found.' }, { status: 404 });
    }
    if (astro.userId.toString() === sessionUser.id) {
      return NextResponse.json({ error: 'You cannot book a consultation with yourself.' }, { status: 400 });
    }
    if (mode === 'chat' && !astro.supportsChat) {
      return NextResponse.json({ error: 'This astrologer does not accept chat sessions.' }, { status: 400 });
    }
    if (mode === 'video' && !astro.supportsVideo) {
      return NextResponse.json({ error: 'This astrologer does not accept video calls.' }, { status: 400 });
    }

    // Ensure user subscription doc exists
    let userSub = await UserPlanSubscription.findOne({ userId: userObjId });
    if (!userSub) {
      userSub = await UserPlanSubscription.create({ userId: userObjId, planCode: 'free' });
    }

    const quote = calculateConsultationPrice(mode, durationMinutes, userSub.planCode);

    // 1. Atomically reserve user minutes (check included minutes first, then top-up minutes)
    const incField = mode === 'chat' ? 'includedChatMinutesRemaining' : 'includedVideoMinutesRemaining';
    const topupField = mode === 'chat' ? 'topupChatMinutes' : 'topupVideoMinutes';
    let fundingSource: 'subscription' | 'topup' = 'subscription';
    let reservedField: string | null = null;

    const subDebit = await UserPlanSubscription.findOneAndUpdate(
      { userId: userObjId, [incField]: { $gte: durationMinutes } },
      { $inc: { [incField]: -durationMinutes } },
      { new: true },
    );

    if (subDebit) {
      reservedField = incField;
      fundingSource = 'subscription';
    } else {
      const topupDebit = await UserPlanSubscription.findOneAndUpdate(
        { userId: userObjId, [topupField]: { $gte: durationMinutes } },
        { $inc: { [topupField]: -durationMinutes } },
        { new: true },
      );
      if (!topupDebit) {
        return NextResponse.json(
          {
            error: `Insufficient ${mode} minutes (${durationMinutes} min needed). Please top up or upgrade your plan.`,
            code: 'INSUFFICIENT_MINUTES',
            quote,
          },
          { status: 402 },
        );
      }
      reservedField = topupField;
      fundingSource = 'topup';
    }

    // 2. Sync & atomically reserve 1 Daily + 1 Monthly user slot on the Astrologer's plan
    const dayKey = getISTDayKey();
    const monthKey = getISTMonthKey();
    const astroPlan =
      consultationsConfig.astrologerPlans[astro.planCode] || consultationsConfig.astrologerPlans.starter_199;

    const existingQuota = await AstrologerPlanQuota.findOne({ astrologerId: astro._id });
    if (!existingQuota) {
      await AstrologerPlanQuota.create({
        astrologerId: astro._id,
        planCode: astro.planCode,
        dayKey,
        dailyUsersLimit: astroPlan.dailyUsersLimit,
        dailyUsersUsed: 0,
        dailyTopupUsersAdded: 0,
        monthKey,
        monthlyUsersLimit: astroPlan.monthlyUsersLimit,
        monthlyUsersUsed: 0,
      });
    } else if (existingQuota.dayKey !== dayKey || existingQuota.monthKey !== monthKey) {
      if (existingQuota.dayKey !== dayKey) {
        existingQuota.dayKey = dayKey;
        existingQuota.dailyUsersUsed = 0;
        existingQuota.dailyTopupUsersAdded = 0;
      }
      if (existingQuota.monthKey !== monthKey) {
        existingQuota.monthKey = monthKey;
        existingQuota.monthlyUsersUsed = 0;
      }
      await existingQuota.save();
    }

    const reservedAstroSlot = await AstrologerPlanQuota.findOneAndUpdate(
      {
        astrologerId: astro._id,
        dayKey,
        monthKey,
        $expr: {
          $and: [
            { $lt: ['$dailyUsersUsed', { $add: ['$dailyUsersLimit', '$dailyTopupUsersAdded'] }] },
            { $lt: ['$monthlyUsersUsed', '$monthlyUsersLimit'] },
          ],
        },
      },
      { $inc: { dailyUsersUsed: 1, monthlyUsersUsed: 1 } },
      { new: true },
    );

    if (!reservedAstroSlot) {
      // Refund user minutes cleanly if astrologer has no slots left
      if (reservedField) {
        await UserPlanSubscription.updateOne(
          { userId: userObjId },
          { $inc: { [reservedField]: durationMinutes } },
        );
      }
      return NextResponse.json(
        {
          error: `${astro.displayName} has reached today's consultation user limit. Please pick another astrologer.`,
          code: 'ASTROLOGER_LIMIT_REACHED',
        },
        { status: 409 },
      );
    }

    const readingObjId =
      typeof body.readingId === 'string' && mongoose.Types.ObjectId.isValid(body.readingId)
        ? new mongoose.Types.ObjectId(body.readingId)
        : undefined;

    const created = await ConsultationSession.create({
      userId: userObjId,
      astrologerId: astro._id,
      mode,
      durationMinutes,
      readingId: readingObjId,
      fundingSource,
      grossAmountPaise: quote.grossAmountPaise,
      platformFeePaise: quote.platformFeePaise,
      astrologerEarningPaise: quote.astrologerEarningPaise,
      livekitRoomName: `zs_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      status: 'pending_accept',
    });

    await publishRealtimeEvent(`astrologer:${astro._id.toString()}`, 'incoming_consultation', {
      sessionId: created._id.toString(),
      mode,
      durationMinutes,
    });

    return NextResponse.json({ success: true, consultation: created }, { status: 201 });
  } catch (error: unknown) {
    console.error('[consultations POST] Error:', error);
    return NextResponse.json({ error: 'Failed to create consultation' }, { status: 500 });
  }
}
