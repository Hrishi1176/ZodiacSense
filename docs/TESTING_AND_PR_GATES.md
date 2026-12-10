# Pre-Merge Test Cases & CI/CD Quality Gate (`development` → `main`)

> **Policy:** Every Pull Request from `development` into `main` must automatically execute and pass **Suites A, B, C, and D** before merge is allowed.

---

## 1. Test Tooling Setup (Next.js 16 Compatible)
Per Next.js 16 official documentation ([node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md](file:///d:/Operations/Personal/ZodiacSense/node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md) and [playwright.md](file:///d:/Operations/Personal/ZodiacSense/node_modules/next/dist/docs/01-app/02-guides/testing/playwright.md)):
- **Unit, Contract & API Integration:** `vitest` + `@vitejs/plugin-react` + `vite-tsconfig-paths` (resolves `@/*` path aliases) + `jsdom` + `@testing-library/react`
- **E2E Browser Tests:** `@playwright/test` against `npm run build && npm run start`

Recommended `package.json` scripts:
```json
{
  "scripts": {
    "lint": "eslint",
    "typecheck": "tsc --noEmit",
    "test:contracts": "vitest run tests/contracts",
    "test:unit": "vitest run tests/unit",
    "test:api": "vitest run tests/api",
    "test": "vitest run",
    "test:e2e": "playwright test"
  }
}
```

---

## 2. Suite A — Static, Lint & Configuration Contract Tests (`test:contracts`)

| Test ID | Target | Pass Criteria |
|---|---|---|
| `T-STAT-01` | TypeScript | `npx tsc --noEmit` exits `0` with 0 errors. |
| `T-STAT-02` | ESLint | `npm run lint` exits `0` with 0 errors (`scripts/*.cjs` properly handled in `eslint.config.mjs`). |
| `T-CFG-01` | i18n Key Parity | `src/locales/en/common.json`, `hi/common.json`, and `bn/common.json` have identical top-level and nested key sets and zero empty values. |
| `T-CFG-02` | Vedic Knowledge DB | `src/data/vedicKnowledge.json` parses cleanly; every entry has non-empty `tags`, `weight` in `1..5`, no tag >60 chars (blocks broken sentence tags), and no `"1th/2th/3th"` typos. |
| `T-CFG-03` | Prompt Templates | Every `{{placeholder}}` in `src/config/prompts/*.prompt.json` matches an explicit route-injected variable key; prompt tiers exist in AI model registry. |
| `T-CFG-04` | Quota Config | `src/config/app.config.json` explicitly defines all `ServiceType` keys (`palm_reading`, `birth_chart`, `marriage_bichar`, `chatbot`, `horoscope_daily`, `horoscope_weekly`, `horoscope_monthly`, `horoscope_yearly`, `horoscope_custom`) as positive integers. |

---

## 3. Suite B — Accuracy, Plain-Language & Core Logic Unit Tests (`test:unit`)
*(Pure deterministic tests — no DB or external AI network calls; executes in <5 seconds)*

| Test ID | Module | Assertions |
|---|---|---|
| `T-TZ-01` | `geocode.ts` | South Asia boundaries map cleanly: Kolkata (`+330`), Dhaka (`+360`), Kathmandu (`+345`), Karachi (`+300`) — Dhaka & Kathmandu must NOT default to IST. |
| `T-TZ-02` | `geocode.ts` | Historical DST offsets resolve accurately for birth date/time: New York Jan (`-300` EST) vs Jul (`-240` EDT); London Jan (`0` GMT) vs Jul (`+60` BST). |
| `T-EPH-01` | `ephemeris.ts` | Golden historical charts (Steve Jobs, Albert Einstein, Indira Gandhi, Swami Vivekananda, A. P. J. Abdul Kalam): verify **exact** Ascendant sign, Sun sign, Moon sign, Nakshatra & Pada, and Lahiri Ayanamsha (`±0.05°`). |
| `T-EPH-02` | `ephemeris.ts` | Invariants: `normDeg(ketu.longitude - rahu.longitude) === 180° ± 0.001°`; Sun & Moon `isRetrograde === false`; UTC midnight rollover computes local Vedic sunrise Vara properly. |
| `T-DASH-01` | `ephemeris.ts` | Vimshottari Dasha balance + 9 Mahadashas sum to 120yr schedule; historical charts >120yr (1863/1879) never crash or return bogus `timeline[0]` end dates. |
| `T-SHAD-01` | `planet-strength.ts` | Exalted Mercury (`Virgo 15°`, 1st House) computes `isShadbalaAdequate === true` (`>= 7.0` Rupas); Debilitated Saturn (`Aries 20°`, 6th House) scores `< 5.0` Rupas. |
| `T-SHAD-02` | `planet-strength.ts` | Combustion & Cazimi: `<1°` → `isCazimi=true, isCombust=false`; `5°` → `severelyCombust=true`; Sun/Rahu/Ketu never combust; retrograde Venus/Mercury tighter orbs honored. |
| `T-DIV-01` | `divisional-charts.ts` | D1, D2, D3, D4, D7, D9, D10, D12, D60 + Vargottama + Pushkara match BPHS tables at boundary degrees (`0°`, `3°20'`, `14°59'`, `29°59'`). |
| `T-YOGA-01` | `chart-analysis.ts` | Positive & negative cases: Pancha Mahapurusha, Gaja Kesari, Budhaditya (suppressed when combust), Saraswati (strength guard), Dharma-Karmadhipati (Sambandha/Yogakaraka), Neechabhanga, Parivartana, Vipareeta Raja. |
| `T-YOGA-02` | `chart-analysis.ts` | Dynamic ratings (`career`, `wealth`, `marriage`, `health`, `intellect`, `spirituality`) stay in `1..5` and vary by chart (never hardcoded `3`). |
| `T-DOSH-01` | `doshas.ts` | Single Manglik source of truth agrees across chart & dosha outputs; Kaal Sarp checks all 12 axes and returns `present=false` when 1 planet breaks the arc; Gandmool `present=false` has `cancellation=[]`. |
| `T-ASHT-01` | `ashtakoot.ts` | Verified Moon sign/Nakshatra pairs return exact scores per Koota (`<= 36`), Nadi/Bhakoot cancellation rules, and verdict thresholds. |
| `T-MUH-01` | `muhurta.ts` | Rejects Tue/Sat, Rikta/Ashtami/Purnima/Amavasya, Vyatipata/Vaidhriti, Kharmas, and Venus/Jupiter combustion; deterministic on identical reruns. |
| `T-GOCH-01` | `gochara.ts` (new) | Current transits map deterministically to houses `1..12` from user's Rashi (Chandrashtama = Moon in 8th, Sade Sati = Saturn in 12th/1st/2nd). |
| `T-PALM-01` | `palmMetrics.ts` (new) | 21-landmark geometry computes consistent aspect ratio, 2D:4D ratio, and Earth/Air/Fire/Water type classification; rejects invalid/empty landmark arrays. |
| `T-RAG-01` | `rag.ts` | Case-insensitive tag match; `"1st house"` matches reliably; intent expansion (`career`, `marriage`, `wealth`, `health`, `remedy`, `foreign`); clean fallback on empty chart. |
| `T-AI-01` | `ai.ts`, `verify.ts`, `serverTranslate.ts` | `fillTemplate` substitutes all placeholders; Groq vs xAI provider routing selects valid models; `verifyResponse` rejects `'NOT VERIFIED\nISSUE: ...'`, accepts valid JSON `'verified: true'`, never sends `'verification-model'`; `chunkText` respects `<= 4000` chars and preserves Markdown tables. |
| `T-UX-01` | Plain-language formatter | Layer 1 plain summary avoids unexplained Sanskrit terms, includes `spokenScript` free of Markdown symbols (`*`, `#`, `|`), and excludes fear-mongering phrases. |

---

## 4. Suite C — API Route Contract, Security & Quota Integration Tests (`test:api`)
*(Invokes Next.js Route Handlers directly with mocked `getServerSession`, in-memory/mocked MongoDB, and mocked external AI/Nominatim/Translate HTTP calls)*

| Test ID | Endpoints | Assertions |
|---|---|---|
| `T-API-401` | All protected routes (`/api/birth-chart`, `/api/birth-chart/chat`, `/api/marriage-bichar`, `/api/horoscope`, `/api/analyze-palm`, `/api/dashboard`, `/api/translate`, `/api/user/*`, `/api/readings/[id]/feedback`) | Unauthenticated requests return HTTP `401` with 0 DB writes and 0 AI calls. |
| `T-API-400` | `/api/birth-chart`, `/api/marriage-bichar`, `/api/horoscope`, `/api/analyze-palm`, `/api/auth/register`, `/api/translate` | Invalid/missing payload returns HTTP `400` and **does NOT decrement user quota**. |
| `T-API-429` | Quota-gated endpoints | Reached daily quota returns HTTP `429` before AI call; concurrent requests respect atomic `$lt` limit. |
| `T-API-ROLLBACK` | `/api/birth-chart`, `/api/marriage-bichar`, `/api/horoscope`, `/api/analyze-palm` | Simulated AI timeout/500 triggers deterministic fallback or returns error **without burning daily quota**. |
| `T-API-IDOR` | `/api/readings/[id]/feedback`, `/api/birth-chart/chat` | Accessing another user's `readingId` returns HTTP `404` and mutates nothing. |
| `T-API-CACHE` | `/api/dashboard`, `/api/horoscope` | Repeated dashboard loads with unchanged `latestReadingId` and repeated generic horoscopes return cached summary with **0 LLM calls**. |
| `T-API-PALM` | `/api/analyze-palm` | Rejects non-palm/invalid images cleanly (`422`) without charging quota; sends labeled LEFT + RIGHT images with `handMetrics`. |
| `T-API-CHAT` | `/api/birth-chart/chat` | Chatting on a `horoscope` reading enriches context with the user's latest `birth_chart` metadata if present. |

---

## 5. Suite D — Production Build & Playwright E2E Smoke Suite (`next build` + `test:e2e`)
*(Executed against production build `npm run build && npm run start` on `http://localhost:3000`)*

| Test ID | User Flow | Assertions |
|---|---|---|
| `T-E2E-01` | Production Build | `npm run build` exits `0` with `sweph` native prebuilds properly traced. |
| `T-E2E-02` | Home & i18n (`/`, `/hi`, `/bn`) | Zero console/page errors or hydration mismatches; language switch `EN → HI → BN` updates UI copy and `<html lang>`. |
| `T-E2E-03` | Accessibility & Mobile Layout | Theme toggle (`dark`/`light`) persists; `speechSynthesis` listen button renders on results; zero horizontal overflow on mobile (`390×844`) & desktop (`1440×900`). |
| `T-E2E-04` | Auth Guards | Visiting `/dashboard` or `/profile` signed out redirects cleanly without uncaught errors. |
| `T-E2E-05` | Birth Chart & Report Layers | Form submission renders Layer 1 Plain Summary + 🔊 Listen button + `ZodiacWheelChart` / South Indian Grid toggle + Layer 3 expandable Jyotish details + PDF download + Chat follow-up + live language switch via `useLiveTranslation`. |
| `T-E2E-06` | Marriage Bichar | Submitting two partners renders compatibility gauge, Manglik badges, Muhurta date cards, and plain summary. |
| `T-E2E-07` | Horoscope & Palm Reading | Timeframe tabs (`daily`–`yearly`) and Rashi selection work on `/horoscope`; dual image upload activates submission and displays reading + SVG Palm Map on `/palm-reading`. |

---

## 6. GitHub Actions CI Workflow (`.github/workflows/pr-main-gate.yml`)

```yaml
name: PR Quality Gate (development -> main)

on:
  pull_request:
    branches:
      - main
  push:
    branches:
      - development

concurrency:
  group: pr-${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true

jobs:
  branch-policy:
    name: Enforce Source Branch Policy
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - name: Verify PR originates from development (or hotfix/*)
        run: |
          HEAD_REF="${{ github.head_ref }}"
          if [[ "$HEAD_REF" != "development" && "$HEAD_REF" != hotfix/* ]]; then
            echo "Error: Pull requests to main must originate from 'development' or 'hotfix/*', got '$HEAD_REF'."
            exit 1
          fi

  lint-and-typecheck:
    name: Lint, Typecheck & Config Contracts
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run test:contracts

  unit-and-api-tests:
    name: Vedic Engine & API Integration Tests
    runs-on: ubuntu-latest
    needs: lint-and-typecheck
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run test:unit
      - run: npm run test:api

  build-and-e2e:
    name: Production Next.js Build & Playwright E2E
    runs-on: ubuntu-latest
    needs: unit-and-api-tests
    env:
      MONGODB_URI: mongodb://127.0.0.1:27017/zodiacsense_test
      NEXTAUTH_SECRET: ci_test_only_secret_at_least_32_chars_long
      NEXTAUTH_URL: http://localhost:3000
      GROK_API_KEY: gsk_ci_mock_key
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - name: Cache Next.js build
        uses: actions/cache@v4
        with:
          path: ${{ github.workspace }}/.next/cache
          key: ${{ runner.os }}-nextjs-${{ hashFiles('**/package-lock.json') }}-${{ hashFiles('src/**/*', 'next.config.ts') }}
          restore-keys: |
            ${{ runner.os }}-nextjs-${{ hashFiles('**/package-lock.json') }}-
      - run: npm run build
      - run: npx playwright install --with-deps chromium
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 7
```

---

## 7. Required GitHub Branch Protection Settings on `main`
Configure under **GitHub → Settings → Branches → Branch protection rules (`main`)**:
1. **Require a pull request before merging** (approvals as configured).
2. **Require status checks to pass before merging** + **Require branches to be up to date before merging**, selecting:
   - `Enforce Source Branch Policy`
   - `Lint, Typecheck & Config Contracts`
   - `Vedic Engine & API Integration Tests`
   - `Production Next.js Build & Playwright E2E`
3. **Require conversation resolution before merging**.
4. **Block force pushes and branch deletions**; do not allow admin bypass.
