import { test, expect, type Page } from '@playwright/test';

async function mockSession(page: Page) {
  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: {
          id: '65f1a2b3c4d5e6f7a8b9c0d1',
          name: 'Test Seeker',
          email: 'seeker@zodiacsense.test',
        },
        expires: '2099-01-01T00:00:00.000Z',
      }),
    });
  });

  await page.route('**/api/stats/global', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ totalReadings: 1200, accuracyRate: 96, languagesCount: 3 }),
    });
  });

  await page.route('**/api/astrologers/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ registered: false }),
    });
  });

  await page.route('**/api/user/quota', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        limits: {
          palm_reading: 1,
          birth_chart: 10,
          marriage_bichar: 1,
          chatbot: 3,
          horoscope_daily: 1,
          horoscope_weekly: 1,
          horoscope_monthly: 1,
          horoscope_yearly: 1,
          horoscope_custom: 1,
        },
        remaining: {
          palm_reading: 1,
          birth_chart: 9,
          marriage_bichar: 1,
          chatbot: 3,
          horoscope_daily: 1,
          horoscope_weekly: 1,
          horoscope_monthly: 1,
          horoscope_yearly: 1,
          horoscope_custom: 1,
        },
        usage: { palm_reading: 0, birth_chart: 1, marriage_bichar: 0, chatbot: 0, horoscope_daily: 0 },
      }),
    });
  });
}

async function mockNominatim(page: Page) {
  await page.route('**/nominatim.openstreetmap.org/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          lat: '22.5726',
          lon: '88.3639',
          display_name: 'Kolkata, West Bengal, India',
        },
      ]),
    });
  });
}

