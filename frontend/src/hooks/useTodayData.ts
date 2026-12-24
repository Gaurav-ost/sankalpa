import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchTodayCheckin, upsertCheckin, type DailyCheckinUpsertInput } from '../api/checkins';
import { fetchGoals } from '../api/goals';
import { queryKeys } from '../api/queryKeys';
import { fetchUpcomingBlocks } from '../api/schedule';
import { archiveTimeSession, fetchTimeSessions, restoreTimeSession } from '../api/sessions';
import { fetchSettings } from '../api/settings';
import {
  archiveTask,
  completeTask,
  deferTask,
  fetchTasks,
  reopenTask,
  restoreTask,
  updateTask,
  type TaskUpdateInput,
} from '../api/tasks';
import { addDaysToDateStr } from '../lib/date';
import type { Task } from '../types/api';
import { useToast } from './toastContext';

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: ({ signal }) => fetchSettings(signal),
    staleTime: 5 * 60_000,
  });
}

export function useActiveTasks() {
  return useQuery({
    queryKey: queryKeys.tasks.list({ archived: false }),
    queryFn: ({ signal }) => fetchTasks({ archived: false }, signal),
    staleTime: 20_000,
  });
}

export function useTodayScheduleBlocks() {
  return useQuery({
    queryKey: queryKeys.scheduleBlocks.upcoming(1),
    queryFn: ({ signal }) => fetchUpcomingBlocks(1, signal),
    staleTime: 30_000,
  });
}

export function useTodayTimeSessions(todayStr: string) {
  return useQuery({
    queryKey: queryKeys.timeSessions.list({ from: todayStr, to: todayStr, limit: 100 }),
    queryFn: ({ signal }) => fetchTimeSessions({ from: todayStr, to: todayStr, limit: 100 }, signal),
    staleTime: 20_000,
  });
}

export function useActiveGoals() {
  return useQuery({
    queryKey: queryKeys.goals.list({ archived: false }),
    queryFn: ({ signal }) => fetchGoals({ archived: false }, signal),
    staleTime: 30_000,
  });
}

export function useTodayCheckin() {
  return useQuery({
    queryKey: queryKeys.checkins.today,
    queryFn: ({ signal }) => fetchTodayCheckin(signal),
    staleTime: 30_000,
  });
}

export function useSaveCheckinMutation() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: ({ dateStr, input }: { readonly dateStr: string; readonly input: DailyCheckinUpsertInput }) =>
      upsertCheckin(dateStr, input),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.checkins.today, saved);
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: 'Check-in saved', tone: 'success', durationMs: 2_200 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to save check-in',
        tone: 'error',
      });
    },
  });
}

export function useTaskMutations(todayStr: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const listKey = queryKeys.tasks.list({ archived: false });

  const toggleTask = useMutation({
    mutationFn: async (task: Task): Promise<Task> => {
      if (task.status === 'done') {
        return reopenTask(task.id);
      }
      return completeTask(task.id);
    },
    onMutate: async (task) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all });
      const previous = queryClient.getQueryData<Task[]>(listKey);
      const nextStatus = task.status === 'done' ? 'todo' : 'done';
      const nextCompletedAt = nextStatus === 'done' ? new Date().toISOString() : null;

      if (previous !== undefined) {
        queryClient.setQueryData<Task[]>(
          listKey,
          previous.map((row) =>
            row.id === task.id
              ? { ...row, status: nextStatus, completed_at: nextCompletedAt }
              : row,
          ),
        );
      }
      return { previous, wasDone: task.status === 'done', taskId: task.id };
    },
    onError: (err, _task, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(listKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Could not update task',
        tone: 'error',
      });
    },
    onSuccess: (updated, _task, context) => {
      queryClient.setQueryData<Task[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      const becameDone = !context.wasDone;
      showToast({
        message: becameDone ? 'Task completed' : 'Task reopened',
        tone: becameDone ? 'success' : 'default',
        durationMs: 3_500,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const reverted = becameDone ? await reopenTask(updated.id) : await completeTask(updated.id);
              queryClient.setQueryData<Task[]>(listKey, (current) =>
                current?.map((row) => (row.id === reverted.id ? reverted : row)),
              );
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
      const previous = queryClient.getQueryData<Task[]>(listKey);
      const prevDueDate = task.due_date;
      const base =
        prevDueDate !== null && prevDueDate >= todayStr ? prevDueDate : todayStr;
      const nextDueDate = addDaysToDateStr(base, 1);

      if (previous !== undefined) {
        queryClient.setQueryData<Task[]>(
          listKey,
          previous.map((row) =>
            row.id === task.id ? { ...row, due_date: nextDueDate } : row,
          ),
        );
      }
      return { previous, prevDueDate, taskId: task.id };
    },
    onError: (err, _task, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(listKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Could not defer task',
        tone: 'error',
      });
    },
    onSuccess: (updated, _task, context) => {
      queryClient.setQueryData<Task[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      const prevDueDate = context.prevDueDate;
      showToast({
        message: 'Deferred to tomorrow',
        tone: 'warning',
        durationMs: 3_500,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const reverted = await updateTask(updated.id, { due_date: prevDueDate });
              queryClient.setQueryData<Task[]>(listKey, (current) =>
                current?.map((row) => (row.id === reverted.id ? reverted : row)),
              );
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

  const archiveTaskMutation = useMutation({
    mutationFn: (task: Task) => archiveTask(task.id),
    onMutate: async (task) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all });
      const previous = queryClient.getQueryData<Task[]>(listKey);
      if (previous !== undefined) {
        queryClient.setQueryData<Task[]>(
          listKey,
          previous.filter((row) => row.id !== task.id),
        );
      }
      return { previous };
    },
    onError: (err, _task, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(listKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Could not archive task',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      showToast({
        message: 'Moved to Trash',
        durationMs: 3_500,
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

  const editTaskMutation = useMutation({
    mutationFn: ({ taskId, input }: { readonly taskId: string; readonly input: TaskUpdateInput }) =>
      updateTask(taskId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData<Task[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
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

  return {
    toggleTask,
    deferTask: deferTaskMutation,
    archiveTask: archiveTaskMutation,
    editTask: editTaskMutation,
  };
}

export function useArchiveSessionMutation() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: (sessionId: string) => archiveTimeSession(sessionId),
    onSuccess: (archived) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.timeSessions.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: 'Session moved to Trash',
        durationMs: 3_500,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await restoreTimeSession(archived.id);
              void queryClient.invalidateQueries({ queryKey: queryKeys.timeSessions.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
            } catch (err) {
              showToast({
                message: err instanceof Error ? err.message : 'Restore failed',
                tone: 'error',
              });
            }
          },
        },
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Could not archive session',
        tone: 'error',
      });
    },
  });
}
