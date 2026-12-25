import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archiveDomain,
  createDomain,
  fetchDomain,
  restoreDomain,
  updateDomain,
  type DomainCreateInput,
  type DomainUpdateInput,
} from '../api/domains';
import {
  archiveGoal,
  completeGoal,
  createGoal,
  fetchGoals,
  restoreGoal,
  updateGoal,
  type GoalCreateInput,
  type GoalUpdateInput,
} from '../api/goals';
import { fetchPipelineItems } from '../api/pipeline';
import { queryKeys } from '../api/queryKeys';
import {
  archiveTask,
  completeTask,
  createTask,
  deferTask,
  fetchTasks,
  reopenTask,
  restoreTask,
  updateTask,
  type TaskCreateInput,
  type TaskUpdateInput,
} from '../api/tasks';
import {
  archiveTracker,
  createTracker,
  createTrackerEntry,
  fetchDomainTrackers,
  fetchTrackerEntries,
  restoreTracker,
  updateTracker,
  type TrackerCreateInput,
  type TrackerEntryCreateInput,
  type TrackerUpdateInput,
} from '../api/trackers';
import { addDaysToDateStr } from '../lib/date';
import type { Domain, Goal, Task, Tracker } from '../types/api';
import { useToast } from './toastContext';

export function useDomain(domainId: string | undefined) {
  const safeId = domainId ?? '';
  return useQuery({
    queryKey: queryKeys.domains.detail(safeId),
    queryFn: ({ signal }) => fetchDomain(safeId, signal),
    enabled: safeId.length > 0,
    staleTime: 30_000,
  });
}

