# Blinkera quality audit baseline

Recorded on 27 December 2026 before implementation, at commit `de8cc34` on `main`. The only pre-existing uncommitted file was the untracked `frontend/src/app/[locale]/register/image.png`.

The user's screenshots were taken against the Next.js development server. The measurements below use the existing production build of the same commit on `http://localhost:3100`, with a temporary local authentication secret because production mode rejects the default development secret. The NestJS API was not running locally, so the frontend used its existing direct-database fallback.

## Baseline checks

| Check | Command | Result |
|---|---|---|
| Frontend production build | Existing build of `pnpm run build:web` from the same commit | Succeeded previously; used for baseline Lighthouse |
| API production build | `pnpm run build:api` | Passed |
| Type checking | `pnpm run typecheck` | Failed: 9 errors |
| Linting | `pnpm run lint` | Passed: 0 errors, 1 warning |
| Unit and integration tests | `pnpm exec vitest run` | Failed: 288 passed, 3 failed, 5 skipped, plus 2 crashed test workers |
| API tests | `pnpm --filter @blinkera/api test` | Failed: 71 passed, 1 failed |
| End-to-end tests | Playwright, default configuration | 1 passed, 9 failed, 4 skipped; failures caused by missing Playwright browser binary |
| End-to-end tests with installed Chrome | Same tests, temporary configuration using Chrome | 10 passed, 4 skipped |
| Dependency audit | `pnpm audit --json` | 2 critical, 5 high, 4 moderate, 1 low advisory |

### Pre-existing failures

- Type checking: four root-test errors are missing `@/` path mappings for frontend modules imported by tests; `tests/conversation-roles.integration.test.ts` omits a required email subject; four errors in `tests/egypt-geographic-matching.test.ts` concern `EcoData` types. The root command stops before recursive package checks when the root check fails.
- Lint: unused `logReq` in `shared/domain/src/conversational-discovery.ts:1838`.
- `tests/ai-intelligence-golden.test.ts`: discovery blueprint pipeline remained in `NEEDS_CLARIFICATION`.
- `tests/ai-project-analysis.test.ts`: expected `unavailable`, received `ok`, for an unwired OpenAI adapter.
- `tests/projects.test.ts`: Arabic deterministic requirement did not contain the expected brand name.
- Vitest workers exited unexpectedly while running `tests/idor.integration.test.ts` and `tests/blueprint-project.integration.test.ts`.
- `backend/src/opportunities/opportunities.service.test.ts`: actual requirement contained an additional `dependsOn: []` field.
- Four E2E tests were skipped because authenticated test credentials or storage state were not supplied.

### Dependency advisories

| Severity | Package | Dependency path | Fixed version |
|---|---|---|---|
| Critical | cross-spawn 7.0.6 | ESLint | 7.1.0 |
| Critical | vite 8.3.6 | Vitest | 8.3.7 |
| High | cross-spawn 7.0.6 (two advisories) | ESLint | 7.1.1 |
| High | minimatch 11.0.4 | ESLint configuration | 11.0.7 |
| High | ws 8.22.1 | Vitest → jsdom | 8.23.0 |
| High | parse5 7.3.0 | Vitest → jsdom | 8.1.1 |
| Moderate | minimatch 11.0.4 (two advisories) | ESLint configuration | 11.0.8 |
| Moderate | semver 7.8.5 | Worker → BullMQ | 7.8.6 |
| Moderate | cron-parser 4.9.0 | Worker → BullMQ | 5.10.1 |
| Low | internal `ai` workspace | Name collision with the Vercel AI SDK package | Not applicable to the internal workspace |

## Baseline Lighthouse

Lighthouse 12.8.2, one run per route and device. These are laboratory measurements. INP and 75th-percentile real-user data were not available; TBT is the laboratory proxy for main-thread blocking.

| Route | Session | Device | Performance | Accessibility | Best Practices | SEO | FCP ms | LCP ms | TBT ms | CLS | TTFB ms |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| /en/account → /en/projects | customer | mobile | 97 | 96 | 96 | 92 | 1456 | 2198 | 135 | 0.000 | 24 |
| /en/discover | customer | mobile | 90 | 100 | 100 | 92 | 1005 | 1669 | 416 | 0.000 | 36 |
| /en/messages | customer | mobile | 88 | 90 | 100 | 61 | 985 | 1999 | 447 | 0.005 | 30 |
| /en/notifications | customer | desktop | 100 | 94 | 100 | 92 | 279 | 422 | 0 | 0.004 | 30 |
| /en/notifications | customer | mobile | 91 | 94 | 100 | 92 | 1002 | 1592 | 369 | 0.000 | 35 |
| /en/projects | customer | desktop | 99 | 96 | 100 | 92 | 390 | 878 | 6 | 0.004 | 32 |
| /en/projects | customer | mobile | 84 | 96 | 96 | 92 | 1530 | 4219 | 143 | 0.000 | 29 |
| /en/admin | platform | mobile | 90 | 96 | 100 | 61 | 1016 | 1694 | 385 | 0.000 | 39 |
| /en/provider/workspace → /en/provider/workspace/overview | provider | mobile | 61 | 100 | 96 | 92 | 1489 | 4083 | 1167 | 0.000 | 87 |
| /ar | public | mobile | 84 | 100 | 100 | 92 | 1523 | 3670 | 253 | 0.002 | 16 |
| /en/how-it-works | public | mobile | 83 | 99 | 100 | 92 | 1368 | 4047 | 204 | 0.002 | 55 |
| /en/providers → /en/login | public | mobile | 67 | 97 | 100 | 92 | 2669 | 4877 | 430 | 0.043 | 61 |
| /en/register?intent=customer | public | mobile | 77 | 97 | 100 | 100 | 1680 | 4091 | 358 | 0.028 | 58 |
| /en | public | desktop | 99 | 100 | 100 | 92 | 387 | 925 | 30 | 0.001 | 16 |
| /en | public | mobile | 84 | 100 | 100 | 92 | 1392 | 3808 | 246 | 0.002 | 34 |

Lighthouse flagged canonical URLs because the audit server ran on port 3100 while the configured site origin was `localhost:3000`. Private pages blocked by `robots.txt` scored 61 for SEO. Anonymous `/en/providers` redirected to login, and the buyer `/en/account` redirected to `/en/projects`.

## Baseline bundle measurements

Existing production build: `frontend/.next/diagnostics/route-bundle-stats.json`. Gzip values were calculated locally from the chunk files.

| Route | First-load JS | Approx. gzip |
|---|---:|---:|
| `/[locale]` | 671 KB | 205 KB |
| `/[locale]/account` | 684 KB | 207 KB |
| `/[locale]/projects` | 684 KB | 207 KB |
| `/[locale]/notifications` | 733 KB | 220 KB |
| `/[locale]/messages` | 787 KB | 232 KB |
| `/[locale]/register` | 675 KB | 206 KB |
| `/[locale]/platform` (largest) | 1,148 KB | 338 KB |

- The homepage loads two render-blocking stylesheets: 424,304 bytes (53.5 KB gzip) and 25,942 bytes (5.3 KB gzip).
- Prerendered homepage HTML: `/en` 238 KB (61 KB gzip), `/ar` 287 KB (70 KB gzip). Removing script tags leaves only about 28–30 KB.
- 60 of 258 frontend TS/TSX files declare `'use client'`; 178 files are TSX. Most pages are server components.
- The frontend database pool is reused globally with a maximum of 10 connections (`database/src/index.ts:10-29`).


## Prioritized security risks

No confirmed P0 was identified. The following findings came from static review.

| ID | Priority | Confidence | Finding |
| --- | --- | --- | --- |
| F01 | P1 | High | AI document and memory server actions do not authenticate the caller |
| F02 | P1 | High | Generic project transition bypasses the buyer service-fee gate |
| F03 | P1 | High | Provider proposal drafts are shared across providers and reveal the buyer budget |
| F04 | P1 | High | Failed Stripe webhook processing is not retried |
| F05 | P1 | High | Stripe payment state updates are nontransactional and can lose or revoke entitlements |
| F06 | P1 | High | Duplicate Stripe charges are possible; superseded payments remain payable |
| F07 | P1 | High | Authentication server actions bypass rate limits |
| F08 | P1 | High | Production email delivery stores plaintext OTPs and reset links |
| F09 | P2 | High | Former organization members can still run buyer AI assistance |
| F10 | P2 | High | Stripe fulfillment does not verify amount, currency, object binding or mode |
| F11 | P2 | High | Refund and dispute events do not update entitlements |
| F12 | P2 | High | Legacy sandbox payments and refunds remain available in production |
| F13 | P2 | High | Direct Better Auth organization endpoints bypass application role policy |
| F14 | P2 | High | Realtime stream exposes presence and metadata too broadly and retains stale access |
| F15 | P2 | High | Uploads are validated late, can overwrite each other, and fail silently |
| F16 | P2 | Medium | Message attachments and avatars are served inline without content verification |
| F17 | P2 | Medium | Local filesystem attachment storage is unsuitable for serverless or multi-instance deployment |
| F18 | P2 | High | Global browser security headers are missing |
| F19 | P2 | Medium | CSRF protection is inconsistent across cookie-authenticated mutations |
| F20 | P2 | High | Rate limits are per-process and absent from several costly or anonymous operations |
| F21 | P2 | High | Several external calls lack complete timeouts |
| F22 | P2 | High | Ambiguous NestJS project-creation failures cause a second direct write |
| F23 | P2 | High | AI background runs can execute twice or remain stuck |
| F24 | P2 | High | Database error logs can contain sensitive query parameters |
| F25 | P2 | High | Observability lacks correlation, metrics and a reliable readiness signal |
| F26 | P2 | Medium | Python NLP analysis and retraining endpoints are unauthenticated |
| F27 | P2 | Medium | Production configuration permits Mailtrap sandbox delivery and HTTP auth URLs |
| F28 | P3 | High | Provider subscription period starts when the invoice is created |
| F29 | P3 | High | Pricing-rule version changes are not atomic |
| F30 | P3 | High | Money conversion lacks safe-integer bounds |
| F31 | P3 | Medium | AI feedback redirect destination is not validated |
| F32 | P3 | High | Message assistant sends the Gemini key in the URL and mixes instructions with user content |
| F33 | P3 | High | Invalid AI configuration silently switches to deterministic development mode |
| F34 | P3 | High | Support tickets can link to unverified entities and are created without a transaction |
| F35 | P3 | High | Avatar access persists through historical messages |
| F36 | P3 | High | Organization creation can change an existing customer organization into a provider |
| F37 | P3 | High | Registration reveals existing accounts; emails and reset tokens appear in URLs |
| F38 | P3 | High | NestJS API documentation and detailed health information are public |
| F39 | P3 | High | Provider file encryption can depend on the authentication secret |
| F40 | P3 | High | Platform role changes and some other sensitive events lack audit records |
| F41 | P3 | High | Marking a conversation read performs sequential queries for every message |
| F42 | P3 | High | AI research and feedback actions have incomplete authorization and input checks |

## Prioritized frontend risks

- P1: unread-message badges load complete message histories; read receipts perform one query per message.
- P1: repeated session and identity queries; every page sends the full translation catalog.
- P1: all routes inherit homepage metadata, and private routes are marked indexable.
- P1: low-contrast sidebar text, keyboard-inaccessible conversation rows, and a mobile drawer without focus management.
- P2: large global CSS, incorrect logo preloading, notification fetch races, missing recording cleanup, and missing external-request timeouts.

The inventory below records the source state before changes. Its introductory note refers to the static discovery pass; the executed checks are recorded above.

---

# Blinkera baseline: architecture, routes, and technical risks

Audit date: 27 December 2026. Source: `D:\Blinkera`, branch `main`, commit `de8cc34`. The only untracked file was `frontend/src/app/[locale]/register/image.png`. This was a read-only static audit. No tests, builds, migrations, or database operations were run, and no security finding was exercised against a running service.

Evidence comes from source code and the existing `frontend/.next` production build from 27 December 2026. Statements about runtime behavior, deployed infrastructure, and external provider configuration are marked as unknown where the repository does not establish them. Paths are relative to `D:\Blinkera`.

## 1. Architecture overview

### 1.1 Frameworks, versions, and package manager

