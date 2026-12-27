import AsyncStorage from '@react-native-async-storage/async-storage';
import { HELPER } from './helper';

/** What the garden cat says, in order. `to` is the button on Home it is about; `by` are the Sarvam products behind it. */
const ALL: { text: string; by: string; to?: string; icon?: string; open?: string }[] = [
  { text: 'Meow, hello! This little garden belongs to you and {name}. When you two keep in touch, it grows.', by: 'Bulbul' },
  { text: 'Call {name} here. You each speak and hear your own language.', by: 'Saaras, Translate, Voice Cloning', to: '/call', open: '/call' },
  { text: 'Or leave a voice note. Just talk, and {name} gets it in their language.', by: 'Saaras, Translate, Bulbul', to: '/voice?auto=1', open: '/voice' },
  { text: 'Need a small favour? Say it out loud and it becomes a quest.', by: 'Dictate, Token Factory', to: '/quest/new', open: '/quest/new' },
  { text: 'Keep photos and stories here. Find them later in any language.', by: 'Embeddings', to: '/memories?add=1', open: '/memories' },
  { text: 'That is everything! If you ever need help, tap me at the top and just ask.', by: 'Dictate, Token Factory, Bulbul' },
];
/** The last one is about asking her for help. */
export const STOPS = HELPER ? ALL : ALL.slice(0, -1);
const key = (family: string) => `kinfolk.tour.${family}`;
export const tourSeen = async (family: string) => Boolean(await AsyncStorage.getItem(key(family)).catch(() => 'yes'));
export const endTour = (family: string) => AsyncStorage.setItem(key(family), 'yes').catch(() => {});
export const againTour = (family: string) => AsyncStorage.removeItem(key(family)).catch(() => {});
