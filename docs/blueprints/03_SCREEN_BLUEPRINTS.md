# 03 — SCREEN BLUEPRINTS: Desktop, Tablet & Mobile Layouts

> **Breakpoints:** Mobile `< 768px` · Tablet `768px–1023px` (desktop content grid + `64px` icon rail, no bottom nav) · Desktop `>= 1024px` (`240px` sidebar).
> **Global Invariants:** `min-height: 100dvh` shell; zero horizontal overflow at `360px`; safe-area insets on mobile header, bottom nav, floating mic, and sheet footers; all touch targets `>= 44×44px`.

---

## 0. App Shell

### Desktop (`>= 1024px`)
- **Left Sidebar (`240px` fixed, `--bg-panel`, right `1px --border-hairline`):**
  - Wordmark `SANKALPA.` (`15px/600`, tracking `0.08em`, teal dot).
  - Primary nav (`h-10 px-4 rounded-[6px]`): `Pulse`, `Today`, `Domains`, `Schedule` (active: `--accent-soft` bg, `--accent` text, `2px` left edge accent).
  - Compact dynamic `DOMAINS` quick-list below a `1px` divider (6px dot + name + subtle overdue count if > 0) + `+ New domain`.
  - Footer links: `Settings`, `Trash`.
- **Top Bar (`h-[56px]`, `--bg-canvas`):**
  - Left: Date (`Thu, Dec 24`), Semester Week pill (`Week 4 of 16`, hidden if semester dates unset), Daily Focus chip (`2.4h today` mono, hidden when 0).
  - Right: `+ Add` primary button (`h-9`), Mic icon button (`Cmd/Ctrl+K` or `Space` when not typing), Theme toggle.
- **Content Region:** `margin-left: 240px`, `max-width: 1120px`, `padding: 32px`.

### Mobile (`< 768px`)
- **Top Header (sticky):** `padding-top: calc(8px + env(safe-area-inset-top))`, `h-[52px]` inner. Left: tab title (`17px/600`). Right: `+ Add` (`44×44`) + Settings (`44×44`).
- **Bottom Nav (fixed):** `bg: var(--bg-nav-mobile)`, `backdrop-filter: saturate(180%) blur(8px)`, top `1px --border-hairline`, `padding-bottom: env(safe-area-inset-bottom)`, `h-[56px]` inner. 4 equal cells (`Pulse`, `Today`, `Domains`, `Schedule`), active `2px` top edge accent.
- **Floating Mic Button:** Fixed `48×48px` circle, `right: 16px`, `bottom: calc(16px + env(safe-area-inset-bottom) + 56px)`, `bg: var(--accent-button)`, white mic icon, elevation toast shadow. Tap = Voice capture; Long-press (`500ms`) = Text command mode.
- **Page Padding:** `padding: 16px`, `padding-bottom: calc(88px + env(safe-area-inset-bottom))`.

---

## 1. Pulse Dashboard (`/pulse` — Index Route)

- **Desktop:** Single vertical stack: Title `Pulse` -> Momentum Strip (`grid-cols-3 gap-4`) -> Domain Health Grid (`repeat(auto-fill, minmax(300px, 1fr)) gap-4`, optional `Attention First` sort toggle + Blind Spot filter chip) -> Segmented Time-Split Bar (full width) -> Two-up bottom row (`grid-cols-2 gap-4`: 30-Day Consistency Grid | Horizon Milestone Bars).
- **Mobile:** Momentum Strip (`grid-cols-3 gap-3`, `p-3` cards) -> Blind Spot alert banner (only if `blind_spot_count > 0`) -> Domain Health Grid (1-col `gap-3`) -> Time-Split Bar -> Consistency Grid (`6×5`) -> Horizon Milestone Bars (hidden entirely if 0 goals).

---

## 2. Today Execution View (`/today`)

### Desktop (Laptop-Safe Responsive Split — Never Crushes Tasks at 1024px)
- **`1024px–1359px` (2-Column Split `56% / 44%`, `gap-6`):**
  - Left column: **Hourly Timeline (6 AM – 11 PM)** (lectures with 12% domain tint + 2px left bar, planned focus blocks with 1px dashed border, logged sessions with recessed fill + mono minutes, `2px` teal Now line) + **End-of-Day Check-In** card below.
  - Right column (sticky stack): **Pinned Focus Timer** (`Stopwatch | Pomodoro`, domain + optional task selects, `32px` mono digits, Start/Pause/Stop) -> **Today's Prioritized Tasks** (`+ Add` + ghost Mic, priority sorted, hover actions) -> **Collapsible Active Horizons** strip.
- **`>= 1360px` (3-Column Upgrade `290px | 1fr | 320px`, `gap-6`):** Left = Timeline, Center = Today's Tasks + Check-In, Right = Focus Timer + Active Horizons.

