// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const VALID_USER_ID = '65f1a2b3c4d5e6f7a8b9c0d1';
const VALID_READING_ID = '65f1a2b3c4d5e6f7a8b9c0d2';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  connectToDatabase: vi.fn(),
  reserveQuota: vi.fn(),
  refundQuota: vi.fn(),
  getUserQuotaStatus: vi.fn(),
  callGrokText: vi.fn(),
  callGrokVision: vi.fn(),
  verifyResponse: vi.fn(),
  translateToLocale: vi.fn(),
  readingSave: vi.fn(),
  readingFindOne: vi.fn(),
  readingFind: vi.fn(),
  readingAggregate: vi.fn(),
  readingFindOneAndUpdate: vi.fn(),
  userFindById: vi.fn(),
  userFindByIdAndUpdate: vi.fn(),
  horoscopeCacheFindOne: vi.fn(),
  horoscopeCacheUpdateOne: vi.fn(),
}));

vi.mock('next-auth', () => ({
  getServerSession: mocks.getServerSession,
}));

vi.mock('@/lib/auth', () => ({
  authOptions: {},
}));

vi.mock('@/lib/db', () => ({
  connectToDatabase: mocks.connectToDatabase,
}));

vi.mock('@/lib/quota', () => ({
  reserveQuota: mocks.reserveQuota,
  refundQuota: mocks.refundQuota,
  getUserQuotaStatus: mocks.getUserQuotaStatus,
}));

vi.mock('@/lib/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/ai')>();
  return {
    ...actual,
    callGrokText: mocks.callGrokText,
    callGrokVision: mocks.callGrokVision,
  };
});

vi.mock('@/lib/verify', () => ({
  verifyResponse: mocks.verifyResponse,
}));

vi.mock('@/lib/serverTranslate', () => ({
  translateToLocale: mocks.translateToLocale,
}));

vi.mock('@/models/Reading', () => {
  class ReadingMock {
    _id = { toString: () => VALID_READING_ID };
    constructor(public doc: Record<string, unknown>) {}
    async save() {
      mocks.readingSave(this.doc);
      return this;
    }
    static findOne = mocks.readingFindOne;
    static find = mocks.readingFind;
    static aggregate = mocks.readingAggregate;
    static findOneAndUpdate = mocks.readingFindOneAndUpdate;
  }
  return { default: ReadingMock };
});

vi.mock('@/models/User', () => ({
  default: {
    findById: mocks.userFindById,
    findByIdAndUpdate: mocks.userFindByIdAndUpdate,
  },
}));

vi.mock('@/models/HoroscopeCache', () => ({
  default: {
    findOne: mocks.horoscopeCacheFindOne,
    updateOne: mocks.horoscopeCacheUpdateOne,
  },
}));

import { POST as birthChartPOST } from '@/app/api/birth-chart/route';
import { POST as marriagePOST } from '@/app/api/marriage-bichar/route';
import { POST as horoscopePOST } from '@/app/api/horoscope/route';
import { POST as palmPOST } from '@/app/api/analyze-palm/route';
import { POST as chatPOST } from '@/app/api/birth-chart/chat/route';
import { POST as dashboardPOST } from '@/app/api/dashboard/route';
import { POST as feedbackPOST } from '@/app/api/readings/[id]/feedback/route';

