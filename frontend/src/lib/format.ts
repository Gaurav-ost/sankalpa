import { format, isValid, parseISO } from 'date-fns';
import type { DomainHealth, HealthStatus } from '../types/api';

export function formatHours(mins: number): string {
  if (mins <= 0) return '0h';
  const rounded = Math.max(0.1, Math.round((mins / 60) * 10) / 10);
  const text = rounded.toFixed(1).replace(/\.0$/, '');
  return `${text}h`;
}

export interface FocusDeltaDisplay {
  readonly direction: 'up' | 'down' | 'flat';
  readonly text: string;
}

export function formatFocusDelta(currentMins: number, prevMins: number): FocusDeltaDisplay {
  const diffMins = currentMins - prevMins;
  if (diffMins === 0) {
    return { direction: 'flat', text: '— no change' };
  }
  const roundedHours = Math.round((Math.abs(diffMins) / 60) * 10) / 10;
  if (roundedHours === 0) {
    return { direction: 'flat', text: '— no change' };
  }
  const formatted = roundedHours.toFixed(1).replace(/\.0$/, '');
  if (diffMins > 0) {
    return { direction: 'up', text: `▲ +${formatted}h` };
  }
  return { direction: 'down', text: `▼ −${formatted}h` };
}

export function formatStatusPill(status: HealthStatus, daysInactive: number | null): string {
  switch (status) {
    case 'growing':
      return 'Growing';
    case 'steady':
      return 'Steady';
    case 'slipping':
      return 'Slipping';
    case 'ignored':
      return daysInactive !== null ? `Ignored · ${String(daysInactive)}d` : 'Ignored';
  }
}

export function formatShortDate(iso: string): string {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return iso;
  return format(parsed, 'MMM d');
}

export function formatDomainSummary(domain: DomainHealth): string {
  if (domain.status === 'ignored') {
    if (domain.last_activity_at === null) {
      return 'No activity yet';
    }
    return `No activity since ${formatShortDate(domain.last_activity_at)}`;
  }

  const openCount = domain.open_tasks;
  const openLabel = `${String(openCount)} ${openCount === 1 ? 'task' : 'tasks'} left`;

  if (domain.focus_mins_w0 > 0) {
    return `${formatHours(domain.focus_mins_w0)} this week · ${openLabel}`;
  }

  if (domain.tasks_done_w0 > 0) {
    return `${String(domain.tasks_done_w0)} done this week · ${openLabel}`;
  }

  if (domain.tracker_entries_w0 > 0) {
    const entryLabel = `${String(domain.tracker_entries_w0)} ${
      domain.tracker_entries_w0 === 1 ? 'entry' : 'entries'
    } logged`;
    return `${entryLabel} · ${openLabel}`;
  }

  return openLabel;
}

export function formatDaysLeft(daysLeft: number | null): string | null {
  if (daysLeft === null) return null;
  if (daysLeft < 0) {
    const overdue = Math.abs(daysLeft);
    return `${String(overdue)}d overdue`;
  }
  if (daysLeft === 0) return 'Due today';
  if (daysLeft === 1) return '1 day left';
  return `${String(daysLeft)} days left`;
}

export function formatPercent(value: number): string {
  const clamped = Math.max(0, Math.min(100, value));
  const rounded = Math.round(clamped * 10) / 10;
  return `${String(rounded).replace(/\.0$/, '')}%`;
}

export function getStatusStyles(status: HealthStatus): {
  readonly colorVar: string;
  readonly softVar: string;
} {
  switch (status) {
    case 'growing':
      return { colorVar: 'var(--status-growing-text)', softVar: 'var(--status-growing-soft)' };
    case 'steady':
      return { colorVar: 'var(--status-steady-text)', softVar: 'var(--status-steady-soft)' };
    case 'slipping':
      return { colorVar: 'var(--status-slipping-text)', softVar: 'var(--status-slipping-soft)' };
    case 'ignored':
      return { colorVar: 'var(--status-ignored-text)', softVar: 'var(--status-ignored-soft)' };
  }
}

export function sortDomainsAttentionFirst(domains: readonly DomainHealth[]): DomainHealth[] {
  const statusRank: Record<HealthStatus, number> = {
    ignored: 0,
    slipping: 1,
    steady: 2,
    growing: 3,
  };

  return [...domains].sort((a, b) => {
    const rankDiff = statusRank[a.status] - statusRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.overdue_tasks !== b.overdue_tasks) return b.overdue_tasks - a.overdue_tasks;
    if (a.missed_blocks_7d !== b.missed_blocks_7d) return b.missed_blocks_7d - a.missed_blocks_7d;
    const daysA = a.days_inactive ?? Number.MAX_SAFE_INTEGER;
    const daysB = b.days_inactive ?? Number.MAX_SAFE_INTEGER;
    if (daysA !== daysB) return daysB - daysA;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.name.localeCompare(b.name);
  });
}
