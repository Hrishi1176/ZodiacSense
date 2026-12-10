---
name: free-ai-efficiency
description: Enforces 100% free-to-use sustainability, atomic quota protection, multi-tier caching, and minimal token/bundle footprint across ZodiacSense.
---

# Skill: Free-AI Sustainability & Performance Efficiency

## Core Goal
Keep ZodiacSense **100% free for users** while staying resilient within free-tier AI rate limits, serverless timeouts, and mobile bandwidth constraints.

## Mandatory Rules

1. **Validate First, Reserve Atomically, Refund on Failure (`src/lib/quota.ts`):**
   - Never call `checkAndIncrementQuota` before validating the request body (`400`).
   - Use atomic MongoDB `findOneAndUpdate` with `{ [`counts.${service}`]: { $lt: limit } }`.
   - Always refund (`$inc: -1`) or serve a deterministic localized fallback if upstream AI fails or rejects non-palm input (`422`).
   - Keep `src/config/app.config.json` as the single source of truth for all `ServiceType` limits across backend and UI components.
2. **Provider-Tier Waterfall & Fallback (`src/lib/ai.ts`, `src/config/prompts/*.json`):**
   - Never hardcode provider-specific model IDs like `"openai/gpt-oss-120b"` in prompt files; specify logical tiers (`reasoning | fast | verification | vision`) resolved per active API key (Groq / Gemini / xAI).
   - Provide deterministic fallback reports (e.g., `buildBirthChartReport`) when all upstream providers are throttled.
3. **Eliminate Redundant LLM & Translation Calls:**
   - Cache Dashboard analytics on `User` keyed by `(lastReadingId, readingCount, locale)`—never invoke an LLM on reload when readings haven't changed.
   - Cache generic Rashi horoscopes in MongoDB (`HoroscopeCache` with TTL) per `(rashi, timeframe, periodKey, language)`.
   - Persist `metadata.translations[locale]` on `Reading` after first translation, and pass compact `structuredAnalysis` JSON (~500 tokens) instead of full markdown in `/api/birth-chart/chat`.
4. **Bundle, DB & Media Hygiene:**
   - Maintain compound index `{ userId: 1, type: 1, createdAt: -1 }` on `Reading`.
   - Never keep unused heavy packages in `package.json` (`astronomia`, `celestine`). Either wire `jspdf` + `html2canvas` to PDF export or remove them.
   - Keep `public/` images compressed (`WebP`/`AVIF`) and pause `bg.mp4` when `prefers-reduced-motion: reduce` is active.