function jsonReq(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Suite C — API Route Contracts, Quota Atomicity, Fallbacks & Caching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServerSession.mockResolvedValue({ user: { id: VALID_USER_ID, name: 'Test Seeker' } });
    mocks.connectToDatabase.mockResolvedValue({});
    mocks.reserveQuota.mockResolvedValue({ allowed: true, used: 1, limit: 10, remaining: 9 });
    mocks.refundQuota.mockResolvedValue(undefined);
    mocks.verifyResponse.mockResolvedValue({ verified: true, status: 'verified', issues: [] });
    mocks.translateToLocale.mockImplementation(async (txt: string) => txt);
    mocks.userFindById.mockReturnValue({ lean: async () => null });
    mocks.userFindByIdAndUpdate.mockResolvedValue(undefined);
    mocks.horoscopeCacheFindOne.mockReturnValue({ lean: async () => null });
    mocks.horoscopeCacheUpdateOne.mockResolvedValue(undefined);
    mocks.readingFindOne.mockReturnValue({ sort: () => ({ lean: async () => null }) });
    mocks.readingFind.mockReturnValue({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) });
    mocks.readingAggregate.mockResolvedValue([]);
    mocks.getUserQuotaStatus.mockResolvedValue({
      date: '2025-05-15',
      usage: { palm_reading: 0, birth_chart: 0, marriage_bichar: 0, chatbot: 0, horoscope_daily: 0 },
      limits: { palm_reading: 1, birth_chart: 10, marriage_bichar: 1, chatbot: 3, horoscope_daily: 1 },
      remaining: { palm_reading: 1, birth_chart: 10, marriage_bichar: 1, chatbot: 3, horoscope_daily: 1 },
    });
  });

  it('T-API-401: Returns 401 when unauthenticated across all protected routes', async () => {
    mocks.getServerSession.mockResolvedValue(null);

    const responses = await Promise.all([
      birthChartPOST(jsonReq('http://localhost/api/birth-chart', {})),
      marriagePOST(jsonReq('http://localhost/api/marriage-bichar', {})),
      horoscopePOST(jsonReq('http://localhost/api/horoscope', {})),
      palmPOST(jsonReq('http://localhost/api/analyze-palm', {})),
      chatPOST(jsonReq('http://localhost/api/birth-chart/chat', {})),
      dashboardPOST(jsonReq('http://localhost/api/dashboard', {})),
      feedbackPOST(jsonReq(`http://localhost/api/readings/${VALID_READING_ID}/feedback`, { isAccurate: true }), {
        params: Promise.resolve({ id: VALID_READING_ID }),
      }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
    expect(mocks.reserveQuota).not.toHaveBeenCalled();
  });

  it('T-API-400: Invalid payloads return 400 without consuming daily quota', async () => {
    const badBirth = await birthChartPOST(
      jsonReq('http://localhost/api/birth-chart', { name: '', date: 'not-a-date', time: '', location: '' }),
    );
    expect(badBirth.status).toBe(400);

    const badHoroscope = await horoscopePOST(
      jsonReq('http://localhost/api/horoscope', { rashi: 'NotAZodiacSign', timeframe: 'daily' }),
    );
    expect(badHoroscope.status).toBe(400);

    const badPalm = await palmPOST(
      jsonReq('http://localhost/api/analyze-palm', { leftHand: 'not-valid', rightHand: 'not-valid' }),
    );
    expect(badPalm.status).toBe(400);

    expect(mocks.reserveQuota).not.toHaveBeenCalled();
  });

  it('T-API-429: Exhausted daily quota blocks AI calls with 429', async () => {
    mocks.reserveQuota.mockResolvedValueOnce({ allowed: false, used: 10, limit: 10, remaining: 0 });
    const res = await birthChartPOST(
      jsonReq('http://localhost/api/birth-chart', {
        name: 'Aarav',
        date: '1994-06-15',
        time: '10:30',
        location: 'Kolkata, India',
        lat: 22.5726,
        lng: 88.3639,
      }),
    );
    expect(res.status).toBe(429);
    expect(mocks.callGrokText).not.toHaveBeenCalled();
  });

  it('T-API-ROLLBACK: Birth chart refunds quota and serves deterministic fallback if AI fails', async () => {
    mocks.callGrokText.mockRejectedValueOnce(new Error('Upstream provider rate-limited'));

    const res = await birthChartPOST(
      jsonReq('http://localhost/api/birth-chart', {
        name: 'Aarav',
        date: '1994-06-15',
        time: '10:30',
        location: 'Kolkata, India',
        lat: 22.5726,
        lng: 88.3639,
        language: 'English',
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as { result: string; metadata: { plainSummary: { trafficLight: string } } };
    expect(data.result.length).toBeGreaterThan(100);
    expect(['green', 'yellow', 'red']).toContain(data.metadata.plainSummary.trafficLight);
    expect(mocks.refundQuota).toHaveBeenCalledWith(VALID_USER_ID, 'birth_chart');
  });

  it('T-API-IDOR: Feedback rejects cross-user reading IDs and malformed IDs with 404', async () => {
    mocks.readingFindOneAndUpdate.mockResolvedValueOnce(null);
    const otherUserRes = await feedbackPOST(
      jsonReq(`http://localhost/api/readings/${VALID_READING_ID}/feedback`, { isAccurate: true }),
      { params: Promise.resolve({ id: VALID_READING_ID }) },
    );
    expect(otherUserRes.status).toBe(404);

    const invalidIdRes = await feedbackPOST(
      jsonReq('http://localhost/api/readings/bad-id/feedback', { isAccurate: true }),
      { params: Promise.resolve({ id: 'bad-id' }) },
    );
    expect(invalidIdRes.status).toBe(404);
  });

  it('T-API-PALM: Non-palm rejection triggers quota refund and 422', async () => {
    mocks.callGrokVision.mockResolvedValueOnce({
      text: 'INVALID_PALM_IMAGE: Could not see open palm creases clearly.',
      model: 'gemini-2.5-flash',
      usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
    });

    const res = await palmPOST(
      jsonReq('http://localhost/api/analyze-palm', {
        leftHand: 'data:image/jpeg;base64,ZmFrZQ==',
        rightHand: 'data:image/jpeg;base64,ZmFrZQ==',
        language: 'English',
      }),
    );

    expect(res.status).toBe(422);
    expect(mocks.refundQuota).toHaveBeenCalledWith(VALID_USER_ID, 'palm_reading');
  });

  it('T-API-CACHE: Horoscope & Dashboard reuse cached AI synthesis at zero LLM cost', async () => {
    // Horoscope cache hit
    mocks.horoscopeCacheFindOne.mockReturnValueOnce({
      lean: async () => ({ result: '# Cached Aries Forecast\n\nGood day ahead.' }),
    });
    const horoRes = await horoscopePOST(
      jsonReq('http://localhost/api/horoscope', {
        rashi: 'Aries',
        timeframe: 'daily',
        language: 'English',
      }),
    );
    expect(horoRes.status).toBe(200);
    expect(mocks.callGrokText).not.toHaveBeenCalled();

    // Dashboard cache hit
    mocks.readingFind.mockReturnValueOnce({
      sort: () => ({
        limit: () => ({
          lean: async () => [{ _id: VALID_READING_ID, type: 'birth_chart', result: 'Chart text', createdAt: new Date() }],
        }),
      }),
    });
    mocks.readingAggregate.mockResolvedValueOnce([{ _id: 'birth_chart', count: 1 }]);
    mocks.userFindById.mockReturnValueOnce({
      lean: async () => ({
        analyticsCache: {
          lastReadingId: VALID_READING_ID,
          readingCount: 1,
          summaryByLang: { English: 'Cached cosmic overview.' },
        },
      }),
    });

    const dashRes = await dashboardPOST(
      jsonReq('http://localhost/api/dashboard', { language: 'English' }),
    );
    expect(dashRes.status).toBe(200);
    const dashBody = (await dashRes.json()) as { analytics: { summary: string } };
    expect(dashBody.analytics.summary).toBe('Cached cosmic overview.');
    expect(mocks.callGrokText).not.toHaveBeenCalled();
  });
});
