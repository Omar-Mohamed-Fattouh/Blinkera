# Blinkera SEO audit

27 December 2026.

## Indexation policy

Eleven public pages are indexable in English and Arabic: home, how it works, for buyers, for providers, about, contact, FAQ, terms, privacy, and start. The sitemap contains these 22 URLs with language alternatives.

All other localized pages, including authentication, buyer, provider, and operations pages, are `noindex, nofollow`. The provider directory requires authentication and is therefore excluded. Private metadata uses generic page names and does not include customer or project data.

`robots.txt` disallows `/api/` and references the sitemap. Private pages remain crawlable so search engines can see their `noindex` directives.

## Changes

- `frontend/src/lib/seo.ts` defines bilingual titles, descriptions, canonical URLs, Open Graph and Twitter metadata, and language alternatives for English, Arabic, and `x-default`.
- The proxy adds `X-Robots-Tag: noindex, nofollow` to non-public pages and APIs.
- The homepage includes Organization and WebSite JSON-LD without invented ratings, prices, or addresses.
- `tests/seo-and-request-origin.test.ts` checks that every localized page declares metadata. `frontend/e2e/smoke/seo.spec.ts` checks rendered metadata, sitemap, headers, and indexing directives.

## Rendered results

| Route | Title | Canonical | Robots meta | X-Robots-Tag |
|---|---|---|---|---|
| /en | Blinkera — From business idea to qualified providers | http://localhost:3000/en | index, follow | — |
| /ar | بلينكيرا — من فكرة العمل إلى مزودين مؤهلين | http://localhost:3000/ar | index, follow | — |
| /en/how-it-works | How Blinkera works · Blinkera | http://localhost:3000/en/how-it-works | index, follow | — |
| /ar/how-it-works | كيف تعمل بلينكيرا · بلينكيرا | http://localhost:3000/ar/how-it-works | index, follow | — |
| /en/for-buyers | For buyers · Blinkera | http://localhost:3000/en/for-buyers | index, follow | — |
| /en/for-providers | For providers · Blinkera | http://localhost:3000/en/for-providers | index, follow | — |
| /en/start | Start a business · Blinkera | http://localhost:3000/en/start | index, follow | — |
| /en/about | About Blinkera · Blinkera | http://localhost:3000/en/about | index, follow | — |
| /en/contact | Contact Blinkera · Blinkera | http://localhost:3000/en/contact | index, follow | — |
| /en/faq | Frequently asked questions · Blinkera | http://localhost:3000/en/faq | index, follow | — |
| /en/terms | Terms of service · Blinkera | http://localhost:3000/en/terms | index, follow | — |
| /en/privacy | Privacy policy · Blinkera | http://localhost:3000/en/privacy | index, follow | — |
| /en/login | Sign in · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /ar/login | تسجيل الدخول · بلينكيرا | — | noindex, nofollow | noindex, nofollow |
| /en/register?intent=customer | Create an account · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/join | Join Blinkera · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/account/password | Password and recovery · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/projects | My projects · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /ar/projects | مشاريعي · بلينكيرا | — | noindex, nofollow | noindex, nofollow |
| /en/account?switch=1 | Account and workspaces · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/messages | Messages · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /ar/messages | الرسائل · بلينكيرا | — | noindex, nofollow | noindex, nofollow |
| /en/notifications | Notifications · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /ar/notifications | الإشعارات · بلينكيرا | — | noindex, nofollow | noindex, nofollow |
| /en/discover | AI Discovery · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/projects/new | Create a project · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/billing | Billing · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/account/profile | My profile · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/provider | Provider workspace section · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/provider/workspace | Provider workspace section · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/opportunities | Opportunities · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/admin | Operations dashboard · Blinkera | — | noindex, nofollow | noindex, nofollow |
| /en/ops | Platform administration · Blinkera | — | noindex, nofollow | noindex, nofollow |


## Lighthouse interpretation

Public pages scored 92 for SEO. The only weighted SEO failure was the canonical audit: Lighthouse ran against `localhost:3100`, while canonical URLs correctly point to the configured origin `localhost:3000`. The rendered canonical paths match their pages.

Private pages now score 66 because Lighthouse penalizes pages blocked from indexing. This is intentional. Previously, most private pages inherited the homepage's indexable metadata.

## Remaining gaps

- Unknown unmatched URLs return HTTP 404 with Next.js's default page. The localized not-found component renders when a route calls `notFound()`.
- The provider workspace section uses a generic title, "Provider workspace section".
- Public production URLs, Google Search Console, and external rich-results testing were not available. JSON-LD was parsed successfully in the browser.
