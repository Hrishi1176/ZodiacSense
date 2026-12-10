# ZodiacSense Agent & Contributor Skills

These skills inside `docs/skills/` are the **single source of truth** for how AI coding agents and developers must design, modify, verify, and ship features in **ZodiacSense**.

| Skill | When to Load | File |
|---|---|---|
| **Astrology & Palmistry Accuracy** | Editing `ephemeris.ts`, `geocode.ts`, `vedic/*`, `rag.ts`, `verify.ts`, `CameraCapture.tsx`, or `analyze-palm` | [astrology-accuracy/SKILL.md](astrology-accuracy/SKILL.md) |
| **Plain-Language & Low-Literacy UX** | Editing prompts, report UI (`AstrologyReport.tsx`), `ZodiacWheelChart.tsx`, `locales/*`, `ChatbotComponent.tsx`, or audio read-aloud | [plain-language-accessibility/SKILL.md](plain-language-accessibility/SKILL.md) |
| **Free-AI & Cost Efficiency** | Editing `ai.ts`, `quota.ts`, caching, `dashboard/route.ts`, `horoscope/route.ts`, `serverTranslate.ts`, `package.json`, or `public/` assets | [free-ai-efficiency/SKILL.md](free-ai-efficiency/SKILL.md) |
| **PR Verification & Merge Gate** | Writing tests, fixing lint/types, or preparing any PR from `development` → `main` | [pr-verification-gate/SKILL.md](pr-verification-gate/SKILL.md) |

> **Next.js 16 Rule:** Always consult `node_modules/next/dist/docs/` before writing Next.js App Router, `src/proxy.ts`, Vitest, or Playwright code (see [AGENTS.md](../../AGENTS.md)).
