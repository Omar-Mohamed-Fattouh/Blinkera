# Blinkera performance audit

27 December 2026. Measurements compare local production builds on port 3100 using Lighthouse 12.8.2 and installed Chrome. The user's screenshots showed lower scores because they were taken on the Next.js development server. The NestJS API was not running, so the frontend used its direct-database fallback.

## Changes

- The locale layout sends only the translation namespaces used by client components. The English homepage HTML decreased from 238,207 to 113,975 bytes, and the Arabic homepage from 286,649 to 129,248 bytes.
- Session, organization, and dashboard identity reads are deduplicated within a single server render. Server actions bypass this cache, and changing the active organization invalidates it. No cross-user cache was added.
- The projects page starts identity loading in parallel, and the account page avoids unnecessary work before redirects.
- Unread-message badges use aggregate queries, read receipts are inserted in bulk, and the inbox loads only the latest visible message per conversation.
- Notification counts use one aggregate query. Notification requests are canceled when superseded, and realtime refreshes are debounced.
- Proposal ranking loads provider data and evaluations in batches.
- Header logos load eagerly with explicit dimensions; unnecessary logo preloads were removed. Footer links no longer prefetch every destination.
- Marketplace API reads and Python NLP analysis have timeouts.

## Lighthouse scores

Each cell shows baseline → final. The how-it-works and messages rows were rerun after small accessibility fixes on the final build; the other rows are from the immediately preceding build.

| Route | Device | Performance | Accessibility | Best Practices | SEO |
|---|---|---:|---:|---:|---:|
| /en | mobile | 84 → 87 | 100 → 100 | 100 → 100 | 92 → 92 |
| /en | desktop | 99 → 99 | 100 → 100 | 100 → 100 | 92 → 92 |
| /ar | mobile | 84 → 81 | 100 → 100 | 100 → 100 | 92 → 92 |
| /en/register?intent=customer | mobile | 77 → 81 | 97 → 97 | 100 → 100 | 100 → 66 |
| /en/how-it-works | mobile | 83 → 84 | 99 → 100 | 100 → 100 | 92 → 92 |
| /en/providers → /en/login | mobile | 67 → 79 | 97 → 97 | 100 → 100 | 92 → 66 |
| /en/projects | mobile | 84 → 93 | 96 → 100 | 96 → 96 | 92 → 66 |
| /en/projects | desktop | 99 → 100 | 96 → 100 | 100 → 100 | 92 → 66 |
| /en/account → /en/projects | mobile | 97 → 89 | 96 → 100 | 96 → 96 | 92 → 66 |
| /en/messages | mobile | 88 → 92 | 90 → 100 | 100 → 100 | 61 → 66 |
| /en/notifications | mobile | 91 → 96 | 94 → 100 | 100 → 100 | 92 → 66 |
| /en/notifications | desktop | 100 → 100 | 94 → 100 | 100 → 100 | 92 → 66 |
| /en/discover | mobile | 90 → 93 | 100 → 100 | 100 → 100 | 92 → 66 |
| /en/provider/workspace → /en/provider/workspace/overview | mobile | 61 → 71 | 100 → 100 | 96 → 96 | 92 → 66 |
| /en/admin | mobile | 90 → 91 | 96 → 100 | 100 → 100 | 61 → 66 |


## Laboratory metrics

