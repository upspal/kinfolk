import AsyncStorage from '@react-native-async-storage/async-storage';

/** What the garden cat says, in order, top to bottom of Home. `to` is the part of Home it is about; `by` are the Sarvam products behind it. Recordings are numbered by this list. */
export const STOPS: { text: string; by: string; to: string }[] = [
  { text: 'Hello! This garden is for your whole family. When you talk to someone, this bar fills and the garden blooms.', by: 'Bulbul', to: 'warmth' },
  { text: 'Tap a face to switch between your family. The warmth and the buttons below change to match.', by: 'Bulbul', to: 'people' },
  { text: 'Start here. You each speak and hear your own language.', by: 'Saaras, Translate, Voice Cloning', to: '/call' },
  { text: 'Need something from {name}? Just say it, and it becomes a quest for {name}.', by: 'Dictate, Prism, Token Factory', to: '/quest/new' },
  { text: 'Keep photos and stories here. Find them later in any language.', by: 'Embeddings', to: '/memories?add=1' },
  { text: '{name} needs a small favour. Do it, and you earn XP while the garden warms up.', by: 'Dictate, Prism, Token Factory', to: 'quest' },
  { text: '{name} left you a voice note. Tap it and hear it in your own language!', by: 'Saaras, Translate, Voice Cloning', to: 'voice' },
  { text: 'That is everything! If you ever need help, tap me at the top and just ask.', by: 'Dictate, Token Factory, Prism', to: 'cat' },
];
const key = (family: string) => `kinfolk.tour.${family}`;
export const tourSeen = async (family: string) => Boolean(await AsyncStorage.getItem(key(family)).catch(() => 'yes'));
export const endTour = (family: string) => AsyncStorage.setItem(key(family), 'yes').catch(() => {});
export const againTour = (family: string) => AsyncStorage.removeItem(key(family)).catch(() => {});
