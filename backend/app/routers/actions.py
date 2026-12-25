"""Batch action commit router (single DB transaction + per-action SAVEPOINTs)."""

from __future__ import annotations

from fastapi import APIRouter

from app.ai.executor import commit_actions
from app.schemas.action_schemas import ActionCommitRequest, ActionCommitResponse

router = APIRouter(prefix="/api/actions", tags=["actions"])


@router.post("/commit", response_model=ActionCommitResponse)
async def api_commit_actions(payload: ActionCommitRequest) -> ActionCommitResponse:
    return await commit_actions(payload)
