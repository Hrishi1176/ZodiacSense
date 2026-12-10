# ZodiacSense Delivery Roadmap (Phase 0 → Phase 4)

> **North Star:** Keep ZodiacSense **100% free-to-use**, elevate astronomical & palmistry accuracy to **verifiable professional precision**, and make every screen **instantly understandable** (visually and by voice) for everyday and low-literacy users.

---

## Phase 0 — Code Hygiene, Test Harness & `development → main` PR Gate
**Goal:** Prevent broken lint, untyped gaps, or untested regressions from ever reaching `main`.

1. **Fix Baseline ESLint Failures (74 errors, 43 warnings):**
   - Replace `any` across API routes, `auth.ts`, `ai.ts`, `ephemeris.ts`, `Reading.ts`, and pages with typed interfaces.
   - Fix React 19 hook rules (`react-hooks/set-state-in-effect` in `LocationPicker.tsx`, `Navbar.tsx`, `ThemeProvider.tsx`; `react-hooks/purity` in `ToastContext.tsx`).
   - Exclude or override CommonJS scripts (`scripts/*.cjs`) in `eslint.config.mjs` and remove unused imports/variables.
2. **Install & Configure Test Frameworks (Next.js 16 Official Setup):**
   - Add `vitest`, `@vitejs/plugin-react`, `vite-tsconfig-paths`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, and `@playwright/test`.
   - Migrate `src/lib/vedic/__tests__/regression.test.ts` to Vitest with full golden chart assertions (Ascendant, Moon, Sun, Nakshatra, Pada, Yogas, Doshas).
3. **Implement Suites A, B, C, D + CI Workflow:**
   - Add static/contract checks (i18n key parity, prompt placeholder validation, `vedicKnowledge.json` integrity, quota config completeness).
   - Create `.github/workflows/pr-main-gate.yml` + configure GitHub Branch Protection on `main`.
