# 09 — Google Antigravity Ordered Build Playbook (Phase 0 to Phase 6)

> **Workflow:** Place this pack at `docs/blueprints/` (with `starter/` inside it). Paste **one prompt at a time** into Google Antigravity. Do NOT start the next phase until the agent prints the `08` §6 Sign-Off Block with zero `FAIL`s.

---

## PHASE 0 — Repo Scaffold, Self-Hosted Fonts, Tokens & Responsive Shell

```text
Read completely before writing code:
- docs/blueprints/00_AGENT_RULES.md
- docs/blueprints/01_PRD_PRODUCT_SPEC.md
- docs/blueprints/02_DESIGN_SYSTEM.md
- docs/blueprints/03_SCREEN_BLUEPRINTS.md (§0, §7)
- docs/blueprints/starter/tokens.css

Scaffold the sankalpa/ monorepo:
1. frontend/: React 19, Vite 6, TypeScript strict (strict, noUncheckedIndexedAccess,
   noUnusedLocals, noUnusedParameters, exactOptionalPropertyTypes), ESLint flat config,
   Tailwind CSS v4, @fontsource-variable/inter, @fontsource/jetbrains-mono (400/500/600),
   lucide-react, date-fns, @tanstack/react-query v5, react-router-dom.
2. Copy docs/blueprints/starter/tokens.css verbatim into frontend/src/styles/tokens.css
   and import it first in src/index.css. Add viewport-fit=cover and the inline pre-paint
   data-theme/data-accent script in index.html (zero white flash).
3. Build AppShell per 03 §0:
   - Desktop (>= 1024px): Fixed 240px sidebar (SANKALPA., Pulse/Today/Domains/Schedule,
     dynamic domains placeholder, Settings/Trash) + 56px TopBar (date, semester pill stub,
     + Add stub, Mic stub, theme toggle).
   - Tablet (768–1023px): 64px icon rail, no bottom nav.
   - Mobile (< 768px): 100dvh shell, sticky header with safe-area-top, 4-tab bottom nav
     (var(--bg-nav-mobile) + allowed blur + safe-area-bottom), floating 48px Mic button.
4. Lazy-loaded routes: /pulse (index redirect), /today, /domains, /domains/:id,
   /schedule, /settings, /settings/trash.

Do NOT build yet: backend, API calls, timers, forms, charts, AI, or Capacitor.
Gate: npm run build + lint pass, 08 §1 ban scan all PASS, 1440x900 + 1024x768 + 360x800
verified in Dark & Light modes, print 08 §6 Sign-Off Block.
```

---

## PHASE 1 — Supabase Schema & Complete FastAPI CRUD + Pulse Backend

```text
Read completely:
- docs/blueprints/00_AGENT_RULES.md (§2, §4)
- docs/blueprints/04_DATABASE_SCHEMA.sql
- docs/blueprints/05_API_AND_TYPES_CONTRACT.md

Build backend/ (Python 3.13+, FastAPI, Uvicorn, asyncpg, Pydantic v2):
1. app/config.py, app/db.py (asyncpg pool + fetch/fetchrow/execute), app/main.py
   (CORS for localhost:5173, Vercel, capacitor://localhost, https://localhost; unified
   error envelope handler; GET /api/health returning status/version/db).
2. Execute docs/blueprints/04_DATABASE_SCHEMA.sql in Supabase and print results of all
   4 verification queries (5 domains, 10 starter trackers, 30 v_consistency_30d global rows,
   7-row purge_expired_trash output).
3. Implement every CRUD router in 05 §3 with exact snake_case Pydantic response models
   and parameterized SQL: settings, domains, trackers (+ entries), goals (+ /complete),
   tasks (+ /complete /reopen /defer), schedule-blocks (+ /upcoming?days=14 concrete date
   expansion), time-sessions (with soft-delete archived_at), pipeline-items, checkins
   (PUT upsert), trash (GET /api/trash, POST /api/trash/purge, DELETE hard-delete),
   and GET /api/export.
4. Implement GET /api/pulse assembling PulseResponse from v_domain_health_7d (+ 7-day
   spark_7d effort query), v_time_split_daily, v_horizon_progress, v_consistency_30d
   (supporting consistency_domain_id and consistency_tracker_id), and momentum stats.
5. Add backend/.env.example with DATABASE_URL, GEMINI_API_KEY,
   GEMINI_PRIMARY_MODEL=gemini-3.8-flash, GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite.

Do NOT build yet: AI parse/commit endpoints, frontend screens, or Capacitor.
Gate: uvicorn boots, /api/health < 200ms, curl-verify every resource + /api/pulse +
trash restore/purge, print 08 §6 Sign-Off Block.
```

---

