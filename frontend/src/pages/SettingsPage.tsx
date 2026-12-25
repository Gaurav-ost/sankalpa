import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronRight,
  Download,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type SubmitEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { downloadBackupExport } from '../api/export';
import { queryKeys } from '../api/queryKeys';
import { updateSettings } from '../api/settings';
import { fetchTrash } from '../api/trash';
import { WidgetError } from '../components/pulse/WidgetError';
import { useToast } from '../hooks/toastContext';
import {
  checkNotificationPermission,
  emitScheduleBlocksChanged,
  requestNotificationPermission,
  syncNotifications,
  type NotificationPermissionState,
} from '../hooks/useNotificationSync';
import { useSettings } from '../hooks/useTodayData';
import {
  DEFAULT_DAILY_FOCUS_TARGET_MINS,
  STORAGE_KEYS,
  type AccentPreference,
  type ThemePreference,
} from '../lib/constants';
import { formatDurationMins, getSemesterProgress, getTodayStr } from '../lib/date';
import { isNative } from '../lib/platform';
import type { ShellOutletContext } from '../lib/shellContext';
import type { UserSettings } from '../types/api';

const THEME_OPTIONS: readonly { readonly value: ThemePreference; readonly label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
];

const ACCENT_OPTIONS: readonly {
  readonly value: AccentPreference;
  readonly label: string;
  readonly swatch: string;
}[] = [
  { value: 'teal', label: 'Forest Teal', swatch: '#1F9D78' },
  { value: 'amber', label: 'Signal Amber', swatch: '#E5A00D' },
];

const COMMON_TIMEZONES: readonly string[] = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Australia/Sydney',
];

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

function readStoredDailyFocusTarget(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.dailyFocusTargetMins);
    if (raw === null) return DEFAULT_DAILY_FOCUS_TARGET_MINS;
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 15 && parsed <= 720) {
      return parsed;
    }
  } catch {
    /* ignore storage failures */
  }
  return DEFAULT_DAILY_FOCUS_TARGET_MINS;
}

function writeStoredDailyFocusTarget(mins: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.dailyFocusTargetMins, String(mins));
  } catch {
    /* ignore storage failures */
  }
}

