import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import AstrologerProfile from '@/models/AstrologerProfile';
import AstrologerPlanQuota from '@/models/AstrologerPlanQuota';
import ConsultationSession from '@/models/ConsultationSession';
import BillingLedger from '@/models/BillingLedger';
import consultationsConfig from '@/config/consultations.config.json';
import {
  getISTDayKey,
  getISTMonthKey,
  type AstrologerPlanCode,
  type AstrologerTopUpCode,
} from '@/lib/consultations';

async function syncQuotaWindow(astrologerId: mongoose.Types.ObjectId, planCode: AstrologerPlanCode) {
  const dayKey = getISTDayKey();
  const monthKey = getISTMonthKey();
  const plan = consultationsConfig.astrologerPlans[planCode] || consultationsConfig.astrologerPlans.starter_199;

  let quota = await AstrologerPlanQuota.findOne({ astrologerId });
  if (!quota) {
    quota = await AstrologerPlanQuota.create({
      astrologerId,
      planCode,
      dayKey,
      dailyUsersLimit: plan.dailyUsersLimit,
      dailyUsersUsed: 0,
      dailyTopupUsersAdded: 0,
      monthKey,
      monthlyUsersLimit: plan.monthlyUsersLimit,
      monthlyUsersUsed: 0,
    });
    return quota;
  }

  let dirty = false;
  if (quota.dayKey !== dayKey) {
    quota.dayKey = dayKey;
    quota.dailyUsersUsed = 0;
    quota.dailyTopupUsersAdded = 0;
    dirty = true;
  }
  if (quota.monthKey !== monthKey) {
    quota.monthKey = monthKey;
    quota.monthlyUsersUsed = 0;
    dirty = true;
  }
  if (dirty) await quota.save();
  return quota;
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as SessionUserWithId | undefined;
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();
    const userObjId = new mongoose.Types.ObjectId(sessionUser.id);
    const profile = await AstrologerProfile.findOne({ userId: userObjId });

    if (!profile) {
      return NextResponse.json({
        registered: false,
        plans: consultationsConfig.astrologerPlans,
        dailyTopUps: consultationsConfig.astrologerDailyTopUps,
      });
    }

    const quota = await syncQuotaWindow(profile._id, profile.planCode);
    const sessions = await ConsultationSession.find({
      astrologerId: profile._id,
      status: { $in: ['pending_accept', 'active', 'completed'] },
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('userId', 'name')
      .lean();

    return NextResponse.json({
      registered: true,
      profile,
      quota: {
        dayKey: quota.dayKey,
        dailyUsersLimit: quota.dailyUsersLimit,
        dailyTopupUsersAdded: quota.dailyTopupUsersAdded,
        dailyUsersCap: quota.dailyUsersLimit + quota.dailyTopupUsersAdded,
        dailyUsersUsed: quota.dailyUsersUsed,
        monthKey: quota.monthKey,
        monthlyUsersLimit: quota.monthlyUsersLimit,
        monthlyUsersUsed: quota.monthlyUsersUsed,
      },
      sessions,
      plans: consultationsConfig.astrologerPlans,
      dailyTopUps: consultationsConfig.astrologerDailyTopUps,
    });
  } catch (error: unknown) {
    console.error('[astrologers/me GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load astrologer dashboard' }, { status: 500 });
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
      action?: 'toggle_online' | 'daily_topup' | 'upgrade_plan' | 'update_profile';
      isOnline?: boolean;
      supportsChat?: boolean;
      supportsVideo?: boolean;
      displayName?: string;
      bio?: string;
      experienceYears?: number;
      languages?: string[];
      specialties?: string[];
      topupCode?: AstrologerTopUpCode;
      planCode?: AstrologerPlanCode;
      idempotencyKey?: string;
    };

    await connectToDatabase();
    const userObjId = new mongoose.Types.ObjectId(sessionUser.id);
    const profile = await AstrologerProfile.findOne({ userId: userObjId });
    if (!profile) {
      return NextResponse.json({ error: 'Astrologer profile not found.' }, { status: 404 });
    }

    const quota = await syncQuotaWindow(profile._id, profile.planCode);

    if (body.action === 'toggle_online') {
      if (typeof body.isOnline === 'boolean') profile.isOnline = body.isOnline;
      if (typeof body.supportsChat === 'boolean') profile.supportsChat = body.supportsChat;
      if (typeof body.supportsVideo === 'boolean') profile.supportsVideo = body.supportsVideo;
      await profile.save();
      return NextResponse.json({ success: true, profile });
    }

    if (body.action === 'update_profile') {
      const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : profile.displayName;
      if (displayName.length < 2) {
        return NextResponse.json({ error: 'Display name must be at least 2 characters.' }, { status: 400 });
      }
      profile.displayName = displayName;
      if (typeof body.bio === 'string') {
        profile.bio = body.bio.trim().slice(0, 500);
      }
      if (body.experienceYears !== undefined && Number.isFinite(Number(body.experienceYears))) {
        profile.experienceYears = Math.max(0, Math.min(70, Math.round(Number(body.experienceYears))));
      }
      if (Array.isArray(body.languages) && body.languages.length > 0) {
        profile.languages = body.languages.map((l) => String(l).trim()).filter(Boolean);
      }
      if (Array.isArray(body.specialties) && body.specialties.length > 0) {
        profile.specialties = body.specialties.map((s) => String(s).trim()).filter(Boolean);
      }
      if (typeof body.supportsChat === 'boolean') profile.supportsChat = body.supportsChat;
      if (typeof body.supportsVideo === 'boolean') profile.supportsVideo = body.supportsVideo;
      if (!profile.supportsChat && !profile.supportsVideo) {
        return NextResponse.json({ error: 'Select at least Chat or Video consultation mode.' }, { status: 400 });
      }
      await profile.save();
      return NextResponse.json({ success: true, profile });
    }

    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim()
        : `astro_${profile._id.toString()}_${crypto.randomUUID()}`;

    if (body.action === 'daily_topup') {
      const code = body.topupCode;
      if (code !== 'plus_2' && code !== 'plus_5' && code !== 'plus_10') {
        return NextResponse.json({ error: 'Invalid daily top-up pack.' }, { status: 400 });
      }
      const pack = consultationsConfig.astrologerDailyTopUps[code];
      quota.dailyTopupUsersAdded += pack.extraUsers;
      await quota.save();

      await BillingLedger.create({
        userId: userObjId,
        astrologerId: profile._id,
        kind: 'astro_daily_topup',
        amountPaise: pack.priceInr * 100,
        currency: 'INR',
        provider: 'demo',
        idempotencyKey,
        metadata: { topupCode: code, extraUsers: pack.extraUsers, dayKey: quota.dayKey },
      });

      return NextResponse.json({ success: true, quota });
    }

    if (body.action === 'upgrade_plan') {
      const planCode = body.planCode;
      if (planCode !== 'starter_199' && planCode !== 'pro_599' && planCode !== 'master_1299') {
        return NextResponse.json({ error: 'Invalid astrologer plan.' }, { status: 400 });
      }
      const plan = consultationsConfig.astrologerPlans[planCode];
      profile.planCode = planCode;
      await profile.save();

      quota.planCode = planCode;
      quota.dailyUsersLimit = plan.dailyUsersLimit;
      quota.monthlyUsersLimit = plan.monthlyUsersLimit;
      await quota.save();

      await BillingLedger.create({
        userId: userObjId,
        astrologerId: profile._id,
        kind: 'astro_sub',
        amountPaise: plan.monthlyPriceInr * 100,
        currency: 'INR',
        provider: 'demo',
        idempotencyKey,
        metadata: { planCode },
      });

      return NextResponse.json({ success: true, profile, quota });
    }

    return NextResponse.json({ error: 'Invalid astrologer action.' }, { status: 400 });
  } catch (error: unknown) {
    console.error('[astrologers/me POST] Error:', error);
    return NextResponse.json({ error: 'Failed to update astrologer settings' }, { status: 500 });
  }
}
