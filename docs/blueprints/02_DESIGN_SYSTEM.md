# 02 — DESIGN SYSTEM: Machine-Enforceable Visual Contract

> **Design North Star:** Precision Swiss productivity software (Linear, Things 3, Cron). Calm contrast, flat hierarchy, crisp 1px hairlines, tabular numbers, zero decorative noise.
> **Single Source of Truth:** `starter/tokens.css` implements every token below verbatim. Theme switches via `data-theme="dark" | "light"` on `<html>` (dark default; inline pre-paint script in `index.html` prevents white flash).

---

## 1. Color Tokens (Locked — Zero Hardcoded Hex in Components)

### 1.1 Surfaces, Borders & Text

| Token | Dark Mode (Default) | Light Mode | Role |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0D0E10` | `#F7F6F3` | App viewport background |
| `--bg-panel` | `#15171A` | `#FFFFFF` | Cards, sidebar, modals, drawers, popovers |
| `--bg-recessed` | `#1B1E23` | `#EFECE6` | Inputs, chips, hover rows, progress tracks, spark tracks |
| `--bg-nav-mobile` | `rgba(21, 23, 26, 0.92)` | `rgba(255, 255, 255, 0.92)` | Mobile bottom nav (sole allowed translucent blur surface) |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | `#E5E4DF` | All 1px borders and section dividers |
| `--border-focus` | `rgba(255, 255, 255, 0.16)` | `#C9C7BF` | Focus rings and active input borders |
| `--text-primary` | `#F2F2F0` | `#141517` | Headings, primary values, task titles (`> 15:1` contrast) |
| `--text-secondary` | `#9A9DA3` | `#5C6068` | Labels, summaries, metadata (`>= 7.0:1` contrast) |
| `--text-muted` | `#5E626A` | `#8E939C` | Placeholders, captions, timestamps (never body copy) |

### 1.2 Functional Accent (Forest Teal Default + Optional Signal Amber)

| Token | Forest Teal (Default) | Signal Amber (`[data-accent="amber"]`) | Usage |
| :--- | :--- | :--- | :--- |
| `--accent` | `#1F9D78` | `#E5A00D` | Active nav edge/text, running timer, recording pulse dot, progress fills, checkboxes |
| `--accent-button` | `#178266` | `#C78806` | Primary CTA button fill (darkened for crisp WCAG AA contrast with button text) |
| `--accent-button-hover` | `#146F57` | `#B07805` | Primary CTA hover/pressed |
| `--accent-on-primary` | `#FFFFFF` | `#141517` | Text/icons placed on `--accent-button` |
| `--accent-soft` | `rgba(31, 157, 120, 0.12)` | `rgba(229, 160, 13, 0.14)` | Active nav tint, selected chip fill |

### 1.3 Semantic Status Tokens (Muted — Never Neon)

| Status | Color Token | Soft Tint Token | Usage |
| :--- | :--- | :--- | :--- |
| Growing / Add | `--status-growing: #1F9D78` | `rgba(31, 157, 120, 0.12)` | `Growing` pill, Diff `ADD` badge, positive delta `▲` |
| Steady | `--status-steady` (`--text-secondary`) | `rgba(154, 157, 163, 0.12)` | `Steady` pill |
| Slipping / Edit | `--status-slipping: #D99B26` | `rgba(217, 155, 38, 0.14)` | `Slipping` pill, Diff `EDIT` badge |
| Ignored / Remove | `--status-ignored: #C9524B` | `rgba(201, 82, 75, 0.12)` | `Ignored · Xd` pill, Diff `REMOVE` badge, negative delta `▼`, overdue |

### 1.4 Domain Palette (Strictly Zero Purple — Dots, 2px Left Bars & Time Slices ONLY)

