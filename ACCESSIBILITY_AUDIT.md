# Blinkera accessibility audit

27 December 2026. Target: WCAG 2.2 Level AA. This audit does not establish full WCAG compliance.

## Changes

- Removed the refresh button from the mobile workspace header. The menu is now a borderless three-line button aligned with the logo and brand name, with an accessible name and expanded state.
- The mobile drawer traps focus, makes background content inert, closes with Escape, and restores focus. The closed drawer is inert.
- Added skip links and a single main landmark to the dashboard and homepage. Current navigation links expose `aria-current`.
- Darkened low-contrast text, sidebar labels, table headers, input borders, and discovery links. Added visible keyboard focus indicators.
- Replaced skeleton screens with a centered loading indicator announced through a polite status region. Animations and smooth scrolling respect reduced motion.
- Notifications use keyboard-operable menus. The preferences dialog manages focus and restores it when closed. Keyboard shortcuts apply only within the notification list.
- Conversation rows can be opened with the keyboard. Messaging controls have localized accessible names, including the mobile assistant button, and messaging dialogs manage focus.
- The account menu is a disclosure with unique identifiers, Arabic labels, and Escape handling.
- Added a primary heading to messaging pages, corrected heading levels in messaging and on the how-it-works page, and labeled the profile photo input.

## Automated browser results

Final crawl of 33 public, buyer, provider, and operations page loads in English and Arabic, using axe-core with WCAG 2 A/AA, 2.1 A/AA, and 2.2 AA tags.

| Route | Final route | Language / direction | H1 count | Main count | Axe violations |
|---|---|---|---:|---:|---|
| /en | /en | en / ltr | 1 | 1 | None |
| /ar | /ar | ar / rtl | 1 | 1 | None |
| /en/how-it-works | /en/how-it-works | en / ltr | 1 | 1 | None |
| /ar/how-it-works | /ar/how-it-works | ar / rtl | 1 | 1 | None |
| /en/for-buyers | /en/for-buyers | en / ltr | 1 | 1 | None |
| /en/for-providers | /en/for-providers | en / ltr | 1 | 1 | None |
| /en/start | /en/start | en / ltr | 1 | 1 | None |
| /en/about | /en/about | en / ltr | 1 | 1 | None |
| /en/contact | /en/contact | en / ltr | 1 | 1 | None |
| /en/faq | /en/faq | en / ltr | 1 | 1 | None |
| /en/terms | /en/terms | en / ltr | 1 | 1 | None |
| /en/privacy | /en/privacy | en / ltr | 1 | 1 | None |
| /en/login | /en/login | en / ltr | 1 | 1 | color-contrast (1) |
| /ar/login | /ar/login | ar / rtl | 1 | 1 | None |
| /en/register?intent=customer | /en/register?intent=customer | en / ltr | 1 | 1 | color-contrast (1) |
| /en/join | /en/join | en / ltr | 1 | 1 | None |
| /en/account/password | /en/account/password | en / ltr | 1 | 1 | None |
| /en/projects | /en/projects | en / ltr | 1 | 1 | None |
| /ar/projects | /ar/projects | ar / rtl | 1 | 1 | None |
| /en/account?switch=1 | /en/account?switch=1 | en / ltr | 1 | 1 | None |
| /en/messages | /en/messages | en / ltr | 1 | 1 | None |
| /ar/messages | /ar/messages | ar / rtl | 1 | 1 | None |
| /en/notifications | /en/notifications | en / ltr | 1 | 1 | None |
| /ar/notifications | /ar/notifications | ar / rtl | 1 | 1 | None |
| /en/discover | /en/discover | en / ltr | 1 | 1 | None |
| /en/projects/new | /en/projects/new | en / ltr | 1 | 1 | None |
| /en/billing | /en/billing | en / ltr | 1 | 1 | None |
| /en/account/profile | /en/account/profile | en / ltr | 1 | 1 | None |
| /en/provider | /en/provider/workspace/overview | en / ltr | 1 | 1 | None |
| /en/provider/workspace | /en/provider/workspace/overview | en / ltr | 1 | 1 | None |
| /en/opportunities | /en/opportunities | en / ltr | 1 | 1 | None |
| /en/admin | /en/admin | en / ltr | 1 | 1 | None |
| /en/ops | /en/platform | en / ltr | 1 | 1 | None |


The two remaining axe violations concern the Google sign-in button. On port 3100, Google rejected the origin because it is not registered for the OAuth client, and the resulting button rendered with poor contrast. Recheck this button on the configured production origin.

## Keyboard and interaction checks

- English and Arabic mobile drawers: opening moved focus into the drawer, Shift+Tab kept focus inside, and Escape closed the drawer and restored focus to the menu button.
- Notification menus: individual and bulk actions worked; Escape closed menus and the preferences dialog and restored focus.
- Loading indicators: verified English and Arabic status text and disabled animation under reduced motion.
- Messaging: earlier isolated Chrome checks covered keyboard navigation, dialogs, Arabic mobile layout, reduced motion, and recording cleanup. The final production crawl confirmed the messaging pages.

## Remaining gaps

- No manual test with NVDA, JAWS, VoiceOver, or TalkBack was performed.
- Not every form, modal, and authenticated detail page was checked manually.
- Lighthouse still reports some text smaller than 12 px on mobile project pages.
- Browser zoom at 200% and 400% and custom text-spacing settings were not systematically tested.
