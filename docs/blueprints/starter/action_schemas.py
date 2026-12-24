"""
Sankalpa — Complete Drop-In Pydantic v2 Action Schemas (20 Typed CRUD Actions).
Copy verbatim to backend/app/schemas/action_schemas.py.
Matches 04_DATABASE_SCHEMA.sql, 05_API_AND_TYPES_CONTRACT.md, and 06_AI_VOICE_AND_BULK_ENGINE.md 100%.
"""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Annotated, Any, Literal, Optional, Union
from uuid import UUID

from pydantic import BaseModel, Field

MetricType = Literal["number", "boolean", "duration_mins", "counter"]
TargetPeriod = Literal["daily", "weekly", "monthly", "total"]
GoalHorizon = Literal["week", "month", "year"]
GoalStatus = Literal["active", "completed", "paused"]
TaskStatus = Literal["todo", "in_progress", "done"]
TaskPriority = Literal["low", "medium", "high"]
TaskHorizon = Literal["today", "week", "month", "year"]
BlockType = Literal["lecture", "focus", "exam", "event"]
PipelineItemType = Literal["job", "internship", "exam", "cert", "hackathon"]
PipelineStage = Literal[
    "saved", "applied", "test", "interview", "offer", "rejected", "completed"
]
ActionVerb = Literal["ADD", "EDIT", "REMOVE"]


# ============================================================================
# 1. DOMAIN ACTIONS (3)
# ============================================================================
class CreateDomainAction(BaseModel):
    action_type: Literal["create_domain"] = "create_domain"
    temp_ref: Optional[str] = Field(
        default=None,
        description="Optional handle (e.g. 'new_domain_reading') referenced by child actions in the same batch.",
    )
    name: str = Field(min_length=1, max_length=60)
    icon: str = Field(default="layers", description="Lucide icon name.")
    color_token: Optional[str] = Field(
        default=None, pattern=r"^#[0-9A-Fa-f]{6}$", description="Optional hex from curated 8-color palette."
    )
    has_pipeline: bool = False


class UpdateDomainAction(BaseModel):
    action_type: Literal["update_domain"] = "update_domain"
    domain_id: UUID
    name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    icon: Optional[str] = None
    color_token: Optional[str] = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    has_pipeline: Optional[bool] = None


class ArchiveDomainAction(BaseModel):
    action_type: Literal["archive_domain"] = "archive_domain"
    domain_id: UUID


# ============================================================================
# 2. TRACKER & ENTRY ACTIONS (3)
# ============================================================================
class CreateTrackerAction(BaseModel):
    action_type: Literal["create_tracker"] = "create_tracker"
    domain_id: Optional[UUID] = None
    domain_name: Optional[str] = None
    domain_ref: Optional[str] = None
    name: str = Field(min_length=1, max_length=80)
    metric_type: MetricType = "number"
    unit: Optional[str] = None
    target_value: Optional[float] = Field(default=None, ge=0)
    target_period: TargetPeriod = "weekly"


class LogTrackerEntryAction(BaseModel):
    action_type: Literal["log_tracker_entry"] = "log_tracker_entry"
    tracker_id: Optional[UUID] = None
    tracker_name: Optional[str] = None
    domain_name: Optional[str] = None
    value_num: float = Field(ge=0)
    note: Optional[str] = None
    logged_at: Optional[datetime] = None


class ArchiveTrackerAction(BaseModel):
    action_type: Literal["archive_tracker"] = "archive_tracker"
    tracker_id: UUID


# ============================================================================
# 3. GOAL / HORIZON ACTIONS (3)
# ============================================================================
class CreateGoalAction(BaseModel):
    action_type: Literal["create_goal"] = "create_goal"
    domain_id: Optional[UUID] = None
    domain_name: Optional[str] = None
    domain_ref: Optional[str] = None
    title: str = Field(min_length=1, max_length=120)
    description: Optional[str] = None
    horizon: GoalHorizon = "month"
    target_date: Optional[date] = None
    target_value: Optional[float] = Field(default=None, ge=0)
    unit: Optional[str] = None


class UpdateGoalAction(BaseModel):
    action_type: Literal["update_goal"] = "update_goal"
    goal_id: UUID
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    horizon: Optional[GoalHorizon] = None
    target_date: Optional[date] = None
    target_value: Optional[float] = Field(default=None, ge=0)
    current_value: Optional[float] = Field(default=None, ge=0)
    status: Optional[GoalStatus] = None


class ArchiveGoalAction(BaseModel):
    action_type: Literal["archive_goal"] = "archive_goal"
    goal_id: UUID


# ============================================================================
# 4. TASK ACTIONS (4)
# ============================================================================
class CreateTaskAction(BaseModel):
    action_type: Literal["create_task"] = "create_task"
    domain_id: Optional[UUID] = None
    domain_name: Optional[str] = None
    domain_ref: Optional[str] = None
    goal_id: Optional[UUID] = None
    title: str = Field(min_length=1, max_length=200)
    notes: Optional[str] = None
    priority: TaskPriority = "medium"
    horizon: TaskHorizon = "today"
    due_date: Optional[date] = None
    estimated_mins: Optional[int] = Field(default=None, gt=0)
    recurrence_rule: Optional[str] = None


class UpdateTaskAction(BaseModel):
    action_type: Literal["update_task"] = "update_task"
    task_id: UUID
    domain_id: Optional[UUID] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    notes: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[TaskPriority] = None
    horizon: Optional[TaskHorizon] = None
    due_date: Optional[date] = None
    estimated_mins: Optional[int] = Field(default=None, gt=0)


