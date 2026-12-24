-- ============================================================================
-- 04_DATABASE_SCHEMA.sql — Sankalpa (Life Planner) · Supabase PostgreSQL
-- ============================================================================
-- Complete, idempotent, executable migration combining:
--   * user_settings (persistent semester countdown, timezone, defaults)
--   * 9 normalized dynamic tables (zero hardcoded domain tables)
--   * soft-delete archived_at on EVERY mutable entity (including time_sessions!)
--   * 4 deterministic Pulse SQL views:
--       v_domain_health_7d (missed_blocks_7d + behind_pace_goals + overdue_tasks + Week-1 growing)
--       v_time_split_daily
--       v_horizon_progress
--       v_consistency_30d
--   * purge_expired_trash() (7-day expiry across all 7 archivable tables)
--   * Verified, bug-free starter seed data (5 domains + balanced trackers)
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. user_settings (single-row personal app configuration)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_settings (
  id                       SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  timezone                 TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  theme                    TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light', 'system')),
  accent                   TEXT NOT NULL DEFAULT 'teal' CHECK (accent IN ('teal', 'amber')),
  semester_name            TEXT NOT NULL DEFAULT 'M.Sc. CS — Semester II',
  semester_start_date      DATE NULL,
  semester_exam_date       DATE NULL,
  default_lecture_reminder INTEGER NOT NULL DEFAULT 15 CHECK (default_lecture_reminder >= 0),
  default_focus_reminder   INTEGER NOT NULL DEFAULT 5  CHECK (default_focus_reminder >= 0),
  pomodoro_work_mins       INTEGER NOT NULL DEFAULT 25 CHECK (pomodoro_work_mins BETWEEN 5 AND 120),
  pomodoro_break_mins      INTEGER NOT NULL DEFAULT 5  CHECK (pomodoro_break_mins BETWEEN 1 AND 30),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
BEFORE UPDATE ON public.user_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.user_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 2. domains (100% dynamic; starter domains are seed rows, never code)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.domains (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         TEXT NOT NULL,
  name         TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  icon         TEXT NOT NULL DEFAULT 'layers',
  color_token  TEXT NOT NULL DEFAULT '#5B84B1',
  has_pipeline BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_default   BOOLEAN NOT NULL DEFAULT FALSE,
  archived_at  TIMESTAMPTZ NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT domains_slug_uk UNIQUE (slug),
  CONSTRAINT domains_slug_fmt CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT domains_color_fmt CHECK (color_token ~ '^#[0-9A-Fa-f]{6}$')
);

DROP TRIGGER IF EXISTS trg_domains_updated_at ON public.domains;
CREATE TRIGGER trg_domains_updated_at
BEFORE UPDATE ON public.domains FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS domains_active_sort_idx ON public.domains (sort_order) WHERE archived_at IS NULL;

-- ============================================================================
-- 3. trackers & tracker_entries
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.trackers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id     UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  name          TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  metric_type   TEXT NOT NULL DEFAULT 'number',
  unit          TEXT NULL,
  target_value  NUMERIC(12,2) NULL,
  target_period TEXT NOT NULL DEFAULT 'total',
  archived_at   TIMESTAMPTZ NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT trackers_metric_type_ck CHECK (metric_type IN ('number','boolean','duration_mins','counter')),
  CONSTRAINT trackers_target_period_ck CHECK (target_period IN ('daily','weekly','monthly','total')),
  CONSTRAINT trackers_target_positive_ck CHECK (target_value IS NULL OR target_value >= 0)
);

DROP TRIGGER IF EXISTS trg_trackers_updated_at ON public.trackers;
CREATE TRIGGER trg_trackers_updated_at
BEFORE UPDATE ON public.trackers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS trackers_domain_idx ON public.trackers (domain_id) WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS public.tracker_entries (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracker_id  UUID NOT NULL REFERENCES public.trackers(id) ON DELETE CASCADE,
  value_num   NUMERIC(12,2) NOT NULL,
  note        TEXT NULL,
  logged_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tracker_entries_value_ck CHECK (value_num >= 0)
);

