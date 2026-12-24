# 07 — Capacitor 8 Android Mobile & Native Reminders Guide

> **Identity:** `com.gaurav.sankalpa` · App Name: `Sankalpa` · Matches the proven Imp Capacitor 8 + GitHub Actions APK pipeline.

---

## 1. Capacitor 8 Setup & Config (`frontend/capacitor.config.ts`)

```bash
npm i @capacitor/core@^8 @capacitor/cli@^8 @capacitor/app@^8 @capacitor/local-notifications @capacitor/haptics @capacitor/status-bar capacitor-voice-recorder
npm i -D @capacitor/android@^8
npx cap init "Sankalpa" com.gaurav.sankalpa --web-dir=dist
npx cap add android
```

```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gaurav.sankalpa',
  appName: 'Sankalpa',
  webDir: 'dist',
  backgroundColor: '#0D0E10',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0, // Zero white flash on launch
      backgroundColor: '#0D0E10',
      androidScaleType: 'CENTER_CROP',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_sankalpa',
      iconColor: '#1F9D78',
      sound: 'default',
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0D0E10',
    },
  },
};

export default config;
```

### Android Manifest Additions (`android/app/src/main/AndroidManifest.xml`)

```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.VIBRATE" />
<!-- Inside <application> -->
<meta-data android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />
```

---

## 2. Deterministic 14-Day Notification Sync Engine (`frontend/src/hooks/useNotificationSync.ts`)

Android OEMs and Doze mode frequently misfire generic `repeats: true` weekday schedules. Instead, Sankalpa pulls the next **14 days of concrete occurrences** from `GET /api/schedule-blocks/upcoming?days=14` and runs an idempotent delta-reconcile using stable hashed IDs:

```typescript
import { LocalNotifications } from '@capacitor/local-notifications';
import { isNative } from '../lib/platform';
import { api } from '../api/schedule';

function notifId(blockId: string, occurrenceDate: string): number {
  let h = 0;
  const s = `${blockId}|${occurrenceDate}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return 10000 + ((h >>> 1) % 2147400000);
}

export async function syncNotifications(): Promise<{ scheduled: number; cancelled: number }> {
  if (!isNative) return { scheduled: 0, cancelled: 0 };
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions();
    if (req.display !== 'granted') return { scheduled: 0, cancelled: 0 };
  }

  const upcoming = await api.getUpcomingBlocks(14);
  const desired = new Map<number, Parameters<typeof LocalNotifications.schedule>[0]['notifications'][number]>();

  for (const occ of upcoming) {
    if (occ.reminder_mins_before == null) continue;
    const fireMs =
      new Date(`${occ.occurrence_date}T${occ.start_time.slice(0, 5)}:00+05:30`).getTime() -
      occ.reminder_mins_before * 60_000;
    if (fireMs <= Date.now()) continue;
    const id = notifId(occ.id, occ.occurrence_date);
    desired.set(id, {
      id,
      title: occ.title,
      body: occ.block_type === 'lecture'
        ? `Lecture in ${occ.reminder_mins_before}m${occ.location_or_link ? ` · ${occ.location_or_link}` : ''}`
        : `Starts in ${occ.reminder_mins_before}m`,
      schedule: { at: new Date(fireMs), allowWhileIdle: true },
      extra: { block_id: occ.id, occurrence_date: occ.occurrence_date },
    });
  }

  const pending = await LocalNotifications.getPending();
  const toCancel = pending.notifications.filter((n) => n.id >= 10000 && !desired.has(n.id)).map((n) => ({ id: n.id }));
  if (toCancel.length) await LocalNotifications.cancel({ notifications: toCancel });
  if (desired.size) await LocalNotifications.schedule({ notifications: [...desired.values()] });
  return { scheduled: desired.size, cancelled: toCancel.length };
}
```

### Mandatory 6 Re-Run Triggers
1. Manual create / edit / archive / restore of any `schedule_block` (`onSettled`).
2. AI Diff Confirmation Drawer commit when `schedule_blocks_changed === true`.
3. App cold start (`useEffect` on mount when `isNative`).
4. App resume from background (`App.addListener('appStateChange', ({ isActive }) => isActive && syncNotifications())`).
5. Local midnight rollover timer (keeps the 14-day horizon sliding).
6. Manual `Re-sync All Notifications` button in `Settings -> Reminders`.

---

## 3. Unified Audio Recorder (`frontend/src/hooks/useVoiceRecorder.ts`)

- **Android (`isNative`):** `capacitor-voice-recorder` (`requestAudioRecordingPermission` -> `startRecording` -> `stopRecording` -> base64 to `Blob` with `audio/mp4`).
- **Desktop / Mobile Web:** `navigator.mediaDevices.getUserMedia({ audio: true })` + `MediaRecorder` (`audio/webm;codecs=opus`, fallback `audio/mp4`) + `AudioContext` `AnalyserNode` driving the 5-bar waveform.
- Soft cap `60s` for single-hop `gemini-3.8-flash` (passing `duration_secs` form field; `> 60s` automatically routes through `gemini-transcribe-1`).

---

## 4. Status Bar, Haptics & Safe Areas

- **Status Bar (`src/mobile/statusBar.ts`):** Sync `Style.Dark` + `#0D0E10` in Dark Mode and `Style.Light` + `#F7F6F3` in Light Mode whenever theme changes.
- **Haptics (`src/mobile/haptics.ts`, web no-op):** Light impact on task swipe complete/defer; Medium impact on Focus Timer start/stop; Success notification on Diff Drawer apply; Warning notification on permanent Trash delete.
- **Viewport:** `viewport-fit=cover` in `index.html`, `overscroll-behavior-y: none`, and `env(safe-area-inset-top/bottom)` on header, bottom nav, floating mic, and sticky sheet footers.

---

## 5. GitHub Actions Android APK Workflow (`.github/workflows/android.yml`)

```yaml
name: Build Sankalpa Android APK
on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '22', cache: 'npm', cache-dependency-path: 'frontend/package-lock.json' }
      - uses: actions/setup-java@v4
        with: { distribution: 'temurin', java-version: '21' }
      - name: Install & build web bundle
        working-directory: frontend
        env:
          VITE_API_BASE_URL: ${{ secrets.VITE_API_BASE_URL }}
        run: |
          npm ci
          npm run build
          npx cap sync android
      - name: Assemble debug APK
        working-directory: frontend/android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug
      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: sankalpa-debug-apk
          path: frontend/android/app/build/outputs/apk/debug/app-debug.apk
```

- **Render Keep-Alive:** Configure a free 10-minute `GET` ping (UptimeRobot or `cron-job.org`) to `https://<your-render-url>/api/health` so Render's free tier stays warm for mobile voice commands.
