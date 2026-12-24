# 05 — API & TypeScript Types Contract (Single Source of Truth)

> **Law:** Field names below are verbatim for PostgreSQL, FastAPI Pydantic models, and React TypeScript interfaces (`snake_case` everywhere — zero camelCase translation). Every mutating endpoint returns the full updated row so TanStack Query updates cache cleanly.

---

## 1. Global Conventions & Error Envelope

- **CORS Origins:** `http://localhost:5173`, `https://<app>.vercel.app`, `capacitor://localhost`, `https://localhost`.
- **Formats:** UUID strings · Dates `YYYY-MM-DD` · Timestamps ISO 8601 with offset (`+05:30`) · Times `HH:MM` 24h.
- **Error Envelope (all non-2xx; never leak FastAPI `{"detail": ...}`):**
  ```json
  { "error": { "code": "not_found", "message": "Task not found", "details": null } }
  ```
  `code` ∈ `validation_error` (422) · `not_found` (404) · `conflict` (409) · `ai_error` (502/429) · `internal_error` (500).

---

## 2. Canonical TypeScript Interfaces (`frontend/src/types/`)

```typescript
export type MetricType = 'number' | 'boolean' | 'duration_mins' | 'counter';
export type TargetPeriod = 'daily' | 'weekly' | 'monthly' | 'total';
export type GoalHorizon = 'week' | 'month' | 'year';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskHorizon = 'today' | 'week' | 'month' | 'year';
export type BlockType = 'lecture' | 'focus' | 'exam' | 'event';
export type SessionSource = 'timer' | 'manual' | 'voice' | 'activitywatch' | 'android_usage';
export type PipelineItemType = 'job' | 'internship' | 'exam' | 'cert' | 'hackathon';
export type PipelineStage = 'saved' | 'applied' | 'test' | 'interview' | 'offer' | 'rejected' | 'completed';
export type HealthStatus = 'growing' | 'steady' | 'slipping' | 'ignored';
export type ActionVerb = 'ADD' | 'EDIT' | 'REMOVE';

export interface UserSettings {
  timezone: string;
  theme: 'dark' | 'light' | 'system';
  accent: 'teal' | 'amber';
  semester_name: string;
  semester_start_date: string | null;
  semester_exam_date: string | null;
  default_lecture_reminder: number;
  default_focus_reminder: number;
  pomodoro_work_mins: number;
  pomodoro_break_mins: number;
}

export interface Domain {
  id: string; slug: string; name: string; icon: string; color_token: string;
  has_pipeline: boolean; sort_order: number; is_default: boolean;
  archived_at: string | null; created_at: string;
}

export interface Tracker {
  id: string; domain_id: string; name: string; metric_type: MetricType;
  unit: string | null; target_value: number | null; target_period: TargetPeriod;
  archived_at: string | null; created_at: string;
}

export interface TrackerEntry {
  id: string; tracker_id: string; value_num: number; note: string | null;
  logged_at: string; created_at: string;
}

export interface Goal {
  id: string; domain_id: string; title: string; description: string | null;
  horizon: GoalHorizon; target_date: string | null;
  target_value: number | null; current_value: number; unit: string | null;
  status: GoalStatus; archived_at: string | null; created_at: string;
}

export interface Task {
  id: string; domain_id: string; goal_id: string | null; title: string; notes: string | null;
  status: TaskStatus; priority: TaskPriority; horizon: TaskHorizon; due_date: string | null;
  estimated_mins: number | null; recurrence_rule: string | null;
  completed_at: string | null; archived_at: string | null; created_at: string;
}

export interface ScheduleBlock {
  id: string; domain_id: string; title: string; block_type: BlockType;
  is_recurring: boolean; day_of_week: number | null; specific_date: string | null;
  start_time: string; end_time: string; location_or_link: string | null;
  reminder_mins_before: number | null;
  archived_at: string | null; created_at: string;
}

export interface ScheduleBlockOccurrence extends ScheduleBlock {
  occurrence_date: string; // YYYY-MM-DD expanded concrete date
}

export interface TimeSession {
  id: string; domain_id: string; task_id: string | null; title: string;
  started_at: string; ended_at: string | null; duration_mins: number;
  source: SessionSource; notes: string | null; archived_at: string | null; created_at: string;
}

export interface PipelineItem {
  id: string; domain_id: string; item_type: PipelineItemType; organization: string;
  title: string; stage: PipelineStage; deadline: string | null; url: string | null;
  score_or_notes: string | null; archived_at: string | null; created_at: string;
}

export interface DailyCheckin {
  date: string; energy_score: number | null; summary_note: string | null;
  social_win: string | null; created_at: string; updated_at: string;
}

export interface DomainHealth {
  domain_id: string; slug: string; name: string; icon: string; color_token: string; sort_order: number;
  focus_mins_w0: number; focus_mins_w1: number; sessions_w0: number;
  tasks_done_w0: number; tasks_done_w1: number; tracker_entries_w0: number;
  open_tasks: number; overdue_tasks: number; last_activity_at: string | null;
  days_inactive: number | null; missed_blocks_7d: number; behind_pace_goals: number;
  status: HealthStatus;
  spark_7d: Array<{ day: string; effort_mins: number }>;
}

export interface TimeSplitSegment {
  domain_id: string; domain_name: string; color_token: string; focus_mins: number;
}

export interface HorizonGoalProgress {
  goal_id: string; domain_id: string; domain_name: string; color_token: string;
  title: string; horizon: GoalHorizon; target_date: string | null;
  target_value: number | null; current_value: number; unit: string | null;
  status: GoalStatus; percent_complete: number; days_left: number | null;
}

export interface PulseResponse {
  generated_at: string;
  momentum: {
    focus_mins_this_week: number;
    focus_mins_prev_week: number;
    tasks_done_this_week: number;
    tasks_planned_this_week: number;
    blind_spot_count: number;
  };
  domain_health: DomainHealth[];
  time_split_today: TimeSplitSegment[];
  time_split_week: TimeSplitSegment[];
  consistency_30d: Array<{ day: string; is_active: boolean; focus_mins: number }>;
  horizons: HorizonGoalProgress[];
}

export interface AiAction {
  id: string;
  action_type: string;
  verb: ActionVerb;
  summary: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown>;
  target_label: string;
  warning: string | null;
}

export interface AiParseResponse {
  transcript: string;
  model_used: string;
  warnings: string[];
  actions: AiAction[];
}

export interface ActionCommitResponse {
  applied: number;
  skipped: number;
  failed: number;
  results: Array<{ id: string; ok: boolean; entity_id: string | null; error: string | null }>;
  schedule_blocks_changed: boolean;
}

export interface TrashItem {
  id: string;
  table_name: 'tasks' | 'schedule_blocks' | 'goals' | 'trackers' | 'pipeline_items' | 'time_sessions' | 'domains';
  title: string;
  archived_at: string;
  days_left: number;
}
```