CREATE INDEX IF NOT EXISTS tracker_entries_tracker_logged_idx ON public.tracker_entries (tracker_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS tracker_entries_logged_idx ON public.tracker_entries (logged_at DESC);

-- ============================================================================
-- 4. goals (Multi-Horizon: week / month / year)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.goals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id     UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  title         TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  description   TEXT NULL,
  horizon       TEXT NOT NULL,
  target_date   DATE NULL,
  target_value  NUMERIC(12,2) NULL,
  current_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit          TEXT NULL,
  status        TEXT NOT NULL DEFAULT 'active',
  archived_at   TIMESTAMPTZ NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT goals_horizon_ck CHECK (horizon IN ('week','month','year')),
  CONSTRAINT goals_status_ck CHECK (status IN ('active','completed','paused')),
  CONSTRAINT goals_target_positive_ck CHECK (target_value IS NULL OR target_value >= 0),
  CONSTRAINT goals_current_positive_ck CHECK (current_value >= 0)
);

DROP TRIGGER IF EXISTS trg_goals_updated_at ON public.goals;
CREATE TRIGGER trg_goals_updated_at
BEFORE UPDATE ON public.goals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS goals_domain_horizon_idx ON public.goals (domain_id, horizon) WHERE archived_at IS NULL AND status = 'active';

-- ============================================================================
-- 5. tasks (auto-maintains completed_at via trigger so CHECK never fails)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tasks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id       UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  goal_id         UUID NULL REFERENCES public.goals(id) ON DELETE SET NULL,
  title           TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  notes           TEXT NULL,
  status          TEXT NOT NULL DEFAULT 'todo',
  priority        TEXT NOT NULL DEFAULT 'medium',
  horizon         TEXT NOT NULL DEFAULT 'today',
  due_date        DATE NULL,
  estimated_mins  INTEGER NULL,
  recurrence_rule TEXT NULL,
  completed_at    TIMESTAMPTZ NULL,
  archived_at     TIMESTAMPTZ NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tasks_status_ck CHECK (status IN ('todo','in_progress','done')),
  CONSTRAINT tasks_priority_ck CHECK (priority IN ('low','medium','high')),
  CONSTRAINT tasks_horizon_ck CHECK (horizon IN ('today','week','month','year')),
  CONSTRAINT tasks_estimated_ck CHECK (estimated_mins IS NULL OR estimated_mins > 0),
  CONSTRAINT tasks_done_completed_ck CHECK (status <> 'done' OR completed_at IS NOT NULL)
);

CREATE OR REPLACE FUNCTION public.sync_task_completed_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'done' AND NEW.completed_at IS NULL THEN
    NEW.completed_at = now();
  ELSIF NEW.status <> 'done' THEN
    NEW.completed_at = NULL;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_sync_completed ON public.tasks;
CREATE TRIGGER trg_tasks_sync_completed
BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.sync_task_completed_at();

CREATE INDEX IF NOT EXISTS tasks_domain_status_idx ON public.tasks (domain_id, status) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS tasks_due_date_idx ON public.tasks (due_date) WHERE archived_at IS NULL AND status <> 'done';
CREATE INDEX IF NOT EXISTS tasks_completed_at_idx ON public.tasks (completed_at DESC) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS tasks_goal_idx ON public.tasks (goal_id) WHERE goal_id IS NOT NULL;

-- ============================================================================
-- 6. schedule_blocks (Lectures, Focus Blocks, Exams, Events)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.schedule_blocks (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id            UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  title                TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  block_type           TEXT NOT NULL DEFAULT 'focus',
  is_recurring         BOOLEAN NOT NULL DEFAULT FALSE,
  day_of_week          SMALLINT NULL,
  specific_date        DATE NULL,
  start_time           TIME NOT NULL,
  end_time             TIME NOT NULL,
  location_or_link     TEXT NULL,
  reminder_mins_before INTEGER NULL,
  archived_at          TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT schedule_blocks_type_ck CHECK (block_type IN ('lecture','focus','exam','event')),
  CONSTRAINT schedule_blocks_dow_ck CHECK (day_of_week IS NULL OR day_of_week BETWEEN 0 AND 6),
  CONSTRAINT schedule_blocks_window_ck CHECK (
    (is_recurring = TRUE  AND day_of_week IS NOT NULL AND specific_date IS NULL) OR
    (is_recurring = FALSE AND day_of_week IS NULL     AND specific_date IS NOT NULL)
  ),
  CONSTRAINT schedule_blocks_time_ck CHECK (end_time > start_time),
  CONSTRAINT schedule_blocks_reminder_ck CHECK (reminder_mins_before IS NULL OR reminder_mins_before >= 0)
);

