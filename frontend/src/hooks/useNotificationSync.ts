import { App as CapApp } from '@capacitor/app';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { useEffect } from 'react';
import { fetchUpcomingBlocks } from '../api/schedule';
import { SCHEDULE_BLOCKS_CHANGED_EVENT } from '../lib/constants';
import { addDaysToDateStr, buildIsoInTimezone, getTodayStr } from '../lib/date';
import { isNative } from '../lib/platform';

const NOTIF_ID_MIN = 10_000;
const NOTIF_ID_MOD = 2_147_400_000;
const DEFAULT_TZ = 'Asia/Kolkata';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'web';

export interface NotificationSyncResult {
  readonly scheduled: number;
  readonly cancelled: number;
  readonly permission: NotificationPermissionState;
}

export function emitScheduleBlocksChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SCHEDULE_BLOCKS_CHANGED_EVENT));
}

function notifId(blockId: string, occurrenceDate: string): number {
  let h = 0;
  const s = `${blockId}|${occurrenceDate}`;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return NOTIF_ID_MIN + ((h >>> 1) % NOTIF_ID_MOD);
}

function normalizePermission(raw: string | undefined): NotificationPermissionState {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  return 'prompt';
}

export async function checkNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNative) return 'web';
  try {
    const status = await LocalNotifications.checkPermissions();
    return normalizePermission(status.display);
  } catch {
    return 'prompt';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNative) return 'web';
  try {
    const status = await LocalNotifications.requestPermissions();
    return normalizePermission(status.display);
  } catch {
    return 'denied';
  }
}

let inFlightSync: Promise<NotificationSyncResult> | null = null;
let pendingRerun = false;
let lastKnownTimeZone = DEFAULT_TZ;

async function runSyncOnce(timeZone: string, promptIfNeeded: boolean): Promise<NotificationSyncResult> {
  if (!isNative) {
    return { scheduled: 0, cancelled: 0, permission: 'web' };
  }

  let perm = await checkNotificationPermission();
  if (perm !== 'granted') {
    if (!promptIfNeeded) {
      return { scheduled: 0, cancelled: 0, permission: perm };
    }
    perm = await requestNotificationPermission();
    if (perm !== 'granted') {
      return { scheduled: 0, cancelled: 0, permission: perm };
    }
  }

  const upcoming = await fetchUpcomingBlocks(14);
  const nowMs = Date.now();
  const desired = new Map<number, LocalNotificationSchema>();

  for (const occ of upcoming) {
    if (occ.reminder_mins_before === null) continue;
    const startIso = buildIsoInTimezone(occ.occurrence_date, occ.start_time.slice(0, 5), timeZone);
    const startMs = Date.parse(startIso);
    if (Number.isNaN(startMs)) continue;
    const fireMs = startMs - occ.reminder_mins_before * 60_000;
    if (fireMs <= nowMs) continue;

    const id = notifId(occ.id, occ.occurrence_date);
    const locationSuffix =
      occ.location_or_link !== null && occ.location_or_link.trim().length > 0
        ? ` · ${occ.location_or_link.trim()}`
        : '';
    const leadText =
      occ.reminder_mins_before === 0
        ? 'Starting now'
        : occ.block_type === 'lecture'
          ? `Lecture in ${String(occ.reminder_mins_before)}m${locationSuffix}`
          : occ.block_type === 'exam'
            ? `Exam in ${String(occ.reminder_mins_before)}m${locationSuffix}`
            : `Starts in ${String(occ.reminder_mins_before)}m${locationSuffix}`;

    desired.set(id, {
      id,
      title: occ.title,
      body: leadText,
      schedule: { at: new Date(fireMs), allowWhileIdle: true },
      extra: { block_id: occ.id, occurrence_date: occ.occurrence_date },
    });
  }

  const pending = await LocalNotifications.getPending();
  const toCancel = pending.notifications
    .filter((n) => n.id >= NOTIF_ID_MIN && !desired.has(n.id))
    .map((n) => ({ id: n.id }));

  if (toCancel.length > 0) {
    await LocalNotifications.cancel({ notifications: toCancel });
  }
  if (desired.size > 0) {
    await LocalNotifications.schedule({ notifications: Array.from(desired.values()) });
  }

  return {
    scheduled: desired.size,
    cancelled: toCancel.length,
    permission: 'granted',
  };
}

