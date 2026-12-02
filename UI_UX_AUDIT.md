# Blinkera UI/UX Audit

**Audit date:** 2026-12-02  
**Method:** Live browser snapshots on localhost + one saved homepage screenshot.  
**Screenshot store:** `screenshots/` (see `screenshots/README.md` for capture limitations).

## Overall visual assessment

Blinkera’s marketing homepage feels comparatively polished (full-bleed industrial hero, clear brand, intentional typography via Syne/DM Sans/Noto Arabic). Authenticated workspaces feel functional but denser, with inconsistent shell chrome and frequent **dev hydration issue overlays** that block interaction.

Product fit for B2B brokerage: promising on public site; workspace UX still “ops console / MVP denseness” rather than enterprise calm.

---

## Cross-cutting issues

### UX-01 Dual navigation models (P2)
- **Problem:** Marketing/Auth use `SiteHeader` + Menu; workspaces use `DashboardShell` sidebar + topbar; some pages still `AuthShell`. Users previously reported disappearing/confusing headers.
- **Evidence:** Softa screenshot history (AuthShell opportunities); current DashboardShell opportunities; `/ops` and `/admin/proposals/[id]` still AuthShell.
- **Impact:** Users lose orientation between roles and pages.
- **Fix:** Finish shell unification; one persistent role chrome.

### UX-02 Desktop nav collapses to “Menu” (P2)
- **Problem:** Even on desktop snapshots, primary nav is behind a Menu control (`DashboardNav` mobile pattern). Sidebar may be CSS-hidden depending on viewport CSS.
- **Evidence:** `/admin`, `/projects`, `/opportunities` snapshots show Menu button, not always visible nested sidebar groups.
- **Impact:** Nested “marketplace / decisions” IA is hard to discover.
- **Fix:** Always-visible desktop sidebar; Menu only &lt;768px.

### UX-03 React hydration errors (P1 UX / P2 quality)
- **Problem:** Next.js “1 Issue” hydration overlays on `SiteHeader`, `admin/page.tsx`, `projects/page.tsx`.
- **Evidence:** Browser issue overlay text citing those files; clicks intercepted.
- **Impact:** Trust, accessibility, and automation broken; looks unstable.
- **Fix:** Remove SSR/client divergent rendering (dates, `window` branches, locale formatting).

### UX-04 Ops desk density (P2)
- **Problem:** Long unpaged lists of published opportunities/proposals; hard to scan by project pack on desk home.
- **Evidence:** `/admin` and `/admin/proposals` huge snapshots.
- **Impact:** Ops cannot prioritize next action beyond the banner.
- **Fix:** Filters, pack grouping on desk, pagination, stronger “Do this next”.

### UX-05 Active organization friction (P2)
- **Problem:** Provider with existing membership redirected to “Create your company” when no active org cookie.
- **Evidence:** `provider1` → `/opportunities` → `/organizations/new?kind=provider`.
- **Impact:** Looks like data loss; blocks matching inbox.
- **Fix:** Auto-select sole membership; clearer “select workspace” interstitial.

### UX-06 Empty / guidance states (P3 improving)
- **Problem historically:** Softa empty opportunities without list guidance.
- **Current:** Opportunities page has metrics + list-needed banner copy (verified in code + provider1 listed state).
- **Fix:** Keep; add Softa-specific verification in demo script.

### UX-07 AI honesty copy drift (P2)
- **Problem:** Home claims deterministic-only analyzer while NLP is live.
- **Evidence:** `/en` and `/ar` copy vs NLP health/analyze success.
- **Impact:** Trust/compliance with product rules.
- **Fix:** Dynamic honesty based on configured provider.

### UX-08 Commerce honesty (positive)
- Ledger screens clearly state no escrow/payment success — preserve this pattern.

### UX-09 Arabic RTL (positive / partial)
- `/ar` sets `dir=rtl`, Arabic title, localized CTAs — verified.
- Full RTL visual pass of dashboards not completed (screenshot window blocked).

---

## Page notes

| Page | Quality | Notes |
|---|---|---|
| Home EN | Strong | Brand-first hero; screenshot `screenshots/public/home-en-desktop.png` |
| Home AR | Strong structure | Localized; RTL |
| Login | Good | Clear form; hydration overlay |
| Account hub | Good | Role isolation messaging clear |
| Buyer projects | Fair | Metrics helpful; hydration; Menu nav |
| Buyer project detail | Fair–Good | Pack + analysis hierarchy readable; advanced status clutter |
| Ops desk | Fair | Useful next-action banner; list overload; hydration |
| Ops commerce | Good | Metrics + honesty |
| Provider opportunities | Good | Metrics + matched list when listed |
| Ops proposal detail | Fair | Feature-rich but AuthShell inconsistency |

## Responsive

| Viewport | Result |
|---|---|
| Desktop ~1440 | Homepage OK; workspaces Menu-centric |
| Mobile 390×844 (emulated) | Emulation applied; commerce still usable; full matrix incomplete |
| Tablet | Not fully captured |
| Screenshot failures | Cursor browser window hidden blocked additional PNGs |

## Accessibility (limited)

- Many inputs have accessible names in snapshots (good).
- Hydration overlays harm focus/click.
- No axe-core run this pass → **do not claim WCAG compliance**.
- Heading hierarchy generally present (h1 page titles).

## Redesign vs refine

| Needs redesign | Needs refine only |
|---|---|
| Ops desk information architecture | Home hero polish |
| Global authenticated navigation IA | Commerce honesty panels |
| Proposal evaluation workspace density | Provider opportunities empty/list states |
| Platform admin (missing) | Login/register basics |
