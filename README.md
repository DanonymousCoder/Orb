# Orb

A document verification and fraud prevention platform built specifically for Nigerian fleet and mobility businesses.

---

## Core Principle

> **"AI only reads documents. Code makes every decision. Humans handle flagged cases."**

1. **AI (Gemini Vision via official Google GenAI SDK)** extracts text, dates, numbers, and visual fields from uploaded documents into strictly typed structured records.
2. **Deterministic Code (packages/rules)** executes pure, unit-tested business logic (comparing names across documents, validating plate syntax, verifying expiry dates against warning thresholds, and detecting reused perceptual hashes).
3. **Staff Review Dashboard (apps/web)** receives exceptions, warnings, and mismatch flags with plain-language explanations so human operators make the final call on ambiguous cases.

---

## Monorepo Architecture

```
orb/
├── apps/
│   ├── web/            # Next.js (App Router) + Tailwind CSS (mobile-first upload flow & staff review dashboard)
│   └── api/            # Fastify Node.js service (Cloud Run target: uploads, checks, review decisions, audit log)
├── packages/
│   ├── shared/         # Domain types (Application, Status, CheckResult, ExtractedField) and constants
│   ├── rules/          # Pure deterministic check functions (no AI, no network) + unit test suite
│   └── config/         # Per-business configuration (wheelers, bux) + Zod schema validation & loader
├── docs/               # Architecture diagrams and specifications
├── .env.example        # Environment variable template
├── pnpm-workspace.yaml # pnpm monorepo workspace definition
├── tsconfig.base.json  # Base TypeScript configuration in strict mode
└── README.md
```

---

## Security & Confidentiality Rules

> [!CAUTION]
> **NEVER commit real documents, real Nigerian ID numbers (NIN, BVN, driver licence numbers), or real applicant selfies into source control.**
> All real documents and the `/sample-docs/` folder are strictly excluded in `.gitignore`.
>
> **API Keys:** All sensitive API keys (e.g. `GEMINI_API_KEY`, `KYC_API_KEY`, `SESSION_SECRET`) reside **exclusively in `apps/api`** and are never exposed to the web frontend client.

---

## Getting Started

### Prerequisites

- Node.js >= 22
- `pnpm` >= 10 (`corepack enable` is recommended)

### 1. Installation

```bash
pnpm install
```

### 2. Environment Configuration

Copy the example environment file:

```bash
cp .env.example .env
```

Key environment variables:
- `API_ORIGIN`: **Required in production.** Next.js rewrites proxy browser requests from `/api/*` on the web origin to this destination API origin (e.g., `https://api.orb.ng` in production, or `http://localhost:3001` in local development). If `API_ORIGIN` is missing when building for production (`NODE_ENV=production`), the Next.js build will fail with a clear explanatory error.
- `SESSION_SECRET`: Signs staff sessions (API only). In production the API refuses to start without a private value of at least 32 characters. Sessions last 12 hours.
- Staff roles: `Viewer` and `Auditor` are read-only, `Admin` may also wipe data with `scripts/reset-data`, and any other role reviews applications. Signing out ends the session on the server.
- `TRUST_PROXY_HOPS`: Number of reverse proxies in front of the API, used to find the client address for rate limits.
- `STORAGE_MODE` / `DATA_DIR`: `file` keeps documents and applications on local disk; a configured bucket does the same in Cloud Storage. Run a single API instance (set Cloud Run max instances to 1), because applications are saved as one snapshot, not in a database.
- `RATE_LIMIT_*`: Optional overrides for rate limiting (`RATE_LIMIT_LOGIN_MAX`, `RATE_LIMIT_VALIDATE_MAX`, etc.).
- `API_MODE`: `stub` for deterministic in-memory fixtures; `live` for Google Cloud Storage and Gemini Vision extraction.

### 3. Development Server

Run both the Web application (`apps/web` on port 3000) and the Fastify API (`apps/api` on port 3001) concurrently in watch mode:

```bash
pnpm run dev
```

- Web App: [http://localhost:3000](http://localhost:3000)
- Staff Review Queue: [http://localhost:3000/review](http://localhost:3000/review)
- Fastify Health Check: [http://localhost:3001/health](http://localhost:3001/health)

### 4. Demo Mode (Non-Restarting)

For live demos, pitch presentations, or production-like stability without file watchers restarting servers:

```bash
API_ORIGIN=http://localhost:3001 pnpm demo
```

The web production build needs `API_ORIGIN`; the same applies to `pnpm run build`.

This compiles every package and application, starts the API service directly with Node (`node dist/index.js`), and runs the web app with `next start`. File saves will never restart the server or discard in-memory session and review state.

---

## Verification Test Set

`sample-docs/manifest.json` (never committed) lists the cases for `pnpm run test:set`:

```json
[
  {
    "businessId": "wheelers",
    "documentType": "hackney_permit",
    "file": "sample-docs/hackney.jpg",
    "supportingDocuments": { "vio_certificate": "sample-docs/vio.jpg" },
    "applicantName": "Name on the documents",
    "vehiclePlateNumber": "ABC123XY",
    "expectedOutcome": "cleared",
    "expectedFlags": []
  }
]
```

Reusing a file across cases is itself reported as image reuse.

---

## Workspace Scripts

| Command              | Action                                                         |
| :------------------- | :------------------------------------------------------------- |
| `pnpm demo`          | Builds everything and runs API (node) + Web (next start)       |
| `pnpm run build`     | Compiles all packages and applications                         |
| `pnpm run test`      | Runs all Vitest test suites (pure rule tests and config tests) |
| `pnpm run test:e2e`  | Browser journey (needs Chrome and a build with `API_ORIGIN=http://localhost:3911`) |
| `pnpm run test:set`  | Runs batch verification test set (`scripts/run-test-set`)      |
| `pnpm run typecheck` | Runs strict TypeScript typechecks across the entire repository |
| `pnpm run lint`      | Lints all code using ESLint flat config                        |
| `pnpm run format`    | Verifies formatting with Prettier                              |
