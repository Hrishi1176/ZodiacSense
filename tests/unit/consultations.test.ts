// @vitest-environment node

import { describe, it, expect, afterEach } from 'vitest';
import {
  ALLOWED_DURATIONS,
  calculateConsultationPrice,
  isValidDurationMinutes,
  mintLiveKitToken,
  sanitizeChatMessage,
} from '@/lib/consultations';

describe('Consultations — Duration, Pricing, PII Filter & LiveKit Token Engine', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('Enforces 15 min minimum to 2 hour (120 min) maximum consultation durations', () => {
    expect(ALLOWED_DURATIONS).toEqual([15, 30, 45, 60, 90, 120]);
    expect(isValidDurationMinutes(15)).toBe(true);
    expect(isValidDurationMinutes(120)).toBe(true);
    expect(isValidDurationMinutes(5)).toBe(false);
    expect(isValidDurationMinutes(180)).toBe(false);
    expect(() => calculateConsultationPrice('video', 10, 'free')).toThrow();
  });

  it('Computes 75% astrologer / 25% platform split and applies subscriber discounts accurately', () => {
    const freeVideo = calculateConsultationPrice('video', 30, 'free');
    expect(freeVideo.finalPriceInr).toBe(249);
    expect(freeVideo.platformFeePaise + freeVideo.astrologerEarningPaise).toBe(freeVideo.grossAmountPaise);
    expect(Math.round(freeVideo.grossAmountPaise * 0.25)).toBe(freeVideo.platformFeePaise);

    const plusVideo = calculateConsultationPrice('video', 60, 'plus_299');
    expect(plusVideo.discountPercent).toBe(15);
    expect(plusVideo.finalPriceInr).toBeLessThan(449);
  });

  it('Blocks phone numbers, WhatsApp links, emails & UPI handles while allowing normal questions', () => {
    expect(sanitizeChatMessage('Call me at +91 9876543210 please').allowed).toBe(false);
    expect(sanitizeChatMessage('Message me on wa.me/919876543210').allowed).toBe(false);
    expect(sanitizeChatMessage('Pay to rahul@okicici').allowed).toBe(false);
    expect(sanitizeChatMessage('Email test@example.com').allowed).toBe(false);
    expect(sanitizeChatMessage('मेरी नौकरी में कब सुधार होगा?').allowed).toBe(true);
    expect(sanitizeChatMessage('When is a good period for starting my business?').allowed).toBe(true);
  });

  it('Mints standard LiveKit HS256 JWT when configured and returns null cleanly in fallback mode', () => {
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    delete process.env.NEXT_PUBLIC_LIVEKIT_URL;
    expect(mintLiveKitToken({ roomName: 'r1', identity: 'u1', name: 'Aarav', ttlSeconds: 1800 })).toBeNull();

    process.env.LIVEKIT_API_KEY = 'devkey';
    process.env.LIVEKIT_API_SECRET = 'secret_key_for_livekit_signing_12345';
    process.env.NEXT_PUBLIC_LIVEKIT_URL = 'wss://test.livekit.cloud';
    const tok = mintLiveKitToken({ roomName: 'zs_room', identity: 'user_1', name: 'Aarav', ttlSeconds: 1800 });
    expect(tok).not.toBeNull();
    expect(tok!.serverUrl).toBe('wss://test.livekit.cloud');
    expect(tok!.token.split('.').length).toBe(3);
  });
});