export function useDomainMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const activeListKey = queryKeys.domains.list(false);

  const createMutation = useMutation({
    mutationFn: (input: DomainCreateInput) => createDomain(input),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.domains.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Created "${created.name}"`,
        tone: 'success',
        durationMs: 2_400,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to create domain',
        tone: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ domainId, input }: { readonly domainId: string; readonly input: DomainUpdateInput }) =>
      updateDomain(domainId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.domains.detail(updated.id), updated);
      queryClient.setQueryData<Domain[]>(activeListKey, (current) =>
        current?.map((item) => (item.id === updated.id ? updated : item)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.domains.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Updated "${updated.name}"`,
        tone: 'success',
        durationMs: 2_200,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update domain',
        tone: 'error',
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (domain: Domain) => archiveDomain(domain.id),
    onMutate: async (domain) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.domains.all });
      const previous = queryClient.getQueryData<Domain[]>(activeListKey);
      if (previous !== undefined) {
        queryClient.setQueryData<Domain[]>(
          activeListKey,
          previous.filter((item) => item.id !== domain.id),
        );
      }
      return { previous };
    },
    onError: (err, _domain, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(activeListKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Unable to archive domain',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      queryClient.setQueryData(queryKeys.domains.detail(archived.id), archived);
      showToast({
        message: `Archived "${archived.name}"`,
        durationMs: 7_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const restored = await restoreDomain(archived.id);
              queryClient.setQueryData(queryKeys.domains.detail(restored.id), restored);
              void queryClient.invalidateQueries({ queryKey: queryKeys.domains.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Restore failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.domains.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (domainId: string) => restoreDomain(domainId),
    onSuccess: (restored) => {
      queryClient.setQueryData(queryKeys.domains.detail(restored.id), restored);
      void queryClient.invalidateQueries({ queryKey: queryKeys.domains.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Restored "${restored.name}"`,
        tone: 'success',
        durationMs: 2_400,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to restore domain',
        tone: 'error',
      });
    },
  });

  return {
    createDomain: createMutation,
    updateDomain: updateMutation,
    archiveDomain: archiveMutation,
    restoreDomain: restoreMutation,
  };
}

export function useDomainTasks(domainId: string | undefined) {
  const safeId = domainId ?? '';
  return useQuery({
    queryKey: queryKeys.tasks.list({ domain_id: safeId, archived: false }),
    queryFn: ({ signal }) => fetchTasks({ domain_id: safeId, archived: false }, signal),
    enabled: safeId.length > 0,
    staleTime: 20_000,
  });
}

export function useDomainTaskMutations(domainId: string, todayStr: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const domainListKey = queryKeys.tasks.list({ domain_id: domainId, archived: false });
  const allListKey = queryKeys.tasks.list({ archived: false });

  const patchTaskCaches = (updater: (list: Task[]) => Task[]): void => {
    queryClient.setQueryData<Task[]>(domainListKey, (current) =>
      current !== undefined ? updater(current) : current,
    );
    queryClient.setQueryData<Task[]>(allListKey, (current) =>
      current !== undefined ? updater(current) : current,
    );
  };

  const upsertTaskInCaches = (updated: Task): void => {
    queryClient.setQueryData<Task[]>(domainListKey, (current) => {
      if (current === undefined) return current;
      const exists = current.some((row) => row.id === updated.id);
      if (updated.domain_id !== domainId) {
        return current.filter((row) => row.id !== updated.id);
      }
      if (exists) {
        return current.map((row) => (row.id === updated.id ? updated : row));
      }
      return [...current, updated];
    });
    queryClient.setQueryData<Task[]>(allListKey, (current) => {
      if (current === undefined) return current;
      const exists = current.some((row) => row.id === updated.id);
      return exists ? current.map((row) => (row.id === updated.id ? updated : row)) : [...current, updated];
    });
  };

  const createTaskMutation = useMutation({
    mutationFn: (input: TaskCreateInput) => createTask(input),
    onSuccess: (created) => {
      upsertTaskInCaches(created);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: 'Task added', tone: 'success', durationMs: 2_200 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to add task',
        tone: 'error',
      });
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: (task: Task) =>
      task.status === 'done' ? reopenTask(task.id) : completeTask(task.id),
    onMutate: async (task) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all });
      const prevDomain = queryClient.getQueryData<Task[]>(domainListKey);
      const prevAll = queryClient.getQueryData<Task[]>(allListKey);
      const nextStatus = task.status === 'done' ? 'todo' : 'done';
      const nextCompletedAt = nextStatus === 'done' ? new Date().toISOString() : null;

      patchTaskCaches((list) =>
        list.map((row) =>
          row.id === task.id
            ? { ...row, status: nextStatus, completed_at: nextCompletedAt }
            : row,
        ),
      );
      return { prevDomain, prevAll, wasDone: task.status === 'done' };
    },
    onError: (err, _task, context) => {
      if (context?.prevDomain !== undefined) {
        queryClient.setQueryData(domainListKey, context.prevDomain);
      }
      if (context?.prevAll !== undefined) {
        queryClient.setQueryData(allListKey, context.prevAll);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Could not update task',
        tone: 'error',
      });
    },
    onSuccess: (updated, _task, context) => {
      upsertTaskInCaches(updated);
      const becameDone = !context.wasDone;
      showToast({
        message: becameDone ? 'Task completed' : 'Task reopened',
        tone: becameDone ? 'success' : 'default',
        durationMs: 6_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const reverted = becameDone
                ? await reopenTask(updated.id)
                : await completeTask(updated.id);
              upsertTaskInCaches(reverted);
              void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Undo failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  const deferTaskMutation = useMutation({
    mutationFn: (task: Task) => deferTask(task.id, { days: 1 }),
    onMutate: async (task) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all });
      const prevDomain = queryClient.getQueryData<Task[]>(domainListKey);
      const prevAll = queryClient.getQueryData<Task[]>(allListKey);
      const prevDueDate = task.due_date;
      const base = prevDueDate !== null && prevDueDate >= todayStr ? prevDueDate : todayStr;
      const nextDueDate = addDaysToDateStr(base, 1);

      patchTaskCaches((list) =>
        list.map((row) => (row.id === task.id ? { ...row, due_date: nextDueDate } : row)),
      );
      return { prevDomain, prevAll, prevDueDate };
    },
    onError: (err, _task, context) => {
      if (context?.prevDomain !== undefined) {
        queryClient.setQueryData(domainListKey, context.prevDomain);
      }
      if (context?.prevAll !== undefined) {
        queryClient.setQueryData(allListKey, context.prevAll);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Could not defer task',
        tone: 'error',
      });
    },
    onSuccess: (updated, _task, context) => {
      upsertTaskInCaches(updated);
      const prevDueDate = context.prevDueDate;
      showToast({
        message: 'Deferred to tomorrow',
        tone: 'warning',
        durationMs: 6_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const reverted = await updateTask(updated.id, { due_date: prevDueDate });
              upsertTaskInCaches(reverted);
              void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Undo failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  const editTaskMutation = useMutation({
    mutationFn: ({ taskId, input }: { readonly taskId: string; readonly input: TaskUpdateInput }) =>
      updateTask(taskId, input),
    onSuccess: (updated) => {
      upsertTaskInCaches(updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: 'Task updated', tone: 'success', durationMs: 2_200 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Could not update task',
        tone: 'error',
      });
    },
  });

  const archiveTaskMutation = useMutation({
    mutationFn: (task: Task) => archiveTask(task.id),
    onMutate: async (task) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all });
      const prevDomain = queryClient.getQueryData<Task[]>(domainListKey);
      const prevAll = queryClient.getQueryData<Task[]>(allListKey);
      patchTaskCaches((list) => list.filter((row) => row.id !== task.id));
      return { prevDomain, prevAll };
    },
    onError: (err, _task, context) => {
      if (context?.prevDomain !== undefined) {
        queryClient.setQueryData(domainListKey, context.prevDomain);
      }
      if (context?.prevAll !== undefined) {
        queryClient.setQueryData(allListKey, context.prevAll);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Could not archive task',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      showToast({
        message: 'Task moved to Trash',
        durationMs: 7_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await restoreTask(archived.id);
              void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Restore failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  return {
    createTask: createTaskMutation,
    toggleTask: toggleTaskMutation,
    deferTask: deferTaskMutation,
    editTask: editTaskMutation,
    archiveTask: archiveTaskMutation,
  };
}

export function useDomainTrackers(domainId: string | undefined) {
  const safeId = domainId ?? '';
  return useQuery({
    queryKey: queryKeys.trackers.byDomain(safeId, false),
    queryFn: ({ signal }) => fetchDomainTrackers(safeId, false, signal),
    enabled: safeId.length > 0,
    staleTime: 30_000,
  });
}

export function useTrackerEntries(trackerId: string, limit = 60) {
  return useQuery({
    queryKey: queryKeys.trackers.entries(trackerId, limit),
    queryFn: ({ signal }) => fetchTrackerEntries(trackerId, limit, signal),
    staleTime: 20_000,
  });
}

export function useTrackerMutations(domainId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const listKey = queryKeys.trackers.byDomain(domainId, false);

  const createTrackerMutation = useMutation({
    mutationFn: (input: TrackerCreateInput) => createTracker(domainId, input),
    onSuccess: (created) => {
      queryClient.setQueryData<Tracker[]>(listKey, (current) =>
        current !== undefined ? [...current, created] : [created],
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: `Created tracker "${created.name}"`, tone: 'success', durationMs: 2_400 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to create tracker',
        tone: 'error',
      });
    },
  });

  const updateTrackerMutation = useMutation({
    mutationFn: ({ trackerId, input }: { readonly trackerId: string; readonly input: TrackerUpdateInput }) =>
      updateTracker(trackerId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData<Tracker[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: `Updated "${updated.name}"`, tone: 'success', durationMs: 2_200 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update tracker',
        tone: 'error',
      });
    },
  });

  const archiveTrackerMutation = useMutation({
    mutationFn: (tracker: Tracker) => archiveTracker(tracker.id),
    onMutate: async (tracker) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.trackers.byDomain(domainId, false) });
      const previous = queryClient.getQueryData<Tracker[]>(listKey);
      if (previous !== undefined) {
        queryClient.setQueryData<Tracker[]>(
          listKey,
          previous.filter((row) => row.id !== tracker.id),
        );
      }
      return { previous };
    },
    onError: (err, _tracker, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(listKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Unable to archive tracker',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      showToast({
        message: `Archived "${archived.name}"`,
        durationMs: 7_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await restoreTracker(archived.id);
              void queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Restore failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  const logEntryMutation = useMutation({
    mutationFn: (variables: {
      readonly trackerId: string;
      readonly trackerName: string;
      readonly input: TrackerEntryCreateInput;
    }) => createTrackerEntry(variables.trackerId, variables.input),
    onSuccess: (_entry, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Logged "${variables.trackerName}"`,
        tone: 'success',
        durationMs: 2_000,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to log entry',
        tone: 'error',
      });
    },
  });

  return {
    createTracker: createTrackerMutation,
    updateTracker: updateTrackerMutation,
    archiveTracker: archiveTrackerMutation,
    logEntry: logEntryMutation,
  };
}

export function useDomainGoals(domainId: string | undefined) {
  const safeId = domainId ?? '';
  return useQuery({
    queryKey: queryKeys.goals.list({ domain_id: safeId, archived: false }),
    queryFn: ({ signal }) => fetchGoals({ domain_id: safeId, archived: false }, signal),
    enabled: safeId.length > 0,
    staleTime: 20_000,
  });
}

export function useGoalMutations(domainId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const listKey = queryKeys.goals.list({ domain_id: domainId, archived: false });

  const createGoalMutation = useMutation({
    mutationFn: (input: GoalCreateInput) => createGoal(input),
    onSuccess: (created) => {
      queryClient.setQueryData<Goal[]>(listKey, (current) =>
        current !== undefined ? [...current, created] : [created],
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.goals.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: `Added goal "${created.title}"`, tone: 'success', durationMs: 2_400 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to create goal',
        tone: 'error',
      });
    },
  });

  const updateGoalMutation = useMutation({
    mutationFn: ({ goalId, input }: { readonly goalId: string; readonly input: GoalUpdateInput }) =>
      updateGoal(goalId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData<Goal[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.goals.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: 'Goal updated', tone: 'success', durationMs: 2_000 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update goal',
        tone: 'error',
      });
    },
  });

  const toggleGoalCompleteMutation = useMutation({
    mutationFn: (goal: Goal) =>
      goal.status === 'completed'
        ? updateGoal(goal.id, { status: 'active' })
        : completeGoal(goal.id),
    onSuccess: (updated, goal) => {
      queryClient.setQueryData<Goal[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.goals.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      const becameCompleted = goal.status !== 'completed';
      showToast({
        message: becameCompleted ? 'Goal completed' : 'Goal reopened',
        tone: becameCompleted ? 'success' : 'default',
        durationMs: 6_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const reverted = becameCompleted
                ? await updateGoal(updated.id, { status: goal.status })
                : await completeGoal(updated.id);
              queryClient.setQueryData<Goal[]>(listKey, (current) =>
                current?.map((row) => (row.id === reverted.id ? reverted : row)),
              );
              void queryClient.invalidateQueries({ queryKey: queryKeys.goals.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Undo failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update goal status',
        tone: 'error',
      });
    },
  });

  const archiveGoalMutation = useMutation({
    mutationFn: (goal: Goal) => archiveGoal(goal.id),
    onMutate: async (goal) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.goals.list({ domain_id: domainId, archived: false }) });
      const previous = queryClient.getQueryData<Goal[]>(listKey);
      if (previous !== undefined) {
        queryClient.setQueryData<Goal[]>(
          listKey,
          previous.filter((row) => row.id !== goal.id),
        );
      }
      return { previous };
    },
    onError: (err, _goal, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(listKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Unable to archive goal',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      showToast({
        message: 'Goal moved to Trash',
        durationMs: 7_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await restoreGoal(archived.id);
              void queryClient.invalidateQueries({ queryKey: queryKeys.goals.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (revertErr) {
              showToast({
                message: revertErr instanceof Error ? revertErr.message : 'Restore failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.goals.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  return {
    createGoal: createGoalMutation,
    updateGoal: updateGoalMutation,
    toggleGoalComplete: toggleGoalCompleteMutation,
    archiveGoal: archiveGoalMutation,
  };
}

export function useDomainPipelineItems(domainId: string | undefined) {
  const safeId = domainId ?? '';
  return useQuery({
    queryKey: queryKeys.pipelineItems.list({ domain_id: safeId, archived: false }),
    queryFn: ({ signal }) => fetchPipelineItems({ domain_id: safeId, archived: false }, signal),
    enabled: safeId.length > 0,
    staleTime: 60_000,
  });
}
