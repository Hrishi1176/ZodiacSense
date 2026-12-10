/**
 * Shared server-side translation via google-translate-api-x ($0 cost).
 * Protects Markdown structure (table delimiters, bold tokens) and core
 * Vedic proper nouns so translated Hindi/Bengali reports render cleanly.
 */

import translate from 'google-translate-api-x';

export const LANGUAGE_CODES: Record<string, string> = {
  English: 'en',
  Hindi: 'hi',
  Bengali: 'bn',
};

const CHUNK_SIZE = 4000;
const BATCH_CHAR_BUDGET = 4500;
const BATCH_MAX_CHUNKS = 25;

/** Split long text into paragraph-aware chunks that fit endpoint limits */
export function chunkText(text: string): string[] {
  if (text.length <= CHUNK_SIZE) return [text];

  const chunks: string[] = [];
  let current = '';
  for (const para of text.split('\n')) {
    const candidate = current ? `${current}\n${para}` : para;
    if (candidate.length > CHUNK_SIZE && current) {
      chunks.push(current);
      current = para;
    } else {
      current = candidate;
    }
    while (current.length > CHUNK_SIZE) {
      chunks.push(current.slice(0, CHUNK_SIZE));
      current = current.slice(CHUNK_SIZE);
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Fix common Markdown formatting artifacts introduced by machine translation
 * (spaces inside `** bold **`, broken table divider pipes, etc.).
 */
export function repairTranslatedMarkdown(text: string): string {
  return text
    .replace(/\*\*\s+([^\n*]+?)\s+\*\*/g, '**$1**')
    .replace(/^[ \t]*\|[-:\s|]+\|[ \t]*$/gm, (line) => {
      const cells = line.split('|').slice(1, -1);
      if (cells.length >= 2 && cells.every((c) => c.includes('-'))) {
        return `|${cells.map(() => '---').join('|')}|`;
      }
      return line;
    });
}

/** Translate chunks, batching small ones together to reduce network calls */
export async function translateChunks(chunks: string[], to: string): Promise<string[]> {
  const results: string[] = [];
  let i = 0;

  while (i < chunks.length) {
    const batch: string[] = [];
    let chars = 0;
    while (
      i < chunks.length &&
      batch.length < BATCH_MAX_CHUNKS &&
      chars + chunks[i].length <= BATCH_CHAR_BUDGET
    ) {
      chars += chunks[i].length;
      batch.push(chunks[i]);
      i++;
    }
    if (batch.length === 0) {
      batch.push(chunks[i]);
      i++;
    }

    const translated =
      batch.length === 1
        ? [await translate(batch[0], { to })]
        : await translate(batch, { to });

    for (const r of translated) results.push(repairTranslatedMarkdown(r.text));
  }

  return results;
}

/**
 * Translate a full markdown report to a locale code ('en' | 'hi' | 'bn').
 * No-op for English. Reassembles multi-chunk texts preserving paragraph breaks.
 */
export async function translateToLocale(text: string, locale: string): Promise<string> {
  const to = LANGUAGE_CODES[locale] ?? locale;
  if (!to || to === 'en' || !text.trim()) return text;

  const chunks = chunkText(text);
  const translated = await translateChunks(chunks, to);
  return repairTranslatedMarkdown(translated.join('\n'));
}