Curated 8-color cycle (starter domains use #1–#5; custom domains cycle #6–#8 then wrap):

1. `#5B84B1` — Slate Blue (Academics)
2. `#4E9A7A` — Sage Green (Dev & Projects)
3. `#C47A53` — Terracotta (Career & Credentials)
4. `#7E9A54` — Olive (Health & Fitness)
5. `#C49B4B` — Ochre (Social & Presence)
6. `#6B8FA3` — Steel Blue (Custom)
7. `#5C8D73` — Moss Green (Custom)
8. `#A96B6B` — Dusty Clay (Custom)

---

## 2. Typography & Tabular Numbers

Self-hosted via `@fontsource-variable/inter` and `@fontsource/jetbrains-mono` (400/500/600). Apply `.tnum` (`font-family: var(--font-mono); font-variant-numeric: tabular-nums;`) to EVERY timer, hour total, percentage, countdown, date in lists, and stat value.

| Role | Font | Size / Line-Height | Weight | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| Page Title (Desktop / Mobile) | Inter | `20px/28px` · `17px/24px` | `600` | `-0.02em` |
| Section / Card Title | Inter | `14px/20px` | `600` | `-0.01em` |
| Body / Task Title | Inter | `14px/20px` | `400` | `0` |
| Secondary Label | Inter | `13px/18px` | `400` | `0` |
| Caption / Pill | Inter | `12px/16px` | `500` | `0` |
| Big Stat (Momentum) | JetBrains Mono | `24px/32px` | `500` | `-0.02em` |
| Running Focus Timer | JetBrains Mono | `32px/40px` | `500` | `-0.02em` |
| Diff Badge (`ADD`/`EDIT`/`REMOVE`) | JetBrains Mono | `11px/16px` | `600` | `+0.04em` |

---

## 3. Spatial Grid, Radii, Elevation & Motion

- **Strict Spacing Scale:** ONLY `4, 8, 12, 16, 24, 32` px (`p-1, 2, 3, 4, 6, 8`). `20px` (`p-5`, `gap-5`) is FORBIDDEN.
- **Screen Gutter:** `16px` mobile, `32px` desktop. **Card Padding:** `16px` mobile, `24px` desktop. **Section Gap:** `24px`.
- **Uniform Radii:** `8px` panels/cards/modals/drawers · `6px` buttons/inputs/chips/blocks · `9999px` pills/domain dots/round checkboxes.
- **Elevation:** Flat panels (`1px solid var(--border-hairline)`, zero shadow). Modals/drawers use `var(--shadow-modal)`. Toasts/floating mic use `var(--shadow-toast)`.
- **Motion:** `120ms` hovers/toggles, `150ms` drawers/sheets (`cubic-bezier(0.2, 0, 0, 1)`). Zero springs/bounces. Respect `prefers-reduced-motion: reduce`.

---

## 4. Pixel-Exact Anatomy of the 5 Pulse Widgets

1. **Momentum Strip:** 3 equal columns (`grid-cols-3`, `gap-4` desktop / `gap-3` mobile, `p-4` desktop / `p-3` mobile). Top label `12px --text-secondary`, middle `24px` mono value, bottom `12px` delta (`▲ +3.2h` / `▼ −1.4h`) or `4px` progress bar (`Tasks Done`).
2. **Domain Health Card:** Grid `repeat(auto-fill, minmax(300px, 1fr))` desktop, 1-col mobile. Top row: `6px` dot + name (`14px/500`) left, Status Pill right. Bottom row (`mt-3`): **7-day spark-bar** (`w-[112px] h-[36px] flex items-end gap-1`, 7 plain `div` bars, `min-h-[3px]`, `rounded-t-[2px]`, active bars in domain color at `85%` opacity, today `100%`, zero-days `--bg-recessed`) left + 1-line summary (`12px --text-secondary`) right.
3. **Segmented Horizontal Time-Split Bar:** Header (`Where Did My Time Go?` + `Today | This week` segmented toggle). Bar: `h-[12px] rounded-full overflow-hidden flex bg-[var(--bg-recessed)]`; flex-grow proportional to minutes (`min-w-[2px]`). Legend below (`mt-3`, `gap-2`): `6px` dot + name + flex dotted leader + right-aligned mono hours (`6.2h`), sorted descending.
4. **30-Day Consistency Grid:** Header with scope `<select>` chip (`All focus` / domain / tracker) + right caption `18 active days in the last 30`. Grid: `grid-cols-10` desktop / `grid-cols-6` mobile, `gap-1`, cells `aspect-square rounded-[2px]`. Filled = `--accent` (`80%` past, `100%` today); inactive = `--bg-recessed`.
5. **Horizon Milestone Bar:** Top row: title (`14px/500`, truncate) left + `%` (`13px` mono) + `68 days left` (`12px --text-muted`) right. Track (`mt-2`): `h-[6px] rounded-full bg-[var(--bg-recessed)]` with domain-color fill. Max 4 rows separated by `1px --border-hairline` + `Show all N` expander.

---

## 5. Accessibility & Interactive Primitives

- **Touch Target Floor:** Every interactive element (buttons, round `20px` checkboxes via padding, nav tabs, icon buttons) MUST have a `>= 44×44px` hit area.
- **Focus Visible:** `outline: 2px solid var(--border-focus); outline-offset: 2px` everywhere. Modals/drawers trap focus and close on `Escape`.
- **Quiet Loading:** First paint uses a subtle 3-line shimmer on Momentum numbers only (`< 400ms`), never full-page gray skeleton walls. Slow/cold responses (`> 1.5s`) show an inline `Waking up server…` bar without blocking UI.
