import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archivePipelineItem,
  createPipelineItem,
  fetchPipelineItems,
  restorePipelineItem,
  updatePipelineItem,
  type PipelineItemCreateInput,
  type PipelineItemUpdateInput,
} from '../api/pipeline';
import { queryKeys } from '../api/queryKeys';
import {
  archiveScheduleBlock,
  createScheduleBlock,
  fetchScheduleBlocks,
  restoreScheduleBlock,
  updateScheduleBlock,
  type ScheduleBlockCreateInput,
  type ScheduleBlockUpdateInput,
} from '../api/schedule';
import type { PipelineItem, ScheduleBlock } from '../types/api';
import { useToast } from './toastContext';
import { emitScheduleBlocksChanged } from './useNotificationSync';

export function useAllPipelineItems() {
  return useQuery({
    queryKey: queryKeys.pipelineItems.list({ archived: false }),
    queryFn: ({ signal }) => fetchPipelineItems({ archived: false }, signal),
    staleTime: 30_000,
  });
}

export function usePipelineMutations(domainId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const domainListKey = queryKeys.pipelineItems.list({ domain_id: domainId, archived: false });

  const createMutation = useMutation({
    mutationFn: (input: PipelineItemCreateInput) => createPipelineItem(input),
    onSuccess: (created) => {
      queryClient.setQueryData<PipelineItem[]>(domainListKey, (current) =>
        current !== undefined ? [created, ...current] : [created],
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Added "${created.organization} — ${created.title}"`,
        tone: 'success',
        durationMs: 2_400,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to add pipeline item',
        tone: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      itemId,
      input,
    }: {
      readonly itemId: string;
      readonly input: PipelineItemUpdateInput;
    }) => updatePipelineItem(itemId, input),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: domainListKey });
      const previous = queryClient.getQueryData<PipelineItem[]>(domainListKey);
      if (previous !== undefined && variables.input.stage !== undefined) {
        const nextStage = variables.input.stage;
        queryClient.setQueryData<PipelineItem[]>(
          domainListKey,
          previous.map((item) =>
            item.id === variables.itemId ? { ...item, stage: nextStage } : item,
          ),
        );
      }
      return { previous };
    },
    onError: (err, _variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(domainListKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update pipeline item',
        tone: 'error',
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<PipelineItem[]>(domainListKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({ message: 'Pipeline item updated', tone: 'success', durationMs: 2_200 });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (item: PipelineItem) => archivePipelineItem(item.id),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: domainListKey });
      const previous = queryClient.getQueryData<PipelineItem[]>(domainListKey);
      if (previous !== undefined) {
        queryClient.setQueryData<PipelineItem[]>(
          domainListKey,
          previous.filter((row) => row.id !== item.id),
        );
      }
      return { previous };
    },
    onError: (err, _item, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(domainListKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Unable to archive pipeline item',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      showToast({
        message: `Archived "${archived.organization}"`,
        durationMs: 7_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await restorePipelineItem(archived.id);
              void queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all });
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
      void queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
    },
  });

  return {
    createItem: createMutation,
    updateItem: updateMutation,
    archiveItem: archiveMutation,
  };
}

export function useScheduleBlocks() {
  return useQuery({
    queryKey: queryKeys.scheduleBlocks.list({ archived: false }),
    queryFn: ({ signal }) => fetchScheduleBlocks({ archived: false }, signal),
    staleTime: 20_000,
  });
}

export function useScheduleBlockMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const listKey = queryKeys.scheduleBlocks.list({ archived: false });

  const createMutation = useMutation({
    mutationFn: (input: ScheduleBlockCreateInput) => createScheduleBlock(input),
    onSuccess: (created) => {
      queryClient.setQueryData<ScheduleBlock[]>(listKey, (current) =>
        current !== undefined ? [...current, created] : [created],
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      emitScheduleBlocksChanged();
      showToast({ message: `Added "${created.title}"`, tone: 'success', durationMs: 2_400 });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to create block',
        tone: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (variables: {
      readonly blockId: string;
      readonly input: ScheduleBlockUpdateInput;
      readonly toastMessage?: string | undefined;
    }) => updateScheduleBlock(variables.blockId, variables.input),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData<ScheduleBlock[]>(listKey, (current) =>
        current?.map((row) => (row.id === updated.id ? updated : row)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      emitScheduleBlocksChanged();
      showToast({
        message: variables.toastMessage ?? 'Schedule block updated',
        tone: 'success',
        durationMs: 2_200,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to update block',
        tone: 'error',
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (block: ScheduleBlock) => archiveScheduleBlock(block.id),
    onMutate: async (block) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const previous = queryClient.getQueryData<ScheduleBlock[]>(listKey);
      if (previous !== undefined) {
        queryClient.setQueryData<ScheduleBlock[]>(
          listKey,
          previous.filter((row) => row.id !== block.id),
        );
      }
      return { previous };
    },
    onError: (err, _block, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(listKey, context.previous);
      }
      showToast({
        message: err instanceof Error ? err.message : 'Unable to archive block',
        tone: 'error',
      });
    },
    onSuccess: (archived) => {
      showToast({
        message: `Archived "${archived.title}"`,
        durationMs: 7_000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await restoreScheduleBlock(archived.id);
              void queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
              emitScheduleBlocksChanged();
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
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      emitScheduleBlocksChanged();
    },
  });

  return {
    createBlock: createMutation,
    updateBlock: updateMutation,
    archiveBlock: archiveMutation,
  };
}
