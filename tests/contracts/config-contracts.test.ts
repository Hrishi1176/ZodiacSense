// @vitest-environment node

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import enLocale from '@/locales/en/common.json';
import hiLocale from '@/locales/hi/common.json';
import bnLocale from '@/locales/bn/common.json';
import appConfig from '@/config/app.config.json';
import vedicKnowledge from '@/data/vedicKnowledge.json';
import type { ServiceType } from '@/lib/quota';

const ROOT = process.cwd();

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v as Record<string, unknown>, key));
    } else {
      out[key] = String(v ?? '');
    }
  }
  return out;
}

describe('Suite A — Config, Locale & Knowledge Contracts', () => {
  it('T-CFG-01: EN, HI, BN locales share 100% key parity and non-empty strings', () => {
    const en = flattenKeys(enLocale as unknown as Record<string, unknown>);
    const hi = flattenKeys(hiLocale as unknown as Record<string, unknown>);
    const bn = flattenKeys(bnLocale as unknown as Record<string, unknown>);

    const enKeys = Object.keys(en).sort();
    const hiKeys = Object.keys(hi).sort();
    const bnKeys = Object.keys(bn).sort();

    expect(hiKeys).toEqual(enKeys);
    expect(bnKeys).toEqual(enKeys);

    for (const key of enKeys) {
      expect(en[key].trim().length, `Empty EN key: ${key}`).toBeGreaterThan(0);
      expect(hi[key].trim().length, `Empty HI key: ${key}`).toBeGreaterThan(0);
      expect(bn[key].trim().length, `Empty BN key: ${key}`).toBeGreaterThan(0);
    }

    // Ensure interpolation placeholders stay aligned across languages
    for (const interpolatedKey of ['dash_left', 'dash_used', 'dash_max', 'report_confidence', 'chat_remaining_label']) {
      const enVars = en[interpolatedKey].match(/\{\{\w+\}\}/g)?.sort() ?? [];
      const hiVars = hi[interpolatedKey].match(/\{\{\w+\}\}/g)?.sort() ?? [];
      const bnVars = bn[interpolatedKey].match(/\{\{\w+\}\}/g)?.sort() ?? [];
      expect(hiVars, `Placeholder mismatch in HI.${interpolatedKey}`).toEqual(enVars);
      expect(bnVars, `Placeholder mismatch in BN.${interpolatedKey}`).toEqual(enVars);
    }
  });

  it('T-CFG-02: Knowledge base entries have clean normalized tags and valid weights', () => {
    const entries = vedicKnowledge.entries;
    expect(Array.isArray(entries)).toBe(true);
    expect(entries.length).toBeGreaterThan(100);

    for (const [idx, entry] of entries.entries()) {
      expect(Array.isArray(entry.tags), `Entry ${idx} tags missing`).toBe(true);
      expect(entry.tags.length, `Entry ${idx} has empty tags`).toBeGreaterThan(0);
      expect(typeof entry.weight).toBe('number');
      expect(entry.weight).toBeGreaterThan(0);
      expect(entry.text.trim().length).toBeGreaterThan(15);

      for (const tag of entry.tags) {
        expect(tag.length, `Overlong tag "${tag}" in entry ${idx}`).toBeLessThanOrEqual(60);
        expect(tag, `Broken ordinal typo in tag "${tag}"`).not.toMatch(/\b(1|2|3)th\b/i);
      }
    }
  });

  it('T-CFG-03: Prompt JSON configs use valid task tiers and expected placeholder contracts', () => {
    const expectedVarsByPrompt: Record<string, string[]> = {
      'birth-chart.prompt.json': [
        'structuredAnalysis', 'vedicContext', 'name', 'chartData', 'yogaSection',
        'doshaSection', 'planetStrengthTable', 'navamsaAscendant', 'vargottamaPlanets',
        'marriageStrength', 'dashamsaAscendant', 'careerStrength', 'houseTable',
        'ratingTable', 'confidenceTable', 'currentDasha', 'dashaEndsAt',
        'date', 'time', 'location',
      ],
      'birth-chart-chat.prompt.json': [
        'vedicContext', 'language', 'chartData', 'timeContext', 'history', 'query',
      ],
      'marriage-bichar.prompt.json': [
        'vedicContext', 'partner1Name', 'partner1Date', 'partner1Time', 'partner1Location',
        'partner1Ascendant', 'partner1Moon', 'partner1Sun', 'partner1Nakshatra', 'partner1Pada',
        'partner1NakshatraLord', 'partner2Name', 'partner2Date', 'partner2Time', 'partner2Location',
        'partner2Ascendant', 'partner2Moon', 'partner2Sun', 'partner2Nakshatra', 'partner2Pada',
        'partner2NakshatraLord', 'ashtakootTable', 'ashtakootTotal', 'ashtakootVerdict',
        'manglikFacts', 'doshaFlags', 'muhurtaList',
      ],
      'horoscope.prompt.json': ['timeframe', 'rashi', 'gocharaSummary', 'birthContext'],
      'palm-reading.prompt.json': ['handMetrics', 'transitContext'],
      'dashboard-analytics.prompt.json': ['language', 'userName', 'readingSnippets'],
    };

    const validTiers = new Set(['reasoning', 'fast', 'verification', 'vision']);
    const promptDir = path.join(ROOT, 'src', 'config', 'prompts');
    const files = fs.readdirSync(promptDir).sort();
    expect(files).toEqual(Object.keys(expectedVarsByPrompt).sort());

    for (const file of files) {
      const parsed = JSON.parse(fs.readFileSync(path.join(promptDir, file), 'utf8')) as {
        model: string;
        maxTokens: number;
        systemPrompt: string;
        userPromptTemplate: string;
      };
      expect(validTiers.has(parsed.model), `${file} uses invalid model tier "${parsed.model}"`).toBe(true);
      expect(parsed.maxTokens).toBeGreaterThan(200);
      expect(parsed.systemPrompt.trim().length).toBeGreaterThan(50);

      const usedVars = new Set<string>();
      const re = /\{\{(\w+)\}\}/g;
      for (const text of [parsed.systemPrompt, parsed.userPromptTemplate]) {
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
          usedVars.add(match[1]);
        }
      }

      const allowed = new Set(expectedVarsByPrompt[file]);
      for (const v of usedVars) {
        expect(allowed.has(v), `${file} uses unexpected variable {{${v}}}`).toBe(true);
      }
    }
  });

  it('T-CFG-04: App quota config defines positive integer daily limits for every ServiceType', () => {
    const services: ServiceType[] = [
      'palm_reading',
      'birth_chart',
      'marriage_bichar',
      'chatbot',
      'horoscope_daily',
      'horoscope_weekly',
      'horoscope_monthly',
      'horoscope_yearly',
      'horoscope_custom',
    ];

    const quotas = appConfig.quotas as Record<string, number>;
    for (const svc of services) {
      expect(typeof quotas[svc], `Missing quota for ${svc}`).toBe('number');
      expect(Number.isInteger(quotas[svc]), `Non-integer quota for ${svc}`).toBe(true);
      expect(quotas[svc], `Non-positive quota for ${svc}`).toBeGreaterThanOrEqual(1);
    }
  });
});
