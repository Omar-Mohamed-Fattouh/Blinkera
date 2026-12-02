# Blinkera QA Audit Report

**Date:** 2026-12-02  
**Auditor role:** Independent Senior QA / Architecture / Security / Product / UI review  
**Scope:** Existing Blinkera application as implemented in this repository + local running services  
**Mode:** Audit-first — **no broad redesign implemented**

Companion docs: `ROUTE_INVENTORY.md`, `FEATURE_MATRIX.md`, `USER_JOURNEY_RESULTS.md`, `UI_UX_AUDIT.md`, `SECURITY_AUDIT.md`, `AI_QUALITY_REPORT.md`, `BLINKERA_IMPROVEMENT_BACKLOG.md`, `QA_TEST_STRATEGY.md`, `screenshots/`

---

## 1. Executive summary

Blinkera is a **credible early brokerage MVP**, not production-ready. Core domain slices exist and many are **server-authz backed**: Better Auth, org tenancy, buyer projects + multi-requirement packs, ops prepare/publish, provider listing/matching, proposals, deterministic scoring, commerce ledger honesty, EN/AR.

The product **does not yet complete** a clean end-to-end commercial loop for a fresh user without demo seed crutches. Nest is a stub relative to system design. NLP is real but noisy. UI workspaces are inconsistent and currently polluted by React hydration errors. Payments, platform admin, file storage, and full SEO are missing.

**Overall health: Amber — functional core, incomplete brokerage loop, quality/UX risks before scale.**

---

## 2. Overall product assessment

| Dimension | Grade | Notes |
|---|---|---|
| Product completeness | Partial | Vision path sketched; awards/payments/admin thin |
| Feature functionality | Mixed | Many WORKING/PARTIAL; few outright BROKEN pages |
| E2E journeys | Incomplete | Seeded segments work; full loop not closed |
| UI/UX | Uneven | Strong marketing; dense ops; nav confusion |
| AuthN/Z + tenancy | Fundamentally sound with gaps | Server helpers present; IDOR suite incomplete |
| AI quality | Early | Deterministic honest; NLP live but over-suggests |
| Architecture | Interim smell | Next BFF → DB; Nest not ready; DB→AI smell documented |
| Tests | Decent unit/integration; weak E2E browser | CI exists |
| Security posture | Acceptable for local MVP | Credential exposure in non-prod ops page; Nest unready |

---

## 3. Architecture findings

**Verified topology**

- `frontend/` Next.js App Router + next-intl + server actions  
- `backend/` Nest with `/health`, `/v1/me` only  
- `ai/` TS adapters + `ai/python` FastAPI NLP  
- `database/` Drizzle + ~20 migrations + repositories  
- `packages/` auth, config, contracts, domain, worker  

**Boundary violations / smells (documented & confirmed)**

1. Frontend owns marketplace business rules via `@blinkera/database` (interim exception).  
2. Database layer imports `@blinkera/ai` for analysis submit.  
3. Nest health: `database: missing`, `auth: disabled`.  
4. Worker exists for category sync; not observed as long-running dependency of web path.

**Duplicates:** No live `frontend/web` tree on disk (stale index noise only).

---

## 4. Feature completeness snapshot

From `FEATURE_MATRIX.md` (approx.):

- **WORKING:** login (seeded), org hub, buyer project detail packs, ops publish state, provider matching (listed), commerce policy UI/seed, i18n base, matching sync-on-list  
- **PARTIALLY_WORKING:** analysis adapters, clarifications, proposals E2E, recommendations, negotiations/agreements, Nest, worker, SEO metadata, notifications  
- **BROKEN:** hydration stability (dev), some UX flows (active org deep-link)  
- **MISSING:** payments/escrow, platform admin console, category admin UI, audit logs, file storage, Playwright E2E  

Exact counts in final summary section.

---

## 5. User journey results

See `USER_JOURNEY_RESULTS.md`.

- Buyer: **PARTIAL** (projects/analysis ok; recommendations empty; payments missing)  
- Provider: **PARTIAL** (matches work after workspace select; proposal E2E thin)  
- Ops: **PARTIAL** (desk/inbox/commerce work; hydration; AuthShell leftovers)  
- Platform admin: **FAIL / MISSING**

---

## 6. AI quality findings

See `AI_QUALITY_REPORT.md`.

