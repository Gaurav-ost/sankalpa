"""Pulse intelligence router — single round-trip backed by PostgreSQL views."""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Query

from app import db
from app.errors import AppError
from app.schemas.core import (
    ConsistencyDay,
    DomainHealth,
    HorizonGoalProgress,
    PulseMomentum,
    PulseResponse,
    SparkDay,
    TimeSplitSegment,
)
from app.utils import format_ts

router = APIRouter(prefix="/api/pulse", tags=["pulse"])

# Single-round-trip parameterized query reading all 4 blueprint Pulse views + spark_7d + momentum.
_PULSE_QUERY = """
WITH params AS (
  SELECT
    COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata') AS tz,
    now() AS generated_at,
    (now() AT TIME ZONE COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata')) AS now_kt,
    (now() AT TIME ZONE COALESCE((SELECT timezone FROM public.user_settings WHERE id = 1), 'Asia/Kolkata'))::date AS today
),
days_7 AS (
  SELECT generate_series(p.today - 6, p.today, interval '1 day')::date AS day
  FROM params p
),
focus_day AS (
  SELECT ts.domain_id,
         (ts.started_at AT TIME ZONE p.tz)::date AS day,
         SUM(ts.duration_mins)::int AS focus_mins
  FROM public.time_sessions ts
  CROSS JOIN params p
  WHERE ts.archived_at IS NULL
    AND (ts.started_at AT TIME ZONE p.tz)::date BETWEEN p.today - 6 AND p.today
  GROUP BY ts.domain_id, 2
),
tasks_day AS (
  SELECT t.domain_id,
         (t.completed_at AT TIME ZONE p.tz)::date AS day,
         COUNT(*)::int AS tasks_done
  FROM public.tasks t
  CROSS JOIN params p
  WHERE t.archived_at IS NULL
    AND t.status = 'done'
    AND t.completed_at IS NOT NULL
    AND (t.completed_at AT TIME ZONE p.tz)::date BETWEEN p.today - 6 AND p.today
  GROUP BY t.domain_id, 2
),
spark_all AS (
  SELECT d.id AS domain_id,
         dd.day,
         (COALESCE(fd.focus_mins, 0) + 15 * COALESCE(td.tasks_done, 0))::int AS effort_mins
  FROM public.domains d
  CROSS JOIN days_7 dd
  LEFT JOIN focus_day fd ON fd.domain_id = d.id AND fd.day = dd.day
  LEFT JOIN tasks_day td ON td.domain_id = d.id AND td.day = dd.day
  WHERE d.archived_at IS NULL
),
tasks_planned AS (
  SELECT COUNT(*)::int AS cnt
  FROM public.tasks t
  JOIN public.domains d ON d.id = t.domain_id AND d.archived_at IS NULL
  CROSS JOIN params p
  WHERE t.archived_at IS NULL
    AND (
      (t.status = 'done' AND (t.completed_at AT TIME ZONE p.tz) >= p.now_kt - interval '7 days')
      OR (
        t.status IN ('todo', 'in_progress')
        AND (
          t.horizon IN ('today', 'week')
          OR (t.due_date IS NOT NULL AND t.due_date <= p.today)
        )
      )
    )
),
split_7 AS (
  SELECT s.day, s.domain_id, s.domain_name, s.color_token, s.focus_mins
  FROM public.v_time_split_daily s
  CROSS JOIN params p
  WHERE s.day BETWEEN p.today - 6 AND p.today
),
tracker_check AS (
  SELECT id, metric_type
  FROM public.trackers
  WHERE $2::uuid IS NOT NULL AND id = $2::uuid
),
domain_check AS (
  SELECT 1 AS ok
  FROM public.domains
  WHERE $2::uuid IS NULL AND $1::uuid IS NOT NULL AND id = $1::uuid
),
days_30 AS (
  SELECT generate_series(p.today - 29, p.today, interval '1 day')::date AS day
  FROM params p
),
consistency AS (
  SELECT
    dd.day,
    EXISTS (
      SELECT 1 FROM public.tracker_entries te
      WHERE te.tracker_id = tc.id
        AND (te.logged_at AT TIME ZONE p.tz)::date = dd.day
    ) AS is_active,
    CASE
      WHEN tc.metric_type = 'duration_mins' THEN
        COALESCE((
          SELECT SUM(te.value_num) FROM public.tracker_entries te
          WHERE te.tracker_id = tc.id
            AND (te.logged_at AT TIME ZONE p.tz)::date = dd.day
        ), 0)::int
      ELSE 0
    END AS focus_mins
  FROM days_30 dd
  CROSS JOIN params p
  JOIN tracker_check tc ON TRUE
  WHERE $2::uuid IS NOT NULL
  UNION ALL
  SELECT c.day, c.is_active, c.focus_mins
  FROM public.v_consistency_30d c
  WHERE $2::uuid IS NULL
    AND (
      ($1::uuid IS NOT NULL AND c.domain_id = $1::uuid)
      OR ($1::uuid IS NULL AND c.domain_id IS NULL)
    )
)
SELECT jsonb_build_object(
  'tz', (SELECT tz FROM params),
  'generated_at', (SELECT generated_at FROM params),
  'today', (SELECT today FROM params),
  'tasks_planned_this_week', (SELECT cnt FROM tasks_planned),
  'tracker_exists', ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM tracker_check)),
  'domain_exists', ($2::uuid IS NOT NULL OR $1::uuid IS NULL OR EXISTS (SELECT 1 FROM domain_check)),
  'domain_health', COALESCE((
    SELECT jsonb_agg(to_jsonb(h) ORDER BY h.sort_order NULLS LAST, h.name)
    FROM public.v_domain_health_7d h
  ), '[]'::jsonb),
  'spark_7d', COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object('domain_id', s.domain_id, 'day', s.day, 'effort_mins', s.effort_mins)
      ORDER BY s.domain_id, s.day ASC
    )
    FROM spark_all s
  ), '[]'::jsonb),
  'time_split_rows', COALESCE((
    SELECT jsonb_agg(to_jsonb(sp))
    FROM split_7 sp
  ), '[]'::jsonb),
  'consistency_30d', COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object('day', c.day, 'is_active', c.is_active, 'focus_mins', c.focus_mins)
      ORDER BY c.day ASC
    )
    FROM consistency c
  ), '[]'::jsonb),
  'horizons', COALESCE((
    SELECT jsonb_agg(
      to_jsonb(hz)
      ORDER BY CASE hz.horizon WHEN 'month' THEN 1 ELSE 2 END, hz.target_date ASC NULLS LAST, hz.percent_complete DESC
    )
    FROM public.v_horizon_progress hz
  ), '[]'::jsonb)
)::text AS payload
"""


