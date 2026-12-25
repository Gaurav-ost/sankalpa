import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { TaskEditModal } from '../components/modals/TaskEditModal';
import { ActiveHorizonsStrip } from '../components/today/ActiveHorizonsStrip';
import { CheckInCard, type CheckInDraft } from '../components/today/CheckInCard';
import { FocusTimerCard } from '../components/today/FocusTimerCard';
import { HourlyTimeline } from '../components/today/HourlyTimeline';
import { MobileTimerStrip } from '../components/today/MobileTimerStrip';
import { TodayTasksList } from '../components/today/TodayTasksList';
import { TimeOfDayHeader } from '../components/ui/TimeOfDayHeader';
import { useFocusTimer } from '../hooks/focusTimerContext';
import { useDomains } from '../hooks/usePulseData';
import {
  useActiveGoals,
  useActiveTasks,
  useArchiveSessionMutation,
  useSaveCheckinMutation,
  useSettings,
  useTaskMutations,
  useTodayCheckin,
  useTodayScheduleBlocks,
  useTodayTimeSessions,
} from '../hooks/useTodayData';
import { STORAGE_KEYS } from '../lib/constants';
import { getTodayStr, getZonedParts } from '../lib/date';
import type { ShellOutletContext } from '../lib/shellContext';
import type { Task } from '../types/api';

type MobileTab = 'tasks' | 'timeline' | 'horizons';
type ViewportTier = 'mobile' | 'tablet' | 'laptop' | 'wide';

function readViewportTier(): ViewportTier {
  if (typeof window === 'undefined') return 'wide';
  const w = window.innerWidth;
  if (w >= 1360) return 'wide';
  if (w >= 1024) return 'laptop';
  if (w >= 768) return 'tablet';
  return 'mobile';
}

function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>(readViewportTier);

  useEffect(() => {
    const handleResize = (): void => {
      setTier(readViewportTier());
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return tier;
}

function loadHorizonsCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.horizonsCollapsed) === '1';
  } catch {
    return false;
  }
}

