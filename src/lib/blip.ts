/** Small square-wave sounds, made on the spot like an old game console. On the web only; phones without Web Audio stay quiet. */
let ctx: AudioContext | null = null;
function ready(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    // Browsers hold sound back until the first tap.
    window.addEventListener('pointerdown', () => { ctx?.resume().catch(() => {}); }, { once: true });
  }
  return ctx.state === 'running' ? ctx : null;
}
function tone(from: number, to: number, seconds: number, loud: number) {
  const c = ready(); if (!c) return;
  const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.setValueAtTime(from, now); o.frequency.linearRampToValueAtTime(to, now + seconds);
  g.gain.setValueAtTime(loud, now); g.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  o.connect(g).connect(c.destination); o.start(now); o.stop(now + seconds);
}
/** One syllable of cat. */
export const blip = () => { const f = [587, 622, 659, 698][Math.floor(Math.random() * 4)]; tone(f, f * 0.94, 0.05, 0.035); };
export const boing = () => tone(260, 780, 0.14, 0.04);
