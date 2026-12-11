import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import UserPlanSubscription from '@/models/UserPlanSubscription';
import BillingLedger from '@/models/BillingLedger';
import consultationsConfig from '@/config/consultations.config.json';
import {
  calculateConsultationPrice,
  isValidDurationMinutes,
  type ConsultationMode,
  type UserPlanCode,
} from '@/lib/consultations';

async function getOrCreateUserSub(userId: string) {
  const objId = new mongoose.Types.ObjectId(userId);
  let sub = await UserPlanSubscription.findOne({ userId: objId });
  if (!sub) {
    sub = await UserPlanSubscription.create({
      userId: objId,
      planCode: 'free',
      status: 'active',
      includedChatMinutesRemaining: 0,
      includedVideoMinutesRemaining: 0,
      topupChatMinutes: 0,
      topupVideoMinutes: 0,
    });
  } else if (sub.planCode !== 'free' && sub.renewsAt < new Date()) {
    const plan = consultationsConfig.userPlans[sub.planCode];
    sub.includedChatMinutesRemaining = plan.includedChatMinutes;
    sub.includedVideoMinutesRemaining = plan.includedVideoMinutes;
    sub.renewsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await sub.save();
  }
  return sub;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();
    const sub = await getOrCreateUserSub(sessionUser.id);

    return NextResponse.json({
      subscription: {
        planCode: sub.planCode,
        status: sub.status,
        includedChatMinutesRemaining: sub.includedChatMinutesRemaining,
        includedVideoMinutesRemaining: sub.includedVideoMinutesRemaining,
        topupChatMinutes: sub.topupChatMinutes,
        topupVideoMinutes: sub.topupVideoMinutes,
        totalChatMinutes: sub.includedChatMinutesRemaining + sub.topupChatMinutes,
        totalVideoMinutes: sub.includedVideoMinutesRemaining + sub.topupVideoMinutes,
        renewsAt: sub.renewsAt,
      },
      plans: consultationsConfig.userPlans,
      durationPricingInr: consultationsConfig.userDurationPricingInr,
      durationOptions: consultationsConfig.durationMinutesOptions,
    });
  } catch (error: unknown) {
    console.error('[subscriptions/user GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load subscription' }, { status: 500 });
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
      action?: 'subscribe' | 'topup';
      planCode?: UserPlanCode;
      mode?: ConsultationMode;
      durationMinutes?: number;
      idempotencyKey?: string;
    };

    await connectToDatabase();
    const userObjId = new mongoose.Types.ObjectId(sessionUser.id);
    const sub = await getOrCreateUserSub(sessionUser.id);
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim()
        : `usr_${sessionUser.id}_${crypto.randomUUID()}`;

    const existingTx = await BillingLedger.findOne({ idempotencyKey }).lean();
    if (existingTx) {
      return NextResponse.json({ success: true, duplicate: true, subscription: sub });
    }

    if (body.action === 'subscribe') {
      const planCode = body.planCode;
      if (planCode !== 'basic_99' && planCode !== 'plus_299' && planCode !== 'free') {
        return NextResponse.json({ error: 'Invalid user subscription plan.' }, { status: 400 });
      }
      const plan = consultationsConfig.userPlans[planCode];
      sub.planCode = planCode;
      sub.status = 'active';
      sub.includedChatMinutesRemaining = plan.includedChatMinutes;
      sub.includedVideoMinutesRemaining = plan.includedVideoMinutes;
      sub.renewsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await sub.save();

      if (plan.monthlyPriceInr > 0) {
        await BillingLedger.create({
          userId: userObjId,
          kind: 'user_sub',
          amountPaise: plan.monthlyPriceInr * 100,
          currency: 'INR',
          provider: 'demo',
          idempotencyKey,
          metadata: { planCode },
        });
      }

      return NextResponse.json({
        success: true,
        subscription: sub,
        totalChatMinutes: sub.includedChatMinutesRemaining + sub.topupChatMinutes,
        totalVideoMinutes: sub.includedVideoMinutesRemaining + sub.topupVideoMinutes,
      });
    }

    if (body.action === 'topup') {
      const mode = body.mode;
      const durationMinutes = Number(body.durationMinutes);
      if (mode !== 'chat' && mode !== 'video') {
        return NextResponse.json({ error: 'Mode must be chat or video.' }, { status: 400 });
      }
      if (!isValidDurationMinutes(durationMinutes)) {
        return NextResponse.json(
          { error: 'Duration must be 15, 30, 45, 60, 90, or 120 minutes.' },
          { status: 400 },
        );
      }

      const quote = calculateConsultationPrice(mode, durationMinutes, sub.planCode);
      const incField = mode === 'chat' ? { topupChatMinutes: durationMinutes } : { topupVideoMinutes: durationMinutes };
      const updated = await UserPlanSubscription.findOneAndUpdate(
        { userId: userObjId },
        { $inc: incField },
        { new: true },
      );

      await BillingLedger.create({
        userId: userObjId,
        kind: 'user_time_topup',
        amountPaise: quote.grossAmountPaise,
        currency: 'INR',
        provider: 'demo',
        idempotencyKey,
        metadata: { mode, durationMinutes, discountPercent: quote.discountPercent },
      });

      return NextResponse.json({
        success: true,
        quote,
        subscription: updated,
        totalChatMinutes: (updated?.includedChatMinutesRemaining ?? 0) + (updated?.topupChatMinutes ?? 0),
        totalVideoMinutes: (updated?.includedVideoMinutesRemaining ?? 0) + (updated?.topupVideoMinutes ?? 0),
      });
    }

    return NextResponse.json({ error: 'Invalid subscription action.' }, { status: 400 });
  } catch (error: unknown) {
    console.error('[subscriptions/user POST] Error:', error);
    return NextResponse.json({ error: 'Failed to process subscription' }, { status: 500 });
  }
}
