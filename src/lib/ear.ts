import { Platform } from 'react-native';

/**
 * Listens through a whole call without anyone holding a button (web). It notices when somebody starts and stops
 * speaking, hands over each sentence as a small WAV, and stays quiet while the other person's words are playing,
 * so a call works without headphones.
 */
export type Ear = { play: (dataUrl: string) => Promise<void>; close: () => void; talking: () => boolean; asleep: () => boolean; wake: () => Promise<void> };
export const canListen = Platform.OS === 'web' && typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof AudioWorkletNode !== 'undefined';

const RATE = 24000 /* 16 kHz is enough to be understood, but a voice copied from it sounds like an old telephone */, SILENCE = 0.7, SHORTEST = 0.35, LONGEST = 12, LEAD = 0.35; // seconds
const WORKLET = `registerProcessor('ear', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(inputs) { const x = inputs[0][0]; if (x) for (const v of x) { this.b[this.n++] = v; if (this.n === 2048) { this.port.postMessage(this.b.slice()); this.n = 0; } } return true; }
})`;

export async function openEar(o: { onSentence: (wav: string, seconds: number) => void; onSpeaking: (on: boolean) => void; open: () => boolean }): Promise<Ear> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext(), url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } catch (e) { stream.getTracks().forEach((t) => t.stop()); ctx.close(); throw e; } finally { URL.revokeObjectURL(url); }
  const node = new AudioWorkletNode(ctx, 'ear'), frame = 2048 / ctx.sampleRate, lead = Math.ceil(LEAD / frame);
  let floor = 0.004, loud = 0, quiet = 0, talking = false, kept: Float32Array[] = [], voiced = 0, playing: AudioBufferSourceNode | null = null, deaf = 0;
  const reset = () => { if (talking) o.onSpeaking(false); talking = false; loud = quiet = voiced = 0; kept = []; };
  const finish = () => {
    const sound = kept, long = voiced * frame >= SHORTEST;
    reset();
    if (long) o.onSentence(toWav(sound, ctx.sampleRate), sound.length * frame);
  };
  node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    if (playing || ctx.currentTime < deaf || !o.open()) { if (kept.length) reset(); return; }
    let sum = 0; for (const v of data) sum += v * v;
    const level = Math.sqrt(sum / data.length), voice = level > Math.max(0.01, floor * 3.2);
    if (!voice) floor += (level - floor) * 0.05; // learns how noisy the room is
    kept.push(data);
    if (!talking) {
      loud = voice ? loud + 1 : 0;
      if (loud >= 3) { talking = true; voiced = loud; quiet = 0; o.onSpeaking(true); } else if (kept.length > lead + loud) kept.shift();
      return;
    }
    if (voice) { voiced++; quiet = 0; } else quiet++;
    if (quiet * frame >= SILENCE || kept.length * frame >= LONGEST) finish();
  };
  ctx.createMediaStreamSource(stream).connect(node);
  const lock = await navigator.wakeLock?.request('screen').catch(() => null); // a call should not end because the screen went dark
  return {
    talking: () => talking, asleep: () => ctx.state !== 'running', wake: () => ctx.resume(),
    async play(dataUrl) {
      const buffer = await ctx.decodeAudioData(await (await fetch(dataUrl)).arrayBuffer());
      await new Promise<void>((done) => {
        const s = ctx.createBufferSource();
        s.buffer = buffer; s.connect(ctx.destination); playing = s;
        s.onended = () => { playing = null; deaf = ctx.currentTime + 0.25; done(); }; // lets the echo die away
        s.start();
      });
    },
    close() { node.port.onmessage = null; try { playing?.stop(); } catch { /* already over */ } stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); lock?.release().catch(() => {}); },
  };
}

function toWav(parts: Float32Array[], from: number): string {
  const step = from / RATE, total = parts.reduce((n, p) => n + p.length, 0), flat = new Float32Array(total);
  let at = 0; for (const p of parts) { flat.set(p, at); at += p.length; }
  const n = Math.floor(total / step), view = new DataView(new ArrayBuffer(44 + n * 2));
  const word = (i: number, s: string) => { for (let k = 0; k < s.length; k++) view.setUint8(i + k, s.charCodeAt(k)); };
  word(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); word(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(total, Math.floor((i + 1) * step)));
    let sum = 0; for (let k = a; k < b; k++) sum += flat[k]; // averaging keeps high tones from folding back
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / (b - a))) * 32767, true);
  }
  const bytes = new Uint8Array(view.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:audio/wav;base64,${btoa(s)}`;
}
