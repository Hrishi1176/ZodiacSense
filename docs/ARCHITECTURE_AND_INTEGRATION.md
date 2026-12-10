# End-to-End Architecture, Functional Audit & System Integration Blueprint

This document records the complete code-level audit of ZodiacSense's current implementation and specifies the target **free-to-use, high-accuracy, high-efficiency** integration architecture.

---

## 1. End-to-End Functional Audit (Observed Code Defects)

### 1.1 Auth, Profile & Quota Management
| Component / File | Verified Finding | Severity | Impact |
|---|---|---|---|
| [src/lib/auth.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/auth.ts#L94) | Hardcoded fallback secret `'fallback_secret_zodiacsense'` | **Critical** | Allows JWT forgery if `NEXTAUTH_SECRET` is missing in production. |
| [src/lib/auth.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/auth.ts#L69-L71) | Google DB-sync failure falls back to `user.email` as `user.id` | **Critical** | `new mongoose.Types.ObjectId(userId)` in `quota.ts` throws `BSONError` → HTTP `500` across all features. |
| [birth-chart/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/birth-chart/route.ts#L34), [marriage-bichar/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/marriage-bichar/route.ts#L91), [analyze-palm/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/analyze-palm/route.ts#L96), [horoscope/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/horoscope/route.ts#L35) | `checkAndIncrementQuota()` executes **before** request validation (`400`) and **before** AI inference (`500`/`502`) | **High** | Users lose free daily quota on typos, network timeouts, or upstream AI errors. |
| [src/lib/quota.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/quota.ts#L75-L103) | Read-modify-save pattern (`findOne` → `save()`) & UTC date key | **High** | Concurrent requests can race past limits; UTC date diverges from IST (`analyze-palm`). |
| [src/config/app.config.json](file:///d:/Operations/Personal/ZodiacSense/src/config/app.config.json), [ChatbotComponent.tsx](file:///d:/Operations/Personal/ZodiacSense/src/components/ChatbotComponent.tsx#L33-L34), [dashboard/page.tsx](file:///d:/Operations/Personal/ZodiacSense/src/app/[locale]/dashboard/page.tsx#L154) | Missing `horoscope_weekly/monthly/yearly/custom` keys; UI fallback limits (`5`, `3/2/2`) mismatch config (`3`, `1/10/1`) | **Medium** | Confusing quota counters displayed to users. |
| [register/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/auth/register/route.ts), [profile/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/user/profile/route.ts) | Missing schema validation for email syntax, birth date, birth time, and coordinate bounds | **Medium** | Invalid inputs can be persisted and passed to `computeBirthChart`. |

### 1.2 Geolocation, Ephemeris & Vedic Engines
| Component / File | Verified Finding | Severity | Impact |
|---|---|---|---|
| [src/lib/geocode.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/geocode.ts#L31-L55) | India bounding box (`lat 6..38, lng 68..98`) + longitude `(lng/15)*60` + `rawOffsetInMinutes` | **Critical** | Misassigns Nepal (`+5:45`) and Bangladesh (`+6:00`) to IST (`+5:30`); ignores all historical DST globally, shifting Ascendants/Moon/Dasha. |
| [src/lib/ephemeris.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/ephemeris.ts#L372-L378) | `getUTCDay()` used for `vara`; `hour >= 6 && hour < 18` hardcoded for `isDayBirth`; unused `antarYears`; >120yr fallback to `timeline[0]`; `bhavaCusps` unused | **High** | Wrong weekday/Vara near midnight UTC; wrong diurnal Kala Bala at extreme latitudes/seasons; broken historical Dasha end dates. |
| [chart-analysis.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/chart-analysis.ts#L73-L104) vs [doshas.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/doshas.ts#L44-L96) | Two conflicting Manglik analyzers injected into the same `birth-chart` report | **Critical** | Same chart can simultaneously report "No cancellation" and "Jupiter cancels dosha". |
| [planet-strength.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/planet-strength.ts#L240-L250) | `totalShadbalaRupas` multiplies by `0.8`; missing `Drik Bala` and `Graha Yuddha` | **Critical** | Exalted Mercury in 1st House scores ~`6.43 < 7.0` and flags as weak. |
| [chart-analysis.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/chart-analysis.ts#L108-L392) | Combust Budhaditya still `"Strong"`; Saraswati lacks dignity check; Dharma-Karmadhipati lacks Sambandha; `health/intellect/spirituality` hardcoded `3`; confidences hardcoded `80/85` | **High** | Inflated false-positive Yogas; static life ratings ignore D9/D10 and planet strengths. |
| [doshas.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/doshas.ts#L13) | `detectGandmool` sets `cancellation` even when `present === false`; `Sade Sati` unimplemented | **Medium** | Confusing dosha output metadata. |
| [ashtakoot.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/ashtakoot.ts), [muhurta.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/muhurta.ts) | Hardcoded Partner 1 = Groom / Partner 2 = Bride; missing Nadi/Bhakoot Dosha Bhanga; `muhurta` scans at `00:30 UTC` and omits Kharmas/Chaturmas/Tara Asta | **High** | Over-reports fatal Nadi/Bhakoot doshas; suggests dates during Kharmas or Venus/Jupiter combustion. |

### 1.3 AI Gateway, Verification, Horoscope, Palm & RAG
| Component / File | Verified Finding | Severity | Impact |
|---|---|---|---|
| [src/lib/verify.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/verify.ts#L40-L76) + [src/lib/ai.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/ai.ts#L60) | `'verification-model'` sent literally to Groq/xAI → errors silently swallowed → returns `{ verified: true }`; `text.includes('VERIFIED')` bug; `3000`-char cutoff | **Critical** | Every report displays `"✓ Verified"` when zero verification ran. |
| [src/config/prompts/*.json](file:///d:/Operations/Personal/ZodiacSense/src/config/prompts/birth-chart.prompt.json) | Hardcodes `"model": "openai/gpt-oss-120b"` | **Critical** | Breaks xAI endpoints if `GROK_API_KEY` is an xAI key. |
| [horoscope.prompt.json](file:///d:/Operations/Personal/ZodiacSense/src/config/prompts/horoscope.prompt.json) + [horoscope/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/horoscope/route.ts) | Prompt hardcoded in Bengali daily style; no deterministic Gochara house calculation; UI hardcodes `daily` | **High** | Wrong language/timeframe tone; LLM guesses transit houses from Moon sign. |
| [birth-chart/chat/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/birth-chart/chat/route.ts) | Ignores saved `structuredAnalysis`; chatting on `horoscope` reading loses user's natal chart context; unverified replies | **High** | Horoscope chat lacks chart awareness; higher token usage on raw prose. |
| [CameraCapture.tsx](file:///d:/Operations/Personal/ZodiacSense/src/components/CameraCapture.tsx#L49) + [analyze-palm/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/analyze-palm/route.ts) | `480px @ 0.6` blurs palm lines; ignores MediaPipe 21 landmarks, `multiHandedness`, and blur/lighting; sends unlabeled `[leftHand, rightHand]`; no non-palm guard | **Critical** | Low-accuracy or hallucinated palm readings on blurred or swapped hands. |
| [src/lib/rag.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/rag.ts) + [vedicKnowledge.json](file:///d:/Operations/Personal/ZodiacSense/src/data/vedicKnowledge.json) | Case-sensitive tag lookups; `"1th/2th/3th"` typos; broken full-sentence tag in JSON; no diversity filter beyond exact text deduplication | **Medium** | Missed classical rules and redundant context chunks. |

### 1.4 Caching, Translation, Frontend & Bundle Hygiene
| Component / File | Verified Finding | Severity | Impact |
|---|---|---|---|
| [dashboard/route.ts](file:///d:/Operations/Personal/ZodiacSense/src/app/api/dashboard/route.ts) | Runs live LLM call on every mount and language switch; `.limit(20)` undercounts `totalReadings`; omits `horoscope` count | **High** | Wasted free-tier AI quota and slow dashboard loads. |
| [serverTranslate.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/serverTranslate.ts) | Relies on unofficial `google-translate-api-x` scraper without Markdown/glossary protection or DB translation cache | **Medium** | Rate-limit risk (`429`) and mangled Markdown tables/Sanskrit terms. |
| [en/common.json](file:///d:/Operations/Personal/ZodiacSense/src/locales/en/common.json) | Missing `auth_required` and `select_rashi_req` (311 vs 313 keys in `hi`/`bn`) | **Medium** | Fallback strings leak instead of proper i18n keys. |
| [package.json](file:///d:/Operations/Personal/ZodiacSense/package.json) & [home/page.tsx](file:///d:/Operations/Personal/ZodiacSense/src/app/[locale]/page.tsx) | Unused `astronomia`, `celestine`, `jspdf`, `html2canvas`; `public/` PNGs (~5.2 MB) & `bg.mp4` (`2.53 MB`) unoptimized; `bg-poster.jpg` missing; `home` hardcodes `'98%'` and uses `window.location.href` | **Medium** | Heavy bundle/media load; promised PDF export missing; `stats/global` accuracy ignored. |

---

## 2. Target End-to-End Integration Architecture

```mermaid
flowchart TD
    User["User (Web / Mobile Browser - EN / HI / BN)"] --> Proxy["Next.js 16 src/proxy.ts (i18n Routing)"]
    Proxy --> Pages["App Router Pages (3-Layer Plain UI + SpeechSynthesis Audio)"]
    Pages -->|"MediaPipe 21 Landmarks + 1024px Palms"| API["API Route Handlers (Zod Validation + Auth Guard)"]
    API --> Quota["Atomic MongoDB Quota Reserve (Rollback on Failure)"]
    Quota --> Geo["Offline IANA TZ + Historical DST Resolver"]
    Geo --> Eph["Swiss Ephemeris (sweph + Sunrise Vara + Bhava Chalit)"]
    Eph --> Vedic["Unified Vedic Engine (Shadbala + Yogas + Doshas + Ashtakoot + Muhurta + Gochara)"]
    Vedic --> CacheCheck{"Cached Reading / Translation?"}
    CacheCheck -->|Hit| ReturnCached["Return Cached Response (0 LLM Cost)"]
    CacheCheck -->|Miss| RAG["Case-Insensitive Hybrid RAG (vedicKnowledge.json)"]
    RAG --> Waterfall["Free-Tier AI Waterfall (Groq -> Gemini Flash -> Deterministic Fallback)"]
    Waterfall --> Verify["2-Stage Verification (Numeric Sanity + Real Model JSON Check)"]
    Verify --> GlossaryTrans["Glossary-Protected Translation + Cache"]
    GlossaryTrans --> Mongo["MongoDB (User, Reading, Quota, HoroscopeCache, AnalyticsCache)"]
    Mongo --> Pages
```

---

## 3. Core Integration Contracts

### 3.1 Free-Tier AI Provider Waterfall (`src/lib/ai.ts`)
Replace single-model static strings with **task tiers** (`"reasoning" | "fast" | "verification" | "vision"`):

| Tier | Primary (Free Tier) | Secondary Free Fallback | Final Zero-Cost Fallback |
|---|---|---|---|
| `reasoning` | Groq `openai/gpt-oss-120b` (or xAI `grok-2-latest` if xAI key) | Gemini `gemini-2.5-flash` | Deterministic localized report ([birth-chart-report.ts](file:///d:/Operations/Personal/ZodiacSense/src/lib/vedic/reports/birth-chart-report.ts)) |
| `fast` | Groq `llama-3.3-70b-versatile` | Gemini `gemini-2.5-flash` | Deterministic plain-language template |
| `verification` | Groq `llama-3.3-70b-versatile` | Gemini `gemini-2.5-flash` | Deterministic regex/JSON sanity validator |
| `vision` | Gemini `gemini-2.5-flash` (or xAI `grok-2-vision-latest`) | OpenRouter/Groq vision (if enabled) | Guided retry + MediaPipe geometric summary |

### 3.2 Structured Plain + Classical Output Contract
To ensure **both** effortless plain-language UX and verifiable accuracy, AI prompts for Birth Chart, Marriage Bichar, Horoscope, and Palm Reading should output structured JSON (validated via Zod) or strictly delimited sections containing:
1. `plainSummary`: `{ headline, trafficLight: 'green' | 'yellow' | 'red', lifeAreas: [...], doList: [...], avoidList: [...], freeRemedy, spokenScript }`
2. `classicalDetails`: `{ analysisMarkdown }` (Layer 3 expandable & PDF export)

> Generating `spokenScript` cleanly in the response makes 1-tap `window.speechSynthesis` narration natural, warm, and punctuation-paced in `en-IN`, `hi-IN`, and `bn-IN` without reading Markdown symbols (`#`, `*`, `|`) aloud!

### 3.3 MongoDB Schemas & Indexes
1. **`Reading` (`src/models/Reading.ts`):**
   - Add compound index `{ userId: 1, type: 1, createdAt: -1 }`.
   - Store `metadata.translations: Record<string, string>` so `useLiveTranslation` persists translated text on first language toggle.
   - Store `metadata.verification: { status: 'verified' | 'corrected' | 'skipped', issues: string[] }`.
2. **`Quota` (`src/models/Quota.ts`):**
   - Align `date` calculation across all services to configurable app timezone (`Asia/Kolkata` default or user locale), and use atomic `findOneAndUpdate` with `$lt: limit` guard + automatic `$inc: -1` rollback helper.
3. **`User` (`src/models/User.ts`):**
   - Add `birthDetails.timeUnknown?: boolean`, `birthDetails.timezone?: string`, and `analyticsCache?: { summaryByLang: Record<string, string>, lastReadingId: string, readingCount: number, updatedAt: Date }`.
4. **`HoroscopeCache` (new collection with MongoDB TTL index):**
   - Key: `{ rashi, timeframe, periodKey, language }` for generic Rashi horoscopes (TTL `24h` daily, `7d` weekly, `30d` monthly) — cuts repeated generic Horoscope LLM calls by >90%.

### 3.4 Environment & Security Contract (`src/lib/env.ts`)
- **Required in Production (`NODE_ENV === 'production'`):**
  - `MONGODB_URI`
  - `NEXTAUTH_SECRET` (throw boot/request error if missing; remove hardcoded `'fallback_secret_zodiacsense'`)
  - `NEXTAUTH_URL`
  - At least one AI key: `GROK_API_KEY` (Groq `gsk_*` or xAI) or `GEMINI_API_KEY`
- **Optional:**
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (gate Google OAuth button via `app.config.json` / env presence)
  - `GOOGLE_TRANSLATE_API_KEY` (optional official translation upgrade over `google-translate-api-x`)

### 3.5 PDF Export & Asset Optimization
- **PDF Export (`AstrologyReport.tsx` & `marriage-bichar/page.tsx`):** Use `jspdf` + `html2canvas` (already in `package.json`) to render a clean, printable **Plain Summary + Vedic Chart PDF** containing the user's Layer 1 summary + Layer 3 chart table.
- **Asset Pruning:** Remove unused `astronomia`, `celestine`, and `src/types/astronomia.d.ts`; convert `public/*.png` assets to WebP/AVIF; provide `public/bg-poster.jpg` and disable auto-playing video when `prefers-reduced-motion: reduce` is enabled.
