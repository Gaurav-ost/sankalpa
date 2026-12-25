import { VoiceRecorder } from 'capacitor-voice-recorder';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isNative } from '../lib/platform';

export type VoiceRecorderStatus = 'idle' | 'requesting' | 'recording' | 'stopped' | 'error';

export interface RecordedAudio {
  readonly blob: Blob;
  readonly mimeType: string;
  readonly durationSecs: number;
}

export const MAX_RECORDING_SECS = 60;
const BAR_COUNT = 5;
const IDLE_LEVELS: readonly number[] = [0.22, 0.34, 0.28, 0.38, 0.22];

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const candidate of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

function base64ToBlob(base64Data: string, mimeType: string): Blob {
  const cleaned = base64Data.includes(',') ? (base64Data.split(',')[1] ?? '') : base64Data;
  const binary = window.atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function formatPermissionError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Microphone permission denied. Switch to text to type or paste commands.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No microphone detected on this device. Switch to text instead.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Microphone is busy in another app. Switch to text or retry.';
    }
  }
  return 'Could not start microphone recording. Switch to text to continue.';
}

function computeNativeLevels(elapsedSecs: number): readonly number[] {
  return Array.from({ length: BAR_COUNT }, (_, idx) => {
    const wave = Math.sin(elapsedSecs * 4.5 + idx * 1.15);
    return Math.max(0.18, Math.min(0.88, 0.48 + wave * 0.28));
  });
}