export default function SettingsPage() {
  const { themePreference, accent, setThemePreference, setAccent } =
    useOutletContext<ShellOutletContext>();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const settingsQuery = useSettings();
  const trashQuery = useQuery({
    queryKey: queryKeys.trash,
    queryFn: ({ signal }) => fetchTrash(signal),
    staleTime: 30_000,
  });

  const [semesterName, setSemesterName] = useState('M.Sc. CS — Semester II');
  const [semesterStartDate, setSemesterStartDate] = useState('');
  const [semesterExamDate, setSemesterExamDate] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [pomodoroWorkMins, setPomodoroWorkMins] = useState('25');
  const [pomodoroBreakMins, setPomodoroBreakMins] = useState('5');
  const [dailyFocusTargetMins, setDailyFocusTargetMins] = useState(() =>
    String(readStoredDailyFocusTarget()),
  );
  const [lectureReminder, setLectureReminder] = useState('15');
  const [focusReminder, setFocusReminder] = useState('5');
  const [formError, setFormError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(
    isNative ? 'prompt' : 'web',
  );
  const [isSyncingNotifs, setIsSyncingNotifs] = useState(false);
  const [lastSyncText, setLastSyncText] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const serverSettings = settingsQuery.data;

  // Hydrate editable form values whenever server settings first arrive or update cleanly
  useEffect(() => {
    if (serverSettings === undefined) return;
    setSemesterName(serverSettings.semester_name);
    setSemesterStartDate(serverSettings.semester_start_date ?? '');
    setSemesterExamDate(serverSettings.semester_exam_date ?? '');
    setTimezone(serverSettings.timezone);
    setPomodoroWorkMins(String(serverSettings.pomodoro_work_mins));
    setPomodoroBreakMins(String(serverSettings.pomodoro_break_mins));
    setLectureReminder(String(serverSettings.default_lecture_reminder));
    setFocusReminder(String(serverSettings.default_focus_reminder));
    setHydrated(true);
  }, [serverSettings]);

  // Check native notification permission on mount
  useEffect(() => {
    if (!isNative) return;
    let active = true;
    void checkNotificationPermission().then((perm) => {
      if (active) setNotifPermission(perm);
    });
    return () => {
      active = false;
    };
  }, []);

  const timezoneOptions = useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    if (timezone.trim().length > 0) set.add(timezone.trim());
    return Array.from(set);
  }, [timezone]);

  const semesterPreview = useMemo(() => {
    const start = semesterStartDate.trim() || null;
    const exam = semesterExamDate.trim() || null;
    const todayStr = getTodayStr(timezone || 'Asia/Kolkata');
    return getSemesterProgress(start, exam, todayStr);
  }, [semesterStartDate, semesterExamDate, timezone]);

  const appearanceMutation = useMutation({
    mutationFn: (payload: Pick<Partial<UserSettings>, 'theme' | 'accent'>) =>
      updateSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.settings, updated);
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to save appearance preference',
        tone: 'error',
      });
    },
  });

  const patchSettingsMutation = useMutation({
    mutationFn: (payload: Partial<UserSettings>) => updateSettings(payload),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(queryKeys.settings, updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });

      if (
        variables.default_lecture_reminder !== undefined ||
        variables.default_focus_reminder !== undefined ||
        variables.timezone !== undefined
      ) {
        emitScheduleBlocksChanged();
      }
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to save settings',
        tone: 'error',
      });
    },
  });

  const handleThemeChange = (nextTheme: ThemePreference): void => {
    setThemePreference(nextTheme);
    appearanceMutation.mutate({ theme: nextTheme });
  };

  const handleAccentChange = (nextAccent: AccentPreference): void => {
    setAccent(nextAccent);
    appearanceMutation.mutate({ accent: nextAccent });
  };

  const handleSaveForm = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmedSemester = semesterName.trim();
    if (trimmedSemester.length === 0) {
      setFormError('Semester name is required.');
      return;
    }

    const startVal = semesterStartDate.trim() || null;
    const examVal = semesterExamDate.trim() || null;
    if (startVal !== null && examVal !== null && examVal <= startVal) {
      setFormError('Semester end / exam date must be after the start date.');
      return;
    }

    const workNum = Number(pomodoroWorkMins);
    if (!Number.isInteger(workNum) || workNum < 5 || workNum > 120) {
      setFormError('Pomodoro focus length must be a whole number between 5 and 120 minutes.');
      return;
    }

    const breakNum = Number(pomodoroBreakMins);
    if (!Number.isInteger(breakNum) || breakNum < 1 || breakNum > 30) {
      setFormError('Pomodoro break length must be a whole number between 1 and 30 minutes.');
      return;
    }

    const targetNum = Number(dailyFocusTargetMins);
    if (!Number.isInteger(targetNum) || targetNum < 15 || targetNum > 720) {
      setFormError('Daily focus target must be a whole number between 15 and 720 minutes.');
      return;
    }

    const lectureNum = Number(lectureReminder);
    if (!Number.isInteger(lectureNum) || lectureNum < 0 || lectureNum > 1440) {
      setFormError('Lecture reminder lead time must be between 0 and 1440 minutes.');
      return;
    }

    const focusNum = Number(focusReminder);
    if (!Number.isInteger(focusNum) || focusNum < 0 || focusNum > 1440) {
      setFormError('Focus reminder lead time must be between 0 and 1440 minutes.');
      return;
    }

    setFormError(null);
    writeStoredDailyFocusTarget(targetNum);

    patchSettingsMutation.mutate(
      {
        semester_name: trimmedSemester,
        semester_start_date: startVal,
        semester_exam_date: examVal,
        timezone,
        pomodoro_work_mins: workNum,
        pomodoro_break_mins: breakNum,
        default_lecture_reminder: lectureNum,
        default_focus_reminder: focusNum,
      },
      {
        onSuccess: () => {
          showToast({ message: 'Settings saved', tone: 'success', durationMs: 2_400 });
        },
      },
    );
  };

  const handleRequestPermission = async (): Promise<void> => {
    const next = await requestNotificationPermission();
    setNotifPermission(next);
    if (next === 'granted') {
      showToast({ message: 'Notification permission granted', tone: 'success' });
      void handleResyncReminders();
    } else if (next === 'denied') {
      showToast({
        message: 'Notifications blocked — enable them in Android App Settings.',
        tone: 'warning',
      });
    }
  };

  const handleResyncReminders = async (): Promise<void> => {
    if (!isNative) return;
    setIsSyncingNotifs(true);
    try {
      const result = await syncNotifications({ timeZone: timezone, promptIfNeeded: true });
      setNotifPermission(result.permission);
      if (result.permission !== 'granted') {
        setLastSyncText('Permission required');
        showToast({
          message: 'Allow notifications to schedule lecture and focus alarms.',
          tone: 'warning',
        });
        return;
      }
      const summary = `Scheduled ${String(result.scheduled)} · Cancelled ${String(result.cancelled)}`;
      setLastSyncText(summary);
      showToast({
        message: `Reminders synced (${summary})`,
        tone: 'success',
        durationMs: 2_800,
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to sync reminders',
        tone: 'error',
      });
    } finally {
      setIsSyncingNotifs(false);
    }
  };

  const handleExportBackup = async (): Promise<void> => {
    setIsExporting(true);
    try {
      const todayStr = getTodayStr(timezone || 'Asia/Kolkata');
      const filename = await downloadBackupExport(todayStr);
      showToast({
        message: `Exported ${filename}`,
        tone: 'success',
        durationMs: 3_000,
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to export backup',
        tone: 'error',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const trashCount = trashQuery.data?.length ?? 0;
  const parsedTarget = Number(dailyFocusTargetMins);
  const targetPreview =
    Number.isInteger(parsedTarget) && parsedTarget >= 15 && parsedTarget <= 720
      ? formatDurationMins(parsedTarget)
      : null;

  const isFormDirty = useMemo(() => {
    if (!hydrated || serverSettings === undefined) return false;
    const storedTarget = String(readStoredDailyFocusTarget());
    return (
      semesterName.trim() !== serverSettings.semester_name ||
      (semesterStartDate.trim() || null) !== serverSettings.semester_start_date ||
      (semesterExamDate.trim() || null) !== serverSettings.semester_exam_date ||
      timezone !== serverSettings.timezone ||
      pomodoroWorkMins !== String(serverSettings.pomodoro_work_mins) ||
      pomodoroBreakMins !== String(serverSettings.pomodoro_break_mins) ||
      lectureReminder !== String(serverSettings.default_lecture_reminder) ||
      focusReminder !== String(serverSettings.default_focus_reminder) ||
      dailyFocusTargetMins !== storedTarget
    );
  }, [
    hydrated,
    serverSettings,
    semesterName,
    semesterStartDate,
    semesterExamDate,
    timezone,
    pomodoroWorkMins,
    pomodoroBreakMins,
    lectureReminder,
    focusReminder,
    dailyFocusTargetMins,
  ]);

  const permissionBadge = (): { readonly label: string; readonly bg: string; readonly fg: string } => {
    if (!isNative) {
      return {
        label: 'Web only',
        bg: 'var(--status-steady-soft)',
        fg: 'var(--status-steady-text)',
      };
    }
    switch (notifPermission) {
      case 'granted':
        return {
          label: 'Granted',
          bg: 'var(--status-growing-soft)',
          fg: 'var(--status-growing-text)',
        };
      case 'denied':
        return {
          label: 'Denied',
          bg: 'var(--status-ignored-soft)',
          fg: 'var(--status-ignored-text)',
        };
      case 'prompt':
      case 'web':
        return {
          label: 'Not granted',
          bg: 'var(--status-slipping-soft)',
          fg: 'var(--status-slipping-text)',
        };
    }
  };

  const badge = permissionBadge();

  return (
    <section className="flex flex-col gap-6">
      <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
        Settings
      </h1>

      {settingsQuery.isError ? (
        <WidgetError
          message={settingsQuery.error.message || 'Unable to load settings'}
          onRetry={() => {
            void settingsQuery.refetch();
          }}
        />
      ) : null}

      {/* Appearance Panel */}
      <div className="editorial-card rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
        <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Appearance
        </h2>
        <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
          Theme and accent preferences apply immediately and save to your profile.
        </p>

        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className={LABEL_CLS}>Theme</span>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Theme mode">
              {THEME_OPTIONS.map((option) => {
                const selected = themePreference === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      handleThemeChange(option.value);
                    }}
                    className={[
                      'tactile-press min-h-[44px] cursor-pointer rounded-[6px] border px-4 text-[13px] leading-[18px] font-medium md:min-h-[36px]',
                      selected
                        ? 'surface-border-focus bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className={LABEL_CLS}>Accent</span>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Accent color">
              {ACCENT_OPTIONS.map((option) => {
                const selected = accent === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      handleAccentChange(option.value);
                    }}
                    className={[
                      'tactile-press inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] border px-4 text-[13px] leading-[18px] font-medium md:min-h-[36px]',
                      selected
                        ? 'surface-border-focus bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    ].join(' ')}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: option.swatch }}
                    />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Settings Form: Semester, Focus Defaults, Reminders, Timezone */}
      <form
        onSubmit={handleSaveForm}
        className="editorial-card rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
      >
        {/* Semester Section */}
        <div className="border-b border-[var(--border-hairline)] p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Semester &amp; timezone
              </h2>
              <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
                Powers the top bar week pill and Schedule countdown.
              </p>
            </div>
            {semesterPreview !== null ? (
              <span className="tnum inline-flex h-7 items-center rounded-full bg-[var(--accent-soft)] px-3 text-[12px] leading-[16px] font-medium text-[var(--accent-text)]">
                Week {String(semesterPreview.currentWeek)} of {String(semesterPreview.totalWeeks)}
                {!semesterPreview.hasEnded && semesterPreview.daysLeft >= 0
                  ? ` · ${String(semesterPreview.daysLeft)}d left`
                  : ''}
              </span>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5" htmlFor="settings-semester-name">
              <span className={LABEL_CLS}>Semester name</span>
              <input
                id="settings-semester-name"
                name="semester_name"
                type="text"
                maxLength={120}
                value={semesterName}
                onChange={(e) => {
                  setSemesterName(e.target.value);
                }}
                placeholder="M.Sc. CS — Semester II"
                className={INPUT_CLS}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="settings-timezone">
              <span className={LABEL_CLS}>Timezone</span>
              <select
                id="settings-timezone"
                name="timezone"
                value={timezone}
                onChange={(e) => {
                  setTimezone(e.target.value);
                }}
                className={INPUT_CLS}
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="settings-semester-start">
              <span className={LABEL_CLS}>Start date</span>
              <input
                id="settings-semester-start"
                name="semester_start_date"
                type="date"
                value={semesterStartDate}
                onChange={(e) => {
                  setSemesterStartDate(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="settings-semester-exam">
              <span className={LABEL_CLS}>End / exam date</span>
              <input
                id="settings-semester-exam"
                name="semester_exam_date"
                type="date"
                value={semesterExamDate}
                onChange={(e) => {
                  setSemesterExamDate(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>
          </div>
        </div>

        {/* Focus Timer & Daily Target Section */}
        <div className="border-b border-[var(--border-hairline)] p-4 md:p-6">
          <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Focus timer &amp; daily target
          </h2>
          <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
            Pomodoro durations apply to the next idle timer session.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5" htmlFor="settings-pomo-work">
              <span className={LABEL_CLS}>Pomodoro focus (mins)</span>
              <input
                id="settings-pomo-work"
                name="pomodoro_work_mins"
                type="number"
                min={5}
                max={120}
                step={1}
                inputMode="numeric"
                value={pomodoroWorkMins}
                onChange={(e) => {
                  setPomodoroWorkMins(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="settings-pomo-break">
              <span className={LABEL_CLS}>Pomodoro break (mins)</span>
              <input
                id="settings-pomo-break"
                name="pomodoro_break_mins"
                type="number"
                min={1}
                max={30}
                step={1}
                inputMode="numeric"
                value={pomodoroBreakMins}
                onChange={(e) => {
                  setPomodoroBreakMins(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="settings-daily-target">
              <span className={LABEL_CLS}>
                Daily focus target (mins){targetPreview !== null ? ` · ${targetPreview}` : ''}
              </span>
              <input
                id="settings-daily-target"
                name="daily_focus_target_mins"
                type="number"
                min={15}
                max={720}
                step={5}
                inputMode="numeric"
                value={dailyFocusTargetMins}
                onChange={(e) => {
                  setDailyFocusTargetMins(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>
          </div>
          <p className="mt-2 text-[12px] leading-[16px] text-[var(--text-muted)]">
            Daily focus target is stored locally on this device.
          </p>
        </div>

        {/* Reminders Section */}
        <div className="border-b border-[var(--border-hairline)] p-4 md:p-6">
          <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Reminders
          </h2>
          <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
            Default lead times used when creating new schedule blocks or toggling bells.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5" htmlFor="settings-lecture-reminder">
              <span className={LABEL_CLS}>Default lecture reminder (mins before)</span>
              <input
                id="settings-lecture-reminder"
                name="default_lecture_reminder"
                type="number"
                min={0}
                max={1440}
                step={1}
                inputMode="numeric"
                value={lectureReminder}
                onChange={(e) => {
                  setLectureReminder(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="settings-focus-reminder">
              <span className={LABEL_CLS}>Default focus reminder (mins before)</span>
              <input
                id="settings-focus-reminder"
                name="default_focus_reminder"
                type="number"
                min={0}
                max={1440}
                step={1}
                inputMode="numeric"
                value={focusReminder}
                onChange={(e) => {
                  setFocusReminder(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Bell size={15} strokeWidth={1.75} className="text-[var(--text-secondary)]" aria-hidden="true" />
                <span className="text-[13px] leading-[18px] font-medium text-[var(--text-primary)]">
                  Android local notifications
                </span>
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] leading-[16px] font-medium"
                  style={{ backgroundColor: badge.bg, color: badge.fg }}
                >
                  {badge.label}
                </span>
              </div>
              <p className="text-[12px] leading-[16px] text-[var(--text-muted)]">
                {isNative
                  ? lastSyncText !== null
                    ? `Last sync: ${lastSyncText}`
                    : 'Deterministic 14-day alarm horizon synced automatically.'
                  : 'Exact alarm scheduling runs in the Sankalpa Android app.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isNative && notifPermission !== 'granted' ? (
                <button
                  type="button"
                  onClick={() => {
                    void handleRequestPermission();
                  }}
                  className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
                >
                  Allow notifications
                </button>
              ) : null}

              <button
                type="button"
                disabled={!isNative || isSyncingNotifs}
                onClick={() => {
                  void handleResyncReminders();
                }}
                className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-55 md:min-h-[36px]"
              >
                <RefreshCw
                  size={14}
                  strokeWidth={1.75}
                  className={isSyncingNotifs ? 'animate-spin' : undefined}
                  aria-hidden="true"
                />
                <span>{isNative ? (isSyncingNotifs ? 'Syncing…' : 'Re-sync reminders') : 'Re-sync (Web only)'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Save Footer */}
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between md:px-6 md:py-4">
          <div className="min-h-[20px]">
            {formError !== null ? (
              <p role="alert" className="text-[12px] leading-[16px]" style={{ color: 'var(--status-ignored-text)' }}>
                {formError}
              </p>
            ) : isFormDirty ? (
              <p className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
                Unsaved changes
              </p>
            ) : (
              <p className="text-[12px] leading-[16px] text-[var(--text-muted)]">
                All settings saved
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={patchSettingsMutation.isPending || !hydrated}
            className="tactile-press inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:cursor-not-allowed disabled:opacity-60 md:min-h-[36px]"
          >
            {patchSettingsMutation.isPending ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>

      {/* AI & Privacy Panel */}
      <div className="editorial-card rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
        <div className="flex items-center gap-2">
          <ShieldAlert
            size={16}
            strokeWidth={1.75}
            className="shrink-0 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
          <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            AI &amp; privacy
          </h2>
        </div>

        <p className="mt-2 text-[13px] leading-[20px] text-[var(--text-secondary)]">
          This app uses the Gemini API free tier (models{' '}
          <code className="tnum rounded-[6px] bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[12px] text-[var(--text-primary)]">
            gemini-3.8-flash
          </code>{' '}
          and{' '}
          <code className="tnum rounded-[6px] bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[12px] text-[var(--text-primary)]">
            gemini-3.5-flash-lite
          </code>
          , isolated in a dedicated Google AI Studio project). Free-tier data may be used by Google
          to improve their products — do not dictate sensitive private, financial, or medical
          information by voice or text.
        </p>

        <p className="tnum mt-3 text-[12px] leading-[16px] text-[var(--text-muted)]">
          Primary: gemini-3.8-flash · Fallback: gemini-3.5-flash-lite
        </p>
      </div>

      {/* Data Backup & Trash Panel */}
      <div className="editorial-card rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] p-4 sm:flex-row sm:items-center sm:justify-between md:px-6 md:py-4">
          <div className="min-w-0">
            <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Export full backup
            </h2>
            <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
              Download all domains, tasks, trackers, goals, sessions, schedule, pipeline, and check-ins as JSON.
            </p>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => {
              void handleExportBackup();
            }}
            className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] disabled:opacity-60 md:min-h-[36px]"
          >
            <Download size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{isExporting ? 'Exporting…' : 'Download JSON'}</span>
          </button>
        </div>

        <Link
          to="/settings/trash"
          className="flex min-h-[56px] items-center justify-between gap-4 px-4 py-3 text-[14px] leading-[20px] text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] md:px-6"
        >
          <span className="flex items-center gap-3 font-medium">
            <Trash2
              size={18}
              strokeWidth={1.75}
              className="text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <span>Trash</span>
          </span>

          <span className="flex items-center gap-2">
            <span className="tnum rounded-full bg-[var(--bg-recessed)] px-2.5 py-0.5 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
              {trashCount === 0
                ? 'Empty'
                : `${String(trashCount)} ${trashCount === 1 ? 'item' : 'items'}`}
            </span>
            <ChevronRight
              size={18}
              strokeWidth={1.75}
              className="text-[var(--text-muted)]"
              aria-hidden="true"
            />
          </span>
        </Link>
      </div>
    </section>
  );
}