class CompleteTaskAction(BaseModel):
    action_type: Literal["complete_task"] = "complete_task"
    task_id: UUID


class ArchiveTaskAction(BaseModel):
    action_type: Literal["archive_task"] = "archive_task"
    task_id: UUID


# ============================================================================
# 5. SCHEDULE BLOCK ACTIONS (3)
# ============================================================================
class CreateScheduleBlockAction(BaseModel):
    action_type: Literal["create_schedule_block"] = "create_schedule_block"
    domain_id: Optional[UUID] = None
    domain_name: Optional[str] = None
    domain_ref: Optional[str] = None
    title: str = Field(min_length=1, max_length=120)
    block_type: BlockType = "lecture"
    is_recurring: bool = False
    day_of_week: Optional[int] = Field(default=None, ge=0, le=6)
    specific_date: Optional[date] = None
    start_time: time
    end_time: time
    location_or_link: Optional[str] = None
    reminder_mins_before: Optional[int] = Field(default=15, ge=0)


class RescheduleBlockAction(BaseModel):
    action_type: Literal["reschedule_block"] = "reschedule_block"
    block_id: UUID
    title: Optional[str] = None
    day_of_week: Optional[int] = Field(default=None, ge=0, le=6)
    specific_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    location_or_link: Optional[str] = None
    reminder_mins_before: Optional[int] = Field(default=None, ge=0)


class ArchiveScheduleBlockAction(BaseModel):
    action_type: Literal["archive_schedule_block"] = "archive_schedule_block"
    block_id: UUID


# ============================================================================
# 6. TIME SESSION & PIPELINE ACTIONS (4)
# ============================================================================
class LogTimeSessionAction(BaseModel):
    action_type: Literal["log_time_session"] = "log_time_session"
    domain_id: Optional[UUID] = None
    domain_name: Optional[str] = None
    domain_ref: Optional[str] = None
    task_id: Optional[UUID] = None
    title: str = Field(min_length=1, max_length=120)
    duration_mins: int = Field(gt=0, le=1440)
    started_at: Optional[datetime] = None
    notes: Optional[str] = None


class CreatePipelineItemAction(BaseModel):
    action_type: Literal["create_pipeline_item"] = "create_pipeline_item"
    domain_id: Optional[UUID] = None
    domain_name: Optional[str] = None
    domain_ref: Optional[str] = None
    item_type: PipelineItemType = "job"
    organization: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=1, max_length=200)
    stage: PipelineStage = "saved"
    deadline: Optional[date] = None
    url: Optional[str] = None
    score_or_notes: Optional[str] = None


class UpdatePipelineItemAction(BaseModel):
    action_type: Literal["update_pipeline_item"] = "update_pipeline_item"
    item_id: UUID
    stage: Optional[PipelineStage] = None
    deadline: Optional[date] = None
    score_or_notes: Optional[str] = None


class ArchivePipelineItemAction(BaseModel):
    action_type: Literal["archive_pipeline_item"] = "archive_pipeline_item"
    item_id: UUID


# ============================================================================
# 7. DISCRIMINATED UNION (20 ACTIONS) & API ENVELOPES
# ============================================================================
ActionPayload = Annotated[
    Union[
        CreateDomainAction,
        UpdateDomainAction,
        ArchiveDomainAction,
        CreateTrackerAction,
        LogTrackerEntryAction,
        ArchiveTrackerAction,
        CreateGoalAction,
        UpdateGoalAction,
        ArchiveGoalAction,
        CreateTaskAction,
        UpdateTaskAction,
        CompleteTaskAction,
        ArchiveTaskAction,
        CreateScheduleBlockAction,
        RescheduleBlockAction,
        ArchiveScheduleBlockAction,
        LogTimeSessionAction,
        CreatePipelineItemAction,
        UpdatePipelineItemAction,
        ArchivePipelineItemAction,
    ],
    Field(discriminator="action_type"),
]


class ParsedActionDraft(BaseModel):
    human_summary: str = Field(max_length=140)
    target_label: str = Field(max_length=120)
    action: ActionPayload


class AiCommandResult(BaseModel):
    """Passed directly to Gemini Structured Outputs (response_schema)."""

    transcript: str = Field(description="Verbatim cleaned transcript of audio or input text.")
    warnings: list[str] = Field(
        default_factory=list,
        description="Ambiguities where the model refused to guess a destructive ID.",
    )
    actions: list[ParsedActionDraft] = Field(default_factory=list, max_length=40)


class AiActionResponse(BaseModel):
    id: str
    action_type: str
    verb: ActionVerb
    summary: str
    old_values: Optional[dict[str, Any]] = None
    new_values: dict[str, Any]
    target_label: str
    warning: Optional[str] = None


class AiParseResponse(BaseModel):
    transcript: str
    model_used: str
    warnings: list[str] = Field(default_factory=list)
    actions: list[AiActionResponse]


class ActionCommitItem(BaseModel):
    id: str
    action: ActionPayload


class ActionCommitRequest(BaseModel):
    actions: list[ActionCommitItem] = Field(min_length=1, max_length=50)


class ActionCommitResult(BaseModel):
    id: str
    ok: bool
    entity_id: Optional[str] = None
    error: Optional[str] = None


class ActionCommitResponse(BaseModel):
    applied: int
    skipped: int = 0
    failed: int
    results: list[ActionCommitResult]
    schedule_blocks_changed: bool
