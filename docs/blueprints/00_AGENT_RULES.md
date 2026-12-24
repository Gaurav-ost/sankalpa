# 00 — AGENT RULES: Hard Engineering Laws for Google Antigravity

> **Project:** Sankalpa (`com.gaurav.sankalpa`) — Personal Life Planner, Task Tracker, Focus Logger & Progress/Neglect Intelligence App.
> **Authority:** These rules OVERRIDE any default, habit, or assumption that conflicts with them. Any violation fails the current build phase and MUST be fixed before advancing.
> **Reading Order:** Read `00_AGENT_RULES.md` -> `01_PRD_PRODUCT_SPEC.md` -> `02_DESIGN_SYSTEM.md` -> `03_SCREEN_BLUEPRINTS.md` before writing application code. Read `04`–`08` at the phase boundaries defined in `09_BUILD_PLAYBOOK.md`.

---

## 1. Tech Stack Lock (Never Substitute)

| Layer | Locked Choice | Version / Notes |
| :--- | :--- | :--- |
| Frontend Framework | React + TypeScript (`strict: true`) | React 19, TypeScript 5.6+ |
| Build Tool | Vite | 6.x |
| Styling | Tailwind CSS v4 (CSS-first `@theme` via `starter/tokens.css`, no `tailwind.config.js`) | 4.x |
| Fonts | `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` (400/500/600) | Self-hosted (works offline in APK; zero CDN dependency) |
| Icons | `lucide-react` (named imports only, `strokeWidth={1.75}`) | Latest |
| Date Utility | `date-fns` (ONLY `date-fns` — never mix with dayjs/moment) | Latest |
| Server State | `@tanstack/react-query` v5 (`useQuery` / `useMutation` + optimistic updates) | 5.x |
| Routing | `react-router-dom` (lazy-loaded route pages) | 6.x / 7.x |
| Charts | Plain HTML/CSS for spark-bars, 30-day grid, progress bars; `recharts` ONLY if needed for segmented time-split bar | 2.x |
| Backend | Python 3.13+ / FastAPI / Uvicorn / `asyncpg` | FastAPI 0.115+ |
| Validation | Pydantic v2 (`@field_validator` / `model_validator`; never v1 syntax) | 2.x |
| AI SDK | `google-genai` (new official SDK — NEVER legacy `google-generativeai`) | Latest |
| AI Models | `gemini-3.8-flash` (primary), `gemini-3.5-flash-lite` (fallback), `gemini-transcribe-1` (> 60s optional) | **HARD BAN on deprecated `gemini-2.5-flash`** |
| Database | Supabase PostgreSQL (`public` schema, parameterized SQL via `asyncpg`) | Postgres 15+ |
| Mobile Wrapper | Capacitor 8 (`com.gaurav.sankalpa`) | 8.x |
| Native Plugins | `@capacitor/local-notifications`, `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/app`, `capacitor-voice-recorder` | Guarded by `isNative` web fallbacks |

**Banned libraries:** Redux, MobX, Zustand, MUI, Chakra, Ant Design, styled-components, emotion, Prisma/SQLAlchemy ORM over raw SQL, GraphQL, Socket.io.

---

## 2. Monorepo Structure & Naming Conventions

```text
sankalpa/
├── docs/blueprints/               # This 12-file pack (00..09 + starter/)
├── frontend/
│   ├── capacitor.config.ts
│   ├── index.html                 # Inline pre-paint theme script + viewport-fit=cover
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx
│       ├── index.css              # Imports starter/tokens.css verbatim
│       ├── App.tsx                # Lazy routes
│       ├── api/                   # client.ts, queryKeys.ts, domains.ts, tasks.ts, pulse.ts, ai.ts...
│       ├── types/                 # Exact snake_case mirror of 05_API_AND_TYPES_CONTRACT.md
│       ├── hooks/                 # useFocusTimer.ts, useVoiceRecorder.ts, useNotificationSync.ts, useSwipe.ts
│       ├── lib/                   # platform.ts, format.ts, constants.ts
│       ├── mobile/                # statusBar.ts, haptics.ts
│       ├── components/            # ui/, layout/, pulse/, today/, domains/, schedule/, ai/, modals/
│       └── pages/                 # PulsePage, TodayPage, DomainsPage, DomainDetailPage, SchedulePage, SettingsPage, TrashPage
├── backend/
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── main.py                # CORS, error envelope handlers, /api/health, routers
│       ├── config.py              # DATABASE_URL, GEMINI_API_KEY, GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL
│       ├── db.py                  # asyncpg pool + fetch/fetchrow/execute helpers
│       ├── schemas/               # core.py + action_schemas.py (copied from starter/action_schemas.py)
│       ├── ai/                    # snapshot.py, gemini_client.py, parser.py, executor.py
│       └── routers/               # health, settings, domains, trackers, goals, tasks, schedule, sessions, pipeline, checkins, pulse, ai, actions, trash, export
└── .github/workflows/
    └── android.yml
```