- NLP service healthy; 10 scenarios executed with **real** responses.  
- Primary category often ok; **requirement packs noisy**; confidence ~0.07–0.14.  
- Demo UI analysis labeled deterministic — honest.  
- OpenAI path **NOT_TESTABLE** this pass.  
- Home AI copy outdated vs live NLP.

---

## 7. Security findings

See `SECURITY_AUDIT.md`.

Highest practical issues: **unauthenticated `/dev/email` when outbox flag is on (P1)**; org-kind not enforced in `authorizeOrganizationAction`; non-prod ops credential rendering; Nest auth/DB unreadiness; incomplete IDOR automation; preserve payment honesty.

Follow-up enrichment from parallel audits: [AI quality audit](46888dd1-3bd0-4045-a262-22135a51413e), [Route and feature inventory](bf215fa6-8e65-4d55-84b1-e89018ad513d), [Architecture and stack audit](b2b2e62b-535e-42c2-8c31-d20c5c77db22), [Security and authz audit](9df3e9ef-3725-4507-9422-31bf31976989).
Positive: org/platform authorization helpers used widely; buyer blocked from ops desk; matched-only provider inbox.

---

## 8. UI/UX findings

See `UI_UX_AUDIT.md`.

Priorities: hydration overlays, shell unification, desktop nav visibility, ops density, active-org friction, AI honesty copy.

Screenshot: `screenshots/public/home-en-desktop.png` (additional PNGs blocked when browser window hidden).

---

## 9. Responsive findings

- Mobile emulation exercised briefly; full 4-viewport screenshot matrix incomplete.  
- Arabic homepage RTL verified structurally.  
- Workspaces appear Menu-first; desktop sidebar behavior needs CSS verification after hydration fix.

---

## 10. Performance and SEO

| Item | Result |
|---|---|
| Lighthouse | **Not run** — no fabricated scores |
| `force-dynamic` | Many workspace pages — expected for auth data; hurts caching |
| Metadata | Locale title/description present |
| Sitemap/robots/OG/canonical | **Not found** |
| Bundle analysis | Not run |
| Nest latency | N/A for marketplace (BFF path) |

---

## 11. Major risks

1. Shipping dual API surfaces (Next BFF vs Nest stub) without parity.  
2. Marketing/AI honesty drift.  
3. NLP over-matching providers into wrong categories.  
4. UX trust eroded by hydration errors.  
5. Incomplete shortlist→buyer decision loop.  
6. Any staging deploy with `NODE_ENV=development` exposing ops passwords.

---

## 12. Evidence and limitations

**Executed**

- Docs + repo inspection  
- Browser journeys: home EN/AR, login, ops desk/opportunities/proposals/commerce, buyer account/projects/detail, provider account/opportunities, authz denial  
- NLP 10-scenario API tests  
- Softa match count via DB  
- Health probes for web/API/NLP  
- Unit test file inventory + commerce-fees previously green  

**Not executed / blocked**

- Softa interactive login  
- OpenAI live  
- Lighthouse / axe full  
- Full Playwright  
- Payment provider  
- Exhaustive IDOR  
- Many additional screenshots (window paint blocked)

**Distinguished:** Verified browser/API/DB findings vs suspected (buyer advanced status escalation) marked in security doc.

---

## 13. Final quantitative summary

| Metric | Value |
|---|---|
| Next routes inventoried | **35** |
| Nest routes | **2** |
| Features WORKING (matrix) | **~9** |
| PARTIALLY_WORKING | **~16** |
| BROKEN | **~2** (hydration; org deep-link friction treated as broken UX) |
| MISSING | **~7** major capabilities |
| Critical security (P0) | **0 proven in local** |
| High security/architecture (P1) | Unauthenticated `/dev/email` (when flag on); Nest unreadiness; IDOR suite gap; AI pack noise + OpenAI pack mislabel; org-kind authz gap (P2) |
| Failed full E2E journeys | Buyer commercial loop; Platform admin; Payments |
| Top improvements | See backlog BL-001…BL-020 |

---

## 14. Recommended phases (await approval)

1. Stabilize UX/hydration/shells/security HTML leaks  
2. AI pack quality + honesty  
3. Authz tests + Nest readiness decision  
4. Close brokerage loop (shortlist→recs→agreement)  
5. Payments/admin/SEO only after above  

**Do not begin massive redesign until this audit package is reviewed.**
