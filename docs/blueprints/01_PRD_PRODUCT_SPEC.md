# 01 — PRD: Product Specification & Deterministic Logic

## 1. Product Vision
**Sankalpa** (`com.gaurav.sankalpa`) is a unified personal **Life Planner, Task Tracker, Focus-Time Logger, and Progress/Neglect Intelligence App** for Web and Android (Capacitor 8). Built for an M.Sc. Computer Science (MCS) student and developer, it unifies academics, developer skill building, placements/exams, personal projects, health, and social presence in one calm, fast, high-signal system.

**Explicit Non-Goals (v1):** Multi-user accounts, social sharing, calorie counting, email/Google Calendar sync, web push notifications, statistical research dashboards.

---

## 2. The Two-Halves Architecture

### Half 1 — The Pulse Dashboard (Honest Progress & Neglect Intelligence)
- **Answers in 5 Seconds:** *"Am I actually improving, holding steady, slipping, or ignoring parts of my life?"*
- **The 5 Core Visual Components (Zero Jargon, Zero Pie Charts):**
  1. **Top Momentum Strip (3 plain-language cards):**
     - *Focus This Week:* Total logged hours (`18.5h`) + delta vs. prior 7 days (`▲ +3.2h` teal / `▼ −1.4h` terracotta / `— no change` muted).
     - *Tasks Done:* Completed vs. planned this week (`14 / 19`) + `4px` progress bar.
     - *Blind Spots:* Count of active domains in `ignored` status (`2 domains quiet 4+ days`). Tap filters the Domain Health Grid to neglected domains only.
  2. **Domain Health Grid:** One compact card per active domain showing 6px domain dot, name, plain-English status pill (`Growing`, `Steady`, `Slipping`, `Ignored · Xd`), a **7-day spark-bar** (daily effort = `focus_mins + 15 * tasks_done`), and one plain-English summary line (`5.2h this week · 2 tasks left` or `No activity since Dec 18`).
  3. **Segmented Horizontal Time-Split Bar ("Where Did My Time Go?"):** Single Apple Screen-Time-style horizontal bar with `Today | This week` toggle + descending domain legend with tabular-nums hours.
  4. **30-Day Consistency Grid:** 30 crisp squares (`10×3` desktop, `6×5` mobile) with scope selector (`All focus`, any domain, or any tracker) + caption (`18 active days in the last 30`).
  5. **Horizon Milestone Bars:** Active `month` and `year` goals with `% complete` and `days left` (max 4 visible + `Show all N` expander). Hidden cleanly if no long-term goals exist.

### Half 2 — Workspaces, Schedules & Execution (Command Layer)
- **Today View (Execution HQ):** Hourly vertical timeline (6 AM – 11 PM) showing fixed Lectures, planned Focus blocks, and actual Logged Sessions side-by-side; persistent Focus Timer (Stopwatch / Pomodoro); prioritized task list with mobile swipe gestures; collapsible Active Horizons strip; End-of-Day Check-In.
- **Dynamic Domains & Custom Trackers:** 5 pre-seeded starter domains + unlimited user/AI-created domains, each automatically supporting `Tasks`, `Trackers`, `Horizons`, optional `Pipeline`, and optional `Syllabus` board.
- **Multi-Horizon Timelines (`Today` | `Week` | `Month` | `Year`):** Clear view of what must be covered this month and this year. If a domain has no yearly goals, the Year section hides gracefully (mobile) or shows one quiet `+ Add long-term target` button (desktop).
- **Schedule & Semester Countdown:** Weekly recurring lecture timetable, persistent Semester Countdown (driven by `user_settings` + upcoming exam items), attendance buffer (when attendance tracker exists), and upcoming 60-day deadlines list.

---

## 3. Manual + AI Hybrid Parity (Strict Law)

- **Manual Path Is First-Class:** Every entity (Domain, Tracker, Tracker Entry, Goal, Task, Schedule Block, Time Session, Pipeline Item, Daily Check-In) has crisp manual create, inline edit, and soft-delete flows accessible offline or online.
- **Bulk & Complex Operations Are AI-First:** Dictating a full weekly timetable, 12 syllabus units, or mixed updates (`"Move Thursday's ML lecture to 2 PM, add 3 DP problems, log 45m gym, remove Wipro mock 2"`) works in one 10–60s voice note or pasted text command via `gemini-3.8-flash` -> Color-Coded Diff Confirmation Drawer -> Atomic Commit.
- **UI Parity Rule:** Wherever a manual `+ Add` button appears in a section header, a secondary ghost Mic button sits beside it.

