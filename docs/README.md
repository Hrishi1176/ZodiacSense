# ZodiacSense Documentation — Single Source of Truth

> **Core Mission:** Deliver **100% free-to-use AI astrology & palmistry** powered by **exact astronomical calculations** and **plain-language, audio-friendly explanations** that any person—regardless of education level or technical background—can effortlessly understand and trust.

This `docs/` directory is the **single source of truth** for ZodiacSense architecture, product roadmap, accuracy engineering, plain-language UX standards, free-tier AI efficiency, agent skills, and `development` → `main` pull-request quality gates.

---

## 1. Documentation Map

| Document | Purpose | Audience |
|---|---|---|
| [docs/README.md](README.md) | Project charter, core pillars, repo map, and branching workflow | Everyone |
| [docs/ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md](ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md) | Deep end-to-end plan for **top astrological/palm accuracy**, **everyday/uneducated-user comprehension**, **voice narration**, and **ethical free remedies** | Product, Engineering, AI Prompting, UX |
| [docs/ARCHITECTURE_AND_INTEGRATION.md](ARCHITECTURE_AND_INTEGRATION.md) | Full end-to-end functional audit, target architecture, free-tier AI routing, caching, DB schemas, security, and integration contracts | Backend, Frontend, DevOps |
| [docs/ROADMAP.md](ROADMAP.md) | Phased delivery roadmap (Phase 0 → Phase 4) with priorities, owners, and acceptance gates | Product & Engineering |
| [docs/ASTROLOGER_CONSULTATION_PLAN.md](ASTROLOGER_CONSULTATION_PLAN.md) | Dual subscriptions (with monthly limits & top-ups), hourly consultations, and LiveKit + Ably MVP architecture | Product, Engineering, Operations |
| [docs/TESTING_AND_PR_GATES.md](TESTING_AND_PR_GATES.md) | Complete pre-merge test suites (Static, Unit, API, E2E) and GitHub Actions workflow (`development` → `main`) | Engineering & QA |
| [docs/skills/README.md](skills/README.md) | Modular agent skills governing code changes, accuracy rules, plain-language UI, free-tier efficiency, and PR verification | AI Coding Agents & Contributors |

---

## 2. The Three Core Pillars of ZodiacSense

1. **Free-to-Use Forever (Zero-Cost Sustainable Stack)**
   - **Compute First, AI Explains Only:** 100% of planetary longitudes, houses, Dasha timelines, Shadbala, Yogas, Doshas, Ashtakoot Gun Milan, Vivah Muhurta, Gochara transits, and MediaPipe 21-landmark hand ratios are computed deterministically on CPU (`$0.00` API cost).
   - **Free-Tier AI Waterfall + Deterministic Fallback:** Text generation runs on free-tier Groq (`openai/gpt-oss-120b` → `llama-3.3-70b-versatile`) / Gemini (`gemini-2.5-flash`) with optional xAI support, backed by deterministic localized template reports so users never receive a broken screen even if an upstream API throttles.
   - **Aggressive Caching & Atomic Quotas:** Dashboard synthesis, generic Rashi horoscopes, and EN/HI/BN translations are cached in MongoDB; daily quotas are reserved atomically only after input validation and automatically refunded if generation fails.

2. **Top Scientific & Classical Accuracy**
   - **Swiss Ephemeris (`sweph`) + True Historical Timezones:** Offline polygon timezone lookup (`tz-lookup`) with birth-date historical DST offsets (`Intl`/`luxon`), astronomical sunrise/sunset Vara (`sw.rise_trans`), Lahiri Ayanamsha, and Dual House awareness (Whole-Sign + Bhava Chalit).
   - **Calibrated Vedic Rule Engines & Real Verification:** Single source of truth for Manglik analysis, calibrated Shadbala Rupas + Drik Bala + Graha Yuddha, combustion-aware Yogas, Nadi/Bhakoot Dosha Bhanga, Muhurta Kharmas/Tara Asta filters, and real grounded verification (fixing the current silent `'verification-model'` failure).
   - **Quantitative + Visual Palmistry:** `1024px` blur/brightness-gated captures, MediaPipe handedness validation + 21-landmark chirognomy metrics, labeled left/right image inputs, and non-palm rejection before quota burn.

