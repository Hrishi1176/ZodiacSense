import crypto from 'node:crypto';
import consultationsConfig from '@/config/consultations.config.json';

export type ConsultationMode = 'chat' | 'video';
export type UserPlanCode = 'free' | 'basic_99' | 'plus_299';
export type AstrologerPlanCode = 'starter_199' | 'pro_599' | 'master_1299';
export type AstrologerTopUpCode = 'plus_2' | 'plus_5' | 'plus_10';

export const ALLOWED_DURATIONS = consultationsConfig.durationMinutesOptions;

export function getISTDayKey(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getISTMonthKey(date = new Date()): string {
  return getISTDayKey(date).slice(0, 7);
}

export function isValidDurationMinutes(minutes: unknown): minutes is number {
  return (
    typeof minutes === 'number' &&
    Number.isInteger(minutes) &&
    ALLOWED_DURATIONS.includes(minutes)
  );
}

export interface ConsultationPriceQuote {
  mode: ConsultationMode;
  durationMinutes: number;
  basePriceInr: number;
  discountPercent: number;
  finalPriceInr: number;
  grossAmountPaise: number;
  platformFeePaise: number;
  astrologerEarningPaise: number;
}

export function calculateConsultationPrice(
  mode: ConsultationMode,
  durationMinutes: number,
  userPlanCode: UserPlanCode = 'free',
): ConsultationPriceQuote {
  if (!isValidDurationMinutes(durationMinutes)) {
    throw new Error('Duration must be one of 15, 30, 45, 60, 90, or 120 minutes.');
  }

  const priceTable = consultationsConfig.userDurationPricingInr[mode] as Record<string, number>;
  const basePriceInr = priceTable[String(durationMinutes)];
  const plan = consultationsConfig.userPlans[userPlanCode] || consultationsConfig.userPlans.free;
  const discountPercent = plan.topupDiscountPercent || 0;
  const finalPriceInr = Math.max(1, Math.round(basePriceInr * (1 - discountPercent / 100)));

  const grossAmountPaise = finalPriceInr * 100;
  const platformFeePaise = Math.round(grossAmountPaise * consultationsConfig.commissionRate);
  const astrologerEarningPaise = grossAmountPaise - platformFeePaise;

  return {
    mode,
    durationMinutes,
    basePriceInr,
    discountPercent,
    finalPriceInr,
    grossAmountPaise,
    platformFeePaise,
    astrologerEarningPaise,
  };
}

/**
 * Anti-bypass PII moderation for live chat messages:
 * blocks external phone numbers, WhatsApp/Telegram links, email addresses, and UPI handles
 * so consultations stay protected inside the platform.
 */
export function sanitizeChatMessage(rawText: string): {
  allowed: boolean;
  cleanText: string;
  reason?: string;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { allowed: false, cleanText: '', reason: 'Message cannot be empty.' };
  }
  if (trimmed.length > 2000) {
    return { allowed: false, cleanText: '', reason: 'Message exceeds 2,000 characters.' };
  }

  const phoneLike = /(?:\+?\d[\d\s\-().]{7,}\d)/;
  const externalContactLink = /(?:wa\.me\/|chat\.whatsapp\.com|t\.me\/|telegram\.me\/)/i;
  const emailLike = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  const upiLike = /[a-zA-Z0-9._-]{3,}@(?:okaxis|okicici|okhdfcbank|oksbi|ybl|ibl|paytm|upi|axl)\b/i;

  if (
    phoneLike.test(trimmed) ||
    externalContactLink.test(trimmed) ||
    emailLike.test(trimmed) ||
    upiLike.test(trimmed)
  ) {
    return {
      allowed: false,
      cleanText: trimmed,
      reason: 'Sharing phone numbers, emails, UPI IDs, or external links is disabled for user safety.',
    };
  }

  return { allowed: true, cleanText: trimmed };
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

/**
 * Mint a standard LiveKit JWT token compatible with both LiveKit Cloud and self-hosted LiveKit VPS.
 * Returns null if LIVEKIT_API_KEY / LIVEKIT_API_SECRET are not configured (allowing graceful dev fallback).
 */
export function mintLiveKitToken(params: {
  roomName: string;
  identity: string;
  name: string;
  ttlSeconds: number;
}): { token: string; serverUrl: string } | null {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  const serverUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL?.trim();

  if (!apiKey || !apiSecret || !serverUrl) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: apiKey,
      sub: params.identity,
      name: params.name,
      nbf: now - 5,
      exp: now + Math.max(60, params.ttlSeconds),
      video: {
        roomJoin: true,
        room: params.roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      },
    }),
  );

  const signature = base64UrlEncode(
    crypto.createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest(),
  );

  return {
    token: `${header}.${payload}.${signature}`,
    serverUrl,
  };
}

/**
 * Optional Ably REST pub/sub fan-out when ABLY_API_KEY is configured.
 * Silently no-ops in local dev or CI when Ably keys are absent (UI polls seamlessly).
 */
export async function publishRealtimeEvent(
  channel: string,
  name: string,
  data: Record<string, unknown>,
): Promise<void> {
  const ablyKey = process.env.ABLY_API_KEY?.trim();
  if (!ablyKey) return;

  try {
    const auth = Buffer.from(ablyKey).toString('base64');
    await fetch(`https://rest.ably.io/channels/${encodeURIComponent(channel)}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${auth}`,
      },
      body: JSON.stringify({ name, data }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-fatal: DB persistence remains the source of truth
  }
}