---

## 4. Starter Domains (Seed Data Only — Never Hardcoded)

| Slug | Name | Icon (`lucide`) | Color Token | `has_pipeline` | Starter Trackers Seeded |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `academics` | Academics | `graduation-cap` | `#5B84B1` (slate) | `false` | `Syllabus Units Done` (counter), `Lecture Attendance` (counter) |
| `dev-projects` | Dev & Projects | `code-2` | `#4E9A7A` (sage) | `false` | `Python DSA Problems` (counter, target 300), `Deep Coding` (duration_mins) |
| `career` | Career & Credentials | `briefcase` | `#C47A53` (terracotta) | `true` | `Applications Sent` (counter, 10/wk), `Exam Mock Score` (number, `%`) |
| `health` | Health & Fitness | `heart-pulse` | `#7E9A54` (olive) | `false` | `Body Weight` (number, `kg`), `Gym Session` (boolean, 4/wk), `Daily Walk` (duration_mins, 30/day) |
| `social` | Social & Presence | `users` | `#C49B4B` (ochre) | `false` | `LinkedIn Followers` (number), `GitHub Followers` (number), `Offline Social Check-in` (boolean, 2/wk) |

---

## 5. Deterministic Pulse Status Formulas (`v_domain_health_7d`)

Computed ONLY in PostgreSQL using `Asia/Kolkata` (or `user_settings.timezone`) rolling 7-day windows (`w0` = last 7×24h, `w1` = prior 7×24h):

- `focus_mins_w0`, `focus_mins_w1`: sum of non-archived `time_sessions.duration_mins`.
- `tasks_done_w0`, `tasks_done_w1`: count of completed non-archived tasks.
- `tracker_entries_w0`: count of tracker entries logged in `w0`.
- `days_inactive`: integer days since `GREATEST(last_session, last_task_done, last_tracker_entry)` (`NULL` if never active).
- `missed_blocks_7d`: past `focus` schedule blocks in last 7 days with NO `time_sessions` in that domain starting within `±90 min`.
- `behind_pace_goals`: active `month` goals with `target_value > 0` where `current_value < 0.8 * target_value * (elapsed_days / days_in_month)`.
- `overdue_tasks`: open tasks in that domain with `due_date < today`.

### Exact Priority Order (First Match Wins)

1. **`ignored`** (`Ignored · Xd`, or `Ignored` if never active): `days_inactive IS NULL OR days_inactive >= 4`.
2. **`slipping`** (`Slipping`): `missed_blocks_7d >= 2 OR behind_pace_goals > 0 OR overdue_tasks >= 2`.
3. **`growing`** (`Growing`):
   - (`focus_mins_w1 > 0 AND focus_mins_w0 >= 1.15 * focus_mins_w1`) OR
   - (`tasks_done_w1 > 0 AND tasks_done_w0 >= 1.15 * tasks_done_w1`) OR
   - (`focus_mins_w1 = 0 AND tasks_done_w1 = 0 AND (focus_mins_w0 >= 45 OR tasks_done_w0 >= 2)` — ensures active Week-1 users see honest growth!).
4. **`steady`** (`Steady`): All other active domains (`days_inactive <= 3`).

---

## 6. Specialized Workflows (Built on Dynamic Tables)

- **Syllabus 4-Stage Board (Academics):** Saved filter over tasks matching `Unit` pattern (or toggled via `Syllabus` chip inside Tasks tab). Columns: `Not Started` (`todo`), `Studying` (`in_progress`), `Revised` (`done` with `[x] Revised` in notes), `PYQs Done` (`done` with `[x] PYQs` in notes). Zero extra database tables required.
- **Focus Timer:** Single global hook persisted in `localStorage` (`{ mode, domain_id, task_id, started_at, paused_ms }`) with `beforeunload` guard while running. Survives route switches and page reloads. On Stop (>= 1 min): 1-field confirmation modal -> `POST /api/time-sessions` (`source: 'timer'`).
- **7-Day Soft-Delete Trash & JSON Export:** Every archive sets `archived_at = NOW()`. Immediate 2.5s Toast includes `Undo`. `Settings -> Trash` shows `days_left` countdown with `Restore` and `Delete forever`. `purge_expired_trash()` cleans items older than 7 days. `GET /api/export` downloads a complete JSON backup.