| Route | Device | LCP ms | FCP ms | TBT ms | CLS | TTFB ms | HTML bytes |
|---|---|---:|---:|---:|---:|---:|---:|
| /en | mobile | 3808 → 3989 | 1392 → 1385 | 246 → 100 | 0.002 → 0.000 | 34 → 29 | 238207 → 113975 |
| /en | desktop | 925 → 890 | 387 → 347 | 30 → 13 | 0.001 → 0.000 | 16 → 14 | 238207 → 113975 |
| /ar | mobile | 3670 → 4091 | 1523 → 1379 | 253 → 259 | 0.002 → 0.000 | 16 → 11 | 286649 → 129248 |
| /en/register?intent=customer | mobile | 4091 → 4050 | 1680 → 1516 | 358 → 264 | 0.028 → 0.020 | 58 → 56 | 243808 → 113929 |
| /en/how-it-works | mobile | 4047 → 4139 | 1368 → 1392 | 204 → 161 | 0.002 → 0.000 | 55 → 64 | 224720 → 98944 |
| /en/providers → /en/login | mobile | 4877 → 4698 | 2669 → 2166 | 430 → 154 | 0.043 → 0.055 | 61 → 22 | 430981 → 168831 |
| /en/projects | mobile | 4219 → 1422 | 1530 → 860 | 143 → 317 | 0.000 → 0.000 | 29 → 31 | 229467 → 99055 |
| /en/projects | desktop | 878 → 385 | 390 → 238 | 6 → 0 | 0.004 → 0.000 | 32 → 27 | 229467 → 99055 |
| /en/account → /en/projects | mobile | 2198 → 1905 | 1456 → 1002 | 135 → 429 | 0.000 → 0.000 | 24 → 18 | 419919 → 159524 |
| /en/messages | mobile | 1999 → 1913 | 985 → 872 | 447 → 322 | 0.005 → 0.004 | 30 → 27 | 232419 → 102825 |
| /en/notifications | mobile | 1592 → 1445 | 1002 → 954 | 369 → 242 | 0.000 → 0.000 | 35 → 21 | 219899 → 83085 |
| /en/notifications | desktop | 422 → 384 | 279 → 239 | 0 → 10 | 0.004 → 0.000 | 30 → 23 | 219899 → 83085 |
| /en/discover | mobile | 1669 → 1433 | 1005 → 845 | 416 → 329 | 0.000 → 0.027 | 36 → 22 | 216550 → 85963 |
| /en/provider/workspace → /en/provider/workspace/overview | mobile | 4083 → 3515 | 1489 → 1026 | 1167 → 780 | 0.000 → 0.000 | 87 → 91 | 410629 → 150415 |
| /en/admin | mobile | 1694 → 1474 | 1016 → 920 | 385 → 381 | 0.000 → 0.000 | 39 → 29 | 263589 → 133192 |


CLS was below 0.1 in every measured run. Several mobile pages still exceed the 2.5-second LCP target. Real-user LCP, INP, and CLS at the 75th percentile were not available. TBT is only a laboratory indicator of main-thread blocking.

## JavaScript bundles

| Route | Baseline first-load JS | Final first-load JS |
|---|---:|---:|
| `/[locale]` | 671 KB | 697 KB |
| `/[locale]/account` | 684 KB | 711 KB |
| `/[locale]/projects` | 684 KB | 699 KB |
| `/[locale]/notifications` | 733 KB | 764 KB |
| `/[locale]/messages` | 787 KB | 822 KB |
| `/[locale]/register` | 675 KB | 701 KB |
| `/[locale]/platform` | 1148 KB | 1175 KB |


First-load JavaScript increased by roughly 15–35 KB uncompressed per route. The optional Web Vitals component is included in a shared initial chunk even when monitoring is disabled. The reduction in HTML is substantially larger than this increase, but the JavaScript increase is a regression that should be addressed.

## Remaining findings

| Severity | Finding | Notes |
|---|---|---|
| High | Mobile LCP on public pages | The English homepage measured 3,989 ms and the Arabic homepage 4,091 ms. |
| High | Provider workspace performance | Improved from 61 to 71, still the lowest directly loaded workspace score. The audit server also returned a provider-data error because its temporary authentication secret could not decrypt existing provider data. |
| Medium | Render-blocking global CSS | Two stylesheets load on every audited page; the main one is about 54 KB transferred. Splitting CSS by route group would reduce public-page cost. |
| Medium | Client JavaScript | React, Next.js, and shared client components remain a large part of initial loading. |
| Medium | Full conversation history | Opening a conversation still loads its complete history to preserve access to older messages. |
| Low | Duplicate notification refresh | A local notification action and its realtime event can each refresh the list. |
| Low | Redirects | Anonymous requests to private pages redirect to sign-in, and some workspace entry routes redirect to their default section. |
| Low | Measurement variability | How-it-works mobile performance measured 95 and then 84 on a later run. Each table value is a single run. |

PageSpeed Insights was not run because no public production URL was provided. Database query plans under production load were not measured.
