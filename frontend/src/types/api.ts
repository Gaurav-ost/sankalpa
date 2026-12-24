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
