import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { commitActions, parseAudioCommand, parseTextCommand } from '../../api/ai';
import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import {
  AiCommandContext,
  type CommandInputMode,
  type OpenAiCommandOptions,
} from '../../hooks/aiCommandContext';
import { useToast } from '../../hooks/toastContext';
import { emitScheduleBlocksChanged } from '../../hooks/useNotificationSync';
import type { RecordedAudio } from '../../hooks/useVoiceRecorder';
import { hapticSuccess } from '../../mobile/haptics';
import type { AiAction, AiParseResponse } from '../../types/api';
import { DiffConfirmationDrawer } from './DiffConfirmationDrawer';
import { VoiceCaptureSheet } from './VoiceCaptureSheet';

function isTypingOrInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
    return true;
  }
  if (target.isContentEditable || target.closest('[contenteditable="true"]') !== null) {
    return true;
  }
  const role = target.getAttribute('role');
  return role === 'button' || role === 'checkbox' || role === 'tab' || role === 'menuitem';
}

function buildPayloadForCommit(action: AiAction): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...action.new_values };
  // complete_task schema expects only action_type + task_id (UI preview adds status='done')
  if (action.action_type === 'complete_task') {
    return {
      action_type: 'complete_task',
      task_id: payload.task_id,
    };
  }
  return payload;
}

