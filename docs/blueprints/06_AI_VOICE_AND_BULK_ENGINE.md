# 06 — AI Voice & Bulk-Entry Engine (Gemini Multimodal + Savepoint Commit)

> **Import Law:** Copy `starter/action_schemas.py` verbatim to `backend/app/schemas/action_schemas.py`. Never re-declare action schemas elsewhere.

---

## 1. Models & Routing Tree (Verified 2026 Free-Tier Specs)

| Role | Model Env Default | Usage |
| :--- | :--- | :--- |
| **Primary** | `GEMINI_PRIMARY_MODEL=gemini-3.8-flash` | Single-hop multimodal audio (`audio/webm`, `audio/mp4`, `audio/ogg`, `audio/wav`) AND text -> strict Pydantic JSON. |
| **Fallback** | `GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite` | Auto-fallback on primary timeout (`> 12s`), HTTP `429`, or `5xx`. |
| **Long Audio (> 60s)** | `gemini-transcribe-1` | Optional two-step path ONLY when `duration_secs > 60`: transcribe first (free tier: 30 RPM / 100k TPM / 300 RPD, 93 languages), then parse text with primary. |

**HARD BAN:** Never reference deprecated `gemini-2.5-flash`. Always use the new `google-genai` SDK (`from google import genai; from google.genai import types`).

---

## 2. Compact Context Snapshot Builder (`backend/app/ai/snapshot.py`)

Before every Gemini call, FastAPI assembles a compact live JSON snapshot (`<= 1,800 tokens`) so Gemini resolves fuzzy commands (*"Move Thursday's ML lecture to 2 PM"*, *"Remove Wipro mock 2"*) to **real database UUIDs**:

- `now`, `now_weekday`, `timezone` (`Asia/Kolkata` from `user_settings`).
- `domains`: ALL live domains (`id`, `slug`, `name`) — **never trimmed**.
- `trackers`: ALL live trackers (`id`, `domain_id`, `name`, `metric_type`, `unit`).
- `schedule_blocks`: live blocks (`id`, `domain_id`, `title`, `block_type`, `is_recurring`, `day_of_week`, `specific_date`, `start_time`, `end_time`), cap 150.
- `goals`: active goals (`id`, `domain_id`, `title`, `horizon`, `target_date`), cap 60.
- `open_tasks`: `status IN ('todo','in_progress')`, nearest by `due_date`, cap 80.
- `pipeline_items`: live items (`id`, `domain_id`, `organization`, `title`, `item_type`, `stage`), cap 80.

Never persist or log the snapshot or raw audio/transcripts server-side.

---

## 3. Verbatim System Instruction (`backend/app/ai/parser.py`)

```text
You are the voice and text command parser for Sankalpa, a personal life-planner app.
The user speaks or types in English, Hindi, Hinglish, or Marathi.
Convert EVERY actionable intent into typed actions from the JSON schema, referencing ONLY real UUIDs from the CONTEXT SNAPSHOT below.

CONTEXT SNAPSHOT:
{{SNAPSHOT}}

RULES:
1. Output ONLY structured JSON matching the schema — never ask questions or write prose.
2. NEVER invent UUIDs. Every *_id referencing an existing record MUST come verbatim from the snapshot. If an item cannot be matched confidently, add a concise explanation to warnings[] instead of guessing a destructive action.
3. Resolve relative dates ("today", "tomorrow", "next Monday", "this week") strictly against "now" and "now_weekday" in the snapshot. Times are 24h "HH:MM"; dates are "YYYY-MM-DD".
4. Bulk-ingestion is first-class: one voice note may produce 1 to 40 actions (e.g., an entire weekly timetable or 15 syllabus topics). Emit each as a separate action.
5. Removing or deleting an item ALWAYS maps to an archive_* action (7-day recoverable soft delete).
6. Same-batch new domain creation: if the user creates a new domain AND adds trackers/tasks/goals to it in one command, emit create_domain first with domain_name (or temp_ref), then set domain_name (or domain_ref) on child actions.
7. For log_time_session, infer duration_mins accurately ("half an hour" = 30, "1.5 hours" = 90).
8. Keep human_summary concise (under 12 words) and plain English. Keep dictated titles faithful to the user's words.
```

---

## 4. Server-Side Diff Enrichment & Safety Chain

```text
Audio/Text -> Gemini (response_schema=AiCommandResult, temp=0.1)
  -> Pydantic validation (retry once on fallback if schema invalid)
  -> Server DB enrichment: fetch TRUE current DB row for every EDIT/REMOVE to populate old_values
  -> Pre-check unknown UUIDs (flag warning="unknown_id" instead of hiding)
  -> Frontend Diff Confirmation Drawer (ADD teal / EDIT amber Old -> New / REMOVE terracotta)
  -> User unchecks or inline-edits any row -> Clicks "Apply N of M"
  -> POST /api/actions/commit (single DB transaction + per-action SAVEPOINT)
  -> Returns schedule_blocks_changed -> Capacitor Notification Sync Engine re-runs
```

### Per-Action Savepoint Commit (`backend/app/ai/executor.py`)
1. Sort incoming confirmed actions so `create_domain` executes first (storing `name.lower() -> new_uuid` and `temp_ref -> new_uuid`).
2. Wrap the batch in ONE transaction (`async with conn.transaction():`).
3. Wrap EACH individual action in a nested savepoint (`async with conn.transaction():`): if action #7 fails (e.g. stale ID), ONLY action #7 rolls back (`ok: false, error: 'not_found'`) while actions #1–#6 and #8–#15 still commit cleanly.
4. Set `schedule_blocks_changed = True` if any `create_schedule_block`, `reschedule_block`, or `archive_schedule_block` succeeded.

---

## 5. Quota, Cold-Start & Privacy Safeguards

- **Dedicated AI Studio Project:** Free-tier quotas apply per Google Cloud project—isolate Sankalpa in its own Google AI Studio project separate from Imp.
- **429 Cooldown:** On `429 quota_exhausted`, disable the mic button for 60s with toast `AI quota cooling down — try in a minute`.
- **Cold-Start Protection:** `apiClient.ts` retries once with a 30s timeout and shows `Waking up the AI…` without discarding the recorded audio blob.
- **Verbatim Privacy Notice (displayed in `Settings -> AI & privacy`):**
  > This app uses the Gemini API free tier (models `gemini-3.8-flash` and `gemini-3.5-flash-lite`, isolated in a dedicated Google AI Studio project). Free-tier data may be used by Google to improve their products — do not dictate sensitive private, financial, or medical information by voice or text.

---

## 6. Mandatory Phase 5 Verification Cases

1. `"Add finish CNN notes to Academics today high priority"` -> 1× `create_task`.
2. `"Chem lab moved to Thursday 2 PM"` -> 1× `reschedule_block` with server-enriched `old_values` (`10:00 -> 14:00`) and `schedule_blocks_changed: true`.
3. `"Remove Wipro exam prep, log 40 minutes reading CNNs in Academics, add 10 DSA problems today"` -> 3 mixed actions (`REMOVE` + 2× `ADD`).
4. Full 5-lecture timetable dictation -> 5× `create_schedule_block` (`is_recurring: true`).
5. `"Reading domain banao, track Pages Read 20 daily, add task finish Atomic Habits"` (Hinglish) -> `create_domain` + `create_tracker` + `create_task` linked atomically in one batch.
6. `"TCS NQT clear ho gaya, mark completed"` -> `update_pipeline_item` (`stage: 'completed'`).
7. Silent/garbage audio -> `actions: []`, clean `200 OK`, zero `500` crash.