---

## 3. Complete REST Endpoint Map

| Group | Routes |
| :--- | :--- |
| **Health & Settings** | `GET /api/health` · `GET /api/settings` · `PATCH /api/settings` |
| **Pulse** | `GET /api/pulse?consistency_domain_id=&consistency_tracker_id=` (single round-trip, `< 100ms` warm) |
| **Domains** | `GET /api/domains?archived=false` · `POST /api/domains` · `GET /api/domains/{id}` · `PATCH /api/domains/{id}` · `POST /api/domains/{id}/archive` · `POST /api/domains/{id}/restore` |
| **Trackers** | `GET /api/domains/{domain_id}/trackers?archived=false` · `POST /api/domains/{domain_id}/trackers` · `PATCH /api/trackers/{id}` · `POST /api/trackers/{id}/archive` · `POST /api/trackers/{id}/restore` · `GET /api/trackers/{id}/entries?limit=14` · `POST /api/trackers/{id}/entries` |
| **Goals** | `GET /api/goals?domain_id=&horizon=&archived=false` · `POST /api/goals` · `PATCH /api/goals/{id}` · `POST /api/goals/{id}/complete` · `POST /api/goals/{id}/archive` · `POST /api/goals/{id}/restore` |
| **Tasks** | `GET /api/tasks?domain_id=&horizon=&status=&due_before=&archived=false` · `POST /api/tasks` · `PATCH /api/tasks/{id}` · `POST /api/tasks/{id}/complete` · `POST /api/tasks/{id}/reopen` · `POST /api/tasks/{id}/defer` · `POST /api/tasks/{id}/archive` · `POST /api/tasks/{id}/restore` |
| **Schedule** | `GET /api/schedule-blocks?domain_id=&block_type=&archived=false` · `GET /api/schedule-blocks/upcoming?days=14` · `POST /api/schedule-blocks` · `PATCH /api/schedule-blocks/{id}` · `POST /api/schedule-blocks/{id}/archive` · `POST /api/schedule-blocks/{id}/restore` |
| **Time Sessions** | `GET /api/time-sessions?domain_id=&from=&to=&limit=100` · `POST /api/time-sessions` · `PATCH /api/time-sessions/{id}` · `POST /api/time-sessions/{id}/archive` · `POST /api/time-sessions/{id}/restore` |
| **Pipeline** | `GET /api/pipeline-items?domain_id=&stage=&item_type=&archived=false` · `POST /api/pipeline-items` · `PATCH /api/pipeline-items/{id}` · `POST /api/pipeline-items/{id}/archive` · `POST /api/pipeline-items/{id}/restore` |
| **Check-ins** | `GET /api/checkins?from=&to=` · `GET /api/checkins/today` · `PUT /api/checkins/{date}` |
| **AI & Commit** | `POST /api/ai/parse-audio` (`multipart/form-data`: `audio`, `mime_type`, `duration_secs`) · `POST /api/ai/parse-text` (`{ text }`) · `POST /api/actions/commit` (`{ actions }`) |
| **Trash & Export** | `GET /api/trash` · `POST /api/trash/purge` · `DELETE /api/trash/{table_name}/{id}` · `GET /api/export` |