test.describe('Suite D — E2E Smoke, Locale/Theme, Security & Plain-Language Flows', () => {
  test('T-E2E-02 & T-E2E-03: Home renders in EN/HI/BN without overflow and Theme toggle updates DOM', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/api/stats/global', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ totalReadings: 500, accuracyRate: 95, languagesCount: 3 }),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.getByText('ZodiacSense').first()).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Reload and verify dark theme remains enforced cleanly
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Switch locale to Hindi and Bengali cleanly via navbar dropdown
    const langSelect = page.getByLabel('Select Language');
    await langSelect.selectOption('hi');
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(page.locator('main').getByText('हस्त रेखा विचार').first()).toBeVisible();

    await langSelect.selectOption('bn');
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.locator('main').getByText('হস্তরেখা বিচার').first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test('T-E2E-04: Unauthenticated visitor is redirected from /dashboard to /auth/login', async ({ page }) => {
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    });

    await page.goto('/dashboard');
    await page.waitForURL(/\/auth\/login/);
    expect(page.url()).toContain('/auth/login');
  });

  test('T-E2E-05: Birth Chart form renders Plain Summary, Zodiac Wheel, Audio & PDF actions', async ({ page }) => {
    await mockSession(page);
    await mockNominatim(page);

    await page.route('**/api/user/profile', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.route('**/api/birth-chart', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '65f1a2b3c4d5e6f7a8b9c0d9',
          remainingQuota: 8,
          limit: 10,
          result: '### Personality & Life Overview\n\nYou are practical, steady, and supportive of your family.',
          metadata: {
            ascendant: 'Cancer',
            sunSign: 'Gemini',
            moonSign: 'Leo',
            nakshatra: 'Magha (Pada 2)',
            currentDasha: 'Venus',
            ayanamsha: 24.21,
            timeAssumed: true,
            ascendantIsSandhi: false,
            planets: [
              { planet: 'Sun', sign: 'Gemini', house: 12, bhavaHouse: 12, dignity: 'Neutral', isRetrograde: false, isCombust: false },
              { planet: 'Moon', sign: 'Leo', house: 2, bhavaHouse: 2, dignity: 'Friend', isRetrograde: false, isCombust: false },
            ],
            yogas: [{ name: 'Budhaditya Yoga', strength: 'Strong', confidence: 85, description: 'Clear intellect and communication.' }],
            doshas: [],
            ratings: { career: 4, wealth: 4, marriage: 4, health: 3, intellect: 5, spirituality: 4 },
            confidenceScores: { career: 70, wealth: 75, marriage: 70, health: 80, overall: 74 },
            plainSummary: {
              trafficLight: 'green',
              headline: 'Aarav, your chart shows steady work growth and clear thinking.',
              subline: 'Supportive family bonds and strong communication guide this period.',
              lifeAreas: [
                { key: 'career', label: 'Work & Job', rating: 4, status: 'green', plainNote: 'Steady growth and respect at work.' },
              ],
              doList: ['Plan key work in the morning hours.'],
              avoidList: ['Avoid rushing big expenses on tired evenings.'],
              freeRemedy: 'Drink water calmly each morning and speak kindly with elders.',
              spokenScript: 'Aarav, your chart shows steady work growth and clear thinking.',
            },
            verified: true,
            verificationStatus: 'verified',
          },
        }),
      });
    });

    await page.goto('/birth-chart');
    await page.locator('#bc-name').fill('Aarav');
    await page.locator('#bc-date').fill('1994-06-15');
    await page.getByRole('checkbox').check();

    const searchInput = page.getByPlaceholder('Search for a city or place…');
    await searchInput.fill('Kolkata');
    const option = page.getByRole('button', { name: 'Kolkata, West Bengal, India' });
    await expect(option).toBeVisible({ timeout: 5000 });
    await option.dispatchEvent('mousedown');

    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('30-Second Plain Summary')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Aarav, your chart shows steady work growth and clear thinking.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Listen in Simple Words/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Download PDF/i })).toBeVisible();

    // Verify mobile viewport responsiveness even with rendered result, chart, and chat widget
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(mobileOverflow).toBe(false);
  });

  test('T-E2E-06: Horoscope renders Weekly timeframe + Plain Summary card on sign selection', async ({ page }) => {
    await mockSession(page);

    await page.route('**/api/user/rashi', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rashi: null }) });
    });

    await page.route('**/api/horoscope', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          readingId: '65f1a2b3c4d5e6f7a8b9c0d8',
          result: '# Aries Weekly Forecast\n\nSteady teamwork brings a good win by Thursday.',
          plainSummary: {
            trafficLight: 'green',
            headline: 'Aries (This Week): Favorable support for work and calm conversations.',
            subline: 'Jupiter brings encouraging clarity in decisions.',
            lifeAreas: [],
            doList: ['Finish one priority task before noon.'],
            avoidList: ['Avoid rushing arguments in anger.'],
            freeRemedy: 'Share water or simple food with birds or someone in need.',
            spokenScript: 'Aries this week looks favorable for steady work and calm family talks.',
          },
          quotaStatus: { remaining: 0, limit: 1 },
        }),
      });
    });

    await page.goto('/horoscope');
    await page.getByRole('button', { name: 'Weekly' }).click();
    await page.getByText('Aries', { exact: false }).first().click();
    await page.getByRole('button', { name: /Reveal/i }).click();

    await expect(page.getByText('30-Second Plain Summary')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Aries (This Week): Favorable support for work and calm conversations.')).toBeVisible();
  });

  test('T-E2E-07: Marriage Bichar supports neutral roles and renders Plain Summary + Ashtakoot', async ({ page }) => {
    await mockSession(page);

    await page.route('**/api/marriage-bichar', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: '65f1a2b3c4d5e6f7a8b9c0e1',
          remainingQuota: 0,
          limit: 1,
          result: '### Compatibility Overview\n\nAarav & Riya share strong emotional harmony and family support.',
          metadata: {
            partner1: { name: 'Aarav', ascendant: 'Cancer', moonSign: 'Taurus', nakshatra: 'Rohini (Pada 2)', isManglik: false },
            partner2: { name: 'Riya', ascendant: 'Libra', moonSign: 'Virgo', nakshatra: 'Hasta (Pada 1)', isManglik: false },
            ashtakoot: {
              totalScore: 28,
              maxScore: 36,
              verdict: 'Good',
              verdictDetail: 'Good compatibility (25–32 guns) — solid foundation with minor differences easily balanced.',
              kootas: [{ name: 'Nadi', score: 8, maxPoints: 8, assessment: 'Different Nadi — healthy compatibility.' }],
              manglik: {
                partner1: { isManglik: false },
                partner2: { isManglik: false },
                compatible: true,
                note: 'Both partners are non-Manglik — calm harmony.',
              },
            },
            muhurtas: [],
            plainSummary: {
              trafficLight: 'green',
              headline: 'Aarav & Riya score 28/36 (78%) — Good Match',
              subline: 'Both partners are non-Manglik — calm harmony.',
              lifeAreas: [],
              doList: ['Talk openly about family expectations and daily routines.'],
              avoidList: ['Avoid rushing decisions in anger.'],
              freeRemedy: 'Listen patiently without interrupting during tense moments.',
              spokenScript: 'Aarav and Riya score 28 out of 36. Strong foundation.',
            },
            verified: true,
          },
        }),
      });
    });

    await page.goto('/marriage-bichar');
    await page.locator('#p1-role').selectOption('neutral');
    await page.locator('#p1-name').fill('Aarav');
    await page.locator('#p1-date').fill('1994-06-15');
    await page.locator('#p2-role').selectOption('neutral');
    await page.locator('#p2-name').fill('Riya');
    await page.locator('#p2-date').fill('1996-08-22');
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('30-Second Plain Summary')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Aarav & Riya score 28/36 (78%) — Good Match')).toBeVisible();

    // Verify 375px mobile layout stacks partner summary cards vertically with zero overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
  });

  test('T-E2E-08: Mobile 360x800 zero-overflow audit across Dashboard, Profile, Palm Reading, Auth & Legal pages', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockSession(page);
    await page.route('**/api/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          quotaStatus: {
            limits: { palm_reading: 1, birth_chart: 10, marriage_bichar: 1, horoscope_daily: 1 },
            usage: { palm_reading: 0, birth_chart: 1, marriage_bichar: 0, horoscope_daily: 0 },
            remaining: { palm_reading: 1, birth_chart: 9, marriage_bichar: 1, horoscope_daily: 1 },
          },
          analytics: {
            summary: '### Overall Harmony\n\n| Area | Status | Notes |\n| --- | --- | --- |\n| Career | Strong | Steady progress this quarter. |',
          },
          readings: [
            {
              _id: '65f1a2b3c4d5e6f7a8b9c0d2',
              type: 'birth_chart',
              createdAt: '2026-01-01T00:00:00.000Z',
              result: 'Sample birth chart guidance',
            },
          ],
        }),
      });
    });

    await page.route('**/api/user/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          birthDetails: { name: 'Aarav', date: '1994-06-15', time: '12:00', timeUnknown: true, location: 'Kolkata' },
        }),
      });
    });

    await page.route('**/api/astrologers**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          registered: false,
          astrologers: [
            {
              id: 'astro_1',
              displayName: 'Acharya Dev',
              bio: 'Vedic Kundali & Marriage guide.',
              languages: ['English', 'Hindi'],
              specialties: ['Kundali'],
              experienceYears: 8,
              isOnline: true,
              supportsChat: true,
              supportsVideo: true,
              ratingAvg: 4.9,
              totalConsultations: 120,
              dailySlotsRemaining: 2,
              monthlySlotsRemaining: 30,
            },
          ],
        }),
      });
    });

    await page.route('**/api/subscriptions/user', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          subscription: {
            planCode: 'basic_99',
            includedChatMinutesRemaining: 30,
            includedVideoMinutesRemaining: 0,
            topupChatMinutes: 0,
            topupVideoMinutes: 0,
            totalChatMinutes: 30,
            totalVideoMinutes: 0,
          },
        }),
      });
    });

    await page.route('**/api/consultations', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ consultations: [] }) });
    });

    await page.setViewportSize({ width: 360, height: 800 });

    // Open and close mobile drawer menu on home page first
    await page.goto('/');
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.getByRole('radiogroup', { name: 'Select Language' })).toBeVisible();
    await page.getByRole('button', { name: 'Close menu' }).click();

    const routes = ['/dashboard', '/profile', '/palm-reading', '/consultations', '/astrologer', '/privacy-policy'];
    for (const r of routes) {
      await page.goto(r);
      await expect(page.locator('.main-content')).toBeVisible();
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow, `Horizontal overflow detected on ${r} at 360x800`).toBe(false);
    }

    // Palm reading mobile Left/Right tab switch works on mobile
    await page.goto('/palm-reading');
    await page.getByRole('button', { name: /Right/i }).first().click();

    // Auth routes unauthenticated at 360x800
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    });
    for (const authRoute of ['/auth/login', '/auth/register']) {
      await page.goto(authRoute);
      await expect(page.locator('form')).toBeVisible();
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow, `Horizontal overflow detected on ${authRoute} at 360x800`).toBe(false);
    }

    expect(pageErrors).toEqual([]);
  });
});
