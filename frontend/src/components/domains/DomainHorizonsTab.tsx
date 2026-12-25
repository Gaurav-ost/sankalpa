import { Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useGoalMutations } from '../../hooks/useDomainData';
import { getDaysLeftFromDate } from '../../lib/date';
import { formatDaysLeft, formatPercent } from '../../lib/format';
import type { Domain, Goal, GoalHorizon, GoalStatus } from '../../types/api';
import { GoalModal } from '../modals/GoalModal';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyState } from '../ui/EmptyState';

function formatGoalValue(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

function getGoalStatusStyles(status: GoalStatus): {
  readonly label: string;
  readonly bg: string;
  readonly color: string;
} {
  switch (status) {
    case 'completed':
      return {
        label: 'Completed',
        bg: 'var(--status-growing-soft)',
        color: 'var(--status-growing-text)',
      };
    case 'paused':
      return {
        label: 'Paused',
        bg: 'var(--status-steady-soft)',
        color: 'var(--status-steady-text)',
      };
    case 'active':
      return {
        label: 'Active',
        bg: 'var(--accent-soft)',
        color: 'var(--accent-text)',
      };
  }
}

interface GoalRowProps {
  readonly goal: Goal;
  readonly domain: Domain;
  readonly todayStr: string;
  readonly isBusy: boolean;
  readonly onIncrement: () => void;
  readonly onToggleComplete: () => void;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
}

function GoalRow({
  goal,
  domain,
  todayStr,
  isBusy,
  onIncrement,
  onToggleComplete,
  onEdit,
  onArchive,
}: GoalRowProps) {
  const isCompleted = goal.status === 'completed';
  const hasTarget = goal.target_value !== null && goal.target_value > 0;
  const pct = isCompleted
    ? 100
    : hasTarget && goal.target_value !== null
      ? Math.min(100, Math.max(0, (goal.current_value / goal.target_value) * 100))
      : 0;
  const daysLeft = getDaysLeftFromDate(goal.target_date, todayStr);
  const daysLeftText = !isCompleted ? formatDaysLeft(daysLeft) : null;
  const isOverdue = !isCompleted && daysLeft !== null && daysLeft < 0;
  const badge = getGoalStatusStyles(goal.status);

  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                'text-[14px] leading-[20px] font-medium',
                isCompleted
                  ? 'text-[var(--text-muted)] line-through'
                  : 'text-[var(--text-primary)]',
              ].join(' ')}
            >
              {goal.title}
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium"
              style={{ backgroundColor: badge.bg, color: badge.color }}
            >
              {badge.label}
            </span>
            {daysLeftText !== null ? (
              <span
                className="tnum text-[12px] leading-[16px]"
                style={{
                  color: isOverdue ? 'var(--status-ignored-text)' : 'var(--text-secondary)',
                }}
              >
                {daysLeftText}
              </span>
            ) : null}
          </div>

          {goal.description !== null && goal.description.length > 0 ? (
            <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
              {goal.description}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {hasTarget && !isCompleted ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onIncrement}
              aria-label={`Increment progress for "${goal.title}"`}
              title="+1 progress"
              className="tnum hover-surface-border-focus inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 text-[12px] leading-[16px] font-medium text-[var(--text-primary)] disabled:opacity-50 md:min-h-[32px] md:min-w-[32px]"
            >
              +1
            </button>
          ) : null}

          <button
            type="button"
            disabled={isBusy}
            onClick={onToggleComplete}
            aria-label={isCompleted ? `Reopen "${goal.title}"` : `Complete "${goal.title}"`}
            title={isCompleted ? 'Reopen goal' : 'Mark completed'}
            className="hover-surface-border-focus inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-secondary)] hover:text-[var(--status-growing-text)] disabled:opacity-50 md:min-h-[32px] md:min-w-[32px]"
          >
            {isCompleted ? (
              <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Check size={14} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit "${goal.title}"`}
            title="Edit goal"
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-8 md:w-8"
          >
            <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onArchive}
            aria-label={`Archive "${goal.title}"`}
            title="Move to Trash"
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--status-ignored-text)] disabled:opacity-50 md:h-8 md:w-8"
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {hasTarget || isCompleted ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-[12px] leading-[16px]">
            <span className="tnum text-[var(--text-secondary)]">
              {hasTarget && goal.target_value !== null
                ? `${formatGoalValue(goal.current_value)} / ${formatGoalValue(goal.target_value)}${
                    goal.unit !== null && goal.unit.length > 0 ? ` ${goal.unit}` : ''
                  }`
                : 'Completed'}
            </span>
            <span className="tnum font-medium text-[var(--text-primary)]">
              {formatPercent(pct)}
            </span>
          </div>
          <div
            className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
            role="progressbar"
            aria-label={goal.title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
          >
            <div
              className="h-full rounded-full transition-[width] duration-[150ms] ease-[var(--ease-crisp)]"
              style={{
                width: `${String(pct)}%`,
                backgroundColor: domain.color_token,
              }}
            />
          </div>
        </div>
      ) : null}
    </li>
  );
}

interface HorizonSectionProps {
  readonly title: string;
  readonly horizon: GoalHorizon;
  readonly goals: readonly Goal[];
  readonly domain: Domain;
  readonly todayStr: string;
  readonly isBusy: boolean;
  readonly onAdd: (horizon: GoalHorizon) => void;
  readonly onIncrement: (goal: Goal) => void;
  readonly onToggleComplete: (goal: Goal) => void;
  readonly onEdit: (goal: Goal) => void;
  readonly onArchive: (goal: Goal) => void;
}

function HorizonSection({
  title,
  horizon,
  goals,
  domain,
  todayStr,
  isBusy,
  onAdd,
  onIncrement,
  onToggleComplete,
  onEdit,
  onArchive,
}: HorizonSectionProps) {
  return (
    <section className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {title}
          </h3>
          {goals.length > 0 ? (
            <span className="tnum rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[16px] font-medium text-[var(--text-secondary)]">
              {String(goals.length)}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            onAdd(horizon);
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-[6px] px-2 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>

      {goals.length === 0 ? (
        <p className="text-[13px] leading-[18px] text-[var(--text-muted)]">
          No {horizon === 'week' ? 'weekly' : horizon === 'month' ? 'monthly' : 'yearly'} goals yet
        </p>
      ) : (
        <ul className="m-0 list-none divide-y divide-[var(--border-hairline)] p-0">
          {goals.map((goal) => (
            <GoalRow
              key={goal.id}
              goal={goal}
              domain={domain}
              todayStr={todayStr}
              isBusy={isBusy}
              onIncrement={() => {
                onIncrement(goal);
              }}
              onToggleComplete={() => {
                onToggleComplete(goal);
              }}
              onEdit={() => {
                onEdit(goal);
              }}
              onArchive={() => {
                onArchive(goal);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface DomainHorizonsTabProps {
  readonly domain: Domain;
  readonly goals: readonly Goal[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage?: string | undefined;
  readonly onRetry: () => void;
  readonly todayStr: string;
}

export function DomainHorizonsTab({
  domain,
  goals,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  todayStr,
}: DomainHorizonsTabProps) {
  const mutations = useGoalMutations(domain.id);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [initialHorizon, setInitialHorizon] = useState<GoalHorizon>('month');

  const grouped = useMemo(() => {
    const week: Goal[] = [];
    const month: Goal[] = [];
    const year: Goal[] = [];
    for (const g of goals) {
      if (g.horizon === 'week') week.push(g);
      else if (g.horizon === 'month') month.push(g);
      else year.push(g);
    }
    return { week, month, year };
  }, [goals]);

  const openCreate = (horizon: GoalHorizon): void => {
    setEditingGoal(null);
    setInitialHorizon(horizon);
    setModalOpen(true);
  };

  const openEdit = (goal: Goal): void => {
    setEditingGoal(goal);
    setInitialHorizon(goal.horizon);
    setModalOpen(true);
  };

  const handleIncrement = (goal: Goal): void => {
    mutations.updateGoal.mutate({
      goalId: goal.id,
      input: { current_value: goal.current_value + 1 },
    });
  };

  const isBusy =
    mutations.updateGoal.isPending ||
    mutations.toggleGoalComplete.isPending ||
    mutations.archiveGoal.isPending;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {grouped.year.length === 0 ? (
          <button
            type="button"
            onClick={() => {
              openCreate('year');
            }}
            className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:text-[var(--text-primary)] md:min-h-[36px]"
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Add Year goal</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => {
            openCreate('month');
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] md:min-h-[36px]"
        >
          <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>New goal</span>
        </button>
      </div>

      {isError ? (
        <WidgetError message={errorMessage ?? 'Unable to load goals'} onRetry={onRetry} />
      ) : isLoading && goals.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] leading-[18px] text-[var(--text-muted)]">
          Loading goals…
        </div>
      ) : goals.length === 0 ? (
        <EmptyState
          message="No long-term targets yet"
          action={
            <button
              type="button"
              onClick={() => {
                openCreate('week');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Add goal</span>
            </button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <HorizonSection
            title="This Week"
            horizon="week"
            goals={grouped.week}
            domain={domain}
            todayStr={todayStr}
            isBusy={isBusy}
            onAdd={openCreate}
            onIncrement={handleIncrement}
            onToggleComplete={(goal) => {
              mutations.toggleGoalComplete.mutate(goal);
            }}
            onEdit={openEdit}
            onArchive={(goal) => {
              mutations.archiveGoal.mutate(goal);
            }}
          />

          <HorizonSection
            title="This Month"
            horizon="month"
            goals={grouped.month}
            domain={domain}
            todayStr={todayStr}
            isBusy={isBusy}
            onAdd={openCreate}
            onIncrement={handleIncrement}
            onToggleComplete={(goal) => {
              mutations.toggleGoalComplete.mutate(goal);
            }}
            onEdit={openEdit}
            onArchive={(goal) => {
              mutations.archiveGoal.mutate(goal);
            }}
          />

          {/* Hide Year cleanly when empty unless adding a Year goal */}
          {grouped.year.length > 0 ? (
            <HorizonSection
              title="This Year"
              horizon="year"
              goals={grouped.year}
              domain={domain}
              todayStr={todayStr}
              isBusy={isBusy}
              onAdd={openCreate}
              onIncrement={handleIncrement}
              onToggleComplete={(goal) => {
                mutations.toggleGoalComplete.mutate(goal);
              }}
              onEdit={openEdit}
              onArchive={(goal) => {
                mutations.archiveGoal.mutate(goal);
              }}
            />
          ) : null}
        </div>
      )}

      {modalOpen ? (
        <GoalModal
          domainId={domain.id}
          goal={editingGoal}
          initialHorizon={initialHorizon}
          isSaving={mutations.createGoal.isPending || mutations.updateGoal.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingGoal(null);
          }}
          onCreate={async (input) => {
            await mutations.createGoal.mutateAsync(input);
          }}
          onUpdate={async (goalId, input) => {
            await mutations.updateGoal.mutateAsync({ goalId, input });
          }}
        />
      ) : null}
    </div>
  );
}
