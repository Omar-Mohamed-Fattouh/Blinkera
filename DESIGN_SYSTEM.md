# Blinkera Design System

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) · ADR [0006](docs/architecture/adr/0006-design-system.md)

## Direction

Quiet, premium B2B SaaS. Calm forest-green accent on white/off-white surfaces. Trustworthy, compact, consistent. **Not** theatrical split heroes, oversized type, pill clusters, or decorative dashboards.

## Constraints (hard)

- No oversized auth/marketing panels.
- No “Back to site” / Home clutter on auth — logo returns home.
- Language: one-click text toggle (`العربية` / `English`), not dropdown chrome.
- No fake metrics, badges, or social login buttons.
- Prefer logical CSS (`ps`/`pe`/`text-start`) for RTL.

## Tokens (live in `frontend/src/app/globals.css`)

| Token | Value | Use |
|---|---|---|
| `--color-ink` | `#0b0b0b` | Primary text |
| `--color-muted` | `#5c5c5c` | Secondary text |
| `--color-line` | `#e6ebe8` | Borders |
| `--color-canvas` | `#f7faf8` | Page background |
| `--color-paper` | `#ffffff` | Cards |
| `--color-accent` | `#0f5c4c` | Brand / CTA |
| `--color-accent-bright` | `#1a8f74` | Accents |
| `--radius-sm` / `--radius-md` | `6px` / `12px` | Controls / cards |
| `--shadow-panel` | soft emerald shadow | Elevated panels |

## Typography

- Latin body: DM Sans (`--font-body`)
- Latin display: Syne (`--font-syne`) — marketing/EN headings only
- Arabic: IBM Plex Sans Arabic (`--font-arabic`) for body and Arabic headings
- Auth titles: ~1.55rem, not hero-scale
- Marketing page titles: clamp ~1.6–2rem

## Layout

- Content width: `min(1120px, calc(100% - 40px))`
- Auth card: max ~420px (join grid ~820px)
- Marketing article pages: max ~720px prose column inside shared shell
- Spacing scale: 0.5 / 1 / 1.5 / 2 / 3 rem gaps; avoid dense admin-template packing on public pages

## Components (current)

- `SiteHeader` / `SiteFooter` / `WorkspaceNav`
- `DashboardShell` for signed-in workspaces
- `AuthShell` for auth/ops entry (compact card)
- `MarketingShell` for public informational pages
- Buttons: `.primary`, `.button.ghost`
- Forms: `.field`, `.field-control`, `.auth-form`

## RTL / LTR

- `dir` from locale in `[locale]/layout.tsx`
- Use logical properties; verify lists, nav tools, and tables in Arabic
- Currency: explicit `EGP` labels; no locale-invented money formatting for ledger amounts

## Migration note

ADR 0006 allows incremental shadcn/Radix later. CIP-2 does **not** introduce a second component library — tighten tokens and quiet pages first.