export function useVoiceRecorder(options?: {
  readonly onAutoStop?: (audio: RecordedAudio) => void;
}) {
  const [status, setStatus] = useState<VoiceRecorderStatus>('idle');
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [levels, setLevels] = useState<readonly number[]>(IDLE_LEVELS);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudio | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const discardOnStopRef = useRef(false);
  const autoStoppedRef = useRef(false);
  const nativeRecordingRef = useRef(false);
  const nativeStopInFlightRef = useRef<Promise<RecordedAudio | null> | null>(null);
  const onStopResolveRef = useRef<((audio: RecordedAudio | null) => void) | null>(null);
  const onAutoStopRef = useRef(options?.onAutoStop);

  useEffect(() => {
    onAutoStopRef.current = options?.onAutoStop;
  }, [options?.onAutoStop]);

  const stopTracksAndAnalyser = useCallback((): void => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current !== null) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current !== null) {
      void audioCtxRef.current.close().catch(() => {
        /* ignore close failure */
      });
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setLevels(IDLE_LEVELS);
  }, []);

  const stopNative = useCallback(
    async (triggeredByAuto: boolean): Promise<RecordedAudio | null> => {
      if (nativeStopInFlightRef.current !== null) {
        return nativeStopInFlightRef.current;
      }

      const promise = (async (): Promise<RecordedAudio | null> => {
        const wasDiscarded = discardOnStopRef.current;
        nativeRecordingRef.current = false;
        stopTracksAndAnalyser();

        try {
          const response = await VoiceRecorder.stopRecording();
          if (wasDiscarded) {
            setStatus('idle');
            return null;
          }
          const base64 = response.value.recordDataBase64;
          if (base64 === undefined || base64.length === 0) {
            setErrorMessage('Recording was empty. Please try again or switch to text.');
            setStatus('error');
            return null;
          }
          const finalMime = response.value.mimeType.trim() || 'audio/mp4';
          const rawDuration =
            response.value.msDuration > 0
              ? response.value.msDuration / 1000
              : (Date.now() - startedAtRef.current) / 1000;
          const result: RecordedAudio = {
            blob: base64ToBlob(base64, finalMime),
            mimeType: finalMime,
            durationSecs: Math.max(0.2, Math.min(MAX_RECORDING_SECS, rawDuration)),
          };
          setRecordedAudio(result);
          setStatus('stopped');
          if (triggeredByAuto && onAutoStopRef.current !== undefined) {
            onAutoStopRef.current(result);
          }
          return result;
        } catch {
          if (!wasDiscarded) {
            setErrorMessage('Could not finish native audio recording. Switch to text instead.');
            setStatus('error');
          } else {
            setStatus('idle');
          }
          return null;
        } finally {
          nativeStopInFlightRef.current = null;
        }
      })();

      nativeStopInFlightRef.current = promise;
      return promise;
    },
    [stopTracksAndAnalyser],
  );

  const stop = useCallback((): Promise<RecordedAudio | null> => {
    if (isNative && nativeRecordingRef.current) {
      discardOnStopRef.current = false;
      return stopNative(false);
    }

    const recorder = recorderRef.current;
    if (recorder === null || recorder.state === 'inactive') {
      stopTracksAndAnalyser();
      return Promise.resolve(recordedAudio);
    }
    discardOnStopRef.current = false;
    return new Promise((resolve) => {
      onStopResolveRef.current = resolve;
      try {
        recorder.stop();
      } catch {
        stopTracksAndAnalyser();
        onStopResolveRef.current = null;
        resolve(null);
      }
    });
  }, [recordedAudio, stopNative, stopTracksAndAnalyser]);

  const cancel = useCallback((): void => {
    discardOnStopRef.current = true;
    if (isNative && nativeRecordingRef.current) {
      void stopNative(false);
      setElapsedSecs(0);
      setErrorMessage(null);
      setRecordedAudio(null);
      return;
    }

    const recorder = recorderRef.current;
    if (recorder !== null && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
    recorderRef.current = null;
    stopTracksAndAnalyser();
    chunksRef.current = [];
    setElapsedSecs(0);
    setErrorMessage(null);
    setRecordedAudio(null);
    setStatus('idle');
    if (onStopResolveRef.current !== null) {
      onStopResolveRef.current(null);
      onStopResolveRef.current = null;
    }
  }, [stopNative, stopTracksAndAnalyser]);

  const start = useCallback(async (): Promise<void> => {
    if (status === 'recording' || status === 'requesting') return;
    setErrorMessage(null);
    setRecordedAudio(null);
    setElapsedSecs(0);
    chunksRef.current = [];
    discardOnStopRef.current = false;
    autoStoppedRef.current = false;

    // Native Capacitor Android path (capacitor-voice-recorder)
    if (isNative) {
      setStatus('requesting');
      try {
        const canRecord = await VoiceRecorder.canDeviceVoiceRecord();
        if (!canRecord.value) {
          setErrorMessage('This device does not support voice recording. Switch to text instead.');
          setStatus('error');
          return;
        }
        const hasPerm = await VoiceRecorder.hasAudioRecordingPermission();
        if (!hasPerm.value) {
          const req = await VoiceRecorder.requestAudioRecordingPermission();
          if (!req.value) {
            setErrorMessage(
              'Microphone permission denied. Switch to text to type or paste commands.',
            );
            setStatus('error');
            return;
          }
        }

        const started = await VoiceRecorder.startRecording();
        if (!started.value) {
          setErrorMessage('Could not start microphone recording. Switch to text to continue.');
          setStatus('error');
          return;
        }

        nativeRecordingRef.current = true;
        startedAtRef.current = Date.now();
        setStatus('recording');

        timerRef.current = window.setInterval(() => {
          const secs = Math.min(MAX_RECORDING_SECS, (Date.now() - startedAtRef.current) / 1000);
          setElapsedSecs(secs);
          setLevels(computeNativeLevels(secs));
          if (secs >= MAX_RECORDING_SECS && !autoStoppedRef.current) {
            autoStoppedRef.current = true;
            void stopNative(true);
          }
        }, 200);
      } catch (err) {
        nativeRecordingRef.current = false;
        stopTracksAndAnalyser();
        setErrorMessage(formatPermissionError(err));
        setStatus('error');
      }
      return;
    }

    // Web MediaRecorder path (desktop & mobile browsers)
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.mediaDevices === 'undefined' ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMessage('Voice recording is not supported in this browser. Switch to text instead.');
      setStatus('error');
      return;
    }

    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent): void => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = (): void => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const durationSecs = Math.max(0.2, (Date.now() - startedAtRef.current) / 1000);
        const wasDiscarded = discardOnStopRef.current;
        const wasAuto = autoStoppedRef.current;
        const chunks = chunksRef.current;
        recorderRef.current = null;
        chunksRef.current = [];
        stopTracksAndAnalyser();

        if (wasDiscarded) {
          setStatus('idle');
          if (onStopResolveRef.current !== null) {
            onStopResolveRef.current(null);
            onStopResolveRef.current = null;
          }
          return;
        }

        const blob = new Blob(chunks, { type: finalMime });
        const result: RecordedAudio = {
          blob,
          mimeType: finalMime,
          durationSecs: Math.min(MAX_RECORDING_SECS, durationSecs),
        };
        setRecordedAudio(result);
        setStatus('stopped');

        if (onStopResolveRef.current !== null) {
          onStopResolveRef.current(result);
          onStopResolveRef.current = null;
        } else if (wasAuto && onAutoStopRef.current !== undefined) {
          onAutoStopRef.current(result);
        }
      };

      // Setup AnalyserNode for 5 crisp live waveform bars (non-fatal if blocked)
      try {
        const AudioCtx: typeof AudioContext | undefined = window.AudioContext;
        if (typeof AudioCtx === 'function') {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;

          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = (): void => {
            if (analyserRef.current === null) return;
            analyserRef.current.getByteFrequencyData(data);
            const bucketSize = Math.max(1, Math.floor(data.length / BAR_COUNT));
            const nextLevels: number[] = [];
            for (let i = 0; i < BAR_COUNT; i += 1) {
              let sum = 0;
              for (let j = 0; j < bucketSize; j += 1) {
                sum += data[i * bucketSize + j] ?? 0;
              }
              const avg = sum / bucketSize / 255;
              nextLevels.push(Math.max(0.16, Math.min(1, avg * 1.35 + 0.12)));
            }
            setLevels(nextLevels);
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }
      } catch {
        setLevels(IDLE_LEVELS);
      }

      startedAtRef.current = Date.now();
      recorder.start(250);
      setStatus('recording');

      timerRef.current = window.setInterval(() => {
        const secs = Math.min(MAX_RECORDING_SECS, (Date.now() - startedAtRef.current) / 1000);
        setElapsedSecs(secs);
        if (secs >= MAX_RECORDING_SECS && !autoStoppedRef.current) {
          autoStoppedRef.current = true;
          if (recorderRef.current !== null && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        }
      }, 200);
    } catch (err) {
      stopTracksAndAnalyser();
      setErrorMessage(formatPermissionError(err));
      setStatus('error');
    }
  }, [status, stopNative, stopTracksAndAnalyser]);

  const clearRecording = useCallback((): void => {
    setRecordedAudio(null);
    setElapsedSecs(0);
    setErrorMessage(null);
    setStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
      if (isNative && nativeRecordingRef.current) {
        nativeRecordingRef.current = false;
        void VoiceRecorder.stopRecording().catch(() => {
          /* ignore */
        });
      }
      const recorder = recorderRef.current;
      if (recorder !== null && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          /* ignore */
        }
      }
      stopTracksAndAnalyser();
    };
  }, [stopTracksAndAnalyser]);

  return {
    status,
    elapsedSecs,
    levels,
    errorMessage,
    recordedAudio,
    start,
    stop,
    cancel,
    clearRecording,
  };
}
