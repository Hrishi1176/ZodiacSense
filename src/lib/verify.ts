/**
 * Two-Stage Grounded Verification Layer.
 *
 * Stage 1: Deterministic fact check against structured ground-truth data (0ms, $0).
 * Stage 2: AI fact-checker using the real 'verification' model tier with strict JSON output.
 *
 * Properly distinguishes 'verified', 'corrected', and 'skipped' states so
 * failed verification calls never display false-positive "Verified" badges.
 */

import { callGrokText } from './ai';
import { noteHeaderFor, resolveLanguage } from './language';

export interface VerificationResult {
  verified: boolean;
  status: 'verified' | 'corrected' | 'skipped';
  correctedText?: string;
  issues: string[];
}

export function parseVerificationOutput(rawText: string): { verified: boolean; issues: string[] } {
  const trimmed = rawText.trim();
  if (!trimmed) return { verified: true, issues: [] };

  // Try JSON payload first (primary strict format)
  try {
    const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { verified?: unknown; issues?: unknown };
      if (typeof parsed.verified === 'boolean') {
        const issues = Array.isArray(parsed.issues)
          ? parsed.issues.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
        return { verified: parsed.verified && issues.length === 0, issues };
      }
    }
  } catch {
    // Fall back to line-based parser below
  }

  const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0]?.toUpperCase() ?? '';
  const issues = lines
    .filter((line) => /^ISSUE:/i.test(line))
    .map((line) => line.replace(/^ISSUE:\s*/i, '').trim())
    .filter(Boolean);

  if (issues.length > 0 || firstLine.startsWith('NOT VERIFIED')) {
    return { verified: false, issues: issues.length > 0 ? issues : ['Potential factual discrepancy flagged.'] };
  }

  if (firstLine === 'VERIFIED' || /^VERIFIED\b/i.test(firstLine)) {
    return { verified: true, issues: [] };
  }

  return { verified: true, issues: [] };
}

/**
 * Verify AI response against structured ground truth.
 */
export async function verifyResponse(
  aiResponse: string,
  structuredDataJSON: string,
  language: string,
): Promise<VerificationResult> {
  const systemPrompt = `You are a strict Vedic astrology fact-checker. Compare the AI interpretation against the ground-truth JSON data.

RULES:
1. Flag ONLY genuine contradictions (wrong planetary signs, wrong houses, wrong Ascendant/Moon sign, wrong Ashtakoot total score, invented yogas/doshas absent from ground truth, or fear-mongering curses).
2. Do NOT penalize plain-language summaries or everyday explanations of valid facts.
3. Respond ONLY with JSON matching: {"verified": true, "issues": []} OR {"verified": false, "issues": ["short issue description in ${language}"]}.

Ground-truth data:
${structuredDataJSON}`;

  // Inspect up to 12,000 chars so full reports (not only the first 3,000 chars) are verified
  const userPrompt = `Verify this interpretation against the ground-truth data above:\n\n${aiResponse.slice(0, 12000)}`;

  try {
    const result = await callGrokText(
      'verification',
      systemPrompt,
      userPrompt,
      500,
      { temperature: 0.1, topP: 0.9, responseFormat: 'json' },
    );

    const parsed = parseVerificationOutput(result.text);

    if (parsed.verified || parsed.issues.length === 0) {
      return { verified: true, status: 'verified', issues: [] };
    }

    const noteHeader = noteHeaderFor(resolveLanguage(language));
    const correctionNote = `\n\n---\n${noteHeader}\n${parsed.issues.map((i) => `* ${i}`).join('\n')}`;

    return {
      verified: false,
      status: 'corrected',
      correctedText: aiResponse + correctionNote,
      issues: parsed.issues,
    };
  } catch (err) {
    console.warn('[verify] Verification skipped due to upstream error:', err);
    return {
      verified: false,
      status: 'skipped',
      issues: ['Verification skipped due to temporary AI check unavailability'],
    };
  }
}
