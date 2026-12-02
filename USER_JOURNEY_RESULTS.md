# User Journey Results

**Audit date:** 2026-12-02  
**Environment:** Local Next (`:3000`), Nest (`:3001`), NLP (`:8100`), Postgres via app `.env`  
**Accounts used:** `ops@blinkera.local`, `buyer1@demo.blinkera.local`, `provider1@demo.blinkera.local`  
**Not used:** Softa personal email login (password unknown); Softa matching verified via DB only

Verdict per journey: **PASS** | **PARTIAL** | **FAIL** | **BLOCKED**

---

## Buyer journey — PARTIAL

| Step | Result | Evidence |
|---|---|---|
| 1 Registration | NOT_RETESTED | Seeded demo buyer used |
| 2 Login | PASS | Browser login → `/account` as Demo Buyer 1 |
| 3 Profile completion | N/A | No separate buyer profile entity beyond org |
| 4 Organization setup | PASS | Demo Buyer Co 1 listed; Enter buyer workspace |
| 5 Project creation | PARTIAL | Create page exists; not freshly created this pass |
| 6 Project submission / send to ops | PARTIAL | “Send to Blinkera ops” + status controls visible on project detail |
| 7 AI analysis | PASS (labeled) | Analysis shown as `deterministic_dev` with facts + review items |
| 8 Clarification questions | NOT_TESTED | Route exists; no open clarifications for buyer1 |
| 9 Requirement review | PASS | Multi-need pack with Accept/Reject |
| 10 Project tracking | PASS | List metrics + detail status `awaiting_review` |
| 11 Published opportunities | N/A (buyer) | Buyer does not browse marketplace by design |
| 12–14 Proposal view/compare/select | FAIL for this account | Recommendations metric `0`; no shortlist visible |
| 15 Transaction tracking | FAIL / MISSING | No payment transactions |
| 16 Notifications | NOT_TESTED | Page exists |

**Break points:** commercial loop incomplete for buyer1 (no shortlisted offers); payments missing; clarification/notification not exercised.

---

## Provider journey — PARTIAL

| Step | Result | Evidence |
|---|---|---|
| 1–2 Register/login | PASS (seeded) | `provider1@demo.blinkera.local` |
| 3–4 Profile/company | PARTIAL | Membership exists; must Enter workspace from hub; deep-link `/opportunities` without active org redirected to create company |
| 5–6 Categories/capabilities | PASS (seeded) | Listed; Software Development · UI/UX Design |
| 7 Opportunity discovery | PASS | `/opportunities` showed **21 matched posts** |
| 8 Opportunity details | PARTIAL | List CTAs present; detail page code verified earlier; not deep-opened this pass |
| 9–12 Proposals | PARTIAL | Pages/shells exist; fresh draft not submitted this pass; ops inbox has many seed proposals |
| 13 Notifications | NOT_TESTED | |
| 14 Transactions | MISSING | |

**Softa (real org):** listed with categories technology/software-development/legal-services; **24** published matches in DB — empty inbox was a prior matching/list timing issue, now mitigated.

**Break points:** active-organization friction; proposal E2E not fully browser-walked; payments missing.

---

## Operations journey — PARTIAL

| Step | Result | Evidence |
|---|---|---|
| 1 Login | PASS | Ops credentials |
| 2 Dashboard | PASS | `/admin` desk with metrics + published queue |
| 3–4 New project notification / review | PARTIAL | Ready-to-prepare metric `0`; desk shows published work |
| 5 AI analysis review | PARTIAL | Via project/ops flows; desk itself shows posts not raw analysis |
| 6–8 Requirement edit / info request / approval | PARTIAL | Code exists (requirements ops); not fully clicked |
| 9–11 Opportunity create/publish/match | PASS (seeded state) | Published posts + provider matches observed |
| 12 Proposal inbox | PASS | `/admin/proposals` large inbox |
| 13–15 AI eval / shortlist / buyer recs | PARTIAL | Ranking code/tests; buyer1 still 0 recs |
| 16 Transactions | MISSING | Ledger only |
| 17 Commission management | PASS | `/admin/commerce` policies + create form |

**Break points:** hydration error on desk; AuthShell leftover on proposal detail; no payment; incomplete shortlist→buyer loop for audited buyer.

---

## Platform admin journey — FAIL / MOSTLY MISSING

| Step | Result |
|---|---|
| User management | MISSING |
| Organization management UI | MISSING (DB/seed only) |
| Role/permission management UI | MISSING (domain matrix code-only) |
| Category management UI | MISSING (seed/sync) |
| Commission policy management | PASS (ops commerce) |
| AI configuration UI | MISSING (env-driven) |
| Platform settings | MISSING |
| Audit logs | MISSING |

Ops desk ≠ full platform admin console.

---

## Cross-cutting authz checks

| Check | Result |
|---|---|
| Unauthenticated `/projects` | Redirects to login (`307` → `/en/login?next=%2Fprojects`) |
| Buyer → `/admin` | Redirected to `/ops?error=flash.opsNotLinked` with denial message |
| Provider matches isolated | Provider1 sees software/UI matches only |
| Nest API readiness | Health OK but `database: missing`, `auth: disabled` — not production API boundary |

---

## End-to-end verdict

No single role completed a full commercial loop (project → publish → propose → shortlist → agree → ledger → pay) in this audit session without relying on pre-seeded intermediate state. Core slices work; **E2E brokerage award path is incomplete**.
