import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import type { Lang } from '@/lib/languages';
import { palettes, type Colors, type Mode, type Scheme } from './palettes';
import { useEnglishLetters } from '@/lib/letters';
import { loadAsync } from 'expo-font';
import { COMFORT_FONTS, useScriptFont } from './scripts';

export type { Mode, Scheme };

/** Playful: a pixel garden. Mint air, indigo ink, marigold and hibiscus. Colours are in palettes.ts. */
const playful = {
  mode: 'playful' as Mode,
  size: { xs: 13, sm: 15, md: 17, lg: 21, xl: 28, hero: 38 },
  font: { body: 'Baloo2_500Medium', bold: 'Baloo2_700Bold', display: 'Jersey15_400Regular', displayHi: 'Baloo2_700Bold' },
  touch: 48, gap: 12, pad: 16, icon: 22, border: 3, radius: 0,
};

/** Comfort: warm paper, deep green, big type. */
const comfort: typeof playful = {
  mode: 'comfort',
  size: { xs: 18, sm: 19, md: 22, lg: 26, xl: 32, hero: 40 },
  font: { body: 'Mukta_500Medium', bold: 'Mukta_700Bold', display: 'Mukta_700Bold', displayHi: 'Mukta_700Bold' },
  touch: 68, gap: 16, pad: 20, icon: 33, border: 2, radius: 18,
};

export type Theme = typeof playful & { c: Colors; dark: boolean };
export const themes = { playful, comfort };
export type Look = 'auto' | Scheme;
const KEY = 'kinfolk.look';
const LookCtx = createContext<{ look: Look; setLook: (l: Look) => void }>(null!);
/** Light unless someone chooses dark, or whatever the phone is set to. It belongs to the device, not the account. */
export const useLook = () => useContext(LookCtx);

const Ctx = createContext<Theme>({ ...playful, c: palettes.light.playful, dark: false });
export function ThemeProvider({ mode, lang, children }: { mode: Mode; lang: Lang; children: ReactNode }) {
  const font = useScriptFont(useEnglishLetters() ? 'en' : lang), bold = font?.bold, phone = useColorScheme();
  useEffect(() => { if (mode === 'comfort' && Platform.OS === 'web') loadAsync(COMFORT_FONTS).catch(() => {}); }, [mode]);
  const [look, choose] = useState<Look | null>(null);
  useEffect(() => { AsyncStorage.getItem(KEY).catch(() => null).then((v) => choose((now) => now ?? (v === 'auto' || v === 'dark' ? v : 'light'))); }, []);
  const scheme: Scheme = look === 'light' || look === 'dark' ? look : phone === 'dark' ? 'dark' : 'light', c = palettes[scheme][mode];
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // The browser's own parts: overscroll, scrollbars and form controls.
    document.documentElement.style.colorScheme = scheme; document.body.style.backgroundColor = c.bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.bg);
  }, [scheme, c.bg]);
  const theme = useMemo<Theme>(() => ({ ...themes[mode], ...(font ? { font } : null), c, dark: scheme === 'dark' }), [mode, bold, scheme]); // eslint-disable-line react-hooks/exhaustive-deps
  const looks = useMemo(() => ({ look: look ?? 'light' as Look, setLook: (l: Look) => { choose(l); AsyncStorage.setItem(KEY, l).catch(() => {}); } }), [look]);
  if (!look) return null; // a moment, so a dark choice never flashes white
  return <LookCtx.Provider value={looks}><Ctx.Provider value={theme}>{children}</Ctx.Provider></LookCtx.Provider>;
}
export const useTheme = () => useContext(Ctx);
