// @vitest-environment node

import { describe, it, expect, afterEach } from 'vitest';
import { computeBirthChart } from '@/lib/ephemeris';
import { retrieveVedicContext } from '@/lib/rag';
import { fillTemplate, resolveModelForProvider, resolveProviderConfig } from '@/lib/ai';
import { parseVerificationOutput } from '@/lib/verify';
import { chunkText, repairTranslatedMarkdown } from '@/lib/serverTranslate';
import { buildStructuredAnalysis } from '@/lib/vedic/structured-analysis';
import { computeAshtakoot } from '@/lib/vedic/ashtakoot';
import { computeGocharaAnalysis } from '@/lib/vedic/gochara';
import {
  buildBirthChartPlainSummary,
  buildMarriagePlainSummary,
  buildHoroscopePlainSummary,
} from '@/lib/plainSummary';

describe('Suite B3 — RAG, AI Client, Verifier, Translator & Plain-Summary Layer', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('T-RAG-01: Hybrid RAG returns capped diverse snippets relevant to query & placements', () => {
    const chart = computeBirthChart('1994-06-15', '10:30', 22.5726, 88.3639, 330);
    const context = retrieveVedicContext(chart, 'career job promotion business wealth', 6);
    expect(context.length).toBeGreaterThan(40);
    const lines = context.split('\n').filter((l) => l.trim().startsWith('- ') || l.trim().startsWith('•') || l.trim().length > 0);
    expect(lines.length).toBeLessThanOrEqual(8);
  });

  it('T-AI-01: Provider task routing, template filling, strict JSON verifier & markdown repair', () => {
    process.env.GROK_API_KEY = 'gsk_test_key';
    delete process.env.GEMINI_API_KEY;
    const groqCfg = resolveProviderConfig();
    expect(groqCfg.provider).toBe('groq');
    expect(resolveModelForProvider('reasoning', groqCfg)).toBe('openai/gpt-oss-120b');
    expect(resolveModelForProvider('fast', groqCfg)).toBe('llama-3.3-70b-versatile');
    expect(resolveModelForProvider('verification', groqCfg)).toBe('llama-3.3-70b-versatile');

    process.env.GROK_API_KEY = 'xai-test-key';
    const xaiCfg = resolveProviderConfig();
    expect(xaiCfg.provider).toBe('xai');
    expect(resolveModelForProvider('openai/gpt-oss-120b', xaiCfg)).toBe('grok-2-latest');

    expect(fillTemplate('Hello {{name}}, {{sign}}!', { name: 'Riya', sign: 'Taurus' })).toBe('Hello Riya, Taurus!');

    // Critical regression check: "NOT VERIFIED" must never pass as verified
    expect(parseVerificationOutput('NOT VERIFIED\nISSUE: Wrong Moon sign').verified).toBe(false);
    expect(parseVerificationOutput('{"verified": false, "issues": ["Wrong Lagna"]}').verified).toBe(false);
    expect(parseVerificationOutput('{"verified": true, "issues": ["Unexpected warning"]}').verified).toBe(false);
    expect(parseVerificationOutput('{"verified": true, "issues": []}').verified).toBe(true);
    expect(parseVerificationOutput('VERIFIED').verified).toBe(true);

    // Chunking & markdown repair
    const longMd = `${'Sentence.\n'.repeat(600)}`;
    expect(chunkText(longMd).length).toBeGreaterThan(1);
    const brokenMd = '** bold title **\n| Col1 | Col2 |\n| --- : | --- |\n| A | B |';
    const repaired = repairTranslatedMarkdown(brokenMd);
    expect(repaired).toContain('**bold title**');
    expect(repaired).toContain('|---|---|');
  });

  it('T-UX-01: Plain-language builders work across EN/HI/BN with clean TTS spokenScript and zero paid upsells', () => {
    const chart1 = computeBirthChart('1994-06-15', '10:30', 22.5726, 88.3639, 330);
    const chart2 = computeBirthChart('1996-08-22', '18:15', 28.6139, 77.209, 330);
    const sa = buildStructuredAnalysis(chart1);
    const ashtakoot = computeAshtakoot(chart1, chart2, 'Aarav', 'Riya');
    const gochara = computeGocharaAnalysis(chart1.moon.sign);

    for (const lang of ['English', 'Hindi', 'Bengali'] as const) {
      const bc = buildBirthChartPlainSummary(sa, 'Aarav', lang);
      expect(['green', 'yellow', 'red']).toContain(bc.trafficLight);
      expect(bc.lifeAreas.length).toBeGreaterThanOrEqual(4);
      expect(bc.doList.length).toBeGreaterThanOrEqual(2);
      expect(bc.avoidList.length).toBeGreaterThanOrEqual(1);
      expect(bc.freeRemedy.length).toBeGreaterThan(10);
      expect(bc.spokenScript).not.toMatch(/[*#|`]/);
      expect(bc.freeRemedy.toLowerCase()).not.toMatch(/\b(buy|rs\.?|rupee|dollar|\$|carat|gemstone shop)\b/);

      const mb = buildMarriagePlainSummary(ashtakoot, 'Aarav', 'Riya', lang);
      expect(['green', 'yellow', 'red']).toContain(mb.trafficLight);
      expect(mb.spokenScript).not.toMatch(/[*#|`]/);

      const ho = buildHoroscopePlainSummary(gochara, 'Today', lang);
      expect(['green', 'yellow', 'red']).toContain(ho.trafficLight);
      expect(ho.spokenScript).not.toMatch(/[*#|`]/);
    }
  });
});
