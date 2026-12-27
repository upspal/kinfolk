import { useSyncExternalStore } from 'react';

/** Lets any screen's title bar call the cat, without knowing where she lives. */
let opener: (() => void) | null = null;
const watching = new Set<() => void>();
export const setOpener = (f: (() => void) | null) => { opener = f; watching.forEach((w) => w()); };
export const useCallCat = () => useSyncExternalStore((w) => { watching.add(w); return () => { watching.delete(w); }; }, () => opener, () => null);
