import { createAudioPlayer, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, AppError, signedUrl } from './api';

export const MAX_SECONDS = 30; // Saaras accepts up to 30 seconds per request

export function useRecorder(onAutoStop?: (uri: string, seconds: number) => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const started = useRef(0), busy = useRef(false), auto = useRef(onAutoStop);
  auto.current = onAutoStop;
  const start = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      stopSound();
      if (!(await requestRecordingPermissionsAsync()).granted) throw new AppError('mic_denied');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      started.current = Date.now(); setSeconds(0); setRecording(true);
    } catch (e) {
      throw e instanceof AppError ? e : new AppError('mic_denied');
    } finally { busy.current = false; }
  }, [recorder]);
  const stop = useCallback(async () => {
    const length = Math.min((Date.now() - started.current) / 1000, MAX_SECONDS);
    setRecording(false);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (!recorder.uri) throw new AppError('nothing_heard');
    return { uri: recorder.uri, seconds: length };
  }, [recorder]);
  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSeconds(s);
      if (s >= MAX_SECONDS - 0.5) { clearInterval(id); stop().then((r) => auto.current?.(r.uri, r.seconds)).catch(() => {}); }
    }, 200);
    return () => clearInterval(id);
  }, [recording, stop]);
  return { recording, seconds, start, stop };
}

// One sound at a time across the app.
let current: { player?: AudioPlayer; id: string; done: () => void } | null = null;
export function stopSound() {
  if (!current) return;
  const c = current; current = null;
  Speech.stop(); c.player?.pause(); c.player?.remove(); c.done();
}
async function play(uri: string, id: string, done: () => void) {
  stopSound();
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  const player = createAudioPlayer({ uri });
  current = { player, id, done };
  player.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish && current?.player === player) stopSound(); });
  player.play();
}

/** Plays something to the end. */
export const playThrough = (uri: string) => new Promise<void>((done, fail) => { play(uri, 'call', done).catch(fail); });

/** Plays a recording, or reads something aloud with Bulbul (device voice if unavailable). */
export function useSound(id: string) {
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  useEffect(() => () => { if (current?.id === id) stopSound(); }, [id]);
  const run = async (task: () => Promise<void>) => {
    if (state !== 'idle') { stopSound(); setState('idle'); return; }
    setState('loading');
    try { await task(); setState('playing'); } catch (e) { setState('idle'); throw e; }
  };
  const done = () => setState('idle');
  return {
    state,
    playFile: (path: string) => run(async () => play(/^(file|blob|data):/.test(path) ? path : await signedUrl(path), id, done)),
    playMade: (make: () => Promise<string>) => run(async () => play(await make(), id, done)),
    read: (kind: string, ref: string, fallback: string, locale: string) => run(async () => {
      try {
        const r = await api.readAloud(kind, ref);
        await play(`data:${r.mime};base64,${r.audio}`, id, done);
      } catch {
        stopSound();
        current = { id, done };
        const ended = () => { if (current?.id === id) stopSound(); };
        Speech.speak(fallback, { language: locale, rate: 0.9, onDone: ended, onError: ended });
      }
    }),
  };
}