## PHASE 2 — Frontend API Client & Pulse Dashboard (Half 1 Complete)

```text
Read completely:
- docs/blueprints/01_PRD_PRODUCT_SPEC.md (§2, §5)
- docs/blueprints/02_DESIGN_SYSTEM.md (§4)
- docs/blueprints/03_SCREEN_BLUEPRINTS.md (§1, §7)
- docs/blueprints/05_API_AND_TYPES_CONTRACT.md (§2)

Build Half 1 end-to-end:
1. Create frontend/src/types/api.ts copying 05 §2 verbatim (snake_case) + src/api/client.ts
   (15s timeout, cold-start retry, typed ApiError) + src/api/queryKeys.ts + Vite /api proxy.
2. Build PulsePage per 02 §4 and 03 §1:
   - Top Momentum Strip (3 cards, .tnum values, ▲/▼ colored deltas, 4px Tasks bar).
   - Domain Health Grid (cards with 6px dot, API status pill Growing/Steady/Slipping/
     Ignored · Xd, plain-div 7-day spark-bar, 1-line summary, Attention First toggle,
     Blind Spots click-to-filter).
   - Segmented Horizontal Time-Split Bar (Today | This week toggle, 12px bar, descending
     legend with dotted leaders & .tnum hours — zero pie charts).
   - 30-Day Consistency Grid (10x3 desktop / 6x5 mobile, dynamic scope selector, active-days caption).
   - Horizon Milestone Bars (max 4 + Show all N expander; hidden cleanly on mobile if empty).
3. Wire live sidebar dynamic domains list and TopBar Daily Focus chip.

Do NOT build yet: Today internals, Domain Detail, Schedule, Quick-Add, AI, or Capacitor.
Gate: verify 08 §1 ban scan, 1440x900 + 360x800 (M1, M8), Dark & Light contrast, canonical
empty states, and SQL spot-check of Growing (including Week-1) & Ignored pills. Print Sign-Off.
```

---

## PHASE 3 — Today Execution View, Focus Timer & Manual Quick-Add

```text
Read completely:
- docs/blueprints/01_PRD_PRODUCT_SPEC.md (§6)
- docs/blueprints/03_SCREEN_BLUEPRINTS.md (§2, §5)
- docs/blueprints/05_API_AND_TYPES_CONTRACT.md (§3)

Build TodayPage and Manual Quick-Add:
1. Desktop layout per 03 §2: 2-column 56%/44% split at 1024–1359px (never crush tasks!),
   upgrading to 3-column only at >= 1360px. Mobile: sticky compact running-timer strip +
   Tasks | Timeline | Horizons segmented sub-toggle.
2. Hourly Timeline (6 AM–11 PM): recurring + one-off schedule blocks alongside logged
   time_sessions + 2px teal Now line.
3. Global useFocusTimer hook persisted in localStorage with beforeunload guard; Stopwatch
   + Pomodoro (using user_settings defaults); Stop confirms and saves POST /api/time-sessions.
4. Today's Tasks: priority-sorted, 44px checkbox hit targets, optimistic toggle/defer with
   Undo toast, desktop hover actions, mobile swipe-right complete / swipe-left defer.
5. Collapsible Active Horizons strip + End-of-Day Check-In card (PUT /api/checkins/{date}).
6. Manual Quick-Add Modal (+ Add, shortcut N): Desktop 560px palette / Mobile 100dvh sheet
   supporting Task, Schedule Block, Log Time, Tracker Entry, Goal, Pipeline, and New Domain.

Do NOT build yet: Domain Detail pages, Schedule page, AI voice/diff drawer, or Capacitor.
Gate: timer survives navigation & reload, mobile swipes pass M1/M2/M6, 1024x768 passes D3,
ban scan PASS, print Sign-Off Block.
```

---

## PHASE 4 — Domains Hub, Domain Detail (Trackers, Horizons, Pipeline, Syllabus) & Schedule

