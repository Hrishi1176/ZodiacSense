<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Single Source of Truth (`docs/`)

All roadmap, architecture, accuracy rules, plain-language UX standards, free-tier AI guidelines, agent skills, and `development` → `main` PR testing requirements live in `docs/`:

- **Start here:** [docs/README.md](docs/README.md)
- **Top Accuracy + Everyday Plain-Language UX Plan:** [docs/ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md](docs/ACCURACY_AND_PLAIN_LANGUAGE_PLAN.md)
- **End-to-End Architecture & Integration:** [docs/ARCHITECTURE_AND_INTEGRATION.md](docs/ARCHITECTURE_AND_INTEGRATION.md)
- **Phased Delivery Roadmap:** [docs/ROADMAP.md](docs/ROADMAP.md)
- **Pre-Merge Test Cases & PR Gate (`development` → `main`):** [docs/TESTING_AND_PR_GATES.md](docs/TESTING_AND_PR_GATES.md)
- **Domain Agent Skills:** [docs/skills/README.md](docs/skills/README.md)
  - [astrology-accuracy](docs/skills/astrology-accuracy/SKILL.md)
  - [plain-language-accessibility](docs/skills/plain-language-accessibility/SKILL.md)
  - [free-ai-efficiency](docs/skills/free-ai-efficiency/SKILL.md)
  - [pr-verification-gate](docs/skills/pr-verification-gate/SKILL.md)