### Strict Naming & Type Discipline
- **End-to-End `snake_case`:** PostgreSQL columns, FastAPI JSON payloads, and TypeScript API interfaces MUST use identical `snake_case` field names (`domain_id`, `due_date`, `duration_mins`, `archived_at`). Zero camelCase translation layers.
- **TypeScript Compiler Flags:** `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`, `"exactOptionalPropertyTypes": true`. Zero `any`. String literal unions only (never TS `enum`).
- **Centralized API & Cache:** Components NEVER call `fetch()` directly. All calls go through `src/api/client.ts` and TanStack Query keys in `src/api/queryKeys.ts`.
- **Timezone Truth:** Store `TIMESTAMPTZ` (UTC) in Postgres; compute all human-relative day/week/month boundaries in `Asia/Kolkata` (or `user_settings.timezone`).

---

## 3. Forbidden UI Anti-Patterns ("Zero AI Slop" Law — 13 Hard Bans)

A single violation fails the phase:

1. **NO purple, violet, indigo, or magenta** anywhere (`#7c3aed`, `#6366f1`, `#8b5cf6`, `#a855f7`, `#9333ea`, `purple-*`, `violet-*`, `indigo-*`, `fuchsia-*`, or any purple-tinted gradient).
2. **NO neon glows or decorative pulsing box-shadows.** Only permitted pulse: the `6px` live-recording mic dot (`2s` opacity pulse).
3. **NO glassmorphism** (`backdrop-filter: blur`) on panels/cards/modals. Sole exception: mobile bottom nav bar using `var(--bg-nav-mobile)` + `backdrop-filter: saturate(180%) blur(8px)`.
4. **NO marketing hero banners, gradient headlines, or decorative emojis** inside app workspaces.
5. **NO nested cards inside cards.** Maximum ONE card boundary level; flatten inner hierarchy with whitespace and `1px solid var(--border-hairline)`.
6. **NO pie charts, donut charts, radar charts, or dual-axis research charts.**
7. **NO statistical jargon** in user-visible copy (`p-value`, `z-score`, `regression`, `variance`, `percentile`, `distribution`, `correlation`, `momentum index`).
8. **NO off-grid spacing.** Use ONLY `4, 8, 12, 16, 24, 32` px (`p-1, 2, 3, 4, 6, 8`). `20px` (`p-5`, `gap-5`, `m-5`) is FORBIDDEN.
9. **NO inconsistent border radii.** ONLY `8px` panels/cards/modals/drawers, `6px` buttons/inputs/chips, `9999px` pills/dots/round checkboxes.
10. **NO horizontal-scrolling tables on mobile (`< 768px`).** Pipeline and Syllabus MUST collapse to stacked cards below `768px`.
11. **NO `100vh` viewport locks.** Always use `100dvh` (`min-h-[100dvh]`) with `@supports not (height: 100dvh)` fallback.
12. **NO full-bright domain color fills on cards.** Domain colors appear ONLY as `6px` dots, `2px` left-edge bars, segmented bar slices, and `<= 12%` alpha tints.
13. **NO hardcoded domain arrays in React or SQL.** Every screen renders domains dynamically from `GET /api/domains`.

---

## 4. Safety, Soft-Delete & Determinism Laws

- **Soft Delete Everywhere:** Normal deletes and AI removals ONLY execute `UPDATE <table> SET archived_at = NOW() WHERE id = $1`. Hard deletion happens ONLY inside `purge_expired_trash()` (7-day expiry) or explicit "Delete forever" in Trash.
- **Zero Silent AI Mutations:** `POST /api/ai/parse-audio` and `POST /api/ai/parse-text` are strictly READ-ONLY. Every AI mutation passes through the Diff Confirmation Drawer -> `POST /api/actions/commit` (single transaction with per-action `SAVEPOINT`s).
- **Single Source of Truth for Pulse:** Domain health (`growing` / `steady` / `slipping` / `ignored`) is computed ONLY in PostgreSQL view `v_domain_health_7d`. The frontend NEVER recomputes status formulas.
- **Deterministic Notification Re-Sync:** Whenever a `schedule_block` changes—via manual mutation OR AI commit (`schedule_blocks_changed: true`)—the Capacitor Notification Sync Engine MUST re-run.

---

## 5. Mandatory Phase Verification Gate

A build phase in `09_BUILD_PLAYBOOK.md` is complete ONLY when:
1. `npm run build` (`tsc -b && vite build`) and `npm run lint` exit `0`.
2. FastAPI boots cleanly and `GET /api/health` returns `200 OK` with `"db": "up"`.
3. The automated bash anti-slop ban scan in `08_UI_QA_AND_ANTI_REGRESSION.md` §1 prints `PASS` on every line.
4. Both **Desktop (`1440x900` + `1024x768`)** and **Mobile (`360x800`)** pass all layout, overflow (`scrollWidth <= 360`), `44x44px` touch-target, Dark/Light contrast, and empty-state checks.
5. The agent prints the completed Phase Gate Sign-Off block from `08_UI_QA_AND_ANTI_REGRESSION.md` §8 with zero `FAIL`s.