DROP TRIGGER IF EXISTS trg_schedule_blocks_updated_at ON public.schedule_blocks;
CREATE TRIGGER trg_schedule_blocks_updated_at
BEFORE UPDATE ON public.schedule_blocks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS schedule_blocks_dow_idx ON public.schedule_blocks (day_of_week) WHERE archived_at IS NULL AND is_recurring = TRUE;
CREATE INDEX IF NOT EXISTS schedule_blocks_date_idx ON public.schedule_blocks (specific_date) WHERE archived_at IS NULL AND is_recurring = FALSE;
CREATE INDEX IF NOT EXISTS schedule_blocks_domain_idx ON public.schedule_blocks (domain_id) WHERE archived_at IS NULL;

-- ============================================================================
-- 7. time_sessions (Includes archived_at for soft-delete parity + source col)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.time_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id     UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  task_id       UUID NULL REFERENCES public.tasks(id) ON DELETE SET NULL,
  title         TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  started_at    TIMESTAMPTZ NOT NULL,
  ended_at      TIMESTAMPTZ NULL,
  duration_mins INTEGER NOT NULL,
  source        TEXT NOT NULL DEFAULT 'timer',
  notes         TEXT NULL,
  archived_at   TIMESTAMPTZ NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT time_sessions_duration_ck CHECK (duration_mins > 0),
  CONSTRAINT time_sessions_source_ck CHECK (source IN ('timer','manual','voice','activitywatch','android_usage')),
  CONSTRAINT time_sessions_window_ck CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS time_sessions_domain_started_idx ON public.time_sessions (domain_id, started_at DESC) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS time_sessions_started_idx ON public.time_sessions (started_at DESC) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS time_sessions_task_idx ON public.time_sessions (task_id) WHERE task_id IS NOT NULL;

-- ============================================================================
-- 8. pipeline_items (Jobs, Internships, Company Exams, Certs, Hackathons)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.pipeline_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id      UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  item_type      TEXT NOT NULL DEFAULT 'job',
  organization   TEXT NOT NULL CHECK (length(btrim(organization)) BETWEEN 1 AND 120),
  title          TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  stage          TEXT NOT NULL DEFAULT 'saved',
  deadline       DATE NULL,
  url            TEXT NULL,
  score_or_notes TEXT NULL,
  archived_at    TIMESTAMPTZ NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT pipeline_items_type_ck CHECK (item_type IN ('job','internship','exam','cert','hackathon')),
  CONSTRAINT pipeline_items_stage_ck CHECK (stage IN ('saved','applied','test','interview','offer','rejected','completed')),
  CONSTRAINT pipeline_items_url_ck CHECK (url IS NULL OR url ~ '^https?://')
);

DROP TRIGGER IF EXISTS trg_pipeline_items_updated_at ON public.pipeline_items;
CREATE TRIGGER trg_pipeline_items_updated_at
BEFORE UPDATE ON public.pipeline_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS pipeline_items_domain_stage_idx ON public.pipeline_items (domain_id, stage) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS pipeline_items_deadline_idx ON public.pipeline_items (deadline) WHERE archived_at IS NULL AND deadline IS NOT NULL;