4. **Exit Criteria:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e` pass 100% on PRs from `development` → `main`.

---

## Phase 1 — Core Astronomical, Timezone & Vedic Engine Accuracy
**Goal:** Eliminate every mathematical, astronomical, and rule-engine contradiction at the CPU layer (`$0.00`).

1. **Historical Timezone & DST Resolution (`src/lib/geocode.ts`):**
   - Replace rectangular India box & longitude heuristic with `tz-lookup` + historical birth-date UTC offset calculation (`Intl.DateTimeFormat` / `luxon`).
2. **Swiss Ephemeris Sunrise & Dual Houses (`src/lib/ephemeris.ts`):**
   - Compute astronomical local sunrise/sunset via `sw.rise_trans` for accurate `isDayBirth` and local Vedic `vara`.
   - Surface **Bhava Chalit** house placements & **Rashi Sandhi** flags alongside Whole-Sign houses.
   - Handle `>120` year historical Dasha timelines gracefully; fix `computeDailyPanchang` to use target local sunrise.
3. **Unified & Calibrated Vedic Rules (`src/lib/vedic/*`):**
   - Unify `analyzeManglik` & `detectManglikDosha` into a single canonical Manglik analyzer.
   - Calibrate Shadbala Rupas (fix `* 0.8` dampening), implement **Drik Bala** & **Graha Yuddha**, and tighten retrograde combustion orbs.
   - Refine Yoga rules (combust Budhaditya guard, Saraswati dignity check, Dharma-Karmadhipati Sambandha + Yogakarakas, Parivartana, multi-rule Neechabhanga).
   - Compute dynamic ratings (`1..5`) for all 6 life areas + birth-time sensitivity `confidenceScores`.
   - Implement **Sade Sati**, fix `detectGandmool`, add **Nadi/Bhakoot Dosha Bhanga**, add partner role selector, and filter **Kharmas / Chaturmas / Guru-Shukra Tara Asta** in Muhurta.
4. **Exit Criteria:** All Suite B golden astronomy, South Asia / DST timezone, Shadbala, Yoga, Dosha, Ashtakoot, and Muhurta tests pass deterministically.

---

## Phase 2 — Free-Tier AI Reliability, Grounded Verification, Gochara & Palm Vision
**Goal:** Eliminate silent verification failures, stabilize free-tier AI routing, and upgrade Horoscope + Palm precision.

1. **Provider-Aware AI Waterfall & Fixed Verification (`src/lib/ai.ts`, `src/lib/verify.ts`):**
   - Switch prompt configs from hardcoded `"openai/gpt-oss-120b"` to task tiers (`reasoning`, `fast`, `verification`, `vision`) with Groq → Gemini → Deterministic Fallback waterfall.
   - Fix `'verification-model'` and `text.includes('VERIFIED')` bugs; enforce strict JSON `{ verified, issues }` + numeric sanity verification across Birth Chart, Marriage Bichar, Horoscope, and Chat.
2. **Deterministic Gochara Horoscope (`src/app/api/horoscope/route.ts`, `horoscope/page.tsx`):**
   - Compute transit houses `1..12` from Moon sign + personal Dasha context before calling AI.
   - Replace Bengali-only `horoscope.prompt.json` with clean EN canonical template supporting `daily | weekly | monthly | yearly | custom`, and expose timeframe tabs in UI + `app.config.json`.
3. **Quantitative + Validated Palm Reading (`CameraCapture.tsx`, `analyze-palm/route.ts`):**
   - Upgrade capture resolution to `1024px` (`0.82` quality), add client-side blur/brightness gate and MediaPipe `multiHandedness` slot validation.
   - Compute 21-landmark chirognomy `handMetrics` and send explicitly labeled `[LEFT_PALM, RIGHT_PALM]` with non-palm rejection before charging quota.
4. **RAG Cleanup & Chat Grounding (`rag.ts`, `vedicKnowledge.json`, `birth-chart/chat/route.ts`):**
   - Clean `"1th/2th/3th"` & malformed sentence tag in `vedicKnowledge.json`; make RAG lowercase + Jaccard-diverse; inject `structuredAnalysis` (and latest chart context on horoscope chats).
5. **Exit Criteria:** Zero fake `"✓ Verified"` badges; both Groq & Gemini keys work; non-palm uploads rejected cleanly; Horoscope supports all 5 timeframes with Gochara ground truth.

---

## Phase 3 — Everyday Plain-Language UX, Voice Narration & Accessibility
**Goal:** Ensure an uneducated, first-time, or low-literacy user understands every result within 30 seconds in English, Hindi, or Bengali.

1. **3-Layer Progressive Clarity UI (`AstrologyReport.tsx`, `marriage-bichar`, `horoscope`, `palm-reading`):**
   - **Layer 1:** 30-Second Plain Summary Card with 🟢/🟡/🔴 Traffic-Light status, simple life-area cards, and Grade 4–5 readability.
   - **Layer 2:** Interactive Visual Guides (plain tap popovers on `ZodiacWheelChart`, SVG Palm Line Locator, Compatibility Gauge, Rashi cards with name-letter hints).
   - **Layer 3:** Collapsible *"Classical Jyotish Details"* + PDF Export.
2. **Free 1-Tap Voice Read-Aloud (`🔊 Listen / सुनें / শুনুন`):**
   - Browser-native Web Speech API (`window.speechSynthesis` for `en-IN`, `hi-IN`, `bn-IN`) reading the clean `spokenScript` summary aloud at `$0` API cost.
3. **Ethical Anti-Fear Remedies & Conversational Localization:**
   - Update all prompts to forbid fear-mongering and prioritize free, practical daily remedies.
   - Fix `en/common.json` missing keys (`auth_required`, `select_rashi_req`) and replace stiff/broken Hindi & Bengali labels (`ভব` → `ঘর`, `আত্মবিশ্বাস` → `সঠিকতা`).
   - Localize `ChatbotComponent.tsx` quick-question chips and enforce `"I don't know exact birth time"` helper mode on forms.
4. **Exit Criteria:** Bilingual/monolingual readability audit passes in EN/HI/BN; 1-tap audio playback works cleanly; zero unexplained Sanskrit/English jargon in Layer 1.

---

## Phase 4 — Free-Tier Cost Efficiency, Security, Caching, PDF Export & Speed
**Goal:** Cut per-user AI & bandwidth costs by 60–80%, harden auth/quotas, and deliver complete PDF export.

1. **Security & Atomic Quotas (`auth.ts`, `quota.ts`, `env.ts`):**
   - Remove hardcoded `'fallback_secret_zodiacsense'` and email-as-`ObjectId` fallback; add Zod input validation on all APIs; reserve quota atomically post-validation with auto-refund on error.
2. **Smart Caching & Translation Integrity (`dashboard/route.ts`, `horoscope/route.ts`, `serverTranslate.ts`):**
   - Cache Dashboard synthesis by `(lastReadingId, readingCount, locale)`; cache generic Rashi horoscopes in MongoDB TTL collection; add compound indexes on `Reading`.
   - Protect Markdown tables/bold & Sanskrit glossary during translation and persist translated copies in `Reading.metadata.translations`.
3. **PDF Export, Dependency Pruning & Media Optimization:**
   - Wire `jspdf` + `html2canvas` into 1-click PDF report export (or replace with lighter print-ready template); remove unused `astronomia` & `celestine`.
   - Convert `public/*.png` (`~5.2 MB`) to WebP/AVIF; add `public/bg-poster.jpg`; respect `prefers-reduced-motion`; fix `home/page.tsx` `<Link>` navigation & live `/api/stats/global` accuracy display.
4. **Exit Criteria:** `0` redundant LLM calls on Dashboard reload; `0` quota loss on upstream error; `public/` media footprint cut >80%; all Phase 0–4 tests green in CI.