### Mobile (`< 768px`)
- Sticky compact **Running Timer Strip** under header when active (`16px` mono digits + Pause/Stop `44×44` buttons); full timer card when idle.
- Clean segmented sub-toggle: `Tasks | Timeline | Horizons` (so mobile isn't a 3000px vertical scroll).
- **Task Swipe Gestures:** Swipe right `>= 64px` = complete (teal flash + light haptic + Undo toast); Swipe left `>= 64px` = defer due date `+1 day` (amber flash + light haptic + Undo toast); Long-press = Edit / Duplicate / Archive menu.
- End-of-Day Check-In card sits cleanly at the bottom of the `Tasks` view.

---

## 3. Domains Hub (`/domains`) & Domain Detail (`/domains/:id`)

### Domains Hub
- **Desktop:** Header `Domains` + filter input + `+ New domain` primary button. Flat rows (`h-[56px]`, separated by `1px --border-hairline`, NOT cards): `6px` dot, name, status pill, `5.2h this week · 3 open tasks`, kebab menu (`Edit` / `Archive`).
- **Mobile:** Full-width `+ New domain` secondary button under header (`h-11`), `64px` rows, long-press context menu.

### Domain Detail (`/domains/:id`)
Sticky sub-tabs: `Tasks | Trackers | Horizons` (+ `Pipeline` automatically when `has_pipeline` is true or `pipeline_items` exist).
1. **Tasks Tab:** Filter chips (`All`, `Today`, `Week`, `Done`, plus `Syllabus` chip when tasks match `Unit` pattern). Inline quick-add input + ghost Mic. Grouped by `Overdue`, `Today`, `This week`, `Later`.
   - **Syllabus Board (when `Syllabus` chip selected):** Desktop 4-column board (`Not Started`, `Studying`, `Revised`, `PYQs Done`); Mobile 4 stacked sections with `Move ->` bottom-sheet picker. Progress header: `Syllabus · 12 of 48 topics · 25%`.
2. **Trackers Tab:** `grid-cols-1 md:grid-cols-2 gap-4`. Each card: name + unit chip, `24px` mono latest value, target progress bar, 14-entry spark-line (`div`s), `+ Log` inline entry, kebab (`Edit` / `Archive`).
3. **Horizons Tab:** `This Month` and `This Year` milestone bars + month tasks. If 0 `year` goals: hide Year section on mobile; on desktop show quiet `No long-term targets yet` + `+ Add long-term target`.
4. **Pipeline Tab:**
   - Desktop: 7-column kanban (`saved`..`completed`) with horizontal scroll + fade edges + drag stage updates.
   - Mobile (`< 768px`): **ZERO `<table>`**. Stage filter chips + stacked cards (`Organization`, `Title`, stage pill, deadline, URL link icon, `Stage ->` bottom-sheet picker).

---

## 4. Schedule & Semester Countdown (`/schedule`)

- **Semester Countdown Row:** Desktop auto-fit grid / Mobile horizontal snap-scroll carousel (`min(280px, 80vw)`). Displays Semester Name (`user_settings`), `Week X of Y`, `68 days left` (`24px` mono), exam date, and attendance buffer (`82% · buffer 3`) if an attendance tracker exists.
- **Weekly Timetable:** Desktop 7-column Mon–Sun grid (`44px/hr`); Mobile horizontal day-pill chips (`Mon`–`Sun`, today default) + single-day `64px` rows with time range, subject, tappable room/Meet link, and `44×44` reminder bell toggle.
- **Upcoming (Next 60 Days):** Chronological list merging `pipeline_items` deadlines and one-off `schedule_blocks` (`exam`/`event`).

---

## 5. Modals, Voice Sheet & Diff Confirmation Drawer

- **Manual Quick-Add (`+ Add`):** Desktop `560px` centered palette (`Enter` submits, `Esc` closes); Mobile full-screen `100dvh` sheet with sticky footer + safe-area bottom padding. Entity selector: `Task | Schedule Block | Log Time | Tracker Entry | Goal | Pipeline | Domain`.
- **Voice Capture Sheet:** Slide-up sheet (`520px` centered desktop / full-width mobile), 5 animated `4px` teal waveform bars (CSS keyframes, no glow), elapsed timer `0:34 / 1:00` mono, `Stop & review` primary button, `Switch to text` toggle. Handles mic permission denied and Render cold-start `Waking up the AI…` cleanly.
- **Diff Confirmation Drawer:** Desktop `560px` right slide-in; Mobile `92dvh` bottom sheet. Collapsible verbatim transcript (editing marks actions stale). Scrollable action rows: `24px` checkbox (44px hit), mono `11px` badge (`ADD` teal / `EDIT` amber with `Old → New` from DB truth / `REMOVE` terracotta with `Recovers from Trash for 7 days`), inline `Edit` on ADD/EDIT rows. Sticky footer: `Cancel all` + `Apply N of M`. Failed rows stay open with inline error + Retry.

---

## 6. Settings (`/settings`) & 7-Day Trash (`/settings/trash`)

- **Settings:** Appearance (`Dark / Light / System` + `Forest Teal / Signal Amber`), Semester name & dates, Focus Timer defaults, Notification reminder defaults + `Re-sync Notifications` button, AI & Privacy card (verbatim notice from `06` §8 + model readout), Trash link, `Download JSON` export (`GET /api/export`).
- **Trash:** Grouped by table (`tasks`, `schedule_blocks`, `goals`, `trackers`, `pipeline_items`, `time_sessions`, `domains`) with `Xd left` mono countdown (`<= 1d` terracotta), `Restore` + `Delete forever` (confirm + warning haptic).

---

## 7. Canonical Empty States (Use Verbatim — Zero Emoji/Illustrations)

| Context | Copy | Action |
| :--- | :--- | :--- |
| Pulse (fresh install) | `Your Pulse fills in as you log time, tasks, and check-ins.` | `Open Today` (ghost) |
| Momentum Focus / Tasks | `0h — Log your first session` / `0 / 0 — No tasks planned` | — |
| Domain Health (none) | `Create your first domain to start tracking.` | `New domain` (ghost) |
| Time-Split / Consistency | `No time logged yet` / `No active days yet` | — |
| Horizons (empty desktop) | `No long-term targets yet` | `+ Add long-term target` (ghost) |
| Today Tasks | `Nothing planned for today` | `Add task` + Mic (ghost) |
| Trackers / Pipeline | `No trackers yet` / `Nothing in the pipeline` | `New tracker` / `Add item` + Mic |
| Timetable / Upcoming | `No blocks scheduled` / `Nothing scheduled ahead` | `Add block` (ghost) / — |
| Trash / Filter no hits | `Trash is empty` / `No matches` | — |