export default function TodayPage() {
  const { openQuickAdd, openAiCommand } = useOutletContext<ShellOutletContext>();
  const tier = useViewportTier();
  const { status: timerStatus } = useFocusTimer();

  const settingsQuery = useSettings();
  const timeZone = settingsQuery.data?.timezone ?? 'Asia/Kolkata';
  const todayStr = getTodayStr(timeZone);

  const domainsQuery = useDomains(false);
  const tasksQuery = useActiveTasks();
  const blocksQuery = useTodayScheduleBlocks();
  const sessionsQuery = useTodayTimeSessions(todayStr);
  const goalsQuery = useActiveGoals();
  const checkinQuery = useTodayCheckin();

  const { refetch: reloadTasks } = tasksQuery;
  const { refetch: reloadBlocks } = blocksQuery;
  const { refetch: reloadSessions } = sessionsQuery;

  const taskMutations = useTaskMutations(todayStr);
  const archiveSessionMutation = useArchiveSessionMutation();
  const saveCheckinMutation = useSaveCheckinMutation();

  const [mobileTab, setMobileTab] = useState<MobileTab>('tasks');
  const [horizonsCollapsed, setHorizonsCollapsed] = useState<boolean>(loadHorizonsCollapsed);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  // Check-in draft lifted here so resizing or switching mobile tabs never loses input
  const [checkInDraft, setCheckInDraft] = useState<CheckInDraft>({
    energy_score: null,
    summary_note: '',
    social_win: '',
  });
  const [checkInDirty, setCheckInDirty] = useState(false);

  useEffect(() => {
    if (checkInDirty || checkinQuery.data === undefined) return;
    const saved = checkinQuery.data;
    if (saved === null) {
      setCheckInDraft({ energy_score: null, summary_note: '', social_win: '' });
      return;
    }
    setCheckInDraft({
      energy_score: saved.energy_score,
      summary_note: saved.summary_note ?? '',
      social_win: saved.social_win ?? '',
    });
  }, [checkinQuery.data, checkInDirty]);

  const domains = domainsQuery.data ?? [];
  const allTasks = tasksQuery.data;
  const blocks = blocksQuery.data ?? [];
  const sessions = sessionsQuery.data ?? [];
  const goals = goalsQuery.data ?? [];

  const todayTasks = useMemo(() => {
    const list = allTasks ?? [];
    return list.filter((task) => {
      if (task.status !== 'done') {
        if (task.due_date !== null) {
          return task.due_date <= todayStr;
        }
        return task.horizon === 'today';
      }
      if (task.completed_at !== null) {
        const completedDate = new Date(task.completed_at);
        if (!Number.isNaN(completedDate.getTime())) {
          return getZonedParts(completedDate, timeZone).dateStr === todayStr;
        }
      }
      return task.due_date === todayStr;
    });
  }, [allTasks, todayStr, timeZone]);

  const handleToggleHorizons = (): void => {
    setHorizonsCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEYS.horizonsCollapsed, next ? '1' : '0');
      } catch {
        /* ignore storage failure */
      }
      return next;
    });
  };

  const handleSaveCheckin = (): void => {
    const trimmedSummary = checkInDraft.summary_note.trim();
    const trimmedSocial = checkInDraft.social_win.trim();
    saveCheckinMutation.mutate(
      {
        dateStr: todayStr,
        input: {
          energy_score: checkInDraft.energy_score,
          summary_note: trimmedSummary.length > 0 ? trimmedSummary : null,
          social_win: trimmedSocial.length > 0 ? trimmedSocial : null,
        },
      },
      {
        onSuccess: () => {
          setCheckInDirty(false);
        },
      },
    );
  };

  const timelineEl = (
    <HourlyTimeline
      timeZone={timeZone}
      domains={domains}
      blocks={blocks}
      sessions={sessions}
      isLoading={blocksQuery.isLoading || sessionsQuery.isLoading}
      isError={blocksQuery.isError || sessionsQuery.isError}
      errorMessage={blocksQuery.error?.message ?? sessionsQuery.error?.message}
      onRetry={() => {
        void reloadBlocks();
        void reloadSessions();
      }}
      onAddBlock={() => {
        openQuickAdd('schedule_block');
      }}
      onArchiveSession={(sessionId) => {
        archiveSessionMutation.mutate(sessionId);
      }}
    />
  );

  const timerCardEl = <FocusTimerCard domains={domains} tasks={allTasks ?? []} />;

  const tasksEl = (
    <TodayTasksList
      tasks={todayTasks}
      domains={domains}
      todayStr={todayStr}
      isLoading={tasksQuery.isLoading}
      isError={tasksQuery.isError}
      errorMessage={tasksQuery.error?.message}
      onRetry={() => {
        void reloadTasks();
      }}
      onToggle={(task) => {
        taskMutations.toggleTask.mutate(task);
      }}
      onDefer={(task) => {
        taskMutations.deferTask.mutate(task);
      }}
      onEdit={(task) => {
        setEditingTask(task);
      }}
      onArchive={(task) => {
        taskMutations.archiveTask.mutate(task);
      }}
      onAddTask={() => {
        openQuickAdd('task');
      }}
      onMicStub={() => {
        openAiCommand({ mode: 'voice' });
      }}
    />
  );

  const horizonsEl = (alwaysExpanded: boolean) => (
    <ActiveHorizonsStrip
      goals={goals}
      domains={domains}
      todayStr={todayStr}
      collapsed={horizonsCollapsed}
      alwaysExpanded={alwaysExpanded}
      onToggleCollapsed={handleToggleHorizons}
      onAddGoal={() => {
        openQuickAdd('goal');
      }}
    />
  );

  const checkInEl = (
    <CheckInCard
      dateStr={todayStr}
      draft={checkInDraft}
      isDirty={checkInDirty}
      isSaving={saveCheckinMutation.isPending}
      lastSavedAt={checkinQuery.data?.updated_at ?? null}
      onChange={(next) => {
        setCheckInDraft(next);
        setCheckInDirty(true);
      }}
      onSave={handleSaveCheckin}
    />
  );

  const todaySubtitle = useMemo(() => {
    const openCount = todayTasks.filter((t) => t.status !== 'done').length;
    const blockCount = blocks.length;
    const parts: string[] = [];
    if (openCount > 0) parts.push(`${String(openCount)} open ${openCount === 1 ? 'task' : 'tasks'}`);
    if (blockCount > 0) parts.push(`${String(blockCount)} scheduled ${blockCount === 1 ? 'block' : 'blocks'}`);
    if (sessions.length > 0) {
      parts.push(`${String(sessions.length)} focus ${sessions.length === 1 ? 'session' : 'sessions'} logged`);
    }
    return parts.length > 0
      ? parts.join(' · ')
      : 'An open canvas today — pick one thing that matters and start the dial.';
  }, [todayTasks, blocks.length, sessions.length]);

  return (
    <section className="flex flex-col gap-6">
      <TimeOfDayHeader
        timeZone={timeZone}
        headingPrefix="Today's"
        headingItalic="rhythm."
        subtitle={todaySubtitle}
      />

      {tier === 'mobile' ? (
        <div className="flex flex-col gap-4">
          <MobileTimerStrip domains={domains} />

          {/* Clean segmented sub-toggle: Tasks | Timeline | Horizons */}
          <div
            role="tablist"
            aria-label="Today sections"
            className="grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1"
          >
            {(
              [
                { id: 'tasks', label: 'Tasks' },
                { id: 'timeline', label: 'Timeline' },
                { id: 'horizons', label: 'Horizons' },
              ] as const
            ).map((tab) => {
              const active = mobileTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMobileTab(tab.id);
                  }}
                  className={[
                    'min-h-[44px] cursor-pointer rounded-[6px] px-2 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)]',
                    active
                      ? 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mobileTab === 'tasks' ? (
            <div className="flex flex-col gap-4">
              {timerStatus === 'idle' ? timerCardEl : null}
              {tasksEl}
              {checkInEl}
            </div>
          ) : mobileTab === 'timeline' ? (
            timelineEl
          ) : (
            horizonsEl(true)
          )}
        </div>
      ) : tier === 'tablet' ? (
        <div className="flex flex-col gap-6">
          {timerCardEl}
          {tasksEl}
          {horizonsEl(false)}
          {timelineEl}
          {checkInEl}
        </div>
      ) : tier === 'laptop' ? (
        /* 1024px–1359px: 2-Column 56% / 44% Split (never crushes tasks!) */
        <div className="grid grid-cols-[minmax(0,56fr)_minmax(0,44fr)] items-start gap-6">
          <div className="flex min-w-0 flex-col gap-6">
            {timelineEl}
            {checkInEl}
          </div>

          <div className="sticky top-[80px] flex min-w-0 flex-col gap-6">
            {timerCardEl}
            {tasksEl}
            {horizonsEl(false)}
          </div>
        </div>
      ) : (
        /* >= 1360px: 3-Column Upgrade 290px | 1fr | 320px */
        <div className="grid grid-cols-[290px_minmax(0,1fr)_320px] items-start gap-6">
          <div className="min-w-0">{timelineEl}</div>

          <div className="flex min-w-0 flex-col gap-6">
            {tasksEl}
            {checkInEl}
          </div>

          <div className="sticky top-[80px] flex min-w-0 flex-col gap-6">
            {timerCardEl}
            {horizonsEl(false)}
          </div>
        </div>
      )}

      {editingTask !== null ? (
        <TaskEditModal
          task={editingTask}
          domains={domains}
          isSaving={taskMutations.editTask.isPending}
          onClose={() => {
            setEditingTask(null);
          }}
          onSave={async (taskId, input) => {
            await taskMutations.editTask.mutateAsync({ taskId, input });
          }}
        />
      ) : null}
    </section>
  );
}
