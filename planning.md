# ZodiacSense Master Planning Summary

> **Single Source of Truth:** All detailed project plans, architecture audits, roadmaps, agent skills, and `development` → `main` PR test gates now live in [`docs/`](docs/README.md).
> **Core Mission:** **100% Free-to-Use AI Astrology & Palmistry** delivering **top deterministic accuracy** in **simple everyday language (text + free voice read-aloud)** so anyone—including uneducated or non-technical users—can understand their reading effortlessly.

---

## 1. Quick Navigation to `docs/`

| Document | Contents |
|---|---|
| [docs/README.md](docs/README.md) | Master index, project pillars, repository structure, and branching policy (`development` → `main`) |
| [docs/ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md](docs/ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md) | Full end-to-end plan for astronomical/Vedic/palmistry accuracy **and** 3-layer plain-language + audio UX for everyday & uneducated users |
| [docs/ARCHITECTURE_AND_INTEGRATION.md](docs/ARCHITECTURE_AND_INTEGRATION.md) | Audited code findings across every route/lib/UI, target Mermaid integration diagram, free-tier AI waterfall, MongoDB schemas, and contracts |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phased execution plan (Phase 0: PR Gate & Lint → Phase 1: Ephemeris/Vedic Accuracy → Phase 2: AI/Verification/Gochara/Palm → Phase 3: Plain-Language & Voice UX → Phase 4: Caching, Security, PDF & Bundle) |
| [docs/TESTING_AND_PR_GATES.md](docs/TESTING_AND_PR_GATES.md) | Complete pre-merge test suites (`T-STAT`, `T-CFG`, `T-TZ`, `T-EPH`, `T-SHAD`, `T-YOGA`, `T-DOSH`, `T-ASHT`, `T-MUH`, `T-API`, `T-E2E`), `.github/workflows/pr-main-gate.yml`, and branch protection rules |
| [docs/skills/README.md](docs/skills/README.md) | Modular agent & contributor skills (`astrology-accuracy`, `plain-language-accessibility`, `free-ai-efficiency`, `pr-verification-gate`) |

---

## 2. Executive Summary of Verified Baseline & Action Plan

### Observed Baseline (`development` branch)
- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npm run lint`: **FAIL** (`117 problems: 74 errors, 43 warnings`)
- `src/lib/vedic/__tests__/regression.test.ts`: **FAIL** (`ERR_MODULE_NOT_FOUND` for `@/lib` alias; `ts-node` absent; incomplete assertions)
- Locale parity (`en` vs `hi` vs `bn`): `auth_required` & `select_rashi_req` missing in `en/common.json`
- Knowledge DB (`src/data/vedicKnowledge.json`): 468 entries with a malformed full-sentence tag and `"1th/2th/3th"` typos
- `.github/workflows/`: **Not yet created** (no automated checks before merging PRs from `development` → `main`)

### End-to-End Priorities to Hit Top Accuracy + Everyday Simplicity at `$0` User Cost
1. **Phase 0 (PR Safety Net First):** Fix ESLint errors, wire Vitest (`vite-tsconfig-paths`) + Playwright per Next.js 16 docs, implement Suites A–D, and enforce `.github/workflows/pr-main-gate.yml` on PRs targeting `main`.
2. **Phase 1 (Zero-Cost Engine Accuracy):** Replace India bounding box & longitude heuristic with `tz-lookup` + historical birth-date DST; use `sw.rise_trans` sunrise Vara & Bhava Chalit; unify Manglik analyzer; calibrate Shadbala Rupas + Drik Bala + Graha Yuddha; compute dynamic 6-area ratings & confidences; add Nadi/Bhakoot Dosha Bhanga & Muhurta Kharmas/Tara Asta filters.
3. **Phase 2 (Reliable Free AI + Real Verification + Vision):** Fix `verifyResponse` (`'verification-model'` silent crash & `includes('VERIFIED')` bug); add task-tier provider waterfall (Groq → Gemini Flash → deterministic fallback); compute deterministic Gochara houses for Horoscope + expose 5 timeframes in UI; upgrade Palm capture to `1024px` with blur/handedness gates + MediaPipe 21-landmark `handMetrics` + non-palm rejection; clean RAG tags & chat grounding.
4. **Phase 3 (Uneducated / Everyday User Clarity):** Deliver the **3-Layer Progressive Clarity UI** (30-Second Plain Summary with 🟢/🟡/🔴 Traffic Lights → Interactive Wheel/Palm Visuals + Free `speechSynthesis` **🔊 Listen / सुनें / শুনুন** in `en-IN`/`hi-IN`/`bn-IN` → Collapsible Classical Jyotish Details & PDF), enforce Grade 4–5 anti-fear language & free remedies, and fix conversational HI/BN labels.
5. **Phase 4 (Free-Tier Scale & Speed):** Atomic quota reserve/rollback, Dashboard & Horoscope MongoDB caching, compound indexes, glossary-protected cached translations, WebP asset compression (`public/`), PDF report export, and removal of unused `astronomia`/`celestine`.
