# Orb

Orb reads Nigerian driver and vehicle documents with Gemini, checks them with plain code, and sends anything doubtful to a human reviewer.

**[Video walkthrough](https://drive.google.com/file/d/1BWkeItqJxZmZ9VT6qxOvbqZEYjkTQPnB/view?usp=sharing)** · The hosted demo is currently offline, so use the video or [run it locally](#local-setup).

---

## The Problem

Companies like Wheelers and Bux spend a lot of time onboarding drivers, time taken away from their core business. Orb exists to cut that time and, where possible, eliminate it: it reads each driver's documents, runs the checks automatically, and tells staff in plain language what needs a closer look.

---

## System Architecture

```mermaid
flowchart LR
    A[Applicant<br/>onboarding link] --> W[Next.js web app]
    S[Staff reviewer] --> W
    W -- "/api/* proxy" --> API[Fastify API]
    API -- document image --> G[Gemini]
    G -- "typed fields + confidence" --> API
    API --> R["Rules engine<br/>(packages/rules)"]
    API <--> K["KYC provider<br/>(stub or live)"]
    API <--> ST[("Storage<br/>memory, disk or GCS")]
    R -- all checks pass --> P[precheck_passed]
    R -- any warning or fail --> Q[in_review]
    P --> D[Staff decision:<br/>cleared, needs_fix, rejected]
    Q --> D
```

### Key engineering decisions

- **AI reads, code decides, humans handle flagged cases.** Gemini only extracts fields. Verification checks are deterministic functions with no network or AI calls, so each result can be unit tested and explained. The trade-off is that every new kind of check has to be written as code.
- **No database yet.** Applications are saved as a single JSON snapshot next to the documents. This keeps setup small, but only one API instance can run, because two would overwrite each other's state.
- **The browser talks to one origin.** Next.js proxies `/api/*` to the API, and Gemini and KYC keys stay on the API. The cost is an extra network hop, and the web build needs `API_ORIGIN`.
- **External services can be swapped for stubs.** The app runs without Gemini, Cloud Storage or a KYC account. Simulated registry matches are labelled as simulated in the check results.

Each business (`wheelers`, `bux`) has its own required documents and thresholds in `packages/config`. See [docs/architecture.md](docs/architecture.md) for more detail.

---

## Tech Stack

| Layer    | Tools                                                           |
| :------- | :-------------------------------------------------------------- |
| Frontend | Next.js 15 (App Router), React 19, Tailwind CSS                 |
| Backend  | Node.js, Fastify 5, TypeScript (strict)                         |
| AI/Data  | Gemini via the Google GenAI SDK, Zod-validated business configs |
| Infra    | Google Cloud Run, Cloud Build, Cloud Storage, GitHub Actions    |
| Testing  | Vitest, Playwright (browser journey)                            |

---

## Local Setup

You need Node.js 22 or newer and pnpm (`corepack enable`). No API keys are needed for stub mode.

```bash
git clone https://github.com/DanonymousCoder/Orb.git
cd Orb
pnpm install
cp .env.example .env
pnpm -r --filter "./packages/*" run build
API_MODE=stub pnpm dev
```

- Web app: [http://localhost:3000](http://localhost:3000)
- Staff sign-in: [http://localhost:3000/signin](http://localhost:3000/signin), using `STAFF_EMAIL` and `STAFF_PASSWORD` from `.env`
- API health check: [http://localhost:3001/health](http://localhost:3001/health)

To try the full flow, sign in, create an application in the review queue, then open its onboarding link as the applicant. Stub mode uses fixed extraction results and keeps data in memory, so it is lost on restart.

### Configuration

[`.env.example`](.env.example) lists every variable. For real extraction, set `API_MODE=live` and `GEMINI_API_KEY`, and either configure `STORAGE_BUCKET` or set `STORAGE_MODE=file` with `DATA_DIR`.

Key environment variables:

- `API_ORIGIN`: **Required in production.** Next.js rewrites proxy browser requests from `/api/*` on the web origin to this destination API origin (e.g., `https://api.orb.ng` in production, or `http://localhost:3001` in local development). If `API_ORIGIN` is missing when building for production (`NODE_ENV=production`), the Next.js build will fail with a clear explanatory error.
- `SESSION_SECRET`: Signs staff sessions (API only). In production the API refuses to start without a private value of at least 32 characters. Sessions last 12 hours.
- Staff roles: `Viewer` and `Auditor` are read-only, `Admin` may also wipe data with `scripts/reset-data`, and any other role reviews applications. Signing out ends the session on the server.
- `TRUST_PROXY_HOPS`: Number of reverse proxies in front of the API, used to find the client address for rate limits.
- `STORAGE_MODE` / `DATA_DIR`: `file` keeps documents and applications on local disk; a configured bucket does the same in Cloud Storage. Run a single API instance (set Cloud Run max instances to 1), because applications are saved as one snapshot, not in a database.
- `RATE_LIMIT_*`: Optional overrides for rate limiting (`RATE_LIMIT_LOGIN_MAX`, `RATE_LIMIT_VALIDATE_MAX`, etc.).
- `API_MODE`: `stub` for deterministic in-memory fixtures; `live` for Gemini extraction.

### Demo Mode (Non-Restarting)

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

| Command              | Action                                                                             |
| :------------------- | :--------------------------------------------------------------------------------- |
| `pnpm demo`          | Builds everything and runs API (node) + Web (next start)                           |
| `pnpm run build`     | Compiles all packages and applications                                             |
| `pnpm run test`      | Runs all Vitest test suites (pure rule tests and config tests)                     |
| `pnpm run test:e2e`  | Browser journey (needs Chrome and a build with `API_ORIGIN=http://localhost:3911`) |
| `pnpm run test:set`  | Runs batch verification test set (`scripts/run-test-set`)                          |
| `pnpm run typecheck` | Runs strict TypeScript typechecks across the entire repository                     |
| `pnpm run lint`      | Lints all code using ESLint flat config                                            |
| `pnpm run format`    | Verifies formatting with Prettier                                                  |

---

## Security & Confidentiality Rules

> [!CAUTION]
> **NEVER commit real documents, real Nigerian ID numbers (NIN, BVN, driver licence numbers), or real applicant selfies into source control.**
> All real documents and the `/sample-docs/` folder are strictly excluded in `.gitignore`.
>
> **API Keys:** All sensitive API keys (e.g. `GEMINI_API_KEY`, `KYC_API_KEY`, `SESSION_SECRET`) reside **exclusively in `apps/api`** and are never exposed to the web frontend client.

## Data Protection

Orb is the data processor for each business it checks documents for. Applicants must accept a versioned privacy notice (`packages/shared/src/privacy-notice.ts`) before they can upload anything, and the acceptance is recorded in the audit log. The DPA, DPIA, retention schedule and cross-border transfer basis are drafts in [docs/privacy/](docs/privacy/README.md). **No real driver document may be processed until a lawyer has reviewed them and the DPA is signed.**
