# Blinkera responsive UX audit

27 December 2026.

## Requested interface changes

1. The refresh icon was removed from the mobile header. Pull-to-refresh remains available.
2. The mobile menu is a borderless, transparent button with three lines. Its vertical center matches the logo and brand name in English and Arabic.
3. Skeleton loading was replaced by a centered money bag that fills with Blinkera green. The top progress line remains during navigation.
4. The notifications page shows Inbox, Unread, search, and a collapsible filter control. Other views and secondary actions are in three-dot menus. All previous notification actions remain available.

## Viewport checks

The final production crawl checked each listed page at 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920 CSS pixels.

| Route | Session | Status | Horizontal overflow |
|---|---|---:|---|
| /en | public | 200 | None |
| /ar | public | 200 | None |
| /en/how-it-works | public | 200 | None |
| /ar/how-it-works | public | 200 | None |
| /en/for-buyers | public | 200 | None |
| /en/for-providers | public | 200 | None |
| /en/start | public | 200 | None |
| /en/about | public | 200 | None |
| /en/contact | public | 200 | None |
| /en/faq | public | 200 | None |
| /en/terms | public | 200 | None |
| /en/privacy | public | 200 | None |
| /en/login | public | 200 | None |
| /ar/login | public | 200 | None |
| /en/register?intent=customer | public | 200 | None |
| /en/join | public | 200 | None |
| /en/account/password | public | 200 | None |
| /en/projects | customer | 200 | None |
| /ar/projects | customer | 200 | None |
| /en/account?switch=1 | customer | 200 | None |
| /en/messages | customer | 200 | None |
| /ar/messages | customer | 200 | None |
| /en/notifications | customer | 200 | None |
| /ar/notifications | customer | 200 | None |
| /en/discover | customer | 200 | None |
| /en/projects/new | customer | 200 | None |
| /en/billing | customer | 200 | None |
| /en/account/profile | customer | 200 | None |
| /en/provider | provider | 200 | None |
| /en/provider/workspace | provider | 200 | None |
| /en/opportunities | provider | 200 | None |
| /en/admin | platform | 200 | None |
| /en/ops | platform | 200 | None |


Menu, logo, and wordmark centers were identical at 320, 390, and 768 px in both English and Arabic. The menu button had no border and a transparent background. Notification menus stayed within a 390 px viewport in both languages.

## Console errors

- Login and registration on port 3100: Google sign-in rejected the unregistered local origin.
- Provider workspace: a 500 response occurred because the audit server used a temporary authentication secret, which changed the derived key for existing encrypted provider data.
- The notification test intentionally simulated one 500 response to verify the error message and retry action.

## Remaining gaps

The crawl measured document-level horizontal overflow; it did not visually inspect every element on every route. Dynamic detail pages were sampled rather than exhaustively tested. No physical mobile device was used.
