import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** Whether Indian languages are written in English letters ("Hinglish"). Only the writing changes, so it belongs to the device, like dark mode. */
const KEY = 'kinfolk.letters', watching = new Set<() => void>();
let english = false;
const tell = (v: boolean) => { english = v; watching.forEach((w) => w()); };
AsyncStorage.getItem(KEY).then((v) => { if (v === 'english') tell(true); }).catch(() => {});
export const inEnglishLetters = () => english;
export const setEnglishLetters = (v: boolean) => { tell(v); AsyncStorage.setItem(KEY, v ? 'english' : 'own').catch(() => {}); };
export const useEnglishLetters = () => useSyncExternalStore((w) => { watching.add(w); return () => { watching.delete(w); }; }, inEnglishLetters, () => false);
