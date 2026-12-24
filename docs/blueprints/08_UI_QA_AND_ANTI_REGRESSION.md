# 08 — UI QA & Anti-Regression Gate (Run After EVERY Phase)

> **Law:** No phase in `09_BUILD_PLAYBOOK.md` is complete until every applicable check below prints `PASS` in the Phase Gate Sign-Off block. Checks are cumulative across phases.

---

## 1. Automated Anti-"AI Slop" Ban Scan (Must Return All PASS)

Run from `frontend/`:

```bash
grep -riEn "#(7c3aed|6366f1|8B5CF6|A855F7|9333EA|8A7BA8)\b" src/ && echo FAIL || echo PASS
grep -riEn "purple|violet|indigo|fuchsia" src/ && echo FAIL || echo PASS
grep -rn "backdrop-filter" src/ | grep -v "saturate(180%) blur(8px)" && echo FAIL || echo PASS
grep -riEn "PieChart|RadarChart|piechart|radarchart" src/ && echo FAIL || echo PASS
grep -rEn "(^|[\"' ])(p|m|gap|px|py|mx|my)-5([^0-9]|$)" src/ --include="*.tsx" && echo FAIL || echo PASS
grep -riEn "100vh" src/ --include="*.tsx" && echo FAIL || echo PASS
grep -rEn "TODO|FIXME|lorem|Coming soon|under construction" src/ && echo FAIL || echo PASS
grep -rn "fetch(" src/ | grep -v "src/api/client.ts" && echo FAIL || echo PASS
```

---

## 2. Mobile Audit — `360×800` (DevTools / Playwright)

| ID | Check | Pass Condition |
| :--- | :--- | :--- |
| M1 | Zero horizontal overflow | `document.documentElement.scrollWidth <= 360` on every route and open sheet |
| M2 | Touch targets | Every interactive element (`button`, `a`, checkbox, nav cell) has hit area `>= 44×44px` |
| M3 | Safe areas | Emulated `safe-area-inset-top` and `bottom` pad header, bottom nav, floating mic, and sheet footers |
| M4 | `100dvh` stability | Scrolling / URL-bar collapse causes zero phantom scrollbars or jumping sheets |
| M5 | Zero mobile tables | Pipeline & Syllabus render zero `<table>` elements below `768px` |
| M6 | Swipe gestures | Task rows swipe right `>= 64px` (complete) & left `>= 64px` (defer) with 150ms snapback + Undo toast |
| M7 | Bottom nav clearance | Last item on every screen scrolls cleanly above the `56px` bottom nav + floating mic |
| M8 | Momentum fit | 3 Momentum cards fit on 1 row at `360px` (`p-3`) with no clipped delta text |
| M9 | Diff drawer | `92dvh` bottom sheet, `ADD`/`EDIT`/`REMOVE` JetBrains Mono badges, sticky `Apply N of M` footer |
| M10 | Keyboard safety | Quick-Add & Diff Drawer submit buttons remain visible inside `max-h-[90dvh]` flex containers |

---

## 3. Desktop Audit — `1440×900` AND `1024×768`

| ID | Check | Pass Condition |
| :--- | :--- | :--- |
| D1 | Shell | Fixed `240px` sidebar + centered `max-w-[1120px]` content + zero horizontal scroll |
| D2 | Active nav | `2px` teal left edge + `--accent-soft` fill + teal text |
| D3 | Laptop Today safety (`1024×768`) | Today uses the clean 2-column `56% / 44%` split at `1024px` (never crushes tasks); 3-col only at `>= 1360px` |
| D4 | Tablet (`768–1023px`) | `64px` icon rail, no bottom nav, zero broken grids |
| D5 | Pulse alignment | 3-up Momentum, auto-fill Domain Health cards with aligned spark-bars, full-width Time-Split, 2-up Consistency + Horizons |
| D6 | Keyboard & Focus | `Cmd/Ctrl+K` / `Space` opens voice, `N` opens Quick-Add, `Esc` closes topmost modal, `2px --border-focus` visible on Tab |
| D7 | Dark & Light WCAG | Toggle both themes on every screen; zero invisible text; primary buttons use `--accent-button` (`#178266`) |
| D8 | State Coverage | Canonical empty strings (`03` §7), quiet first-paint shimmer (`< 400ms`), `Waking up…` cold-start state, per-widget Retry |

---

## 4. Functional Anti-Regression Suite

1. **Manual CRUD + Trash:** Create, edit, archive, and restore each entity; verify `days_left <= 7` in Trash; verify `POST /api/trash/purge` deletes rows archived > 7 days ago while keeping 6-day-old rows.
2. **Optimistic Updates:** Toggle task done -> instant UI update -> simulated network failure rolls back cleanly + error toast.
3. **Timer Persistence:** Start timer -> switch to Pulse -> reload browser -> elapsed seconds resume accurately from `started_at`; stop logs `time_sessions` (`source: 'timer'`).
4. **Pulse Math Verification:** Seed sessions/tasks in SQL and verify `v_domain_health_7d` returns `growing` (including Week-1 `w1 = 0, w0 >= 45m`), `slipping` (2 missed focus blocks or 2 overdue tasks), and `ignored` (`>= 4` days inactive).
5. **AI Diff Safety:** Verify `parse-text` / `parse-audio` never mutate Postgres; verify `old_values` come from DB truth; verify unchecking an item skips it; verify 1 bad ID fails its savepoint without aborting valid siblings.
6. **Notification Re-Sync:** Verify `syncNotifications()` runs after BOTH manual `schedule_blocks` mutations AND AI commits where `schedule_blocks_changed === true`.

---

## 5. Performance Budgets

- `GET /api/pulse` warm server latency: `< 300ms` (target `< 100ms`, `<= 8` SQL statements).
- Initial JS bundle (gzipped): `< 220 KB` (lazy-loaded route pages).
- Android APK cold start to interactive Pulse: `<= 3.0s`.

---

## 6. Mandatory Phase Gate Sign-Off Block

```text
Phase: <N>
Build & Lint:          PASS / FAIL
Ban scan (§1):         PASS / FAIL
Mobile 360×800 (§2):   M1..M10 PASS / FAIL
Desktop 1440 & 1024:   D1..D8 PASS / FAIL
Functional (§4):       <tests run + results>
Performance (§5):      <measured values>
Deviations:            none | <justified list>
```
