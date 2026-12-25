import type { Task, TaskStatus } from '../types/api';

export type SyllabusStage = 'not_started' | 'studying' | 'revised' | 'exam_ready';

export const SYLLABUS_STAGES: readonly {
  readonly id: SyllabusStage;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: 'not_started', label: 'Not Started', shortLabel: 'Not Started' },
  { id: 'studying', label: 'Studying', shortLabel: 'Studying' },
  { id: 'revised', label: 'Revised', shortLabel: 'Revised' },
  { id: 'exam_ready', label: 'Exam Ready', shortLabel: 'Exam Ready' },
];

const SYLLABUS_TAG = '[syllabus]';
const REVISED_TAG = '[x] Revised';
const EXAM_READY_TAG = '[x] PYQs';

const MARKER_LINE_REGEX = /^\[(syllabus|x\]\s*(?:Revised|PYQs|Exam Ready))\]?\s*$/gim;
const UNIT_TITLE_REGEX = /\bunit\b/i;

export function isSyllabusTask(task: Task): boolean {
  if (UNIT_TITLE_REGEX.test(task.title)) return true;
  const notes = task.notes ?? '';
  return (
    notes.includes(SYLLABUS_TAG) ||
    notes.includes(REVISED_TAG) ||
    notes.includes(EXAM_READY_TAG) ||
    /\[x\]\s*exam\s*ready/i.test(notes)
  );
}

export function getSyllabusStage(task: Task): SyllabusStage {
  if (task.status === 'in_progress') return 'studying';
  if (task.status === 'done') {
    const notes = task.notes ?? '';
    if (notes.includes(EXAM_READY_TAG) || /\[x\]\s*exam\s*ready/i.test(notes)) {
      return 'exam_ready';
    }
    return 'revised';
  }
  return 'not_started';
}

export function stripSyllabusTags(notes: string | null): string {
  if (notes === null || notes.length === 0) return '';
  return notes
    .replace(MARKER_LINE_REGEX, '')
    .replace(/\[x\]\s*(?:Revised|PYQs|Exam Ready)/gi, '')
    .replace(/\[syllabus\]/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildSyllabusTaskPayload(
  title: string,
  stage: SyllabusStage,
  rawNotes: string,
): { readonly status: TaskStatus; readonly notes: string | null } {
  const cleanNotes = stripSyllabusTags(rawNotes.trim());
  const markers: string[] = [];

  if (!UNIT_TITLE_REGEX.test(title)) {
    markers.push(SYLLABUS_TAG);
  }
  if (stage === 'revised') {
    markers.push(REVISED_TAG);
  } else if (stage === 'exam_ready') {
    markers.push(EXAM_READY_TAG);
  }

  const status: TaskStatus =
    stage === 'not_started'
      ? 'todo'
      : stage === 'studying'
        ? 'in_progress'
        : 'done';

  const parts: string[] = [];
  if (markers.length > 0) parts.push(markers.join(' '));
  if (cleanNotes.length > 0) parts.push(cleanNotes);

  return {
    status,
    notes: parts.length > 0 ? parts.join('\n') : null,
  };
}

export function getSyllabusStageStyles(stage: SyllabusStage): {
  readonly bg: string;
  readonly color: string;
} {
  switch (stage) {
    case 'not_started':
      return { bg: 'var(--status-steady-soft)', color: 'var(--status-steady-text)' };
    case 'studying':
      return { bg: 'var(--accent-soft)', color: 'var(--accent-text)' };
    case 'revised':
      return { bg: 'var(--status-slipping-soft)', color: 'var(--status-slipping-text)' };
    case 'exam_ready':
      return { bg: 'var(--status-growing-soft)', color: 'var(--status-growing-text)' };
  }
}
