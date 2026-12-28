import { createAudioPlayer, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, AppError, signedUrl } from './api';

/** A recording made once and shipped with the app (public/tour). Raise the number after recording again, or browsers keep playing yesterday's. */
export const recording = (name: string) => `/tour/${name}.mp3?v=3`;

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

// One sound at a time across the app. Whoever asks last owns `current`; anything still loading for someone else gives up when it arrives.
type Turn = { player?: AudioPlayer; id: string; done: () => void };
let current: Turn | null = null;
export function stopSound() {
  if (!current) return;
  const c = current; current = null;
  Speech.stop(); c.player?.pause(); c.player?.remove(); c.done();
}
function take(id: string, done: () => void): Turn {
  stopSound();
  return (current = { id, done });
}
async function play(uri: string, turn: Turn) {
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  if (current !== turn) return;
  const player = createAudioPlayer({ uri });
  turn.player = player;
  player.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish && current === turn) stopSound(); });
  player.play();
}

/** Plays something to the end. */
export const playThrough = (uri: string) => new Promise<void>((done, fail) => { play(uri, take('call', done)).catch(fail); });

/** Plays a recording, or reads something aloud with Bulbul (device voice if unavailable). Pressing again stops it. */
export function useSound(id: string) {
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  useEffect(() => () => { if (current?.id === id) stopSound(); }, [id]);
  const run = async (task: (turn: Turn) => Promise<void>) => {
    // Asks what is really playing: `state` may be from before the last redraw.
    if (current?.id === id) { stopSound(); return; }
    const turn = take(id, () => setState('idle'));
    setState('loading');
    try { await task(turn); if (current === turn) setState('playing'); } catch (e) { if (current !== turn) return; stopSound(); throw e; }
  };
  return {
    state,
    playFile: (path: string) => run(async (turn) => play(/^(file|blob|data):/.test(path) ? path : await signedUrl(path), turn)),
    playMade: (make: () => Promise<string>) => run(async (turn) => play(await make(), turn)),
    read: (kind: string, ref: string, fallback: string, locale: string) => run(async (turn) => {
      try {
        const r = await api.readAloud(kind, ref);
        await play(`data:${r.mime};base64,${r.audio}`, turn);
      } catch {
        if (current !== turn) return;
        const ended = () => { if (current === turn) stopSound(); };
        Speech.speak(fallback, { language: locale, rate: 0.9, onDone: ended, onError: ended });
      }
    }),
  };
}