export async function syncNotifications(options?: {
  readonly timeZone?: string | undefined;
  readonly promptIfNeeded?: boolean | undefined;
}): Promise<NotificationSyncResult> {
  if (!isNative) {
    return { scheduled: 0, cancelled: 0, permission: 'web' };
  }

  const tz = options?.timeZone ?? lastKnownTimeZone;
  lastKnownTimeZone = tz;
  const promptIfNeeded = options?.promptIfNeeded ?? true;

  if (inFlightSync !== null) {
    pendingRerun = true;
    return inFlightSync;
  }

  const promise = (async (): Promise<NotificationSyncResult> => {
    let result: NotificationSyncResult = { scheduled: 0, cancelled: 0, permission: 'prompt' };
    try {
      result = await runSyncOnce(tz, promptIfNeeded);
    } finally {
      inFlightSync = null;
      if (pendingRerun) {
        pendingRerun = false;
        void syncNotifications({ timeZone: lastKnownTimeZone, promptIfNeeded: false });
      }
    }
    return result;
  })();

  inFlightSync = promise;
  return promise;
}

function msUntilNextLocalMidnight(timeZone: string): number {
  const todayStr = getTodayStr(timeZone);
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const nextMidnightMs = Date.parse(buildIsoInTimezone(tomorrowStr, '00:00', timeZone));
  if (Number.isNaN(nextMidnightMs)) return 6 * 60 * 60_000;
  // Add 5s buffer so date rollover has definitely settled
  return Math.max(60_000, nextMidnightMs - Date.now() + 5_000);
}

/**
 * Mounts all deterministic 14-day local notification sync triggers (07 §2):
 * 1. Manual schedule_block mutations (via SCHEDULE_BLOCKS_CHANGED_EVENT)
 * 2. AI Diff Drawer commit with schedule_blocks_changed (via SCHEDULE_BLOCKS_CHANGED_EVENT)
 * 3. App cold start
 * 4. App resume from background
 * 5. Local midnight rollover timer
 * 6. Manual re-sync button / reminder change in Settings (calls syncNotifications directly or emits event)
 */
export function useNotificationSync(timeZone: string): void {
  useEffect(() => {
    lastKnownTimeZone = timeZone;
    if (!isNative) return;

    // Trigger 3: Cold start sync (prompt only if permission hasn't been denied yet)
    void syncNotifications({ timeZone, promptIfNeeded: true }).catch(() => {
      /* ignore transient offline startup failure; next trigger will retry */
    });

    // Triggers 1 & 2 (& Settings reminder edits): event-driven sync
    const handleScheduleChanged = (): void => {
      void syncNotifications({ timeZone, promptIfNeeded: false }).catch(() => {
        /* ignore offline mutation sync error; resume/manual will reconcile */
      });
    };
    window.addEventListener(SCHEDULE_BLOCKS_CHANGED_EVENT, handleScheduleChanged);

    // Trigger 4: App resume from background
    let active = true;
    let resumeHandle: { remove: () => Promise<void> } | null = null;
    const attachResume = async (): Promise<void> => {
      try {
        const listener = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            void syncNotifications({ timeZone, promptIfNeeded: false }).catch(() => {
              /* ignore offline resume failure */
            });
          }
        });
        if (active) {
          resumeHandle = listener;
        } else {
          void listener.remove();
        }
      } catch {
        /* ignore listener errors */
      }
    };
    void attachResume();

    // Trigger 5: Local midnight rollover keeps the 14-day horizon sliding
    let midnightTimer: number | null = null;
    const scheduleMidnightTimer = (): void => {
      midnightTimer = window.setTimeout(() => {
        void syncNotifications({ timeZone, promptIfNeeded: false }).catch(() => {
          /* ignore offline midnight failure */
        });
        if (active) scheduleMidnightTimer();
      }, msUntilNextLocalMidnight(timeZone));
    };
    scheduleMidnightTimer();

    return () => {
      active = false;
      window.removeEventListener(SCHEDULE_BLOCKS_CHANGED_EVENT, handleScheduleChanged);
      if (resumeHandle !== null) {
        void resumeHandle.remove();
      }
      if (midnightTimer !== null) {
        window.clearTimeout(midnightTimer);
      }
    };
  }, [timeZone]);
}
