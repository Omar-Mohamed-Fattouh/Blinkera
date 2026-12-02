# Blinkera Design System

**Updated:** 2026-12-02  
**Authority:** [BLINKERA_MASTER_EXECUTION.md](BLINKERA_MASTER_EXECUTION.md) · ADR [0006](docs/architecture/adr/0006-design-system.md)

## Direction

Marketplace clarity with **Blinkera identity**. Light soft-green canvas, white feed cards, forest-green actions, strong title hierarchy. Signed-in shells should feel like a living platform — not a printed document, and **not** another marketplace’s color palette.

## Constraints (hard)

- No oversized auth/marketing panels.
- No “Back to site” / Home clutter on auth — logo returns home.
- Language: one-click text toggle (`العربية` / `English`), not dropdown chrome.
- No fake metrics, badges, or social login buttons.
- Prefer logical CSS (`ps`/`pe`/`text-start`) for RTL.
- Keep Blinkera forest green (`#0f5c4c` / `#1a8f74`) — do not adopt competitor greens.

## Tokens (live in `frontend/src/app/globals.css`)

| Token | Value | Use |
|---|---|---|
| `--color-ink` | `#0b0b0b` | Primary text |
| `--color-muted` | `#5c5c5c` | Secondary text |
| `--color-line` | `#dde5e1` | Borders |
| `--color-canvas` | `#f4f7f5` | Page background |
| `--color-paper` | `#ffffff` | Cards / sidebar |
| `--color-accent` | `#0f5c4c` | Brand / primary CTA |
| `--color-accent-bright` | `#1a8f74` | Highlights / active nav |
| `--radius-sm` / `--radius-md` / `--radius-pill` | `8px` / `12px` / `999px` | Controls / cards / buttons |
| `--shadow-panel` | soft emerald-neutral shadow | Elevated cards |

## Typography

- Product UI (dashboards): DM Sans / IBM Plex Arabic — **bold titles**, muted meta
- Marketing Latin display: Syne (`--font-syne`) on public brand surfaces only
- Auth titles: ~1.55rem
- Feed card titles: ~1.2rem bold

## Layout

- Dashboard: light sidebar (~232px) + soft green-grey canvas
- Content width inside shell: max ~1180px
- Feed cards: white on canvas, clear status → title → meta → action
- Filters: compact horizontal bar on desktop

## Components

- `DashboardShell` — light rail + topbar + content
- `AuthShell` / `MarketingShell` — public surfaces
- Buttons: pill `.primary` (forest green) / `.ghost` (outline)
- Forms: `.field`, `.ops-req-form` filter bars
- Lists: `.ops-mini-card`, `.ops-work-card`, `.dash-metric-card`

## RTL / LTR

- `dir` from locale in `[locale]/layout.tsx`
- Use logical properties; verify lists, nav tools, and tables in Arabic

## Migration note

ADR 0006 allows incremental shadcn/Radix later. Do not introduce a second component library while tightening the marketplace shell.
