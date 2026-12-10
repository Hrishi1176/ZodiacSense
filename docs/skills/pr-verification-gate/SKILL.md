---
name: pr-verification-gate
description: Mandatory verification checklist and automated test suite requirements before opening or merging a Pull Request from development into main.
---

# Skill: PR Verification & Merge Gate (`development` → `main`)

## Mandatory Pre-PR Local Checks
Before pushing to `development` or opening a Pull Request to `main`, run and verify **all** gates pass with zero errors:

1. `npm run typecheck` (`tsc --noEmit`) → **0 errors**
2. `npm run lint` (`eslint`) → **0 errors**
3. `npm run test:contracts` → i18n key parity (`en`/`hi`/`bn`), `vedicKnowledge.json` integrity, prompt variable contracts, `app.config.json` quota coverage
4. `npm run test:unit` → Golden Swiss Ephemeris charts, historical TZ/DST, Shadbala, Yogas, Doshas, Ashtakoot, Muhurta, Gochara, Palm metrics, RAG, AI/Verify/Translation utilities
5. `npm run test:api` → Auth `401` guards, `400` validation without quota burn, `429` limits, rollback on `500`, IDOR `404`, caching hits
6. `npm run build` → Next.js 16 production build succeeds (`sweph` prebuilds traced cleanly)
7. `npm run test:e2e` → Playwright production smoke tests across all routes & mobile/desktop viewports

## CI & Branch Rules
- Pull Requests into `main` must originate from `development` (or `hotfix/*`).
- All 4 CI jobs in `.github/workflows/pr-main-gate.yml` must report green before merging into `main`.
- Never bypass failing lint, typecheck, or unit tests with `eslint-disable` / `|| true` / relaxed assertions.
