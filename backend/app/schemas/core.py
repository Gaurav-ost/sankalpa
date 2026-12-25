"""Canonical Pydantic v2 request/response models mirroring 05_API_AND_TYPES_CONTRACT.md."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.utils import format_time_hhmm, parse_time_hhmm

# ============================================================================
# Literal Unions (Exact Mirror of 05 §2)
# ============================================================================
ThemeMode = Literal["dark", "light", "system"]
AccentMode = Literal["teal", "amber"]
MetricType = Literal["number", "boolean", "duration_mins", "counter"]
TargetPeriod = Literal["daily", "weekly", "monthly", "total"]
GoalHorizon = Literal["week", "month", "year"]
GoalStatus = Literal["active", "completed", "paused"]
TaskStatus = Literal["todo", "in_progress", "done"]
TaskPriority = Literal["low", "medium", "high"]
TaskHorizon = Literal["today", "week", "month", "year"]
BlockType = Literal["lecture", "focus", "exam", "event"]
SessionSource = Literal["timer", "manual", "voice", "activitywatch", "android_usage"]
PipelineItemType = Literal["job", "internship", "exam", "cert", "hackathon"]
PipelineStage = Literal[
    "saved", "applied", "test", "interview", "offer", "rejected", "completed"
]
HealthStatus = Literal["growing", "steady", "slipping", "ignored"]
TrashTableName = Literal[
    "tasks",
    "schedule_blocks",
    "goals",
    "trackers",
    "pipeline_items",
    "time_sessions",
    "domains",
]

HEX_COLOR_PATTERN = r"^#[0-9A-Fa-f]{6}$"
SLUG_PATTERN = r"^[a-z0-9]+(-[a-z0-9]+)*$"
URL_PATTERN = r"^https?://"


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


# ============================================================================
# Health & Settings
# ============================================================================
class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    db: Literal["up", "down"]


class UserSettings(BaseModel):
    timezone: str
    theme: ThemeMode
    accent: AccentMode
    semester_name: str
    semester_start_date: Optional[str] = None
    semester_exam_date: Optional[str] = None
    default_lecture_reminder: int
    default_focus_reminder: int
    pomodoro_work_mins: int
    pomodoro_break_mins: int


class UserSettingsUpdate(StrictModel):
    timezone: Optional[str] = Field(default=None, min_length=1, max_length=64)
    theme: Optional[ThemeMode] = None
    accent: Optional[AccentMode] = None
    semester_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    semester_start_date: Optional[date] = None
    semester_exam_date: Optional[date] = None
    default_lecture_reminder: Optional[int] = Field(default=None, ge=0, le=1440)
    default_focus_reminder: Optional[int] = Field(default=None, ge=0, le=1440)
    pomodoro_work_mins: Optional[int] = Field(default=None, ge=5, le=120)
    pomodoro_break_mins: Optional[int] = Field(default=None, ge=1, le=30)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        try:
            ZoneInfo(v)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Unknown IANA timezone: {v}") from exc
        return v


# ============================================================================
# Domains
# ============================================================================
class Domain(BaseModel):
    id: str
    slug: str
    name: str
    icon: str
    color_token: str
    has_pipeline: bool
    sort_order: int
    is_default: bool
    archived_at: Optional[str] = None
    created_at: str


class DomainCreate(StrictModel):
    name: str = Field(min_length=1, max_length=60)
    slug: Optional[str] = Field(default=None, pattern=SLUG_PATTERN)
    icon: str = Field(default="layers", min_length=1, max_length=50)
    color_token: Optional[str] = Field(default=None, pattern=HEX_COLOR_PATTERN)
    has_pipeline: bool = False
    sort_order: Optional[int] = Field(default=None, ge=0)


class DomainUpdate(StrictModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    slug: Optional[str] = Field(default=None, pattern=SLUG_PATTERN)
    icon: Optional[str] = Field(default=None, min_length=1, max_length=50)
    color_token: Optional[str] = Field(default=None, pattern=HEX_COLOR_PATTERN)
    has_pipeline: Optional[bool] = None
    sort_order: Optional[int] = Field(default=None, ge=0)


# ============================================================================
# Trackers & Entries
# ============================================================================
class Tracker(BaseModel):
    id: str
    domain_id: str
    name: str
    metric_type: MetricType
    unit: Optional[str] = None
    target_value: Optional[float] = None
    target_period: TargetPeriod
    archived_at: Optional[str] = None
    created_at: str


class TrackerCreate(StrictModel):
    name: str = Field(min_length=1, max_length=80)
    metric_type: MetricType = "number"
    unit: Optional[str] = Field(default=None, max_length=40)
    target_value: Optional[float] = Field(default=None, ge=0)
    target_period: TargetPeriod = "total"


class TrackerUpdate(StrictModel):
    domain_id: Optional[UUID] = None
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    metric_type: Optional[MetricType] = None
    unit: Optional[str] = Field(default=None, max_length=40)
    target_value: Optional[float] = Field(default=None, ge=0)
    target_period: Optional[TargetPeriod] = None


class TrackerEntry(BaseModel):
    id: str
    tracker_id: str
    value_num: float
    note: Optional[str] = None
    logged_at: str
    created_at: str


class TrackerEntryCreate(StrictModel):
    value_num: float = Field(ge=0)
    note: Optional[str] = Field(default=None, max_length=500)
    logged_at: Optional[datetime] = None


# ============================================================================
# Goals
# ============================================================================
class Goal(BaseModel):
    id: str
    domain_id: str
    title: str
    description: Optional[str] = None
    horizon: GoalHorizon
    target_date: Optional[str] = None
    target_value: Optional[float] = None
    current_value: float
    unit: Optional[str] = None
    status: GoalStatus
    archived_at: Optional[str] = None
    created_at: str


class GoalCreate(StrictModel):
    domain_id: UUID
    title: str = Field(min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    horizon: GoalHorizon
    target_date: Optional[date] = None
    target_value: Optional[float] = Field(default=None, ge=0)
    current_value: float = Field(default=0, ge=0)
    unit: Optional[str] = Field(default=None, max_length=40)
    status: GoalStatus = "active"


class GoalUpdate(StrictModel):
    domain_id: Optional[UUID] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    horizon: Optional[GoalHorizon] = None
    target_date: Optional[date] = None
    target_value: Optional[float] = Field(default=None, ge=0)
    current_value: Optional[float] = Field(default=None, ge=0)
    unit: Optional[str] = Field(default=None, max_length=40)
    status: Optional[GoalStatus] = None


# ============================================================================
# Tasks
# ============================================================================
class Task(BaseModel):
    id: str
    domain_id: str
    goal_id: Optional[str] = None
    title: str
    notes: Optional[str] = None
    status: TaskStatus
    priority: TaskPriority
    horizon: TaskHorizon
    due_date: Optional[str] = None
    estimated_mins: Optional[int] = None
    recurrence_rule: Optional[str] = None
    completed_at: Optional[str] = None
    archived_at: Optional[str] = None
    created_at: str


class TaskCreate(StrictModel):
    domain_id: UUID
    goal_id: Optional[UUID] = None
    title: str = Field(min_length=1, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=4000)
    status: TaskStatus = "todo"
    priority: TaskPriority = "medium"
    horizon: TaskHorizon = "today"
    due_date: Optional[date] = None
    estimated_mins: Optional[int] = Field(default=None, gt=0)
    recurrence_rule: Optional[str] = Field(default=None, max_length=120)


class TaskUpdate(StrictModel):
    domain_id: Optional[UUID] = None
    goal_id: Optional[UUID] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=4000)
    status: Optional[TaskStatus] = None
    priority: Optional[TaskPriority] = None
    horizon: Optional[TaskHorizon] = None
    due_date: Optional[date] = None
    estimated_mins: Optional[int] = Field(default=None, gt=0)
    recurrence_rule: Optional[str] = Field(default=None, max_length=120)


class TaskDefer(StrictModel):
    days: int = Field(default=1, ge=1, le=365)
    due_date: Optional[date] = None


# ============================================================================
# Schedule Blocks
# ============================================================================
class ScheduleBlock(BaseModel):
    id: str
    domain_id: str
    title: str
    block_type: BlockType
    is_recurring: bool
    day_of_week: Optional[int] = None
    specific_date: Optional[str] = None
    start_time: str
    end_time: str
    location_or_link: Optional[str] = None
    reminder_mins_before: Optional[int] = None
    archived_at: Optional[str] = None
    created_at: str


class ScheduleBlockOccurrence(ScheduleBlock):
    occurrence_date: str


class ScheduleBlockCreate(StrictModel):
    domain_id: UUID
    title: str = Field(min_length=1, max_length=120)
    block_type: BlockType = "focus"
    is_recurring: bool = False
    day_of_week: Optional[int] = Field(default=None, ge=0, le=6)
    specific_date: Optional[date] = None
    start_time: str
    end_time: str
    location_or_link: Optional[str] = Field(default=None, max_length=500)
    reminder_mins_before: Optional[int] = Field(default=None, ge=0, le=1440)

    @field_validator("start_time", "end_time")
    @classmethod
    def validate_time_fmt(cls, v: str) -> str:
        t = parse_time_hhmm(v)
        return format_time_hhmm(t) or v

    @model_validator(mode="after")
    def validate_window(self) -> ScheduleBlockCreate:
        if self.is_recurring:
            if self.day_of_week is None or self.specific_date is not None:
                raise ValueError(
                    "Recurring blocks require day_of_week (0-6) and null specific_date"
                )
        else:
            if self.specific_date is None or self.day_of_week is not None:
                raise ValueError(
                    "One-off blocks require specific_date and null day_of_week"
                )
        if parse_time_hhmm(self.end_time) <= parse_time_hhmm(self.start_time):
            raise ValueError("end_time must be after start_time")
        return self


class ScheduleBlockUpdate(StrictModel):
    domain_id: Optional[UUID] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    block_type: Optional[BlockType] = None
    is_recurring: Optional[bool] = None
    day_of_week: Optional[int] = Field(default=None, ge=0, le=6)
    specific_date: Optional[date] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    location_or_link: Optional[str] = Field(default=None, max_length=500)
    reminder_mins_before: Optional[int] = Field(default=None, ge=0, le=1440)

    @field_validator("start_time", "end_time")
    @classmethod
    def validate_optional_time(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        t = parse_time_hhmm(v)
        return format_time_hhmm(t) or v


# ============================================================================
# Time Sessions
# ============================================================================
class TimeSession(BaseModel):
    id: str
    domain_id: str
    task_id: Optional[str] = None
    title: str
    started_at: str
    ended_at: Optional[str] = None
    duration_mins: int
    source: SessionSource
    notes: Optional[str] = None
    archived_at: Optional[str] = None
    created_at: str


class TimeSessionCreate(StrictModel):
    domain_id: UUID
    task_id: Optional[UUID] = None
    title: str = Field(min_length=1, max_length=120)
    started_at: datetime
    ended_at: Optional[datetime] = None
    duration_mins: int = Field(gt=0)
    source: SessionSource = "timer"
    notes: Optional[str] = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_window(self) -> TimeSessionCreate:
        if self.ended_at is not None:
            start = self.started_at
            end = self.ended_at
            if (start.tzinfo is None) == (end.tzinfo is None) and end < start:
                raise ValueError("ended_at must be greater than or equal to started_at")
        return self


class TimeSessionUpdate(StrictModel):
    domain_id: Optional[UUID] = None
    task_id: Optional[UUID] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration_mins: Optional[int] = Field(default=None, gt=0)
    source: Optional[SessionSource] = None
    notes: Optional[str] = Field(default=None, max_length=2000)


# ============================================================================
# Pipeline Items
# ============================================================================
class PipelineItem(BaseModel):
    id: str
    domain_id: str
    item_type: PipelineItemType
    organization: str
    title: str
    stage: PipelineStage
    deadline: Optional[str] = None
    url: Optional[str] = None
    score_or_notes: Optional[str] = None
    archived_at: Optional[str] = None
    created_at: str


class PipelineItemCreate(StrictModel):
    domain_id: UUID
    item_type: PipelineItemType = "job"
    organization: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=1, max_length=200)
    stage: PipelineStage = "saved"
    deadline: Optional[date] = None
    url: Optional[str] = Field(default=None, pattern=URL_PATTERN, max_length=2000)
    score_or_notes: Optional[str] = Field(default=None, max_length=2000)


class PipelineItemUpdate(StrictModel):
    domain_id: Optional[UUID] = None
    item_type: Optional[PipelineItemType] = None
    organization: Optional[str] = Field(default=None, min_length=1, max_length=120)
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    stage: Optional[PipelineStage] = None
    deadline: Optional[date] = None
    url: Optional[str] = Field(default=None, pattern=URL_PATTERN, max_length=2000)
    score_or_notes: Optional[str] = Field(default=None, max_length=2000)


# ============================================================================
# Daily Check-ins
# ============================================================================
class DailyCheckin(BaseModel):
    date: str
    energy_score: Optional[int] = None
    summary_note: Optional[str] = None
    social_win: Optional[str] = None
    created_at: str
    updated_at: str


class DailyCheckinUpsert(StrictModel):
    energy_score: Optional[int] = Field(default=None, ge=1, le=5)
    summary_note: Optional[str] = Field(default=None, max_length=4000)
    social_win: Optional[str] = Field(default=None, max_length=1000)


# ============================================================================
# Pulse Response
# ============================================================================
class SparkDay(BaseModel):
    day: str
    effort_mins: int


class DomainHealth(BaseModel):
    domain_id: str
    slug: str
    name: str
    icon: str
    color_token: str
    sort_order: int
    focus_mins_w0: int
    focus_mins_w1: int
    sessions_w0: int
    tasks_done_w0: int
    tasks_done_w1: int
    tracker_entries_w0: int
    open_tasks: int
    overdue_tasks: int
    last_activity_at: Optional[str] = None
    days_inactive: Optional[int] = None
    missed_blocks_7d: int
    behind_pace_goals: int
    status: HealthStatus
    spark_7d: list[SparkDay]


class TimeSplitSegment(BaseModel):
    domain_id: str
    domain_name: str
    color_token: str
    focus_mins: int


class HorizonGoalProgress(BaseModel):
    goal_id: str
    domain_id: str
    domain_name: str
    color_token: str
    title: str
    horizon: GoalHorizon
    target_date: Optional[str] = None
    target_value: Optional[float] = None
    current_value: float
    unit: Optional[str] = None
    status: GoalStatus
    percent_complete: float
    days_left: Optional[int] = None


class ConsistencyDay(BaseModel):
    day: str
    is_active: bool
    focus_mins: int


class PulseMomentum(BaseModel):
    focus_mins_this_week: int
    focus_mins_prev_week: int
    tasks_done_this_week: int
    tasks_planned_this_week: int
    blind_spot_count: int


class PulseResponse(BaseModel):
    generated_at: str
    momentum: PulseMomentum
    domain_health: list[DomainHealth]
    time_split_today: list[TimeSplitSegment]
    time_split_week: list[TimeSplitSegment]
    consistency_30d: list[ConsistencyDay]
    horizons: list[HorizonGoalProgress]


# ============================================================================
# Trash & Export
# ============================================================================
class TrashItem(BaseModel):
    id: str
    table_name: TrashTableName
    title: str
    archived_at: str
    days_left: int


class TrashPurgeRow(BaseModel):
    table_name: TrashTableName
    deleted_count: int


class TrashPurgeResponse(BaseModel):
    purged: list[TrashPurgeRow]
    total_deleted: int


class TrashRestoreResponse(BaseModel):
    restored: bool
    table_name: TrashTableName
    id: str


class TrashDeleteResponse(BaseModel):
    deleted: bool
    table_name: TrashTableName
    id: str