def _format_optional_ts(raw: str | None, tz: str) -> str | None:
    if not raw:
        return None
    dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return format_ts(dt, tz)


@router.get("", response_model=PulseResponse)
async def get_pulse(
    consistency_domain_id: Optional[UUID] = Query(default=None),
    consistency_tracker_id: Optional[UUID] = Query(default=None),
) -> PulseResponse:
    raw_json = await db.fetchval(
        _PULSE_QUERY,
        consistency_domain_id,
        consistency_tracker_id,
    )
    data: dict[str, Any] = json.loads(raw_json)

    if not data["tracker_exists"]:
        raise AppError(status_code=404, code="not_found", message="Tracker not found")
    if not data["domain_exists"]:
        raise AppError(status_code=404, code="not_found", message="Domain not found")

    tz = str(data["tz"])
    today_str = str(data["today"])
    today = date.fromisoformat(today_str)
    generated_at = _format_optional_ts(data["generated_at"], tz) or ""

    default_days = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    spark_map: dict[str, list[SparkDay]] = defaultdict(list)
    for row in data["spark_7d"]:
        spark_map[str(row["domain_id"])].append(
            SparkDay(day=str(row["day"]), effort_mins=int(row["effort_mins"]))
        )

    domain_health: list[DomainHealth] = []
    focus_w0_total = 0
    focus_w1_total = 0
    tasks_done_total = 0
    blind_spots = 0

    for row in data["domain_health"]:
        did = str(row["domain_id"])
        focus_w0_total += int(row["focus_mins_w0"])
        focus_w1_total += int(row["focus_mins_w1"])
        tasks_done_total += int(row["tasks_done_w0"])
        if row["status"] == "ignored":
            blind_spots += 1
        row["domain_id"] = did
        row["last_activity_at"] = _format_optional_ts(row.get("last_activity_at"), tz)
        row["spark_7d"] = spark_map.get(
            did, [SparkDay(day=day_s, effort_mins=0) for day_s in default_days]
        )
        domain_health.append(DomainHealth.model_validate(row))

    time_split_today: list[TimeSplitSegment] = []
    week_acc: dict[str, dict[str, Any]] = {}
    for row in data["time_split_rows"]:
        did = str(row["domain_id"])
        mins = int(row["focus_mins"])
        if str(row["day"]) == today_str:
            time_split_today.append(
                TimeSplitSegment(
                    domain_id=did,
                    domain_name=str(row["domain_name"]),
                    color_token=str(row["color_token"]),
                    focus_mins=mins,
                )
            )
        if did not in week_acc:
            week_acc[did] = {
                "domain_id": did,
                "domain_name": str(row["domain_name"]),
                "color_token": str(row["color_token"]),
                "focus_mins": 0,
            }
        week_acc[did]["focus_mins"] += mins

    time_split_today.sort(key=lambda s: (-s.focus_mins, s.domain_name.lower()))
    time_split_week = [
        TimeSplitSegment.model_validate(v)
        for v in sorted(
            week_acc.values(),
            key=lambda x: (-int(x["focus_mins"]), str(x["domain_name"]).lower()),
        )
    ]

    consistency_30d = [
        ConsistencyDay(
            day=str(r["day"]),
            is_active=bool(r["is_active"]),
            focus_mins=int(r["focus_mins"]),
        )
        for r in data["consistency_30d"]
    ]

    horizons = [
        HorizonGoalProgress(
            goal_id=str(r["goal_id"]),
            domain_id=str(r["domain_id"]),
            domain_name=str(r["domain_name"]),
            color_token=str(r["color_token"]),
            title=str(r["title"]),
            horizon=r["horizon"],
            target_date=str(r["target_date"]) if r["target_date"] else None,
            target_value=float(r["target_value"]) if r["target_value"] is not None else None,
            current_value=float(r["current_value"] or 0.0),
            unit=r["unit"],
            status=r["status"],
            percent_complete=float(r["percent_complete"] or 0.0),
            days_left=int(r["days_left"]) if r["days_left"] is not None else None,
        )
        for r in data["horizons"]
    ]

    tasks_planned = int(data["tasks_planned_this_week"] or 0)
    return PulseResponse(
        generated_at=generated_at,
        momentum=PulseMomentum(
            focus_mins_this_week=focus_w0_total,
            focus_mins_prev_week=focus_w1_total,
            tasks_done_this_week=tasks_done_total,
            tasks_planned_this_week=max(tasks_planned, tasks_done_total),
            blind_spot_count=blind_spots,
        ),
        domain_health=domain_health,
        time_split_today=time_split_today,
        time_split_week=time_split_week,
        consistency_30d=consistency_30d,
        horizons=horizons,
    )