```text
Read completely:
- docs/blueprints/01_PRD_PRODUCT_SPEC.md (§4, §6)
- docs/blueprints/03_SCREEN_BLUEPRINTS.md (§3, §4)
- docs/blueprints/08_UI_QA_AND_ANTI_REGRESSION.md (M5)

Build:
1. DomainsPage (/domains): dynamic list rows, filter input, + New Domain modal (24 Lucide
   icons, 8 muted color swatches, has_pipeline toggle), Edit/Archive menu.
2. DomainDetailPage (/domains/:id) with Tasks | Trackers | Horizons (+ Pipeline when active):
   - Tasks: filter chips (All/Today/Week/Done + Syllabus chip when "Unit" tasks exist),
     inline quick-add, Syllabus 4-column board (desktop) / stacked sections (mobile).
   - Trackers: 2-col desktop / 1-col mobile cards, 24px mono latest value, 14-entry div
     spark-line, inline + Log entry, + New Tracker modal.
   - Horizons: Month + Year milestone bars; hide empty Year cleanly on mobile, quiet button desktop.
   - Pipeline: Desktop 7-col kanban with drag stage updates; Mobile ZERO <table> — stage
     chips + stacked cards + "Stage ->" bottom-sheet picker.
3. SchedulePage (/schedule): Semester Countdown cards (from user_settings + attendance
   tracker if present), Weekly Timetable (7-col desktop / day-pill single-day mobile with
   reminder bell toggles), Upcoming 60-day merged list, Block create/edit modal.
4. Wire TopBar Semester Week pill from user_settings.

Do NOT build yet: AI voice/diff drawer or Capacitor native plugins.
Gate: create custom domain "Reading" + tracker and verify it appears live on Pulse; verify
M5 (zero <table> on mobile Pipeline/Syllabus); ban scan PASS; print Sign-Off Block.
```

---

## PHASE 5 — Gemini Voice & Bulk-Entry Engine + Diff Confirmation Drawer

```text
Read completely:
- docs/blueprints/06_AI_VOICE_AND_BULK_ENGINE.md
- docs/blueprints/starter/action_schemas.py
- docs/blueprints/03_SCREEN_BLUEPRINTS.md (§5)

Backend:
1. Copy docs/blueprints/starter/action_schemas.py verbatim to backend/app/schemas/action_schemas.py.
2. Implement app/ai/snapshot.py (Compact Context Snapshot), app/ai/gemini_client.py
   (google-genai SDK, gemini-3.8-flash primary -> gemini-3.5-flash-lite fallback, >60s
   gemini-transcribe-1 two-step, never gemini-2.5-flash), app/ai/parser.py (verbatim prompt,
   server-side DB old_values enrichment for EDIT/REMOVE, unknown_id warning check).
3. Implement POST /api/ai/parse-audio, POST /api/ai/parse-text, and POST /api/actions/commit
   (single transaction + per-action SAVEPOINTs, create_domain first with temp_ref & domain_name
   resolution, soft-deletes only, returns schedule_blocks_changed).

Frontend:
4. Build useVoiceRecorder (MediaRecorder + AnalyserNode web path + Capacitor placeholder),
   VoiceCaptureSheet (5-bar waveform, 60s timer, Switch to Text, permission & cold-start UI),
   and DiffConfirmationDrawer (ADD teal / EDIT amber Old -> New / REMOVE terracotta badges,
   checkboxes, inline edit, Apply N of M, failed-row retry, 429 60s cooldown).
5. Wire all Mic triggers (TopBar + Cmd/Ctrl+K/Space, Mobile Floating Mic + long-press text,
   domain headers).

Gate: pass all 7 verification cases in 06 §6, verify zero silent DB writes, verify savepoint
isolation on 1 bad UUID in a multi-action batch, ban scan PASS, print Sign-Off Block.
```

---

## PHASE 6 — Capacitor 8 Android APK, 14-Day Notification Sync, Settings/Trash & Final QA

```text
Read completely:
- docs/blueprints/07_CAPACITOR_MOBILE_GUIDE.md
- docs/blueprints/08_UI_QA_AND_ANTI_REGRESSION.md

Build & harden:
1. Initialize Capacitor 8 (com.gaurav.sankalpa, Sankalpa), capacitor.config.ts verbatim from
   07 §1, AndroidManifest permissions (POST_NOTIFICATIONS, SCHEDULE_EXACT_ALARM, RECORD_AUDIO,
   VIBRATE, AD_ID removed).
2. Implement src/mobile/statusBar.ts, src/mobile/haptics.ts, native path of useVoiceRecorder,
   and the deterministic 14-day Notification Sync Engine (src/hooks/useNotificationSync.ts)
   wired to ALL 6 triggers in 07 §2 (manual mutations, AI commits with schedule_blocks_changed,
   cold start, app resume, midnight rollover, Settings button).
3. Complete SettingsPage (Dark/Light/System, Teal/Amber accent, Semester dates, Timer &
   Reminder defaults, verbatim AI privacy notice, Re-sync Notifications, Download JSON export)
   and TrashPage (grouped 7-day countdown, Restore, Delete forever, auto-purge on read).
4. Add offline banner + mutation error toasts in api/client.ts, .github/workflows/android.yml,
   and Vercel/Render deployment configs.
5. Run the FULL 08_UI_QA_AND_ANTI_REGRESSION.md audit (ban scan, M1–M10, D1–D8, functional
   tests 1–6, performance budgets) and fix every defect before finishing.

Gate: clean npm run build, clean npx cap sync android, passing full Sign-Off Block with
zero FAILs.
```
