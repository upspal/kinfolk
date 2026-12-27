import type { RefObject } from 'react';
import { Platform, type ScrollViewInstance } from 'react-native';

/** Scrolls slowly enough to follow. A browser's own smooth scrolling is rushed, and missing altogether on many devices. Returns a way to stop. */
export function glide(ref: RefObject<ScrollViewInstance | null>, to: number, ms = 750): () => void {
  const view = ref.current;
  if (!view) return () => {};
  if (Platform.OS !== 'web') { view.scrollTo({ y: to, animated: true }); return () => {}; }
  const node = view.getScrollableNode() as unknown as HTMLElement, from = node.scrollTop, way = Math.min(to, node.scrollHeight - node.clientHeight) - from;
  if (Math.abs(way) < 2) return () => {};
  let frame = 0, start = 0;
  const stop = () => { cancelAnimationFrame(frame); ['wheel', 'touchstart'].forEach((e) => node.removeEventListener(e, stop)); };
  const tick = (now: number) => {
    start ||= now;
    const p = Math.min(1, (now - start) / ms);
    node.scrollTop = from + way * (0.5 - Math.cos(Math.PI * p) / 2);
    if (p < 1) frame = requestAnimationFrame(tick); else stop();
  };
  ['wheel', 'touchstart'].forEach((e) => node.addEventListener(e, stop, { passive: true })); // the person's own scrolling wins
  frame = requestAnimationFrame(tick);
  return stop;
}