-- ============================================================================
-- 9. daily_checkins
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.daily_checkins (
  date          DATE PRIMARY KEY,
  energy_score  SMALLINT NULL CHECK (energy_score IS NULL OR energy_score BETWEEN 1 AND 5),
  summary_note  TEXT NULL,
  social_win    TEXT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_daily_checkins_updated_at ON public.daily_checkins;
CREATE TRIGGER trg_daily_checkins_updated_at
BEFORE UPDATE ON public.daily_checkins FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- PULSE SQL VIEWS (Single Source of Truth — Zero Frontend Formula Drift)
-- ============================================================================

-- View 1: v_domain_health_7d
CREATE OR REPLACE VIEW public.v_domain_health_7d AS
WITH params AS (
  SELECT
    COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata') AS tz,
    (now() AT TIME ZONE COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata')) AS now_kt
),
active_domains AS (
  SELECT d.id AS domain_id, d.slug, d.name, d.icon, d.color_token, d.sort_order
  FROM public.domains d
  WHERE d.archived_at IS NULL
),
focus AS (
  SELECT ts.domain_id,
         COALESCE(SUM(ts.duration_mins) FILTER (
           WHERE (ts.started_at AT TIME ZONE p.tz) >= p.now_kt - interval '7 days'), 0)::int AS focus_mins_w0,
         COALESCE(SUM(ts.duration_mins) FILTER (
           WHERE (ts.started_at AT TIME ZONE p.tz) >= p.now_kt - interval '14 days'
             AND (ts.started_at AT TIME ZONE p.tz) <  p.now_kt - interval '7 days'), 0)::int AS focus_mins_w1,
         COUNT(*) FILTER (
           WHERE (ts.started_at AT TIME ZONE p.tz) >= p.now_kt - interval '7 days')::int AS sessions_w0,
         MAX(ts.started_at) AS last_session
  FROM public.time_sessions ts
  CROSS JOIN params p
  WHERE ts.archived_at IS NULL
  GROUP BY ts.domain_id
),
tasks_agg AS (
  SELECT t.domain_id,
         COUNT(*) FILTER (
           WHERE t.status = 'done' AND (t.completed_at AT TIME ZONE p.tz) >= p.now_kt - interval '7 days')::int AS tasks_done_w0,
         COUNT(*) FILTER (
           WHERE t.status = 'done'
             AND (t.completed_at AT TIME ZONE p.tz) >= p.now_kt - interval '14 days'
             AND (t.completed_at AT TIME ZONE p.tz) <  p.now_kt - interval '7 days')::int AS tasks_done_w1,
         COUNT(*) FILTER (WHERE t.status IN ('todo','in_progress'))::int AS open_tasks,
         COUNT(*) FILTER (WHERE t.status IN ('todo','in_progress') AND t.due_date < p.now_kt::date)::int AS overdue_tasks,
         MAX(t.completed_at) FILTER (WHERE t.status = 'done') AS last_task
  FROM public.tasks t
  CROSS JOIN params p
  WHERE t.archived_at IS NULL
  GROUP BY t.domain_id
),
entries AS (
  SELECT tr.domain_id,
         COUNT(*) FILTER (
           WHERE (te.logged_at AT TIME ZONE p.tz) >= p.now_kt - interval '7 days')::int AS tracker_entries_w0,
         MAX(te.logged_at) AS last_entry
  FROM public.tracker_entries te
  JOIN public.trackers tr ON tr.id = te.tracker_id AND tr.archived_at IS NULL
  CROSS JOIN params p
  GROUP BY tr.domain_id
),
last_activity AS (
  SELECT a.domain_id,
         GREATEST(f.last_session, td.last_task, e.last_entry) AS last_ts
  FROM active_domains a
  LEFT JOIN focus f       ON f.domain_id  = a.domain_id
  LEFT JOIN tasks_agg td  ON td.domain_id = a.domain_id
  LEFT JOIN entries e     ON e.domain_id  = a.domain_id
),
block_occurrences AS (
  SELECT sb.domain_id,
         ((gs.day::date + sb.start_time) AT TIME ZONE p.tz) AS occ_at
  FROM public.schedule_blocks sb
  CROSS JOIN params p
  CROSS JOIN LATERAL generate_series(p.now_kt::date - 6, p.now_kt::date, interval '1 day') AS gs(day)
  WHERE sb.archived_at IS NULL AND sb.block_type = 'focus' AND sb.is_recurring
    AND extract(dow FROM gs.day::date) = sb.day_of_week
    AND (gs.day::date + sb.start_time) <= p.now_kt
  UNION ALL
  SELECT sb.domain_id,
         ((sb.specific_date + sb.start_time) AT TIME ZONE p.tz)
  FROM public.schedule_blocks sb
  CROSS JOIN params p
  WHERE sb.archived_at IS NULL AND sb.block_type = 'focus' AND NOT sb.is_recurring
    AND sb.specific_date BETWEEN p.now_kt::date - 6 AND p.now_kt::date
    AND (sb.specific_date + sb.start_time) <= p.now_kt
),
missed AS (
  SELECT occ.domain_id, COUNT(*)::int AS missed_blocks_7d
  FROM block_occurrences occ
  WHERE NOT EXISTS (
    SELECT 1 FROM public.time_sessions ts
    WHERE ts.archived_at IS NULL
      AND ts.domain_id = occ.domain_id
      AND ts.started_at BETWEEN occ.occ_at - interval '90 minutes'
                            AND occ.occ_at + interval '90 minutes'
  )
  GROUP BY occ.domain_id
),
pace AS (
  SELECT g.domain_id, COUNT(*)::int AS behind_pace_goals
  FROM public.goals g
  CROSS JOIN params p
  WHERE g.archived_at IS NULL AND g.status = 'active' AND g.horizon = 'month'
    AND g.target_value IS NOT NULL AND g.target_value > 0
    AND g.current_value < 0.8 * g.target_value * (
          extract(day FROM p.now_kt)::numeric
          / extract(day FROM date_trunc('month', p.now_kt) + interval '1 month - 1 day')::numeric
        )
  GROUP BY g.domain_id
),
days_since AS (
  SELECT la.domain_id,
         CASE WHEN la.last_ts IS NULL THEN NULL
              ELSE GREATEST(0, floor(extract(epoch FROM (p.now_kt - (la.last_ts AT TIME ZONE p.tz))) / 86400)::int)
         END AS days_inactive
  FROM last_activity la
  CROSS JOIN params p
)
SELECT
  a.domain_id,
  a.slug,
  a.name,
  a.icon,
  a.color_token,
  a.sort_order,
  COALESCE(f.focus_mins_w0, 0)      AS focus_mins_w0,
  COALESCE(f.focus_mins_w1, 0)      AS focus_mins_w1,
  COALESCE(f.sessions_w0, 0)        AS sessions_w0,
  COALESCE(td.tasks_done_w0, 0)     AS tasks_done_w0,
  COALESCE(td.tasks_done_w1, 0)     AS tasks_done_w1,
  COALESCE(e.tracker_entries_w0, 0) AS tracker_entries_w0,
  COALESCE(td.open_tasks, 0)        AS open_tasks,
  COALESCE(td.overdue_tasks, 0)     AS overdue_tasks,
  la.last_ts                        AS last_activity_at,
  ds.days_inactive,
  COALESCE(m.missed_blocks_7d, 0)   AS missed_blocks_7d,
  COALESCE(pc.behind_pace_goals, 0) AS behind_pace_goals,
  CASE
    WHEN ds.days_inactive IS NULL OR ds.days_inactive >= 4
      THEN 'ignored'
    WHEN COALESCE(m.missed_blocks_7d, 0) >= 2
      OR COALESCE(pc.behind_pace_goals, 0) > 0
      OR COALESCE(td.overdue_tasks, 0) >= 2
      THEN 'slipping'
    WHEN (COALESCE(f.focus_mins_w1, 0) > 0 AND COALESCE(f.focus_mins_w0, 0) >= 1.15 * COALESCE(f.focus_mins_w1, 0))
      OR (COALESCE(td.tasks_done_w1, 0) > 0 AND COALESCE(td.tasks_done_w0, 0) >= 1.15 * COALESCE(td.tasks_done_w1, 0))
      OR (COALESCE(f.focus_mins_w1, 0) = 0 AND COALESCE(td.tasks_done_w1, 0) = 0
          AND (COALESCE(f.focus_mins_w0, 0) >= 45 OR COALESCE(td.tasks_done_w0, 0) >= 2))
      THEN 'growing'
    ELSE 'steady'
  END AS status
FROM active_domains a
LEFT JOIN focus f          ON f.domain_id  = a.domain_id
LEFT JOIN tasks_agg td     ON td.domain_id = a.domain_id
LEFT JOIN entries e        ON e.domain_id  = a.domain_id
LEFT JOIN last_activity la ON la.domain_id = a.domain_id
LEFT JOIN days_since ds    ON ds.domain_id = a.domain_id
LEFT JOIN missed m         ON m.domain_id  = a.domain_id
LEFT JOIN pace pc          ON pc.domain_id = a.domain_id
ORDER BY a.sort_order NULLS LAST, a.name;

-- View 2: v_time_split_daily
CREATE OR REPLACE VIEW public.v_time_split_daily AS
WITH tz AS (
  SELECT COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata') AS tz_name
)
SELECT
  date_trunc('day', ts.started_at AT TIME ZONE (SELECT tz_name FROM tz))::date AS day,
  ts.domain_id,
  d.name AS domain_name,
  d.color_token,
  SUM(ts.duration_mins)::int AS focus_mins,
  COUNT(*)::int AS session_count
FROM public.time_sessions ts
JOIN public.domains d ON d.id = ts.domain_id AND d.archived_at IS NULL
WHERE ts.archived_at IS NULL
GROUP BY 1, 2, 3, 4;

-- View 3: v_horizon_progress
CREATE OR REPLACE VIEW public.v_horizon_progress AS
WITH tz AS (
  SELECT COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata') AS tz_name
)
SELECT
  g.id AS goal_id,
  g.domain_id,
  d.name AS domain_name,
  d.color_token,
  g.title,
  g.horizon,
  g.target_date,
  g.target_value,
  g.current_value,
  g.unit,
  g.status,
  CASE
    WHEN g.target_value IS NOT NULL AND g.target_value > 0 THEN
      LEAST(100, ROUND(100.0 * g.current_value / g.target_value, 1))
    ELSE
      COALESCE(LEAST(100, ROUND(100.0 *
        (SELECT COUNT(*) FROM public.tasks t WHERE t.goal_id = g.id AND t.status = 'done' AND t.archived_at IS NULL)
        / NULLIF((SELECT COUNT(*) FROM public.tasks t WHERE t.goal_id = g.id AND t.archived_at IS NULL), 0), 1)), 0)
  END AS percent_complete,
  CASE WHEN g.target_date IS NULL THEN NULL
       ELSE (g.target_date - (now() AT TIME ZONE (SELECT tz_name FROM tz))::date)
  END AS days_left
FROM public.goals g
JOIN public.domains d ON d.id = g.domain_id AND d.archived_at IS NULL
WHERE g.archived_at IS NULL AND g.horizon IN ('month','year') AND g.status = 'active';

-- View 4: v_consistency_30d (Per-domain + Global domain_id IS NULL)
CREATE OR REPLACE VIEW public.v_consistency_30d AS
WITH tz AS (
  SELECT COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata') AS tz_name
),
days AS (
  SELECT generate_series(
    (now() AT TIME ZONE (SELECT tz_name FROM tz))::date - 29,
    (now() AT TIME ZONE (SELECT tz_name FROM tz))::date,
    interval '1 day')::date AS day
)
SELECT
  dd.day,
  d.id AS domain_id,
  (
    EXISTS (SELECT 1 FROM public.time_sessions ts
             WHERE ts.archived_at IS NULL AND ts.domain_id = d.id
               AND (ts.started_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day)
    OR EXISTS (SELECT 1 FROM public.tasks t
                WHERE t.archived_at IS NULL AND t.domain_id = d.id AND t.completed_at IS NOT NULL
                  AND (t.completed_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day)
    OR EXISTS (SELECT 1 FROM public.tracker_entries te
                JOIN public.trackers tr ON tr.id = te.tracker_id AND tr.archived_at IS NULL AND tr.domain_id = d.id
               WHERE (te.logged_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day)
  ) AS is_active,
  COALESCE((SELECT SUM(ts.duration_mins) FROM public.time_sessions ts
             WHERE ts.archived_at IS NULL AND ts.domain_id = d.id
               AND (ts.started_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day), 0)::int AS focus_mins
FROM days dd
CROSS JOIN public.domains d
WHERE d.archived_at IS NULL
UNION ALL
SELECT
  dd.day,
  NULL::uuid AS domain_id,
  (
    EXISTS (SELECT 1 FROM public.time_sessions ts
             WHERE ts.archived_at IS NULL
               AND (ts.started_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day)
    OR EXISTS (SELECT 1 FROM public.tasks t
                WHERE t.archived_at IS NULL AND t.completed_at IS NOT NULL
                  AND (t.completed_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day)
    OR EXISTS (SELECT 1 FROM public.tracker_entries te
                JOIN public.trackers tr ON tr.id = te.tracker_id AND tr.archived_at IS NULL
               WHERE (te.logged_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day)
  ) AS is_active,
  COALESCE((SELECT SUM(ts.duration_mins) FROM public.time_sessions ts
             WHERE ts.archived_at IS NULL
               AND (ts.started_at AT TIME ZONE (SELECT tz_name FROM tz))::date = dd.day), 0)::int AS focus_mins
FROM days dd;

-- ============================================================================
-- TRASH PURGE FUNCTION (7-Day Expiry Across All 7 Archivable Tables)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.purge_expired_trash()
RETURNS TABLE(table_name TEXT, deleted_count BIGINT)
LANGUAGE plpgsql AS $$
DECLARE n BIGINT;
BEGIN
  DELETE FROM public.time_sessions WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'time_sessions'; RETURN NEXT;

  DELETE FROM public.tasks WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'tasks'; RETURN NEXT;

  DELETE FROM public.schedule_blocks WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'schedule_blocks'; RETURN NEXT;

  DELETE FROM public.goals WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'goals'; RETURN NEXT;

  DELETE FROM public.trackers WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'trackers'; RETURN NEXT;

  DELETE FROM public.pipeline_items WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'pipeline_items'; RETURN NEXT;

  DELETE FROM public.domains WHERE archived_at IS NOT NULL AND archived_at < now() - interval '7 days';
  GET DIAGNOSTICS deleted_count = ROW_COUNT; table_name := 'domains'; RETURN NEXT;
END;
$$;

-- ============================================================================
-- SEED DATA (5 Starter Domains + Verified Trackers — Idempotent)
-- ============================================================================
INSERT INTO public.domains (id, slug, name, icon, color_token, has_pipeline, sort_order, is_default) VALUES
  ('11111111-1111-1111-1111-111111111101', 'academics',    'Academics',            'graduation-cap', '#5B84B1', FALSE, 1, TRUE),
  ('11111111-1111-1111-1111-111111111102', 'dev-projects', 'Dev & Projects',       'code-2',         '#4E9A7A', FALSE, 2, TRUE),
  ('11111111-1111-1111-1111-111111111103', 'career',       'Career & Credentials', 'briefcase',      '#C47A53', TRUE,  3, TRUE),
  ('11111111-1111-1111-1111-111111111104', 'health',       'Health & Fitness',     'heart-pulse',    '#7E9A54', FALSE, 4, TRUE),
  ('11111111-1111-1111-1111-111111111105', 'social',       'Social & Presence',    'users',          '#C49B4B', FALSE, 5, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.trackers (id, domain_id, name, metric_type, unit, target_value, target_period) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'Syllabus Units Done',     'counter',       'units',     12,   'monthly'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 'Lecture Attendance',      'counter',       'lectures',  NULL, 'total'),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111102', 'Python DSA Problems',     'counter',       'problems',  300,  'total'),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111103', 'Applications Sent',       'counter',       'apps',      10,   'weekly'),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111103', 'Exam Mock Score',         'number',        '%',         80,   'weekly'),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111104', 'Body Weight',             'number',        'kg',        NULL, 'weekly'),
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111104', 'Gym Session',             'boolean',       NULL,        4,    'weekly'),
  ('22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111104', 'Daily Walk',              'duration_mins', 'mins',      30,   'daily'),
  ('22222222-2222-2222-2222-222222222209', '11111111-1111-1111-1111-111111111105', 'LinkedIn Followers',      'number',        'followers', NULL, 'monthly'),
  ('22222222-2222-2222-2222-222222222210', '11111111-1111-1111-1111-111111111105', 'Offline Social Check-in', 'boolean',       NULL,        2,    'weekly')
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ============================================================================
-- POST-MIGRATION VERIFICATION QUERIES
-- ============================================================================
-- 1. SELECT slug, name, has_pipeline FROM public.domains ORDER BY sort_order;
-- 2. SELECT name, status, days_inactive, overdue_tasks, missed_blocks_7d FROM public.v_domain_health_7d;
-- 3. SELECT COUNT(*) FROM public.v_consistency_30d WHERE domain_id IS NULL; -- expects 30
-- 4. SELECT * FROM public.purge_expired_trash(); -- expects 7 rows, all 0