export function AiCommandProvider({ children }: { readonly children: ReactNode }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<CommandInputMode>('voice');
  const [contextHint, setContextHint] = useState<string | undefined>(undefined);

  const [isParsing, setIsParsing] = useState(false);
  const [isSlowParse, setIsSlowParse] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [emptyTranscript, setEmptyTranscript] = useState<string | null>(null);
  const [emptyWarnings, setEmptyWarnings] = useState<readonly string[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [modelUsed, setModelUsed] = useState('');
  const [warnings, setWarnings] = useState<readonly string[]>([]);
  const [actions, setActions] = useState<AiAction[]>([]);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [isCommitting, setIsCommitting] = useState(false);
  const [isReparsing, setIsReparsing] = useState(false);

  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownRemainingSecs, setCooldownRemainingSecs] = useState<number>(0);

  const slowTimerRef = useRef<number | null>(null);

  // Cooldown tick
  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownRemainingSecs(0);
      return;
    }
    const update = (): void => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownRemainingSecs(rem);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => {
      window.clearInterval(id);
    };
  }, [cooldownUntil]);

  const beginSlowTimer = useCallback((): void => {
    if (slowTimerRef.current !== null) window.clearTimeout(slowTimerRef.current);
    setIsSlowParse(false);
    slowTimerRef.current = window.setTimeout(() => {
      setIsSlowParse(true);
    }, 1_500);
  }, []);

  const endSlowTimer = useCallback((): void => {
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    setIsSlowParse(false);
  }, []);

  useEffect(() => endSlowTimer, [endSlowTimer]);

  const handleParseFailure = useCallback(
    (err: unknown): void => {
      if (err instanceof ApiError && err.status === 429) {
        setCooldownUntil(Date.now() + 60_000);
        const msg = 'AI quota cooling down — try in a minute';
        setParseError(msg);
        showToast({ message: msg, tone: 'warning', durationMs: 4_500 });
        return;
      }
      const message =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'Could not parse command. Please try again.';
      setParseError(message);
    },
    [showToast],
  );

  const openCommand = useCallback(
    (options?: OpenAiCommandOptions): void => {
      if (drawerOpen) return;
      const requestedMode: CommandInputMode = options?.mode ?? 'voice';
      if (requestedMode === 'voice' && cooldownUntil > Date.now()) {
        showToast({
          message: 'AI quota cooling down — try in a minute',
          tone: 'warning',
          durationMs: 3_500,
        });
      }
      setParseError(null);
      setEmptyTranscript(null);
      setEmptyWarnings([]);
      setContextHint(options?.contextHint);
      setSheetMode(requestedMode);
      setSheetOpen(true);
    },
    [cooldownUntil, drawerOpen, showToast],
  );

  // Global keyboard shortcuts: Cmd/Ctrl+K opens command sheet, Space opens voice when idle
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      // Cmd/Ctrl+K opens command sheet
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
        if (sheetOpen || drawerOpen) return;
        event.preventDefault();
        openCommand({ mode: 'voice' });
        return;
      }

      // Space opens voice when not typing or focusing an interactive control
      if (
        event.code === 'Space' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        if (sheetOpen || drawerOpen) return;
        if (document.querySelector('[role="dialog"]') !== null) return;
        if (isTypingOrInteractiveTarget(event.target)) return;
        event.preventDefault();
        openCommand({ mode: 'voice' });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen, openCommand, sheetOpen]);

  const applyParseResult = useCallback((result: AiParseResponse): void => {
    if (result.actions.length === 0) {
      setEmptyTranscript(result.transcript);
      setEmptyWarnings(result.warnings);
      return;
    }
    setSheetOpen(false);
    setTranscript(result.transcript);
    setModelUsed(result.model_used);
    setWarnings(result.warnings);
    setActions(result.actions);
    setRowErrors({});
    setDrawerOpen(true);
  }, []);

  const handleSubmitText = useCallback(
    async (text: string): Promise<void> => {
      setIsParsing(true);
      setParseError(null);
      setEmptyTranscript(null);
      setEmptyWarnings([]);
      beginSlowTimer();
      try {
        const result = await parseTextCommand(text);
        applyParseResult(result);
      } catch (err) {
        handleParseFailure(err);
      } finally {
        endSlowTimer();
        setIsParsing(false);
      }
    },
    [applyParseResult, beginSlowTimer, endSlowTimer, handleParseFailure],
  );

  const handleSubmitAudio = useCallback(
    async (audio: RecordedAudio): Promise<void> => {
      setIsParsing(true);
      setParseError(null);
      setEmptyTranscript(null);
      setEmptyWarnings([]);
      beginSlowTimer();
      try {
        const result = await parseAudioCommand({
          audio: audio.blob,
          mimeType: audio.mimeType,
          durationSecs: audio.durationSecs,
        });
        applyParseResult(result);
      } catch (err) {
        handleParseFailure(err);
      } finally {
        endSlowTimer();
        setIsParsing(false);
      }
    },
    [applyParseResult, beginSlowTimer, endSlowTimer, handleParseFailure],
  );

  const handleReparse = useCallback(
    async (editedText: string): Promise<void> => {
      setIsReparsing(true);
      beginSlowTimer();
      try {
        const result = await parseTextCommand(editedText);
        if (result.actions.length === 0) {
          setWarnings(result.warnings.length > 0 ? result.warnings : ['No actionable changes found.']);
          setActions([]);
          setTranscript(result.transcript);
          setModelUsed(result.model_used);
          setDrawerOpen(false);
          setSheetMode('text');
          setEmptyTranscript(result.transcript);
          setEmptyWarnings(result.warnings);
          setSheetOpen(true);
          return;
        }
        setTranscript(result.transcript);
        setModelUsed(result.model_used);
        setWarnings(result.warnings);
        setActions(result.actions);
        setRowErrors({});
      } catch (err) {
        handleParseFailure(err);
        showToast({
          message: err instanceof Error ? err.message : 'Failed to re-parse command.',
          tone: 'error',
        });
      } finally {
        endSlowTimer();
        setIsReparsing(false);
      }
    },
    [beginSlowTimer, endSlowTimer, handleParseFailure, showToast],
  );

  const handleUpdateAction = useCallback((id: string, patch: Record<string, unknown>): void => {
    setActions((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const merged: Record<string, unknown> = {};
        for (const [k, v] of Object.entries({ ...item.new_values, ...patch })) {
          if (v !== undefined) {
            merged[k] = v;
          }
        }
        return { ...item, new_values: merged };
      }),
    );
  }, []);

  const invalidateAffectedCaches = useCallback(
    async (appliedActionTypes: readonly string[], hadRemove: boolean): Promise<void> => {
      const invalidations: Promise<void>[] = [
        queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
      ];
      const hasAny = (substrs: readonly string[]): boolean =>
        appliedActionTypes.some((t) => substrs.some((s) => t.includes(s)));

      if (hasAny(['domain'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.domains.all }));
      }
      if (hasAny(['tracker'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all }));
      }
      if (hasAny(['goal'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.goals.all }));
      }
      if (hasAny(['task'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }));
      }
      if (hasAny(['schedule_block', 'reschedule_block'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all }));
      }
      if (hasAny(['time_session'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.timeSessions.all }));
      }
      if (hasAny(['pipeline_item'])) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all }));
      }
      if (hadRemove) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.trash }));
      }
      await Promise.all(invalidations);
    },
    [queryClient],
  );

  const handleCommit = useCallback(
    async (selectedIds: readonly string[]): Promise<void> => {
      const selectedSet = new Set(selectedIds);
      const toCommit = actions.filter((a) => selectedSet.has(a.id));
      if (toCommit.length === 0) return;

      const skippedCount = actions.length - toCommit.length;
      setIsCommitting(true);
      try {
        const response = await commitActions(
          toCommit.map((action) => ({
            id: action.id,
            action: buildPayloadForCommit(action),
          })),
        );

        const okIds = new Set<string>();
        const nextErrors: Record<string, string> = {};
        const appliedTypes: string[] = [];
        let hadRemove = false;

        for (const res of response.results) {
          const orig = toCommit.find((a) => a.id === res.id);
          if (res.ok) {
            okIds.add(res.id);
            if (orig !== undefined) {
              appliedTypes.push(orig.action_type);
              if (orig.verb === 'REMOVE') hadRemove = true;
            }
          } else {
            nextErrors[res.id] = res.error ?? 'Failed to apply';
          }
        }

        if (okIds.size > 0) {
          hapticSuccess();
          await invalidateAffectedCaches(appliedTypes, hadRemove);
        }

        // Trigger Capacitor 14-day Notification Sync Engine
        if (response.schedule_blocks_changed) {
          emitScheduleBlocksChanged();
        }

        if (response.failed === 0) {
          setDrawerOpen(false);
          setActions([]);
          setRowErrors({});
          const summaryParts = [
            `Applied ${String(response.applied)} ${response.applied === 1 ? 'change' : 'changes'}`,
          ];
          if (skippedCount > 0) summaryParts.push(`${String(skippedCount)} skipped`);
          if (response.schedule_blocks_changed) summaryParts.push('schedule updated');
          showToast({
            message: summaryParts.join(' · '),
            tone: 'success',
            durationMs: 3_600,
          });
        } else {
          // Keep failed rows open with inline error + Retry
          setActions((prev) => prev.filter((a) => !okIds.has(a.id)));
          setRowErrors(nextErrors);
          showToast({
            message: `Applied ${String(response.applied)}, ${String(response.failed)} failed — review errors below.`,
            tone: 'warning',
            durationMs: 4_500,
          });
        }
      } catch (err) {
        showToast({
          message: err instanceof Error ? err.message : 'Commit failed. Please try again.',
          tone: 'error',
          durationMs: 4_500,
        });
      } finally {
        setIsCommitting(false);
      }
    },
    [actions, invalidateAffectedCaches, showToast],
  );

  const contextValue = useMemo(
    () => ({
      openCommand,
      cooldownRemainingSecs,
      isAiBusy: isParsing || isCommitting || isReparsing,
    }),
    [openCommand, cooldownRemainingSecs, isParsing, isCommitting, isReparsing],
  );

  return (
    <AiCommandContext.Provider value={contextValue}>
      {children}

      <VoiceCaptureSheet
        open={sheetOpen}
        initialMode={sheetMode}
        contextHint={contextHint}
        isParsing={isParsing}
        isSlowParse={isSlowParse}
        parseError={parseError}
        emptyResultTranscript={emptyTranscript}
        emptyResultWarnings={emptyWarnings}
        cooldownRemainingSecs={cooldownRemainingSecs}
        onClose={() => {
          setSheetOpen(false);
          setParseError(null);
        }}
        onSubmitText={(txt) => {
          void handleSubmitText(txt);
        }}
        onSubmitAudio={(audio) => {
          void handleSubmitAudio(audio);
        }}
        onClearFeedback={() => {
          setParseError(null);
          setEmptyTranscript(null);
          setEmptyWarnings([]);
        }}
      />

      <DiffConfirmationDrawer
        open={drawerOpen}
        transcript={transcript}
        modelUsed={modelUsed}
        warnings={warnings}
        actions={actions}
        rowErrors={rowErrors}
        isCommitting={isCommitting}
        isReparsing={isReparsing}
        onUpdateAction={handleUpdateAction}
        onReparse={(edited) => {
          void handleReparse(edited);
        }}
        onCommit={(ids) => {
          void handleCommit(ids);
        }}
        onClose={() => {
          setDrawerOpen(false);
          setRowErrors({});
        }}
      />
    </AiCommandContext.Provider>
  );
}