Blinkera is a private pnpm monorepo pinned to `pnpm@10.26.2` (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`). The local Node runtime is v24.15.0. TypeScript is strict, version 5.9.3.

| Area | Packages and installed versions |
|---|---|
| Web | Next.js 16.4.5 (App Router, Turbopack), React and React DOM 19.3.1, next-intl 4.16.2, Tailwind CSS 4.3.5 |
| API | NestJS 11.2.12 on Express, Swagger 11.4.8 |
| Persistence | Drizzle ORM 0.45.4, drizzle-kit 0.31.11, postgres.js 4.0.0; PostgreSQL 18 in local Docker Compose |
| Identity | Better Auth 1.7.18, google-auth-library 11.4.1 |
| Validation | Zod 4.6.7 |
| AI and jobs | @google/genai 3.7.0, BullMQ 5.81.5, Redis 8 locally, separate Python FastAPI/Uvicorn service |
| Payments and email | Stripe 23.2.0, @stripe/stripe-js 10.5.0, @stripe/react-stripe-js 8.0.0, Nodemailer 10.6.3, Mailtrap 6.2.1, Resend over HTTP |
| UI | Heroicons 2.2.0, Lucide 1.87.0, Recharts 3.11.3, Sonner 2.0.8 |
| Quality | Vitest 5.1.0, PGlite, Playwright 1.57.0, @axe-core/playwright 4.10.2, ESLint 9 |

Workspaces: `frontend/` (`@blinkera/web`), `backend/` (`@blinkera/api`), `ai/`, `database/`, and `shared/auth`, `shared/config`, `shared/contracts`, `shared/domain`, `shared/worker`. Next transpiles the internal packages (`frontend/next.config.mjs`).

The documented target is Next.js web + NestJS API + worker. The current implementation is a partial migration. Next.js acts as a backend-for-frontend and reads and writes PostgreSQL directly. `frontend/src/lib/server/marketplace-api.ts` forwards session cookies to NestJS for migrated operations; many pages fall back to direct database queries when Nest is disabled or unavailable. The public Nest health response lists migrated domains and reports `marketplaceApi.status` as `partial` (`backend/src/health/health.controller.ts:44-80`).

### 1.2 Entry points

| Process | Entry point | Commands |
|---|---|---|
| Web | `frontend/src/app/layout.tsx`, `frontend/src/app/[locale]/layout.tsx`, `frontend/src/proxy.ts` | `pnpm dev`, `pnpm build:web`, `pnpm start` |
| API | `backend/src/main.ts` → `backend/src/bootstrap.ts` → `backend/src/app.module.ts` | `pnpm dev:api`, `pnpm build:api`, `pnpm start:api`; production start still uses `tsx src/main.ts` |
| Worker | `shared/worker/src/index.ts` | `pnpm worker`, `pnpm worker:smoke` |
| NLP | `ai/python/app/main.py` | `pnpm nlp:dev`, `pnpm nlp:train` |
| Local services | `docker-compose.yml` | PostgreSQL, Redis, and NLP, bound to `127.0.0.1` |

### 1.3 Routing and localization

- Locales are `en` (default) and `ar` (right-to-left). Every page is under `frontend/src/app/[locale]/`, and `frontend/src/i18n/routing.ts` sets `localePrefix: 'always'`.
- `frontend/src/proxy.ts` runs next-intl middleware and stores a discovery handoff cookie when `fromDiscovery` is a UUID. The cookie is HttpOnly, SameSite=Lax, and Secure in production. The proxy does not authenticate users; layouts, pages, actions, and handlers do.
- There are **83** `page.tsx` files and **23** frontend API `route.ts` files. All are present in `frontend/.next/server/app-paths-manifest.json`. There is no separate root `frontend/src/app/page.tsx`; `/` is localized by the proxy.
- No parallel routes, intercepting routes, or route groups were found among the page files.
- Nested layouts enforce access for `admin` (platform ops), `agreements`, `negotiations`, `projects`, and `recommendations` (buyer discovery access), and `opportunities`, `proposals`, and `provider` (provider workspace).
- Other app routes: `/robots.txt`, `/sitemap.xml`, `/icon.png`, `/apple-icon.png`.
- Post-login redirects are restricted by `safePostAuthPath` in `shared/contracts/src/auth.ts:70-100,192-194`.

### 1.4 Shared layouts, navigation, and UI components

- `frontend/src/app/layout.tsx` passes children through. The locale layout renders `<html lang dir>`, the full translation catalog through `NextIntlClientProvider`, `AppToaster`, `MobileExperience`, and `GlobalFlashToasts`.
- `MarketingShell.tsx`: public marketing pages, with `SiteHeader`, `SiteFooter`, and `PublicPageNav`. It reads the dashboard identity on every request.
- `AuthShell.tsx`: sign-in, registration, and some directory pages. `FormMessage` and `FlashToasts` display `error` and `notice` query parameters.
- `DashboardShell.tsx`: server component that reloads identity and builds navigation for buyer, provider, pending provider, operations, CEO, finance, and support. `DashboardSidebarChrome.tsx` provides the desktop sidebar and mobile drawer.
- `provider-ecosystem/EcoFrame.tsx`: guards and frames the newer provider workspace, shared deals, and operations provider management.
- `WorkspaceNotice.tsx`: shared states for unconfigured, unavailable, unverified, missing organization, and anonymous users.
- Reusable UI: `FormField`, `PasswordField`, `OtpCodeInput`, `SubmitButton`, `PageHeader`, `executive/ExecutiveUi`, `DashHero`, `DashStatCard`, `DashStepper`, `DashJourneyRail`, `LoadingSkeleton`, `LanguageSwitcher`, `AccountMenu`. There is no separate component-library package.
- `MobileExperience.tsx` adapts tables for mobile, warns before discarding unsaved changes, and handles pull-to-refresh and offline state.

### 1.5 Global styles and design tokens

`frontend/src/app/globals.css` (5,629 lines) imports Tailwind 4 and `public-pages.css` (2,288 lines). The locale layout also imports `responsive.css` (1,073 lines). Tokens are defined in `@theme` at `globals.css:4`: ink `#0b0b0b`, muted `#5c5c5c`, muted-soft `#8a8a8a`, line `#dde5e1`, canvas `#f4f7f5`, accent `#0f5c4c`, plus success, danger, and warning colors. Many components also use Tailwind utility colors directly. Focus-visible styles exist (`globals.css:180-185`), as do reduced-motion rules (`globals.css:5465`, `responsive.css:989`). Some selectors remove outlines (`globals.css:5101,5115,5443,5461`; `public-pages.css:2213-2216`).

The built output contains a 424,304-byte CSS file and a largest JavaScript chunk of 462,123 bytes (uncompressed). The locale layout sends the entire message catalog to the client: `frontend/messages/ar.json` is 221,684 bytes and `en.json` is 178,194 bytes.

### 1.6 Server and client components

All 83 page files are server components. Of 258 TypeScript/TSX files in `frontend/src`, 60 declare `'use client'`. Large client components include `messaging/WhatsAppInbox.tsx` (3,505 lines), `provider-ecosystem/AccountSections.tsx`, `admin/providers/OperationsProviders.tsx`, `discovery/DiscoveryChatHome.tsx`, and `notifications/NotificationsCenter.tsx`. No `next/dynamic` usage was found. Provider ecosystem pages render a server frame and then fetch their data in the browser through `useEcoData` (`frontend/src/components/provider-ecosystem/common.tsx:150-190`).

`readDashboardIdentity` (`frontend/src/lib/server/dashboard.ts:50`) is not wrapped in React `cache()`. Pages, shells, and frames call it repeatedly during one render.

### 1.7 API routes and server actions

Frontend route handlers live under `frontend/src/app/api/` and use the Node.js runtime. NestJS exposes 40 endpoints. Mutations are mostly server actions: 13 files in `frontend/src/lib/server/` begin with `'use server'`, and the build's server-reference manifest lists 108 Node server references. See sections 3–5.

### 1.8 Database and ORM

- `database/src/index.ts` creates a global postgres.js client with `max: 10`, `prepare: false`, and `idle_timeout: 20`, and wraps it with Drizzle.
- 124 tables: 89 declared in `database/src/schema.ts` and 35 in `database/src/provider-ecosystem-schema.ts`, which the main schema re-exports.
  - Identity and organizations: `user`, `user_profiles`, `session`, `account`, `verification`, `organization`, `member`, `invitation`, `buyer_profiles`.
  - Marketplace: `categories`, `projects`, project analyses and requirements, clarifications, `opportunities`, matches, `proposals`, versions, evaluations, shortlists, negotiations, `agreements`.
  - Providers: profiles, categories, capabilities, portfolio, verification documents, work history, reviews, and the newer `provider_*` ecosystem tables.
  - Communication: conversations, participants, messages, reactions, attachments, reads, presence, support tickets, notifications, email messages.
  - Finance: commission policies and calculations, financial ledger, commerce transactions, milestones, pricing rules, invoices, payment intents, webhook events, refunds, payouts, disputes, reconciliation, payment methods, commercial audit events.
  - AI: discovery sessions, messages, documents, blueprints, embeddings, memory, feedback, research sources, runs, usage records.
- `database/drizzle.config.ts` writes migrations to `database/drizzle/`. There are 46 SQL migrations, `0000`–`0045`. Snapshot files exist only for `0000`–`0005` and `0009`, alongside `_journal.json`.
- Monetary values are stored in numeric columns. No row-level security statements were found in the migrations; tenant isolation is enforced in application queries, primarily `database/src/access.ts` and individual data modules.

### 1.9 Authentication and authorization

- `shared/auth/src/create-auth.ts`: Better Auth with the Drizzle adapter; email/password with 12–128 characters; required email verification; 7-day sessions; HTTP rate limiting; email OTP (10 minutes); organization plugin; custom Google sign-in (`shared/auth/src/google-auth.ts`).
- Frontend session helpers: `frontend/src/lib/server/auth.ts`, `organization-session.ts` (`readVerifiedAccount`, `readActiveOrganization`), and `workspace-guard.ts`.
- Organizations are customer, provider, or platform. Roles are owner, admin, member, support, and finance (`shared/domain/src/authorization.ts`). On the platform organization, owner/admin are operations administrators, member is read-only CEO intelligence, support handles tickets and conversations, and finance handles commerce and payouts.
- NestJS uses `SessionAuthGuard` on every endpoint except `/health`. The guard requires a session and records `emailVerified` without rejecting unverified users itself (`backend/src/auth/session-auth.guard.ts:26-44`). Domain services perform organization and role checks.
- Workspace guards can switch the session's active organization while rendering (`workspace-guard.ts:30-35,76,139,216-221`).

### 1.10 Uploads and documents

- Message attachments, discovery attachments, and avatars use `frontend/src/lib/server/local-attachment-store.ts`. It checks storage keys against path traversal and limits files to 10 MB. Without `BLINKERA_ATTACHMENT_ROOT`, production uses a `metadata_only` store whose writes fail; development writes to `frontend/.local-attachments`.
- Provider ecosystem files are stored in PostgreSQL and encrypted with AES-256-GCM (`database/src/provider-eco-core.ts:121-140`). The key comes from `BLINKERA_PROVIDER_ENCRYPTION_KEY`, falling back to `BETTER_AUTH_SECRET`. Uploads are limited to 4 MB and checked by content (`database/src/provider-eco-profile.ts`). Downloads send `nosniff`, a sandbox CSP, and `private, no-store`.
- No malware scanning integration was found.

### 1.11 AI

- `ai/src/config.ts` supports `deterministic_dev` (default), `openai`, `python_nlp`, and `gemini`. Invalid configuration returns `deterministic_dev` (`ai/src/config.ts:76-90`).
- `ai/src/orchestrator.ts` runs workflows; `ai/src/prompt-registry.ts` holds versioned prompts. Modules cover discovery, blueprints, buyer assistance, proposal drafting and evaluation, operations review, research, embeddings, multimodal extraction, provider assistance, and CEO insights. Usage is recorded in `ai_usage_records`.
- The provider assistant returns 503 when no live model is configured, requires provider management permission, limits requests to 20 per 10 minutes per organization, and excludes secret fields (`frontend/src/app/api/provider-ecosystem/assistant/route.ts`).
- The message assistant calls Gemini directly, outside that registry (`frontend/src/app/api/messages/[conversationId]/assist/route.ts:16-42`).
- Whether live AI credentials and models are enabled in any deployment is unknown.

### 1.12 Payments

- Providers declared in `shared/domain/src/payments.ts`: sandbox, Paymob, and Stripe. Stripe collects platform fees (`database/src/stripe-adapter.ts`, `database/src/platform-billing.ts`). Paymob is a stub marked not configured.
- Sandbox confirmation and the sandbox webhook require a non-production environment and `BLINKERA_SANDBOX_AUTO_CONFIRM`. The transaction page nevertheless always renders a sandbox payment creation form (`frontend/src/app/[locale]/transactions/[transactionId]/page.tsx:172-178`).
- Refund approval calls `approveRefundSandbox`, which marks the refund succeeded and the payment intent refunded in the database without calling Stripe (`database/src/payments.ts:333-375`).
- The billing success page explicitly tells users that the page itself is not proof of payment. No licensed escrow arrangement was established by this audit.

### 1.13 Background jobs, realtime, and external services

- Worker: BullMQ queues `category-catalog` (daily schedule and a run at startup) and `ai-jobs` (`shared/worker/src/queue.ts`, `ai-queue.ts`). `enqueueAiRunJob` is defined in `shared/worker/src/ai-queue.ts:52`; no application caller outside that file was found.
- Realtime: server-sent events from `/api/realtime/stream`, backed by an in-process `EventEmitter` in `frontend/src/lib/server/realtime-bus.ts`. The inbox also polls every 15 seconds while visible (`WhatsAppInbox.tsx:823-828`).
- External services: Google authentication, OpenAI, Google Gemini, the internal Python NLP service, Stripe, Resend, Mailtrap, and SMTP. Email can also be written to a local outbox (`shared/auth/src/email-delivery.ts`).

### 1.14 Images and fonts

- Cairo is loaded through `next/font/google` with Arabic and Latin subsets, weights 400, 500, 600, 700, and 800, and `display: 'swap'`.
- Only `BrandLogo.tsx` and `DashHero.tsx` import `next/image`. Other components use raw `<img>` elements, several without width and height. The ESLint rule for raw images is disabled in `eslint.config.mjs`.
- Brand assets are in `frontend/public/brand/`; the social image is `/og/blinkera-og.jpg`. `frontend/public/site.webmanifest` defines a standalone web app starting at `/en`. No service worker was identified.

### 1.15 Testing

- Root `pnpm test` runs Vitest and then backend tests. There are 63 root test files in `tests/`, including PGlite-backed integration tests, and 8 backend test files. Python tests are under `ai/python/tests/`. AI evaluation scripts include `eval:golden`.
- Playwright: four specs in `frontend/e2e/smoke/`, configured for desktop Chromium. `public-routes.spec.ts` checks home, how-it-works, login, and Arabic RTL. `a11y.spec.ts` runs axe for critical and serious issues on `/en`, `/en/login`, `/en/how-it-works`, and `/ar`. Buyer discovery and authenticated provider tests are skipped unless credentials or storage state are supplied.
- Combined gate: `pnpm check` = lint, typecheck, tests, and builds. Test results for the current checkout were not rerun and are unknown.

### 1.16 Deployment and CI/CD

- Root `vercel.json` installs with `--frozen-lockfile` and builds with `pnpm db:migrate && pnpm --filter @blinkera/web build`. `frontend/vercel.json` only builds the web app. Which root directory the actual Vercel project uses is unknown.
- No deployment definition for the NestJS API or worker was found. `ai/python/Dockerfile` builds the NLP service.
- No tracked GitHub Actions, GitLab CI, or other CI workflow was found.

### 1.17 Logging and monitoring

- `frontend/src/lib/server/logger.ts` writes JSON errors and fallback warnings to the console, truncating messages to 800 characters. The worker and Nest bootstrap also write JSON logs.
- Client error boundaries log to the browser console.
- `/health` on Nest checks database connectivity and reports configuration readiness.
- No Sentry, OpenTelemetry, analytics, or other external monitoring integration was found in the manifests or application source.

### 1.18 Environment variables (names only)

Validated centrally in `shared/config/src/env.ts` and `ai/src/config.ts`, with additional direct reads throughout the code.

| Group | Names |
|---|---|
| Database and Redis | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `REDIS_URL` |
| Service addresses | `API_PORT`, `BLINKERA_API_BASE_URL`, `BLINKERA_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_URL`, `VERCEL_URL`, `BLINKERA_NLP_URL`, `BLINKERA_NLP_HOST`, `BLINKERA_NLP_PORT` |
| Authentication | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID` |
| Email | `EMAIL_DELIVERY`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAILTRAP_SMTP_HOST`, `MAILTRAP_SMTP_PORT`, `MAILTRAP_SMTP_USER`, `MAILTRAP_SMTP_PASS`, `MAILTRAP_API_KEY`, `MAILTRAP_USE_SANDBOX`, `MAILTRAP_SANDBOX_INBOX_ID`, `RESEND_API_KEY`, `BLINKERA_DEV_EMAIL_OUTBOX` |
| Payments | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `BLINKERA_STRIPE_LIVE_READINESS`, `BLINKERA_SANDBOX_AUTO_CONFIRM` |
| AI | `BLINKERA_AI_PROVIDER`, `BLINKERA_AI_MODEL`, `BLINKERA_AI_TIMEOUT_MS`, `BLINKERA_AI_MAX_RETRIES`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, `BLINKERA_RUN_GEMINI_LIVE`, `RUN_LIVE_GEMINI`, `BLINKERA_EVOLUTION_BATCH`, `BLINKERA_EVOLUTION_DETERMINISTIC`, `BLINKERA_EVOLUTION_LIMIT` |
| Storage and encryption | `BLINKERA_ATTACHMENT_ROOT`, `BLINKERA_PROVIDER_ENCRYPTION_KEY` |
| Seeding and maintenance | `PLATFORM_OWNER_EMAIL`, `PLATFORM_OWNER_NAME`, `PLATFORM_OWNER_PASSWORD`, `BLINKERA_ALLOW_LOCAL_WIPE`, `BLINKERA_CONFIRM_LOCAL_WIPE`, `BLINKERA_ALLOW_SYNTHETIC_SEED`, `BLINKERA_SYNTHETIC_CONFIRM_LARGE`, `BLINKERA_SYNTHETIC_COUNT`, `PROMOTE_LIMIT`, `PROPOSAL_SEED_LIMIT` |
| Runtime and tests | `NODE_ENV`, `CI`, `VERCEL_OIDC_TOKEN`, `BLINKERA_E2E_BASE_URL`, `BLINKERA_E2E_BUYER_EMAIL`, `BLINKERA_E2E_BUYER_PASSWORD`, `BLINKERA_E2E_PROVIDER_STORAGE_STATE` |

## 2. Frontend page inventory

### 2.1 Conventions

Each route below exists twice, under `/en` and `/ar`. There are 83 page files, or 166 localized route patterns. The source file is `frontend/src/app/[locale]<route>/page.tsx`.

- **Rendering:** `SSG` means the localized URL is in `frontend/.next/prerender-manifest.json`. Only `/`, `/intake` (both locales), and metadata/error assets are prerendered. `SSR` means the server renders the page per request. `Hybrid` means server-rendered initial HTML plus a substantial client component that fetches, polls, streams, or manages interactive state. No page is purely client-rendered. Most pages export `dynamic = 'force-dynamic'`.
- **SEO:** The locale layout sets `index, follow` for every page and sets canonical, hreflang, and Open Graph URLs to the locale home (`frontend/src/app/[locale]/layout.tsx:44,89-122`). No page overrides this metadata. Therefore **no page declares Noindex**. "Robots blocked" means `frontend/src/app/robots.ts` disallows crawling; blocked crawlers cannot see page metadata. "Sitemap" means the path is listed in `frontend/src/app/sitemap.ts`, which contains 12 paths per locale.
- **Performance and accessibility:** Static observations only. No Core Web Vitals or new browser accessibility scans were measured. Every dashboard page inherits the missing `<main>` landmark and repeated identity queries described above.
- **Security:** All pages inherit the absence of application-level CSP, frame, and other security headers: `frontend/next.config.mjs` defines none, and the build's routes manifest has an empty headers list. Headers added by the hosting platform are unknown.
- **Tests:** "Existing" lists browser tests for that route or related domain/integration tests. Domain tests generally do not render the page. "Missing" describes the main gap.
- Shared authenticated pages are marked Buyer/Provider/Operations.

### 2.2 Public marketing, authentication, and onboarding

| Route | User type (Public/Buyer/Provider/Operations) | Purpose | Rendering (SSR/SSG/CSR/Hybrid) | SEO (Indexable/Noindex/Canonical) | Performance | Accessibility | Security | Tests (existing and missing) |
|---|---|---|---|---|---|---|---|---|
| `/[locale]` | Public | Landing page: product overview, comparison, FAQ, and entry to buyer or provider signup. | SSG (Hybrid client islands) | Indexable; Canonical: self (`/{locale}`); Sitemap | Prerendered HTML is about 238 KB; full translation catalog; product preview client component. | h1, comparison table, native details/summary FAQ; decorative icons hidden. | Session lookup errors are swallowed, leaving the signed-out view (lines 26–32). | Existing: public-routes and a11y E2E for /en and /ar. Missing: signed-in home behavior and canonical checks. |
| `/[locale]/about` | Public | Describes Blinkera and its managed marketplace model. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. | Marketing main landmark, h1, and page navigation. | Public translated content. | Existing: none specific. Missing: bilingual render and SEO test. |
| `/[locale]/contact` | Public | Directs visitors to support, signup, or FAQ; no contact form. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. | Marketing main landmark, h1, and page navigation.; descriptive links. | Support link leads to an authenticated page. | Existing: none specific. Missing: link and anonymous-support journey test. |
| `/[locale]/faq` | Public | Frequently asked questions. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. | Marketing main landmark, h1, and page navigation. No FAQ structured data found. | Public translated content. | Existing: none specific. Missing: bilingual content and SEO test. |
| `/[locale]/for-buyers` | Public | Buyer-oriented marketing and signup entry. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. | Marketing main landmark, h1, and page navigation. | Public content. | Existing: none specific. Missing: buyer signup entry E2E. |
| `/[locale]/for-providers` | Public | Provider-oriented marketing and signup entry. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. Also reads provider entry state. | Main landmark and h1. | Reads provider-entry state for the current visitor. | Existing: none specific. Missing: provider signup entry E2E. |
| `/[locale]/how-it-works` | Public | Explains the sourcing process with a product preview. | Hybrid | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. Includes PublicProductPreview client component. | Main landmark; axe scan exists for English. | Public content. | Existing: public-routes and a11y E2E. Missing: Arabic accessibility and interaction tests. |
| `/[locale]/privacy` | Public | Privacy policy. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. | Marketing main landmark, h1, and page navigation. | Public legal content; legal accuracy not assessed. | Existing: none specific. Missing: bilingual render test. |
| `/[locale]/terms` | Public | Terms of service. | SSR | Indexable; Canonical: `/{locale}` home; Sitemap | Static content, but force-dynamic because MarketingShell reads identity. | Marketing main landmark, h1, and page navigation. | Public legal content; legal accuracy not assessed. | Existing: none specific. Missing: bilingual render test. |
| `/[locale]/intake` | Public | Requirement studio for drafting a sourcing request before or after signup. | SSG + client interaction | Indexable; Canonical: `/{locale}` home | Prerendered; RequirementStudio handles interaction and saves drafts through /api/requests/drafts. | Header, main, and footer; form accessibility depends on RequirementStudio. | Anonymous drafts use an HttpOnly 30-day cookie. Session errors are swallowed (lines 18–25). Not in sitemap. | Existing: none specific. Missing: anonymous and signed-in intake E2E. |
| `/[locale]/start` | Public | Guided business discovery for visitors. | Hybrid | Indexable; Canonical: `/{locale}` home; Sitemap | Dynamic session lookup; BusinessDiscoveryGuide client component. | Header, main, footer; decorative lock icon hidden. | Session lookup catches errors and shows signed-out state. | Existing: business-discovery tests. Missing: page E2E in both locales. |
| `/[locale]/join` | Public | Choose or confirm buyer or provider signup intent. | SSR | Indexable; Canonical: `/{locale}` home | Small server-rendered form. | Auth main landmark; submit forms. | Validates intent and stores it through selectSignupIntentAction. Not in sitemap. | Existing: signup-intent tests. Missing: join-to-registration E2E. |
| `/[locale]/login` | Public | Email/password and Google sign-in, including staff sign-in variant. | Hybrid | Indexable; Canonical: `/{locale}` home; Sitemap | GoogleSignIn loads identity script and challenge on the client. | FormField and PasswordField labels; auth main landmark. | Post-login path allowlisted. Development prefills local owner credentials outside production (lines 13–14, 42). Server-action sign-in has no application rate limiter. | Existing: public-routes, a11y, discovery E2E; auth integration tests. Missing: brute-force and redirect E2E. |
| `/[locale]/register` | Public | Create a buyer or provider account with email or Google. | Hybrid | Indexable; Canonical: `/{locale}` home; Sitemap | Reads signup intent and provider entry; loads Google component. | FormField, PasswordField, SubmitButton. | Zod registration schema; 12–128 character password. Registration error reveals that an email is already registered (auth-actions.ts:100–102). | Existing: auth and signup-verification integration tests. Missing: registration E2E. |
| `/[locale]/register/check-email` | Public | Enter or resend the signup verification code. | SSR | Indexable; Canonical: `/{locale}` home | Reads pending-verification cookie and session. | OTP form has a label and status text for delivery failures. | Shows the pending email from the visitor’s own cookie or session; verified users redirect to account. | Existing: signup-verification integration tests. Missing: expired-code and resend E2E. |
| `/[locale]/account/verify-email` | Public | Alternative email verification entry using the same component. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Same as /register/check-email. | Same labeled OTP form. | Same pending-cookie/session behavior. | Existing: signup-verification integration tests. Missing: page-specific E2E. |
| `/[locale]/account/password` | Public | Request a password reset; also shown inside the dashboard when signed in. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Reads dashboard identity. | Email inputs have explicit labels in both variants. | Accessible anonymously to request recovery; reset request action handles submission. | Existing: none specific. Missing: reset request, enumeration, and rate-limit tests. |
| `/[locale]/account/password/reset` | Public | Set a new password using a reset token or email OTP. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Client OTP and password fields. | OtpCodeInput and PasswordField; accepts Arabic-Indic digits in the action. | Token can arrive in the URL; layout referrer policy is origin-when-cross-origin. Validates with reset schemas. | Existing: none specific. Missing: token/OTP expiry, reuse, and session invalidation tests. |
| `/[locale]/organizations/invitations/[invitationId]` | Public | Review and accept an organization invitation. | SSR | Indexable; Canonical: `/{locale}` home | Looks up the invitation during render. | Auth main landmark; invalid and unavailable states. | Acceptance goes through acceptInvitationAction. Invitation email links omit the locale prefix (create-auth.ts:84–86). | Existing: invitation-roles and membership tests. Missing: wrong-recipient, expired invitation, and email-link E2E. |
| `/[locale]/dev/email` | Public | Disabled development email page; always returns 404. | SSR | 404 response; no page metadata override | Immediately calls notFound(). | Default Next.js 404 page, English only. | No email content is exposed. | Existing: none. Missing: 404 regression test. |

### 2.3 Account and shared workspace

| Route | User type (Public/Buyer/Provider/Operations) | Purpose | Rendering (SSR/SSG/CSR/Hybrid) | SEO (Indexable/Noindex/Canonical) | Performance | Accessibility | Security | Tests (existing and missing) |
|---|---|---|---|---|---|---|---|---|
| `/[locale]/account` | Buyer/Provider/Operations | Account hub: switch organizations, manage members, invite users, transfer ownership, sign out. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Sequential session, organization, notification, and member reads; may redirect to a workspace. | Dashboard shell; onboarding content for users without an organization. | Requires a session. Membership actions enforce permissions on the server. | Existing: auth, authorization, membership tests. Missing: organization switching and ownership-transfer E2E. |
| `/[locale]/account/company-profile` | Buyer | View and edit the buyer company profile. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads one buyer profile summary. | Dashboard shell; form labels present. | requireCustomerWorkspace; saves through saveBuyerProfileAction. | Existing: none specific. Missing: cross-organization edit test. |
| `/[locale]/account/finance` | Buyer/Provider/Operations | Organization transactions, payment methods, payouts, invoices, and platform payments. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Five finance queries in parallel; client AccountFinanceWorkspace. | Client tables and forms; dashboard landmark issue. | Verified account and active organization required; platform users redirect to /finance. | Existing: commerce and payment domain tests. Missing: page-level tenant isolation E2E. |
| `/[locale]/account/preferences` | Buyer/Provider/Operations | Language, notification preferences, and linked Google account. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads preferences and account data; Google component makes client requests. | Language switcher and preference labels. | Verified account required; preferences scoped to the current user. | Existing: signup-verification and Google auth tests. Missing: preference persistence E2E. |
| `/[locale]/account/profile` | Buyer/Provider/Operations | Edit personal profile and profile photo. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads user profile bundle; ProfilePhotoField client component. | Uses FormField labels. | Verified account required; avatar served by authorized /api/account/avatar. | Existing: none specific. Missing: profile validation and avatar upload tests. |
| `/[locale]/organizations/new` | Buyer/Provider/Operations | Create a buyer or provider organization. | Hybrid | Indexable; Canonical: `/{locale}` home | Reads session and existing organizations; client creation form. | OrganizationCreateForm client form. | Requires authentication; createOrganizationAction validates input. | Existing: auth and signup-intent tests. Missing: duplicate slug and multiple-organization E2E. |
| `/[locale]/messages` | Buyer/Provider/Operations | Messaging inbox and default conversation. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Unbounded inbox (limit: null, line 80). Writes welcome conversations during render; errors suppressed (56–74). Large client inbox, SSE, 15-second polling. | Image and voice controls; some English-only labels such as “Close” and “Preview”. | Verified account; conversation access checked by data layer. Global presence events reach connected users. | Existing: conversation-roles and IDOR tests. Missing: inbox E2E, pagination, and realtime isolation tests. |
| `/[locale]/messages/[conversationId]` | Buyer/Provider/Operations | Open a specific conversation. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Unbounded inbox (line 57); same large client inbox, SSE, and polling. | Same inbox accessibility issues. | Verified account; thread loaded through getMessagingThread for the current user. | Existing: conversation-roles, cfm-idor-access tests. Missing: cross-tenant conversation page E2E. |
| `/[locale]/notifications` | Buyer/Provider/Operations | Notification center with read, archive, pin, and snooze controls. | Hybrid | Indexable; Canonical: `/{locale}` home | Creates onboarding notifications during render (line 61); loads 100 notifications. | Drawer close button lacks an accessible name (NotificationsCenter.tsx:1063–1091). | Verified account; notifications scoped to user. | Existing: notifications and localized-notifications tests. Missing: notification center E2E and keyboard test. |
| `/[locale]/support` | Buyer/Provider/Operations | List support tickets for the active organization. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads organization tickets. | Dashboard shell; empty-state message. | Verified account and active organization. | Existing: cfm-support-payments tests. Missing: support list E2E. |
| `/[locale]/support/new` | Buyer/Provider/Operations | Create a support ticket. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads ticket categories. | Server-rendered form. | Verified account; createSupportTicketAction. | Existing: cfm-support-payments tests. Missing: validation and submission E2E. |
| `/[locale]/support/[ticketId]` | Buyer/Provider/Operations | Read and reply to a support ticket and change its status. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads memberships, ticket, and linked conversation. | Dashboard shell; reply and status forms. | Verified account; ticket and conversation detail functions enforce access. | Existing: cfm-support-payments tests. Missing: cross-tenant ticket E2E. |
| `/[locale]/billing` | Buyer/Provider/Operations | View platform pricing, invoices, and payments; start checkout. | SSR | Indexable; Canonical: `/{locale}` home | Loads pricing, invoices, and payments; separate empty states. | Dashboard shell and checkout forms. | Verified account and active organization; startPlatformCheckoutAction. | Existing: platform-pricing tests. Missing: Stripe checkout E2E in test mode. |
| `/[locale]/billing/success` | Buyer/Provider/Operations | Return page after Stripe checkout; says confirmation is pending. | SSR | Indexable; Canonical: `/{locale}` home | No payment query; user must refresh manually. | Dashboard shell with explanatory text. | Verified account required; page does not grant entitlements. | Existing: none specific. Missing: pending and confirmed payment E2E. |
| `/[locale]/billing/cancel` | Buyer/Provider/Operations | Return page after cancelled checkout. | SSR | Indexable; Canonical: `/{locale}` home | Session and identity only. | Dashboard shell. | Verified account required. | Existing: none specific. Missing: cancellation E2E. |
| `/[locale]/transactions/[transactionId]` | Buyer/Provider/Operations | View a commerce transaction, update milestones and status, and create sandbox payments. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads transaction detail and memberships. | Status selects at lines 99 and 159 have no associated label. | Verified account; getCommerceTransactionDetail controls access. Sandbox creation form is always shown. | Existing: commerce and cfm-support-payments tests. Missing: production rendering and transaction authorization E2E. |
| `/[locale]/providers` | Buyer/Provider/Operations | Directory of listed providers for signed-in users. | SSR | Indexable; Canonical: `/{locale}` home | Limited to 50 providers. | AuthShell main landmark and provider list. | Verified account required despite the public-style presentation. | Existing: provider-delist and provider-types tests. Missing: directory error and pagination tests. |
| `/[locale]/providers/[slug]` | Buyer/Provider/Operations | Provider profile and published reputation. | Hybrid | Indexable; Canonical: `/{locale}` home | Loads projected profile and reputation; client PublicProfile. | Native dialog lightbox with aria-label (PublicProfile.tsx:531). | Verified account required; profile projection applies privacy rules. Any load error becomes 404. | Existing: provider-ecosystem integration tests. Missing: field-visibility and lightbox keyboard tests. |
| `/[locale]/provider-deals` | Buyer/Provider/Operations | Shared list of proposals and deals. | Hybrid | Indexable; Canonical: `/{locale}` home | Server frame; client SharedDeals fetches data after hydration. | Shared LoadState announces errors with role=alert and loading with role=status. | EcoFrame requires verified account; API checks organization access. | Existing: provider-ecosystem integration tests. Missing: buyer and provider deal-list E2E. |
| `/[locale]/provider-deals/[proposalId]` | Buyer/Provider/Operations | Shared deal details, agreement lifecycle, and engagement. | Hybrid | Indexable; Canonical: `/{locale}` home | Large DealDetail client component (1,263 lines) fetched after initial render. | Client loading, error, and retry states. | UUID validation; EcoFrame and provider ecosystem API authorization. | Existing: provider-ecosystem integration tests. Missing: cross-tenant deal E2E. |

### 2.4 Buyer

| Route | User type (Public/Buyer/Provider/Operations) | Purpose | Rendering (SSR/SSG/CSR/Hybrid) | SEO (Indexable/Noindex/Canonical) | Performance | Accessibility | Security | Tests (existing and missing) |
|---|---|---|---|---|---|---|---|---|
| `/[locale]/discover` | Buyer | Start a discovery conversation and reopen recent sessions. | Hybrid | Indexable; Canonical: `/{locale}` home | Lists 24 sessions; DiscoveryChatHome client component. | History and brief drawers; see section 2.7. | requireBuyerDiscoveryAccess; may activate a customer organization. | Existing: conditional discovery-approve E2E; conversational-discovery tests. Missing: full discovery approval E2E. |
| `/[locale]/discover/[sessionId]` | Buyer | Continue a discovery session, edit the brief, and attach documents. | Hybrid | Indexable; Canonical: `/{locale}` home | Loads session, latest blueprint, and 24 sessions; two large client components. | Client chat workspace and drawers. | UUID check; buyer access; session ownership checked by data layer. Exposed AI server actions affect this data (P0-1). | Existing: ai-platform and conversational-discovery tests. Missing: cross-user session E2E. |
| `/[locale]/discover/[sessionId]/blueprint` | Buyer | Review, revise, and approve a generated project blueprint. | Hybrid | Indexable; Canonical: `/{locale}` home | Loads latest blueprint; BlueprintReviewForm. | Review form and unavailable/invalid states. | UUID check; buyer access; blueprint lookup; approval through server action. | Existing: blueprint-project integration tests; weak conditional E2E. Missing: approval and revision E2E. |
| `/[locale]/projects` | Buyer | Buyer dashboard and project list with recommendations. | SSR | Indexable; Canonical: `/{locale}` home | Nest requests with database fallback; up to 50 projects. Sequential identity and data reads. | Dashboard h1 and journey rail. | projects layout requires buyer access; queries use active organization. | Existing: projects tests and backend projects service tests. Missing: projects dashboard E2E and fallback test. |
| `/[locale]/projects/new` | Buyer | Create a project manually or from a blueprint or discovery handoff. | Hybrid | Indexable; Canonical: `/{locale}` home | Loads blueprint defaults and discovery handoff; ProjectBriefForm. | Project brief form; workspace notices for missing organization. | Verified account; createProjectAction validates and authorizes. | Existing: projects and blueprint-project tests. Missing: new-user project creation E2E. |
| `/[locale]/projects/[projectId]` | Buyer | Project workspace: brief, analysis, requirements, drafts, and status. | Hybrid | Indexable; Canonical: `/{locale}` home | 1,302-line page; Nest read with fallback; reconciles Stripe during render (line 281); several client components. | Requirement fields wrapped in labels; status and alert regions; tabs. | UUID check; active organization; project access enforced by Nest and database. | Existing: projects, requirement-buyer-review, buyer-service-fee-gate tests. Missing: full project lifecycle E2E. |
| `/[locale]/projects/[projectId]/edit` | Buyer | Edit a project brief. | Hybrid | Indexable; Canonical: `/{locale}` home | Loads project directly from database. | ProjectBriefForm. | UUID check; active organization; updateProjectAction. | Existing: projects tests. Missing: edit permissions and invalid-state E2E. |
| `/[locale]/projects/[projectId]/pay` | Buyer | Quote and pay the buyer service fee with Stripe. | Hybrid | Indexable; Canonical: `/{locale}` home | Reconciles with Stripe during render (line 97); client payment component loads Stripe. | Payment errors use role=alert; confirmation uses role=status. | UUID check; quote function checks organization access; payment status read from verified records. | Existing: buyer-service-fee-gate tests. Missing: Stripe Elements success, failure, and cancellation E2E. |
| `/[locale]/clarifications` | Buyer | Answer operations questions about project requirements. | Hybrid | Indexable; Canonical: `/{locale}` home | Up to 50 clarifications; ClarificationRow client component. | Client clarification rows. | Active organization; list and answer functions check customer access. | Existing: clarification-threads integration tests. Missing: clarification E2E. |
| `/[locale]/recommendations` | Buyer | Review shortlisted providers and give feedback. | Hybrid | Indexable; Canonical: `/{locale}` home | Nest with database fallback; up to 80 recommendations. | RecommendationOfferRow client component. | Buyer layout guard; organization-scoped queries. | Existing: recommendations integration tests. Missing: feedback and shortlist E2E. |
| `/[locale]/negotiations` | Buyer | List buyer negotiation threads. | SSR | Indexable; Canonical: `/{locale}` home | Nest with database fallback; limit 50. | Dashboard shell and empty state. | Buyer layout guard; customer-scoped queries. | Existing: negotiations tests and backend service tests. Missing: list E2E. |
| `/[locale]/negotiations/[threadId]` | Buyer | Read and post in a moderated negotiation. | SSR | Indexable; Canonical: `/{locale}` home | Nest with database fallback. | Dashboard shell; message form. | UUID check; customer negotiation access; post action. | Existing: negotiations tests. Missing: closed-thread and cross-tenant E2E. |
| `/[locale]/agreements` | Buyer | Review agreements, accept fee terms, and review providers. | SSR | Indexable; Canonical: `/{locale}` home | Nest with database fallback; limit 50. | Dashboard shell and forms. | Buyer layout guard; customer-scoped agreements. | Existing: commerce and negotiations tests. Missing: fee acceptance and review E2E. |

### 2.5 Provider

| Route | User type (Public/Buyer/Provider/Operations) | Purpose | Rendering (SSR/SSG/CSR/Hybrid) | SEO (Indexable/Noindex/Canonical) | Performance | Accessibility | Security | Tests (existing and missing) |
|---|---|---|---|---|---|---|---|---|
| `/[locale]/provider` | Provider | Redirect to /provider/workspace/overview. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect; provider layout checks access first. | Destination provides the UI. | Provider layout requires verified provider membership. | Existing: provider-ecosystem E2E. Missing: none significant; include redirect in regression smoke. |
| `/[locale]/provider/overview` | Provider | Legacy redirect to workspace overview. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect. | Destination provides the UI. | Provider layout guard. | Existing: none specific. Missing: redirect smoke test. |
| `/[locale]/provider/onboarding` | Provider | Legacy redirect to guided setup. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect. | Destination provides the UI. | Provider layout guard. | Existing: none specific. Missing: redirect smoke test. |
| `/[locale]/provider/documents` | Provider | Legacy redirect to workspace verification. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect. | Destination provides the UI. | Provider layout guard. | Existing: none specific. Missing: redirect smoke test. |
| `/[locale]/provider/portfolio` | Provider | Legacy redirect to workspace portfolio. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect. | Destination provides the UI. | Provider layout guard. | Existing: none specific. Missing: redirect smoke test. |
| `/[locale]/provider/recommendations` | Provider | Legacy redirect to workspace opportunities. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect. | Destination provides the UI. | Provider layout guard. | Existing: none specific. Missing: redirect smoke test. |
| `/[locale]/provider/workspace` | Provider | Redirect to workspace overview. | SSR redirect | Indexable; Canonical: `/{locale}` home | Extra redirect; no dynamic export, but redirects per request. | Destination provides the UI. | Provider layout guard. | Existing: provider-ecosystem E2E. Missing: none significant. |
| `/[locale]/provider/workspace/[section]` | Provider | Provider workspace with 15 sections listed below. | Hybrid | Indexable; Canonical: `/{locale}` home | Server frame; client fetches section data. Page imports all four section modules without lazy loading. | Bilingual titles; LoadState provides alert and retry; native confirmations for unsaved changes. | Unknown sections return 404. Provider layout and EcoFrame guard access. Finance-only members are redirected to billing or settings. | Existing: provider-ecosystem E2E (anonymous, and conditional authenticated sections); integration tests. Missing: provider role-permission E2E. |
| `/[locale]/provider-start` | Buyer/Provider/Operations | Register a provider business or join an existing provider organization. | Hybrid | Indexable; Canonical: `/{locale}` home | Server frame; ProviderStart client component. | Bilingual title and description. | Verified account required; invitation parameter limited to 128 characters. | Existing: signup-verification and provider-ecosystem tests. Missing: provider registration E2E. |
| `/[locale]/opportunities` | Provider | List published opportunities matched to the provider. | SSR | Indexable; Canonical: `/{locale}` home | Nest with database fallback; limit 50. | Dashboard shell and empty state. | Provider layout guard; matched-provider queries. | Existing: opportunities tests and backend service tests. Missing: opportunity list E2E. |
| `/[locale]/opportunities/[opportunityId]` | Provider | View an opportunity, generate a proposal draft, and save a proposal. | SSR | Indexable; Canonical: `/{locale}` home | Nest with database fallback; loads embedding similarity and AI memory. | Dashboard shell and proposal form. | Provider layout guard; only matched opportunities are returned. | Existing: opportunities, proposals, proposal-assistant tests. Missing: proposal submission E2E. |
| `/[locale]/proposals` | Provider | List the provider’s proposals. | SSR | Indexable; Canonical: `/{locale}` home | Nest with database fallback; limit 50. | Dashboard shell and empty state. | Provider layout guard; provider-owned proposals. | Existing: proposals tests. Missing: proposal list E2E. |
| `/[locale]/proposals/[proposalId]` | Provider | View, submit, or withdraw a proposal and participate in negotiation. | SSR | Indexable; Canonical: `/{locale}` home | Direct database reads for proposal and negotiation. | Dashboard shell and forms. | Provider layout guard; UUID check; provider ownership checks. | Existing: proposals and proposal-expiry tests. Missing: submit/withdraw E2E. |

### 2.6 Operations and platform staff

| Route | User type (Public/Buyer/Provider/Operations) | Purpose | Rendering (SSR/SSG/CSR/Hybrid) | SEO (Indexable/Noindex/Canonical) | Performance | Accessibility | Security | Tests (existing and missing) |
|---|---|---|---|---|---|---|---|---|
| `/[locale]/ops` | Operations | Redirect to /platform. | SSR redirect | Indexable; Canonical: `/{locale}` home; Robots blocked | Extra redirect. | Destination provides the UI. | Destination enforces platform access. | Existing: none specific. Missing: redirect smoke test. |
| `/[locale]/platform` | Public/Operations | Staff sign-in for anonymous visitors; platform command dashboard for operations administrators. | Hybrid | Indexable; Canonical: `/{locale}` home | Loads CEO snapshot; client Recharts charts. | Labeled metrics region and sign-in fields. | Non-platform users redirect away; other platform roles go to CEO page. Development prefills owner credentials (lines 60–110). Not disallowed in robots.txt. | Existing: authorization tests. Missing: staff sign-in and role routing E2E. |
| `/[locale]/blinkera-ceo` | Operations | Executive intelligence dashboard. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads snapshot and calls interpretCeoMetrics during render (lines 100–105), adding AI latency. | Labeled metric and activity sections. | Any platform member passes the page guard; data function applies its own checks. | Existing: authorization tests. Missing: CEO role and AI failure tests. |
| `/[locale]/admin` | Operations | Operations overview: projects awaiting opportunities, proposals, requirements, and AI review. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | Several parallel data sources; limits 50, 20, and 1; Nest overview. | Dashboard tabs and empty states. | Admin layout requires platform ops role. | Existing: requirements-ops and ops tests. Missing: admin overview E2E. |
| `/[locale]/admin/commerce` | Operations | View and create commission policies. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Limit 50; table of policies. | Labeled form fields and table. | Admin layout; createCommissionPolicyAction. | Existing: commerce and commission tests. Missing: policy creation E2E. |
| `/[locale]/admin/opportunities` | Operations | Filter and list all opportunities. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Nest with database fallback. | Distinct empty states for filtered and unfiltered lists. | Admin layout; operations-scoped query. | Existing: ops-list-query tests. Missing: admin list E2E. |
| `/[locale]/admin/opportunities/[opportunityId]` | Operations | Review an opportunity, rank proposals, and publish it. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Nest with database fallback; up to 50 proposals. | Dashboard shell and publish form. | Admin layout; publishOpportunityAction. | Existing: opportunities integration tests. Missing: publishing approval E2E. |
| `/[locale]/admin/platform` | Operations | Platform directory and member role management. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Searchable, paginated directory. | Search and kind filters have labels; pagination nav is labeled. Role select at line 346 has no id, label, or aria-label. | Admin layout; updatePlatformMemberRoleAction. | Existing: authorization and membership tests. Missing: privilege escalation E2E. |
| `/[locale]/admin/proposals` | Operations | Filter and list proposals across the marketplace. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Nest with database fallback. | Distinct filtered and unfiltered empty states. | Admin layout. | Existing: ops-list-query tests. Missing: admin proposal list E2E. |
| `/[locale]/admin/proposals/[proposalId]` | Operations | Evaluate and shortlist proposals, moderate negotiations, create agreements, and post commissions. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Multiple reads from Nest and database, including commission preview. | Dashboard shell with many forms. | Admin layout; each admin action must enforce its own permission. | Existing: proposal scoring, ranking, backend proposals tests. Missing: end-to-end award flow. |
| `/[locale]/admin/providers` | Operations | Manage provider ecosystem records and verification. | Hybrid | Indexable; Canonical: `/{locale}` home; Robots blocked | 1,895-line OperationsProviders client component loads data through the API. | Client loading and error states; native confirmation for removal. | Admin layout and EcoFrame ops check; API origin and permission checks. | Existing: provider-ecosystem integration tests. Missing: operations provider-management E2E. |
| `/[locale]/admin/verification` | Operations | Review provider verification documents. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Unbounded query (limit: null, line 69). | Dashboard shell and empty state. | Admin layout; reviewProviderDocumentAction; sensitive verification data. | Existing: provider-ecosystem tests. Missing: document review and access E2E. |
| `/[locale]/ops/audit` | Operations | Commercial audit log. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Latest 100 events. | Dashboard shell and empty state. | requirePlatformFinanceWorkspace. | Existing: none specific. Missing: audit access and filtering tests. |
| `/[locale]/ops/inbox` | Operations | Support and operations queue for conversations, disputes, tickets, and SLA targets. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Unbounded conversations and disputes (lines 92–96). | Filter form and labeled tabs. | requirePlatformSupportWorkspace. | Existing: cfm-support-payments and conversation-roles tests. Missing: support queue E2E. |
| `/[locale]/disputes/[disputeId]` | Operations | Review and transition a dispute. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads one dispute. | Status, resolution, and financial impact fields have explicit labels. | Platform support workspace only; buyers and providers cannot open this page. | Existing: dispute coverage in cfm-support-payments tests. Missing: dispute lifecycle and authorization tests. |
| `/[locale]/finance` | Operations | Finance dashboard: commissions, transactions, payments, payouts, refunds, reconciliation, and pricing. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Many finance data sets; mostly limited to 50. | Tabs, tables, and empty states; some hard-coded English headings. | requirePlatformFinanceWorkspace. Refund approval uses sandbox behavior (P1). | Existing: cfm-support-payments, commerce-fees, commission tests. Missing: finance role and refund E2E. |
| `/[locale]/finance/policies/[policyId]` | Operations | View a commission policy and create a new version. | SSR | Indexable; Canonical: `/{locale}` home; Robots blocked | Loads one policy and its versions. | Dashboard shell and form. | requirePlatformFinanceWorkspace. | Existing: progressive commission tests. Missing: policy versioning E2E. |

### 2.7 Provider workspace sections

`/[locale]/provider/workspace/[section]` accepts exactly these values from `frontend/src/components/provider-ecosystem/sections.ts`: `overview`, `onboarding`, `profile`, `catalog`, `capabilities`, `experience`, `portfolio`, `verification`, `commercial`, `opportunities`, `deals`, `assistant`, `reputation`, `billing`, and `settings`. Any other value returns 404. Finance-only provider members can open only `billing` and `settings`.

Hidden or less-discoverable authenticated routes include `/blinkera-ceo`, `/admin/platform`, `/ops/audit`, `/disputes/[disputeId]`, `/transactions/[transactionId]`, and the legacy provider redirects. They are included in the tables above. Absence from navigation is not treated as an access control.

### 2.8 Errors, loading, empty states, modals, and drawers

| State | Implementation | Observations |
|---|---|---|
| Route error | `frontend/src/app/[locale]/error.tsx` | Bilingual message, toast, retry with refresh, and home link. Logs only to the browser console. |
| Global error | `frontend/src/app/global-error.tsx` | Shows English and Arabic text, but `<html lang="en">` is fixed and the toaster is LTR. |
| Not found | No custom `not-found.tsx` | Built `/_not-found` is the default Next.js English 404. Dynamic pages call `notFound()` for invalid or inaccessible IDs. `/providers/[slug]` also turns any loading error into 404. |
| Route loading | `frontend/src/app/[locale]/loading.tsx`, `frontend/src/components/LoadingSkeleton.tsx` | One shared loading boundary. Skeleton uses `role="status"`, `aria-live="polite"`, and `aria-busy`. No segment-specific loading files. |
| Client loading | `frontend/src/components/provider-ecosystem/common.tsx:249-265` | `LoadState` shows an alert with retry on error, or a skeleton while loading. |
| Workspace unavailable | `frontend/src/components/WorkspaceNotice.tsx` | Handles unconfigured, unavailable, unverified, no organization, and anonymous states. |
| Empty states | `ExecutiveEmpty` and inline notices | Account onboarding, admin lists, billing, projects, proposals, negotiations, agreements, recommendations, support, finance, and provider workspace all have empty states. Admin opportunity and proposal lists distinguish filtered from unfiltered emptiness. |
| Combined error and empty states | `frontend/src/app/[locale]/providers/page.tsx:44-54` | A failed directory query shows an error toast and the empty-directory message together. Similar patterns exist on other list pages that initialize rows to an empty array. |
| Flash messages | `AuthShell.tsx`, `FlashToasts.tsx`, `GlobalFlashToasts.tsx`, `AppToaster.tsx` | Actions redirect with `error` or `notice`; `redirectWithMessage` truncates messages to 300 characters. |
| Mobile navigation drawer | `frontend/src/components/DashboardSidebarChrome.tsx` | Escape closes it, body scroll is locked, and the toggle has `aria-expanded` and `aria-controls`. No focus trap, focus restoration, or modal role was found. |
| Notification preferences drawer | `frontend/src/components/notifications/NotificationsCenter.tsx:1063-1091` | Backdrop click closes it. The close button contains only an icon and has no accessible name; the panel has no dialog role. |
| Discovery drawers | `frontend/src/components/discovery/DiscoveryChatHome.tsx:596-612,748-762` | Labeled history and brief asides; backdrop is hidden from assistive technology and closes on click. |
| Conversation details drawer | `frontend/src/components/messaging/WhatsAppInbox.tsx:2751-2770` | Slide-over below the xl breakpoint, docked above it. Close label is English-only “Close”. The inbox also has an image lightbox with alt text “Preview” (line 3337). |
| Provider image lightbox | `frontend/src/components/provider-ecosystem/PublicProfile.tsx:491,531` | Native `<dialog>` opened with `showModal()`, with an accessible label. |
| Confirmations | Provider ecosystem components, `admin/providers/OperationsProviders.tsx`, `MobileExperience.tsx` | Native `window.confirm` for deleting entries, cancelling invitations, removing category mappings, and discarding unsaved changes. Most messages are bilingual. |
| Account menu | `frontend/src/components/AccountMenu.tsx` | User menu in the dashboard sidebar. |

## 3. Frontend API route handlers

All 23 handlers are under `frontend/src/app/api/` and are excluded from the locale proxy.

| Methods and path | Access | Purpose and observations |
|---|---|---|
| GET `/api/account/avatar` | Verified user | Returns an avatar after checking platform permission or a shared conversation/organization relationship. |
| GET `/api/attachments/[attachmentId]` | Verified user with active organization | Downloads a message attachment after an access check. Missing bytes return HTTP 200 as text containing the storage key. No `nosniff` or CSP on this response. |
| GET, POST, PATCH, PUT, DELETE `/api/auth/[...all]` | Public / session | Delegates to Better Auth: sessions, sign-in, sign-up, verification, organizations. |
| POST `/api/auth/sign-in/google` | Public | Accepts a size-limited JSON Google ID token, validates it with Zod, forwards it to Better Auth, and returns the destination. |
| POST `/api/discover/start` | Buyer | Starts a discovery session and runs the discovery workflow; rate-limited per process. |
| PATCH `/api/discover/[sessionId]/brief` | Buyer | Mutates a structured discovery brief; validates fields and rate-limits requests. |
| POST, PATCH `/api/discover/[sessionId]/message` | Buyer | POST sends a message or document and generates a turn; PATCH edits the latest message and regenerates the response. The result of storing an uploaded file is ignored (lines 145–151). |
| GET, POST `/api/messages` | Verified user | GET lists the inbox without a limit and can repair legacy welcome conversations. POST creates a scoped conversation. |
| GET, POST `/api/messages/[conversationId]` | Conversation participant / staff | GET reads a thread. POST sends a message with up to the configured number of files, 10 MB each. The message is saved before attachments are stored. |
| PATCH `/api/messages/[conversationId]/[messageId]` | Conversation participant | Edit, delete, react, pin, star, or forward a message; data functions enforce permissions. |
| POST `/api/messages/[conversationId]/assist` | Conversation participant | Generates message assistance through a direct Gemini call after checking thread access. No rate limit found. |
| PATCH `/api/messages/[conversationId]/state` | Conversation participant / staff | Updates personal conversation state; only platform staff can change thread status. |
| POST `/api/messages/presence` | Verified user | Updates presence and emits typing events. Does not check that the caller belongs to the supplied conversation. |
| GET, PATCH `/api/notifications` | Verified user | Lists notifications and unread counts; marks read/unread, archives, pins, snoozes, bulk-updates, or deletes. |
| GET, PUT `/api/notifications/preferences` | Verified user | Reads and saves notification preferences. |
| POST `/api/payments/sandbox/webhook` | Non-production, when enabled | Processes signed sandbox payment events; otherwise returns 403. |
| POST `/api/payments/stripe/webhook` | Stripe signature | Verifies the raw body signature and processes billing events. Duplicates return 200. |
| POST `/api/provider-ecosystem` | Verified user | Single dispatcher for provider, buyer, and operations ecosystem operations. Checks origin and validates each operation. |
| POST `/api/provider-ecosystem/assistant` | Provider manager | Generates provider suggestions or extracts document text. Requires a live model; 20 requests per 10 minutes per organization; `maxDuration` 120 seconds. |
| POST `/api/provider-ecosystem/files` | Provider | Uploads an encrypted provider file; origin and actor checks. |
| GET `/api/provider-ecosystem/files/[fileId]` | Authorized viewer | Returns a provider file with `nosniff`, sandbox CSP, same-origin resource policy, and no-store caching. |
| GET `/api/realtime/stream` | Verified user | Server-sent events for messages, notifications, typing, and presence. Sends the global online-user list; heartbeat writes presence every 15 seconds. |
| GET, POST `/api/requests/drafts` | Anonymous or verified organization member | Lists and creates requirement drafts. Anonymous drafts use an HttpOnly cookie; organization drafts require membership. POST body limit is 8,192 bytes; list limit is 50. |

Operations accepted by `/api/provider-ecosystem`:

- Profile and onboarding: `getProviderEcoWorkspace`, `saveProviderRecord`, `deleteProviderRecord`, `saveEcoOnboarding`, `setEcoListing`, `submitEcoVerification`, `listProviderFileRecipients`, `updateProviderFile`, `getEcoDashboard`, `getEcoNotificationPreferences`, `setEcoNotificationPreferences`, `listEcoAiSuggestions`, `decideEcoAiSuggestion`.
- Opportunities and deals: `listEcoOpportunities`, `setEcoOpportunityState`, `saveEcoOpportunityRequirements`, `saveEcoProposal`, `listEcoDeals`, `getEcoDeal`, `listEcoQuestions`, `listEcoBuyerClarifications`, `postEcoQuestion`, `markEcoQuestionsRead`, `operateEcoProposal`, `postEcoNegotiation`, `closeEcoNegotiation`, `createEcoAgreement`, `actOnEcoAgreement`, `createEcoEngagementSupport`, `addEcoEngagementToHistory`, `confirmEcoEngagementHistory`.
- Reputation and billing: `createEcoReview`, `respondEcoReview`, `reportEcoReview`, `moderateEcoReview`, `getEcoReputation`, `listEcoFeePlans`, `createEcoFeePlan`, `setEcoFeePlanActive`, `getEcoProviderBilling`, `listEcoBillingOpportunities`, `confirmEcoProviderFee`, `checkoutEcoProviderInvoice`.
- Operations and team: `listEcoOpsProviders`, `getEcoOpsProvider`, `reviewEcoProviderItems`, `setEcoProviderAccount`, `requestEcoClarification`, `respondEcoClarification`, `correctEcoProviderField`, `listEcoOpsOpportunities`, `getEcoOpsOpportunity`, `getEcoBuyerOpportunity`, `inviteEcoProvider`, `updateEcoCategoryMapping`, `getEcoTeam`, `cancelEcoTeamInvitation`.
- Special cases: `account`, `createProvider`, `acceptInvitation`, `switchOrganization`, `inviteMember`, `preview`, `buyerOpportunities`, `taxonomy`.

API test coverage: `frontend/e2e/smoke/provider-ecosystem.spec.ts` checks unauthenticated and cross-site requests to the provider ecosystem API. `tests/google-auth.integration.test.ts` covers Google authentication. Most other tests call database modules directly. Direct HTTP tests for messaging, attachments, notifications, realtime, discovery, and payment webhooks were not found.

## 4. NestJS backend controllers

The API has no global prefix. Swagger UI is served at `/docs`. Every controller below except health uses `SessionAuthGuard`; services and database functions enforce tenant and role permissions.

| Method and path | Controller | Guard | Purpose |
|---|---|---|---|
| GET `/health` | `backend/src/health/health.controller.ts:14` | None declared | Liveness probe and configuration readiness flags. |
| GET `/v1/me` | `backend/src/me/me.controller.ts:8` | SessionAuthGuard | Return the Better Auth session user resolved on the server. |
| GET `/v1/agreements` | `backend/src/negotiations/agreements.controller.ts:18` | SessionAuthGuard | List recorded/draft agreements for the active customer organization. |
| GET `/v1/negotiations` | `backend/src/negotiations/negotiations.controller.ts:21` | SessionAuthGuard | List negotiation threads for the active customer organization. |
| GET `/v1/negotiations/:threadId` | `backend/src/negotiations/negotiations.controller.ts:40` | SessionAuthGuard | Get one customer negotiation thread with messages. |
| POST `/v1/negotiations/:threadId/messages` | `backend/src/negotiations/negotiations.controller.ts:58` | SessionAuthGuard | Post a customer message on an open negotiation thread. |
| GET `/v1/opportunities` | `backend/src/opportunities/opportunities.controller.ts:19` | SessionAuthGuard | List published opportunities matched to the active provider organization. |
| GET `/v1/opportunities/:opportunityId` | `backend/src/opportunities/opportunities.controller.ts:41` | SessionAuthGuard | Get one published opportunity matched to the active provider organization. |
| GET `/v1/ops/opportunities` | `backend/src/opportunities/ops-opportunities.controller.ts:21` | SessionAuthGuard | List opportunities for platform ops (filterable, paginated). |
| GET `/v1/ops/opportunities/:opportunityId` | `backend/src/opportunities/ops-opportunities.controller.ts:48` | SessionAuthGuard | Get one opportunity for platform ops (Nest read detail). |
| POST `/v1/ops/opportunities/prepare` | `backend/src/opportunities/ops-opportunities.controller.ts:67` | SessionAuthGuard | Prepare a draft opportunity from an approved buyer project (Nest write domain). |
| POST `/v1/ops/opportunities/:opportunityId/publish` | `backend/src/opportunities/ops-opportunities.controller.ts:98` | SessionAuthGuard | Publish a draft opportunity and create provider matches (Nest write domain). |
| GET `/v1/ops/overview` | `backend/src/opportunities/ops-overview.controller.ts:18` | SessionAuthGuard | Aggregate ops desk queues: ready projects, recent opportunities, proposal inbox count. |
| GET `/v1/projects` | `backend/src/projects/projects.controller.ts:21` | SessionAuthGuard | List projects for the active customer organization (Nest-owned read domain). |
| GET `/v1/projects/:projectId` | `backend/src/projects/projects.controller.ts:43` | SessionAuthGuard | Get one project with drafts, analysis, and requirements for the active customer organization. |
| POST `/v1/projects` | `backend/src/projects/projects.controller.ts:63` | SessionAuthGuard | Create a private project draft for the active customer organization (Nest write domain). |
| GET `/v1/ops/proposals` | `backend/src/proposals/ops-proposals.controller.ts:21` | SessionAuthGuard | List proposals for platform ops (filterable, paginated). |
| GET `/v1/ops/proposals/:proposalId/negotiation` | `backend/src/proposals/ops-proposals.controller.ts:48` | SessionAuthGuard | Get negotiation thread, messages, and agreements for an ops proposal. |
| GET `/v1/ops/proposals/:proposalId` | `backend/src/proposals/ops-proposals.controller.ts:66` | SessionAuthGuard | Get one proposal for platform ops (Nest read detail). |
| POST `/v1/ops/proposals/:proposalId/evaluate` | `backend/src/proposals/ops-proposals.controller.ts:85` | SessionAuthGuard | Score a submitted proposal with the labeled deterministic adapter (Nest write domain). |
| POST `/v1/ops/proposals/:proposalId/shortlist` | `backend/src/proposals/ops-proposals.controller.ts:106` | SessionAuthGuard | Shortlist an under-review proposal with an explicit reason (Nest write domain). |
| POST `/v1/ops/proposals/:proposalId/negotiation/open` | `backend/src/proposals/ops-proposals.controller.ts:129` | SessionAuthGuard | Open a platform-moderated negotiation thread for a shortlisted proposal. |
| POST `/v1/ops/proposals/:proposalId/negotiation/messages` | `backend/src/proposals/ops-proposals.controller.ts:152` | SessionAuthGuard | Post a platform-moderated message on an open negotiation thread. |
| POST `/v1/ops/proposals/:proposalId/negotiation/close` | `backend/src/proposals/ops-proposals.controller.ts:176` | SessionAuthGuard | Close a platform-moderated negotiation thread for a proposal. |
| POST `/v1/ops/proposals/:proposalId/agreements` | `backend/src/proposals/ops-proposals.controller.ts:199` | SessionAuthGuard | Create an intermediary agreement draft for a shortlisted proposal. |
| POST `/v1/ops/proposals/:proposalId/agreements/:agreementId/record` | `backend/src/proposals/ops-proposals.controller.ts:224` | SessionAuthGuard | Record an intermediary agreement draft (not an electronic signature). |
| GET `/v1/proposals` | `backend/src/proposals/proposals.controller.ts:21` | SessionAuthGuard | List proposals owned by the active provider organization. |
| POST `/v1/proposals` | `backend/src/proposals/proposals.controller.ts:43` | SessionAuthGuard | Create or revise a provider proposal draft for a matched published opportunity. |
| POST `/v1/proposals/:proposalId/submit` | `backend/src/proposals/proposals.controller.ts:79` | SessionAuthGuard | Submit a provider proposal draft for a matched published opportunity (Nest write domain). |
| POST `/v1/proposals/:proposalId/withdraw` | `backend/src/proposals/proposals.controller.ts:100` | SessionAuthGuard | Withdraw a provider proposal that is still editable (Nest write domain). |
| POST `/v1/proposals/:proposalId/negotiation/messages` | `backend/src/proposals/proposals.controller.ts:121` | SessionAuthGuard | Post a provider message on an open negotiation thread for their proposal. |
| GET `/v1/recommendations` | `backend/src/proposals/recommendations.controller.ts:18` | SessionAuthGuard | List shortlisted provider recommendations for the active customer organization. |
| GET `/v1/provider/profile` | `backend/src/providers/providers.controller.ts:20` | SessionAuthGuard | Read the active provider organization profile. |
| POST `/v1/provider/profile` | `backend/src/providers/providers.controller.ts:33` | SessionAuthGuard | Save the active provider organization profile draft. |
| POST `/v1/provider/profile/transition` | `backend/src/providers/providers.controller.ts:52` | SessionAuthGuard | List or unlist the active provider profile (MDB-024 side effects on delist). |
| POST `/v1/ops/requirements` | `backend/src/requirements/ops-requirements.controller.ts:29` | SessionAuthGuard | Create a project requirement from the ops desk. |
| POST `/v1/ops/requirements/:requirementId/update` | `backend/src/requirements/ops-requirements.controller.ts:60` | SessionAuthGuard | Update an editable ops requirement. |
| POST `/v1/ops/requirements/:requirementId/reject` | `backend/src/requirements/ops-requirements.controller.ts:91` | SessionAuthGuard | Reject an ops requirement. |
| POST `/v1/ops/requirements/:requirementId/cancel` | `backend/src/requirements/ops-requirements.controller.ts:109` | SessionAuthGuard | Cancel an ops requirement. |
| POST `/v1/ops/requirements/:requirementId/clarify` | `backend/src/requirements/ops-requirements.controller.ts:127` | SessionAuthGuard | Ask the buyer a clarification question on a requirement. |

Additional backend routes: GET /docs (Swagger UI and generated OpenAPI documentation). Backend tests cover the session guard, health controller, and negotiations, opportunities, projects, proposals, providers, and requirements services.

Python NLP service (ai/python/app/main.py): GET /health (line 30), POST /v1/analyze/project (line 41), POST /v1/admin/retrain (line 49). No authentication dependency is declared.

## 5. Server actions

All exported functions in these files are callable server endpoints. Line numbers refer to the export.

| File | Exported actions |
|---|---|
| `frontend/src/lib/server/admin-actions.ts` | `prepareOpportunityAction` (83), `publishOpportunityAction` (149), `evaluateProposalAction` (208), `shortlistProposalAction` (284), `openNegotiationAction` (332), `postNegotiationMessageAction` (377), `closeNegotiationAction` (427), `createAgreementDraftAction` (475), `recordAgreementAction` (529), `createCommissionPolicyAction` (573), `postCommissionLedgerAction` (606), `createRequirementAction` (646), `updateRequirementAction` (700), `rejectRequirementAction` (760), `cancelRequirementAction` (803), `requestRequirementClarificationAction` (846), `reviewProviderDocumentAction` (891), `updatePlatformMemberRoleAction` (934) |
| `frontend/src/lib/server/agreement-actions.ts` | `submitProviderReviewAction` (16) |
| `frontend/src/lib/server/ai-platform-actions.ts` | `uploadDiscoveryDocumentAction` (41), `runDiscoveryResearchAction` (88), `submitAiFeedbackAction` (137), `generateBuyerAssistAction` (169), `generateProviderProposalDraftAction` (233), `loadDiscoveryDocuments` (304), `loadAiMemory` (308) |
| `frontend/src/lib/server/auth-actions.ts` | `selectSignupIntentAction` (127), `registerAction` (169), `signInAction` (272), `verifyEmailOtpAction` (372), `resendEmailOtpAction` (457), `signOutAction` (538), `requestPasswordResetAction` (550), `resetPasswordAction` (578), `createOrganizationAction` (642), `setActiveOrganizationAction` (739), `inviteMemberAction` (758), `removeOrganizationMemberAction` (817), `transferOrganizationOwnershipAction` (869), `acceptInvitationAction` (918) |
| `frontend/src/lib/server/cfm-actions.ts` | `createSupportTicketAction` (87), `transitionSupportTicketAction` (116), `postConversationMessageAction` (136), `markConversationReadAction` (154), `unlockBuyerProviderChatAction` (164), `syncChatUnlockAction` (193), `reportMessageAction` (208), `addAttachmentAction` (225), `archiveConversationAction` (271), `startDirectOpsConversationAction` (285), `createOpsConversationAction` (306), `saveBuyerProfileAction` (364), `saveUserProfileAction` (430), `setShortlistClarificationAction` (507), `ensureDemoProgressivePolicyAction` (522), `createProgressivePolicyAction` (528), `createCommissionPolicyVersionAction` (554), `previewProgressiveCalculationAction` (578), `createCommissionOverrideAction` (604), `decideCommissionOverrideAction` (621), `acceptFeeTermsAction` (635), `saveNotificationPreferencesAction` (655), `createPaymentMethodAction` (665), `createReconciliationExceptionAction` (687), `resolveReconciliationRecordAction` (705), `upsertSlaTargetAction` (724), `upsertChatUnlockPolicyAction` (739), `createTransactionFromAgreementAction` (760), `transitionTransactionAction` (786), `transitionMilestoneAction` (802), `createSandboxPaymentAction` (817), `confirmSandboxPaymentAction` (848), `requestRefundAction` (876), `approveRefundAction` (891), `createPayoutAction` (904), `transitionPayoutAction` (923), `openDisputeAction` (940), `transitionDisputeAction` (956), `loadConversationDetail` (982) |
| `frontend/src/lib/server/clarification-actions.ts` | `answerRequirementClarificationAction` (20) |
| `frontend/src/lib/server/discovery-actions.ts` | `startDiscoveryAction` (92), `answerDiscoveryAction` (182), `generateBlueprintAction` (235), `confirmBriefAndCreateProjectAction` (318), `reviseBlueprintOverviewAction` (481), `reviseBlueprintRequirementsAction` (528), `approveBlueprintAction` (568), `deleteDiscoverySessionAction` (626) |
| `frontend/src/lib/server/negotiation-actions.ts` | `postCustomerNegotiationAction` (21) |
| `frontend/src/lib/server/notification-actions.ts` | `markNotificationReadAction` (23), `markAllNotificationsReadAction` (45) |
| `frontend/src/lib/server/platform-billing-actions.ts` | `startPlatformCheckoutAction` (28), `createProjectServiceFeePaymentIntentAction` (70), `upsertBuyerServiceFeeRuleAction` (116) |
| `frontend/src/lib/server/proposal-actions.ts` | `saveProposalDraftAction` (48), `submitProposalAction` (99), `withdrawProposalAction` (148), `postProviderNegotiationAction` (190) |
| `frontend/src/lib/server/provider-workspace-actions.ts` | `saveOnboardingStepAction` (44), `createPortfolioItemAction` (107), `deletePortfolioItemAction` (137), `submitVerificationDocumentAction` (153) |
| `frontend/src/lib/server/workspace-actions.ts` | `createProjectAction` (137), `updateProjectAction` (229), `transitionProjectAction` (279), `submitProjectAnalysisAction` (316), `decideAnalysisItemAction` (402), `approveAnalysisAction` (438), `decideRequirementBuyerAction` (471), `updateRequirementBuyerAction` (516), `deleteProjectAction` (547), `attachDraftAction` (578), `saveProviderProfileAction` (615), `transitionProviderProfileAction` (694) |

## 6. Prioritized technical risks

P0: fix before any public release; exposes sensitive data or privileged access. P1: high impact on security, money, or data integrity. P2: significant correctness, performance, or operational issue. P3: lower-impact quality issue. Findings are based on static inspection unless noted.

### P0

| ID | Risk | Evidence | Recommended action |
|---|---|---|---|
| P0-1 | **Unauthenticated server actions expose AI memory and discovery documents.** `loadDiscoveryDocuments` and `loadAiMemory` are exported from a `'use server'` file and are registered in the build's server-reference manifest. Neither reads the session. The memory query filters only by caller-supplied scope. The document query trusts the caller-supplied user ID. Memory rows include user, organization, and project identifiers, which can help identify other records. | `frontend/src/lib/server/ai-platform-actions.ts:1,304-310`; `database/src/ai-platform.ts:234-248,385-407`; `frontend/.next/server/server-reference-manifest.json` | Remove these exports or derive the user from the verified session and authorize every scope. Add unauthenticated and cross-tenant tests. |
| P0-2 | **Hard-coded platform-owner credentials.** The seed script contains a default owner password, can overwrite an existing owner's password, has no production guard, and prints the plaintext password. The same credentials appear in login and platform pages for non-production prefilling and are documented in the README. Whether any deployed account uses them is unknown. | `database/scripts/seed-platform-owner.ts:23-26,86-94,116-130,156-167`; `frontend/src/app/[locale]/login/page.tsx:13-14,42`; `frontend/src/app/[locale]/platform/page.tsx:60-110`; `README.md:33` | Remove the default and the log output, require an explicit secret, block the script in production, and rotate any account created with the default. |

### P1

| ID | Risk | Evidence | Recommended action |
|---|---|---|---|
| P1-1 | **Refund approval records a simulated refund.** Finance approval marks any requested refund as succeeded and the payment intent as refunded, without checking the environment or the payment provider and without issuing a Stripe refund. | `frontend/src/lib/server/cfm-actions.ts:891-902`; `database/src/payments.ts:333-375` | Restrict sandbox refunds to sandbox payments in non-production; implement and verify a real provider refund before enabling live payments. |
| P1-2 | **Stripe webhook events can be lost after a processing failure.** The event is inserted before processing. If later processing throws, the retry finds the existing row and returns duplicate, which the handler acknowledges with 200. | `database/src/platform-billing.ts:1102-1134`; `frontend/src/app/api/payments/stripe/webhook/route.ts:16-28` | Process atomically or allow retries of events whose `processedAt` is empty. |
| P1-3 | **Message attachments can be silently lost.** The message is committed first. Storage failures and attachment-record failures are ignored. Production without `BLINKERA_ATTACHMENT_ROOT` cannot store files, and the only implementation is local filesystem storage, which is unsuitable for ephemeral or multi-instance Vercel hosting. Discovery uploads also ignore the storage result. | `frontend/src/app/api/messages/[conversationId]/route.ts:164-203`; `frontend/src/lib/server/local-attachment-store.ts:13-54`; `frontend/src/app/api/discover/[sessionId]/message/route.ts:145-151` | Use durable shared object storage, validate files before creating the message, and return partial or complete failures to the user. |
| P1-4 | **Untrusted attachment types are served inline.** Message uploads take the MIME type from the client. Any `image/*` or `audio/*` type is returned inline, without `nosniff` or CSP. An SVG image could therefore execute script in the application origin. | `frontend/src/app/api/messages/[conversationId]/route.ts:185-199`; `frontend/src/app/api/attachments/[attachmentId]/route.ts:39-53` | Detect content types on the server, allowlist safe types, and apply the headers already used by provider file downloads. |
| P1-5 | **Unauthenticated NLP administration endpoint.** The Python service exposes analysis and model retraining without authentication and listens on all interfaces in its container. Docker Compose publishes it only on localhost; other deployment exposure is unknown. | `ai/python/app/main.py:30-54`; `ai/python/Dockerfile:14-15`; `docker-compose.yml` | Require service authentication and keep the service on a private network. |
| P1-6 | **Authentication server actions appear to bypass Better Auth HTTP rate limits.** Rate limits are configured for Better Auth requests and are applied in its HTTP router. Login, registration, and password recovery forms call `auth.api` directly from server actions, where no equivalent limiter was found. OTP attempt limits within Better Auth may still apply. | `shared/auth/src/create-auth.ts:144-153`; `frontend/src/lib/server/auth-actions.ts:169,272-287,550,578`; `node_modules/better-auth/dist/api/index.mjs:167-175` | Add shared rate limiting to authentication actions and verify behavior with tests. |
| P1-7 | **No application-wide security headers.** Next configuration and the build manifest define no CSP, frame protection, `X-Content-Type-Options`, or HSTS. Hosting-level headers are unknown. | `frontend/next.config.mjs:5-19`; `frontend/.next/routes-manifest.json`; `backend/src/bootstrap.ts:6-23` | Add security headers for web and API responses, allowing the Google and Stripe origins the app needs. |
| P1-8 | **Realtime presence is broadcast across tenants.** Every verified connection receives all online user IDs and subsequent presence changes. The presence endpoint also emits typing events for any supplied conversation ID without checking membership. | `frontend/src/app/api/realtime/stream/route.ts:46-64`; `frontend/src/app/api/messages/presence/route.ts:36-56` | Scope presence to related users and authorize typing events against conversation membership. |

### P2

| ID | Risk | Evidence | Recommended action |
|---|---|---|---|
| P2-1 | **Home and intake always render signed-out content in the production build.** Both catch errors around `headers()` and the session lookup. The build prerenders both pages. Catching Next.js dynamic-rendering signals is the likely cause. | `frontend/src/app/[locale]/page.tsx:26-32`; `frontend/src/app/[locale]/intake/page.tsx:18-25`; `frontend/.next/prerender-manifest.json` | Rethrow Next.js control-flow errors with `unstable_rethrow`, or keep the pages static and resolve identity in a separate dynamic component. |
| P2-2 | **Incorrect canonical URLs and indexable private pages.** Every page inherits the locale home as canonical and hreflang targets, the same title and description, and `index, follow`. Robots blocking covers only some private areas; projects, billing, provider workspace, and platform are crawlable. | `frontend/src/app/[locale]/layout.tsx:44,89-122`; `frontend/src/app/robots.ts`; `frontend/src/app/sitemap.ts` | Add per-page metadata with self-canonical and matching hreflang URLs; set noindex on authenticated and authentication pages. |
| P2-3 | **In-memory realtime and rate limiting do not work across instances.** Events reach only clients connected to the same process. Rate limits reset per process. Each SSE connection writes presence every 15 seconds. | `frontend/src/lib/server/realtime-bus.ts:46-51`; `frontend/src/lib/server/discovery-rate-limit.ts:5-7`; `frontend/src/app/api/realtime/stream/route.ts:108-111` | Use Redis or another shared service for events and limits. |
| P2-4 | **Unbounded or capped lists.** Messaging, verification, and operations inbox queries use `limit: null`. Many other lists stop at a fixed 24, 50, 80, or 100 records. | `frontend/src/app/[locale]/messages/page.tsx:80`; `frontend/src/app/[locale]/messages/[conversationId]/page.tsx:57`; `frontend/src/app/api/messages/route.ts:62`; `frontend/src/app/[locale]/admin/verification/page.tsx:69`; `frontend/src/app/[locale]/ops/inbox/page.tsx:92-96` | Add consistent pagination. |
| P2-5 | **AI configuration errors silently switch to deterministic behavior.** | `ai/src/config.ts:76-90` | Fail startup in production when AI configuration is invalid, or surface a clear degraded state. |
| P2-6 | **Message assistant bypasses shared AI controls.** It calls Gemini directly, puts the API key in the URL query string, and has no rate limit in the handler. | `frontend/src/app/api/messages/[conversationId]/assist/route.ts:16-42` | Route through the shared AI client, send credentials in a header, and add rate limits. |
| P2-7 | **External calls during rendering and no Nest timeout.** Project pages reconcile Stripe while rendering; the CEO page generates AI insights while rendering. Nest requests forward cookies without an explicit timeout. | `frontend/src/app/[locale]/projects/[projectId]/page.tsx:280-281`; `frontend/src/app/[locale]/projects/[projectId]/pay/page.tsx:97`; `frontend/src/app/[locale]/blinkera-ceo/page.tsx:100-105`; `frontend/src/lib/server/marketplace-api.ts:84,283,445` | Move side effects out of rendering and add timeouts to backend requests. |
| P2-8 | **Rendering writes other data.** Message and notification pages create records during render and suppress errors. Workspace guards may change the active organization. | `frontend/src/app/[locale]/messages/page.tsx:56-74`; `frontend/src/app/[locale]/notifications/page.tsx:61`; `frontend/src/lib/server/workspace-guard.ts:30-35,216-221` | Perform writes in explicit actions or signup flows and log failures. |
| P2-9 | **Sandbox payment UI remains visible.** The transaction page always offers creation of a sandbox payment. Confirmation itself is disabled in production. | `frontend/src/app/[locale]/transactions/[transactionId]/page.tsx:172-178`; `shared/domain/src/payments.ts:82` | Hide sandbox controls in production and reject sandbox intent creation there. |
| P2-10 | **No CI and limited browser coverage.** No tracked CI workflow exists. Browser tests cover a few public pages and conditional authenticated flows, only on desktop Chromium. | `package.json`; `frontend/e2e/smoke/` | Add CI for lint, typecheck, unit and integration tests, builds, and critical bilingual E2E flows. |
| P2-11 | **No external monitoring.** Errors go to console logs only; client errors remain in the browser. | `frontend/src/lib/server/logger.ts:1-24`; `frontend/src/app/[locale]/error.tsx:20-27` | Add error tracking, alerting, and request correlation. |
| P2-12 | **Deployment configuration is inconsistent.** Root Vercel builds run migrations automatically; frontend Vercel builds do not. No deployment definition was found for Nest or the worker. | `vercel.json`; `frontend/vercel.json` | Define one deployment process and separate migrations from preview builds. |
| P2-13 | **Dashboard accessibility gaps.** Dashboard content is inside `div.dash-main`; several drawers lack dialog semantics and focus management; some controls lack labels. | `frontend/src/components/DashboardSidebarChrome.tsx:29-45,83`; `frontend/src/components/notifications/NotificationsCenter.tsx:1063-1091`; `frontend/src/app/[locale]/transactions/[transactionId]/page.tsx:99,159`; `frontend/src/app/[locale]/admin/platform/page.tsx:346` | Use a main landmark, add a shared accessible dialog/drawer, and label every control. |
| P2-14 | **Swagger and detailed health information are always exposed by Nest.** Health reveals migration status and configuration readiness and queries the database on each call. | `backend/src/bootstrap.ts:12-21`; `backend/src/health/health.controller.ts:14-82` | Restrict API documentation in production and reduce public health details. |
| P2-15 | **Provider data encryption can depend on the authentication secret.** Rotating `BETTER_AUTH_SECRET` would make files encrypted with the fallback key unreadable unless the old key is retained. | `database/src/provider-eco-core.ts:121-130` | Require a dedicated encryption key in production and document rotation. |
| P2-16 | **AI background queue appears disconnected.** No application caller of `enqueueAiRunJob` was found. | `shared/worker/src/ai-queue.ts:52`; `shared/worker/src/index.ts` | Confirm whether queued AI runs are intended and connect or remove the unused path. |

### P3

| ID | Risk | Evidence | Recommended action |
|---|---|---|---|
| P3-1 | Large client bundles, global CSS, and full translation catalogs increase transfer and hydration costs. | `frontend/src/app/[locale]/layout.tsx:143-150`; `frontend/src/components/messaging/WhatsAppInbox.tsx`; `frontend/src/app/globals.css` | Send only needed translation namespaces, split large client components, and measure bundle usage per route. |
| P3-2 | Repeated identity queries within a render. | `frontend/src/lib/server/dashboard.ts:50`; `frontend/src/components/DashboardShell.tsx:59` | Memoize per-request identity reads with React `cache()`. |
| P3-3 | Static marketing pages render dynamically because their shell reads identity. | `frontend/src/components/MarketingShell.tsx:20` | Separate personalized header state from static content. |
| P3-4 | Missing attachment bytes return HTTP 200 and disclose the internal storage key. | `frontend/src/app/api/attachments/[attachmentId]/route.ts:57-78` | Return 404 or 503 without internal storage details. |
| P3-5 | No localized 404 page; global error document is always English LTR. | `frontend/src/app/global-error.tsx`; absence of `frontend/src/app/**/not-found.tsx` | Add a bilingual not-found page and set language and direction on global errors. |
| P3-6 | Error states can also display empty states. | `frontend/src/app/[locale]/providers/page.tsx:44-54` | Render empty states only after successful loads. |
| P3-7 | Few optimized images; some images lack dimensions. | `frontend/src/components/messaging/WhatsAppInbox.tsx:404-415`; `frontend/src/components/notifications/NotificationsCenter.tsx:810-814`; `eslint.config.mjs` | Use `next/image` or set dimensions and lazy loading. |
| P3-8 | Sparse migration snapshots make future generated migrations harder to review. | `database/drizzle/meta/` | Check schema drift against a disposable database and restore a consistent snapshot baseline. |
| P3-9 | SEO origin falls back to localhost when no site URL is configured. Sitemap omits intake and join. | `frontend/src/lib/site-url.ts:5-22`; `frontend/src/app/sitemap.ts` | Require a production site URL and review sitemap entries. |
| P3-10 | Invitation emails use an unprefixed path. The proxy should redirect it to a locale, but the recipient's preferred language may not be preserved. | `shared/auth/src/create-auth.ts:84-86` | Include the intended locale in invitation links. |
| P3-11 | Registration reveals whether an email address already has an account. | `frontend/src/lib/server/auth-actions.ts:100-102` | Use a neutral registration response or accept and document this tradeoff. |
| P3-12 | Some interface text is hard-coded in English, including the messaging drawer close label and finance heading. | `frontend/src/components/messaging/WhatsAppInbox.tsx:2767,3337`; `frontend/src/app/[locale]/finance/page.tsx` | Move remaining strings into translation catalogs. |
| P3-13 | Nest session guard does not itself reject unverified email addresses. Better Auth requires verification at sign-in, so this is a defense-in-depth gap. | `backend/src/auth/session-auth.guard.ts:26-44` | Reject unverified sessions in the guard or document why downstream checks are sufficient. |

## 7. Unknowns and audit limits

- No runtime testing was performed. Current test, lint, typecheck, and build status is unknown; the existing build artifacts were only read.
- Deployed hosting, DNS, CDN headers, database state, backups, and enabled external integrations were not inspected.
- Not every database function behind every action was traced line by line. The inventory records the guards visible at pages, layouts, handlers, and the data functions that were inspected.
- Accessibility and performance notes are based on source and build artifacts, not on a fresh browser session.
