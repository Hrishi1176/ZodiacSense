// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const USER_ID = '65f1a2b3c4d5e6f7a8b9c0d1';
const ASTRO_ID = '65f1a2b3c4d5e6f7a8b9c0e1';
const ASTRO_USER_ID = '65f1a2b3c4d5e6f7a8b9c0f1';
const SESSION_ID = '65f1a2b3c4d5e6f7a8b9c0a1';

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  connectToDatabase: vi.fn(),
  subFindOne: vi.fn(),
  subCreate: vi.fn(),
  subFindOneAndUpdate: vi.fn(),
  subUpdateOne: vi.fn(),
  astroFindById: vi.fn(),
  quotaFindOne: vi.fn(),
  quotaCreate: vi.fn(),
  quotaFindOneAndUpdate: vi.fn(),
  sessionCreate: vi.fn(),
  sessionFindById: vi.fn(),
  sessionFind: vi.fn(),
  msgCreate: vi.fn(),
  msgFind: vi.fn(),
  ledgerFindOne: vi.fn(),
  ledgerCreate: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ connectToDatabase: mocks.connectToDatabase }));

vi.mock('@/models/UserPlanSubscription', () => ({
  default: {
    findOne: mocks.subFindOne,
    create: mocks.subCreate,
    findOneAndUpdate: mocks.subFindOneAndUpdate,
    updateOne: mocks.subUpdateOne,
  },
}));

vi.mock('@/models/AstrologerProfile', () => ({
  default: { findById: mocks.astroFindById, find: vi.fn(() => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) })) },
}));

vi.mock('@/models/AstrologerPlanQuota', () => ({
  default: {
    findOne: mocks.quotaFindOne,
    create: mocks.quotaCreate,
    findOneAndUpdate: mocks.quotaFindOneAndUpdate,
  },
}));

vi.mock('@/models/ConsultationSession', () => ({
  default: {
    create: mocks.sessionCreate,
    findById: mocks.sessionFindById,
    find: mocks.sessionFind,
  },
}));

vi.mock('@/models/ConsultationMessage', () => ({
  default: {
    create: mocks.msgCreate,
    find: mocks.msgFind,
  },
}));

vi.mock('@/models/BillingLedger', () => ({
  default: {
    findOne: mocks.ledgerFindOne,
    create: mocks.ledgerCreate,
  },
}));

import { POST as subPOST } from '@/app/api/subscriptions/user/route';
import { POST as bookPOST } from '@/app/api/consultations/route';
import { POST as msgPOST } from '@/app/api/consultations/[id]/messages/route';
import { POST as tokenPOST } from '@/app/api/consultations/[id]/token/route';

function jsonReq(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Consultations & Dual Subscription API Contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServerSession.mockResolvedValue({ user: { id: USER_ID, name: 'Test User' } });
    mocks.connectToDatabase.mockResolvedValue({});
    mocks.ledgerFindOne.mockReturnValue({ lean: async () => null });
    mocks.ledgerCreate.mockResolvedValue({});
    mocks.subFindOne.mockResolvedValue({ planCode: 'basic_99', save: async () => {} });
    mocks.astroFindById.mockResolvedValue({
      _id: ASTRO_ID,
      userId: { toString: () => ASTRO_USER_ID },
      displayName: 'Acharya Dev',
      kycStatus: 'approved',
      supportsChat: true,
      supportsVideo: true,
      planCode: 'starter_199',
    });
  });

  it('Rejects unauthenticated requests with 401 and invalid duration (<15 or >120) with 400', async () => {
    mocks.getServerSession.mockResolvedValueOnce(null);
    const unauth = await subPOST(jsonReq('http://localhost/api/subscriptions/user', { action: 'subscribe', planCode: 'basic_99' }));
    expect(unauth.status).toBe(401);

    const invalidDur = await bookPOST(
      jsonReq('http://localhost/api/consultations', { astrologerId: ASTRO_ID, mode: 'video', durationMinutes: 180 }),
    );
    expect(invalidDur.status).toBe(400);
    expect(mocks.subFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('Returns 402 when user lacks minutes and refunds user minutes (409) if astrologer daily limit is full', async () => {
    mocks.subFindOneAndUpdate.mockResolvedValue(null);
    const noMins = await bookPOST(
      jsonReq('http://localhost/api/consultations', { astrologerId: ASTRO_ID, mode: 'video', durationMinutes: 30 }),
    );
    expect(noMins.status).toBe(402);

    // User has minutes, but astrologer has 0 daily user slots left -> refund user + return 409
    mocks.subFindOneAndUpdate.mockResolvedValueOnce({ planCode: 'basic_99' });
    mocks.quotaFindOne.mockResolvedValueOnce(null);
    mocks.quotaCreate.mockResolvedValueOnce({});
    mocks.quotaFindOneAndUpdate.mockResolvedValueOnce(null);

    const astroFull = await bookPOST(
      jsonReq('http://localhost/api/consultations', { astrologerId: ASTRO_ID, mode: 'chat', durationMinutes: 30 }),
    );
    expect(astroFull.status).toBe(409);
    expect(mocks.subUpdateOne).toHaveBeenCalledTimes(1);
  });

  it('Blocks phone numbers in chat (400) and issues room token cleanly for authorized participants', async () => {
    mocks.sessionFindById.mockResolvedValue({
      _id: SESSION_ID,
      userId: { toString: () => USER_ID },
      astrologerId: ASTRO_ID,
      mode: 'video',
      durationMinutes: 30,
      status: 'active',
      livekitRoomName: 'zs_testroom',
    });

    const piiRes = await msgPOST(
      jsonReq(`http://localhost/api/consultations/${SESSION_ID}/messages`, { body: 'Call me 9876543210' }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(piiRes.status).toBe(400);
    expect(mocks.msgCreate).not.toHaveBeenCalled();

    const tokRes = await tokenPOST(
      jsonReq(`http://localhost/api/consultations/${SESSION_ID}/token`, {}),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    expect(tokRes.status).toBe(200);
    const tokJson = (await tokRes.json()) as { roomName: string; fallbackMode: boolean };
    expect(tokJson.roomName).toBe('zs_testroom');
  });
});
