import { connectToDatabase } from './db';
import Quota from '../models/Quota';
import appConfig from '../config/app.config.json';
import mongoose from 'mongoose';

export type ServiceType =
  | 'palm_reading'
  | 'birth_chart'
  | 'marriage_bichar'
  | 'chatbot'
  | 'horoscope_daily'
  | 'horoscope_weekly'
  | 'horoscope_monthly'
  | 'horoscope_yearly'
  | 'horoscope_custom';

const DEFAULT_COUNTS: Record<ServiceType, number> = {
  palm_reading: 0,
  birth_chart: 0,
  marriage_bichar: 0,
  chatbot: 0,
  horoscope_daily: 0,
  horoscope_weekly: 0,
  horoscope_monthly: 0,
  horoscope_yearly: 0,
  horoscope_custom: 0,
};

export function getTodayDateString(): string {
  // Align daily resets to IST (YYYY-MM-DD) across all features
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

export function getServiceLimit(service: ServiceType): number {
  const limits = appConfig.quotas as Record<string, number>;
  return limits[service] ?? 1;
}

function toObjectId(userId: string): mongoose.Types.ObjectId {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user session identifier.');
  }
  return new mongoose.Types.ObjectId(userId);
}

export async function getUserQuotaStatus(userId: string) {
  await connectToDatabase();
  const date = getTodayDateString();
  const objId = toObjectId(userId);

  const userQuota = await Quota.findOne({ userId: objId, date }).lean();
  const counts = userQuota?.counts || DEFAULT_COUNTS;
  const limits: Record<string, number> = appConfig.quotas;

  const usage = {
    palm_reading: counts.palm_reading || 0,
    birth_chart: counts.birth_chart || 0,
    marriage_bichar: counts.marriage_bichar || 0,
    chatbot: counts.chatbot || 0,
    horoscope_daily: counts.horoscope_daily || 0,
    horoscope_weekly: counts.horoscope_weekly || 0,
    horoscope_monthly: counts.horoscope_monthly || 0,
    horoscope_yearly: counts.horoscope_yearly || 0,
    horoscope_custom: counts.horoscope_custom || 0,
  };

  return {
    date,
    usage,
    limits,
    remaining: {
      palm_reading: Math.max(0, (limits.palm_reading ?? 1) - usage.palm_reading),
      birth_chart: Math.max(0, (limits.birth_chart ?? 10) - usage.birth_chart),
      marriage_bichar: Math.max(0, (limits.marriage_bichar ?? 1) - usage.marriage_bichar),
      chatbot: Math.max(0, (limits.chatbot ?? 3) - usage.chatbot),
      horoscope_daily: Math.max(0, (limits.horoscope_daily ?? 1) - usage.horoscope_daily),
      horoscope_weekly: Math.max(0, (limits.horoscope_weekly ?? 1) - usage.horoscope_weekly),
      horoscope_monthly: Math.max(0, (limits.horoscope_monthly ?? 1) - usage.horoscope_monthly),
      horoscope_yearly: Math.max(0, (limits.horoscope_yearly ?? 1) - usage.horoscope_yearly),
      horoscope_custom: Math.max(0, (limits.horoscope_custom ?? 1) - usage.horoscope_custom),
    },
  };
}

export async function checkQuotaAvailability(
  userId: string,
  service: ServiceType,
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  await connectToDatabase();
  const date = getTodayDateString();
  const limit = getServiceLimit(service);
  const objId = toObjectId(userId);

  const userQuota = await Quota.findOne({ userId: objId, date }).lean();
  const currentCount = userQuota?.counts?.[service] || 0;

  return {
    allowed: currentCount < limit,
    remaining: Math.max(0, limit - currentCount),
    limit,
  };
}

/**
 * Atomically reserve 1 quota credit only if current usage < limit.
 * Safe against concurrent double-click race conditions.
 */
export async function reserveQuota(
  userId: string,
  service: ServiceType,
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  await connectToDatabase();
  const date = getTodayDateString();
  const limit = getServiceLimit(service);
  const objId = toObjectId(userId);

  // Ensure the daily Quota document exists without clobbering existing counts
  try {
    await Quota.updateOne(
      { userId: objId, date },
      { $setOnInsert: { userId: objId, date, counts: { ...DEFAULT_COUNTS } } },
      { upsert: true },
    );
  } catch (err) {
    // Ignore duplicate key race from simultaneous first request of the day
    const code = (err as { code?: number })?.code;
    if (code !== 11000) throw err;
  }

  const updated = await Quota.findOneAndUpdate(
    { userId: objId, date, [`counts.${service}`]: { $lt: limit } },
    { $inc: { [`counts.${service}`]: 1 } },
    { new: true },
  );

  if (!updated) {
    return { allowed: false, remaining: 0, limit };
  }

  const newCount = updated.counts?.[service] ?? limit;
  return {
    allowed: true,
    remaining: Math.max(0, limit - newCount),
    limit,
  };
}

/**
 * Refund 1 quota credit when downstream validation/generation fails.
 */
export async function refundQuota(userId: string, service: ServiceType): Promise<void> {
  try {
    await connectToDatabase();
    const date = getTodayDateString();
    const objId = toObjectId(userId);
    await Quota.updateOne(
      { userId: objId, date, [`counts.${service}`]: { $gt: 0 } },
      { $inc: { [`counts.${service}`]: -1 } },
    );
  } catch (err) {
    console.warn(`[quota] Refund failed for ${service}:`, err);
  }
}

export async function incrementQuotaUsage(
  userId: string,
  service: ServiceType,
): Promise<{ remaining: number; limit: number }> {
  const res = await reserveQuota(userId, service);
  if (!res.allowed) {
    throw new Error(`Daily limit reached for ${service}.`);
  }
  return { remaining: res.remaining, limit: res.limit };
}

export async function checkAndIncrementQuota(
  userId: string,
  service: ServiceType,
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  return reserveQuota(userId, service);
}
