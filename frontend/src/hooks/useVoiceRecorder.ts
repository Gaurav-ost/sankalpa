import { useCallback, useEffect, useRef, useState } from 'react';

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

  const stop = useCallback((): Promise<RecordedAudio | null> => {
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
  }, [recordedAudio, stopTracksAndAnalyser]);

  const cancel = useCallback((): void => {
    discardOnStopRef.current = true;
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
  }, [stopTracksAndAnalyser]);

  const start = useCallback(async (): Promise<void> => {
    if (status === 'recording' || status === 'requesting') return;
    setErrorMessage(null);
    setRecordedAudio(null);
    setElapsedSecs(0);
    chunksRef.current = [];
    discardOnStopRef.current = false;
    autoStoppedRef.current = false;

    // Web MediaRecorder path (Phase 6 adds Capacitor native voice recorder branch)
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
  }, [status, stopTracksAndAnalyser]);

  const clearRecording = useCallback((): void => {
    setRecordedAudio(null);
    setElapsedSecs(0);
    setErrorMessage(null);
    setStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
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
