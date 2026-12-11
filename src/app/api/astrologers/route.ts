import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { authOptions, type SessionUserWithId } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import AstrologerProfile from '@/models/AstrologerProfile';
import AstrologerPlanQuota from '@/models/AstrologerPlanQuota';
import BillingLedger from '@/models/BillingLedger';
import consultationsConfig from '@/config/consultations.config.json';
import { getISTDayKey, getISTMonthKey, type AstrologerPlanCode } from '@/lib/consultations';

export async function GET(req: Request) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(req.url);
    const language = searchParams.get('language')?.trim();
    const mode = searchParams.get('mode')?.trim();

    const filter: Record<string, unknown> = { kycStatus: 'approved' };
    if (language && language !== 'All') {
      filter.languages = language;
    }
    if (mode === 'chat') filter.supportsChat = true;
    if (mode === 'video') filter.supportsVideo = true;

    const profiles = await AstrologerProfile.find(filter)
      .sort({ isOnline: -1, ratingAvg: -1, totalConsultations: -1 })
      .limit(50)
      .lean();

    const todayKey = getISTDayKey();
    const monthKey = getISTMonthKey();
    const quotas = await AstrologerPlanQuota.find({
      astrologerId: { $in: profiles.map((p) => p._id) },
    }).lean();

    const quotaMap = new Map(quotas.map((q) => [q.astrologerId.toString(), q]));

    const items = profiles.map((p) => {
      const q = quotaMap.get(p._id.toString());
      const dailyUsed = q && q.dayKey === todayKey ? q.dailyUsersUsed : 0;
      const dailyCap = q
        ? q.dailyUsersLimit + (q.dayKey === todayKey ? q.dailyTopupUsersAdded : 0)
        : 3;
      const monthlyUsed = q && q.monthKey === monthKey ? q.monthlyUsersUsed : 0;
      const monthlyCap = q ? q.monthlyUsersLimit : 45;

      return {
        id: p._id.toString(),
        displayName: p.displayName,
        bio: p.bio,
        languages: p.languages,
        specialties: p.specialties,
        experienceYears: p.experienceYears,
        planCode: p.planCode,
        isOnline: p.isOnline,
        supportsChat: p.supportsChat,
        supportsVideo: p.supportsVideo,
        ratingAvg: p.ratingAvg,
        ratingCount: p.ratingCount,
        totalConsultations: p.totalConsultations,
        dailySlotsRemaining: Math.max(0, dailyCap - dailyUsed),
        monthlySlotsRemaining: Math.max(0, monthlyCap - monthlyUsed),
      };
    });

    return NextResponse.json({ astrologers: items });
  } catch (error: unknown) {
    console.error('[astrologers GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load astrologers' }, { status: 500 });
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
      displayName?: string;
      bio?: string;
      languages?: string[];
      specialties?: string[];
      experienceYears?: number;
      supportsChat?: boolean;
      supportsVideo?: boolean;
      planCode?: AstrologerPlanCode;
    };

    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (displayName.length < 2) {
      return NextResponse.json({ error: 'Display name (min 2 chars) is required.' }, { status: 400 });
    }

    const planCode: AstrologerPlanCode =
      body.planCode === 'pro_599' || body.planCode === 'master_1299' ? body.planCode : 'starter_199';
    const plan = consultationsConfig.astrologerPlans[planCode];

    await connectToDatabase();
    const userObjId = new mongoose.Types.ObjectId(sessionUser.id);
    const existing = await AstrologerProfile.findOne({ userId: userObjId });
    if (existing) {
      return NextResponse.json({ error: 'You already have an astrologer profile.' }, { status: 409 });
    }

    const profile = await AstrologerProfile.create({
      userId: userObjId,
      displayName,
      bio: typeof body.bio === 'string' ? body.bio.trim().slice(0, 500) : '',
      languages: Array.isArray(body.languages) && body.languages.length > 0 ? body.languages : ['English', 'Hindi'],
      specialties: Array.isArray(body.specialties) && body.specialties.length > 0 ? body.specialties : ['Vedic Kundali'],
      experienceYears: Math.max(0, Math.min(70, Number(body.experienceYears) || 2)),
      planCode,
      kycStatus: 'approved',
      isOnline: true,
      supportsChat: body.supportsChat !== false,
      supportsVideo: body.supportsVideo !== false,
    });

    const quota = await AstrologerPlanQuota.create({
      astrologerId: profile._id,
      planCode,
      dayKey: getISTDayKey(),
      dailyUsersLimit: plan.dailyUsersLimit,
      dailyUsersUsed: 0,
      dailyTopupUsersAdded: 0,
      monthKey: getISTMonthKey(),
      monthlyUsersLimit: plan.monthlyUsersLimit,
      monthlyUsersUsed: 0,
    });

    await BillingLedger.create({
      userId: userObjId,
      astrologerId: profile._id,
      kind: 'astro_sub',
      amountPaise: plan.monthlyPriceInr * 100,
      currency: 'INR',
      provider: 'demo',
      idempotencyKey: `astro_init_${profile._id.toString()}_${crypto.randomUUID()}`,
      metadata: { planCode },
    });

    return NextResponse.json({ success: true, profile, quota }, { status: 201 });
  } catch (error: unknown) {
    console.error('[astrologers POST] Error:', error);
    return NextResponse.json({ error: 'Failed to onboard astrologer' }, { status: 500 });
  }
}