3. **Effortless Understanding for Everyday & Uneducated Users**
   - **3-Layer Progressive Clarity:**
     1. **30-Second Plain Summary** (Grade 4–5 reading level, traffic-light indicators 🟢/🟡/🔴, everyday words instead of raw Sanskrit/English jargon).
     2. **Free 1-Tap Voice Read-Aloud (`Listen / सुनें / শুনুন`)** in Indian English (`en-IN`), Hindi (`hi-IN`), and Bengali (`bn-IN`) via free Web Speech API (`speechSynthesis`) + visual palm/wheel guides.
     3. **Expandable Classical Jyotish Details & PDF Export** for advanced users and astrologers.
   - **Anti-Fear, Free Remedies Policy:** Never frighten users or push expensive gemstones/rituals; prioritize free daily habits, kindness/charity, and practical life guidance.

---

## 3. Repository Structure Snapshot

```text
ZodiacSense/
├── .github/workflows/           # (Planned Phase 0) PR checks gating development -> main
├── docs/                        # SINGLE SOURCE OF TRUTH (this directory)
│   ├── README.md
│   ├── ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md
│   ├── ARCHITECTURE_AND_INTEGRATION.md
│   ├── ROADMAP.md
│   ├── ASTROLOGER_CONSULTATION_PLAN.md
│   ├── TESTING_AND_PR_GATES.md
│   └── skills/                  # Agent & contributor rules per domain
├── public/                      # Static media (zodiac icons, audio, video)
├── scripts/                     # Audio extraction & transcription utilities (.cjs)
├── src/
│   ├── app/
│   │   ├── [locale]/            # Localized Next.js 16 App Router pages (en, hi, bn)
│   │   └── api/                 # Server route handlers (birth-chart, horoscope, marriage-bichar, analyze-palm, dashboard, translate, auth, user)
│   ├── components/              # UI components (AstrologyReport, ZodiacWheelChart, CameraCapture, LocationPicker, ChatbotComponent)
│   ├── config/
│   │   ├── app.config.json      # Daily quotas & feature flags
│   │   └── prompts/             # Prompt templates (*.prompt.json)
│   ├── data/vedicKnowledge.json # 468 classical Vedic knowledge entries for RAG
│   ├── hooks/                   # useLiveTranslation
│   ├── lib/
│   │   ├── ephemeris.ts         # Swiss Ephemeris wrapper
│   │   ├── geocode.ts           # Nominatim + timezone lookup
│   │   ├── ai.ts / verify.ts    # AI provider routing & self-verification
│   │   ├── rag.ts               # Hybrid IDF + bigram RAG
│   │   ├── quota.ts / auth.ts   # MongoDB quota & NextAuth JWT config
│   │   ├── language.ts / serverTranslate.ts / translate.ts
│   │   └── vedic/               # Deterministic rule engines + regression.test.ts
│   ├── locales/{en,hi,bn}/      # UI translation dictionaries
│   ├── models/                  # Mongoose models (User, Reading, Quota)
│   └── proxy.ts                 # Next.js 16 i18n routing proxy (next-i18n-router)
├── AGENTS.md / CLAUDE.md        # Agent entrypoints (Next.js 16 rules + docs/ pointer)
└── planning.md                  # Executive pointer synced with docs/
```

---

## 4. Branching & Release Workflow

- **Active integration branch:** `development`
- **Production branch:** `main` (protected; merges only via Pull Request from `development` or `hotfix/*`)
- **Mandatory PR Rule:** No PR from `development` → `main` may merge unless **Typecheck, ESLint, Config/i18n Contracts, Unit/API Tests, `next build`, and Playwright E2E** pass. See [docs/TESTING_AND_PR_GATES.md](TESTING_AND_PR_GATES.md).
