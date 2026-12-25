import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Lang } from '@/lib/languages';
import { useScriptFont } from './scripts';

export type Mode = 'playful' | 'comfort';

/** Playful: a pixel garden. Mint air, indigo ink, marigold and hibiscus. */
const playful = {
  mode: 'playful' as Mode,
  c: {
    bg: '#D9EFE2', card: '#FFFEF8', sunk: '#EDF6EE', ink: '#22304A', muted: '#53627A', line: '#22304A',
    primary: '#26794B', onPrimary: '#FFFFFF', marigold: '#FFB52E', hibiscus: '#C92F62', sky: '#8FD3E8', soft: '#FFF0C9', danger: '#B3261E',
  },
  size: { xs: 13, sm: 15, md: 17, lg: 21, xl: 28, hero: 38 },
  font: { body: 'Baloo2_500Medium', bold: 'Baloo2_700Bold', display: 'Jersey15_400Regular', displayHi: 'Baloo2_700Bold' },
  touch: 48, gap: 12, pad: 16, icon: 22, border: 3, radius: 0,
};

/** Comfort: warm paper, deep green, big type. Contrast is at least 7:1 for text. */
const comfort: typeof playful = {
  mode: 'comfort',
  c: {
    bg: '#F6F0E4', card: '#FFFFFF', sunk: '#EFE6D6', ink: '#241B12', muted: '#54483B', line: '#B9A88F',
    primary: '#17513A', onPrimary: '#FFFFFF', marigold: '#E9A21F', hibiscus: '#9C2348', sky: '#BFDDE3', soft: '#FBEBC8', danger: '#9B1C14',
  },
  size: { xs: 18, sm: 19, md: 22, lg: 26, xl: 32, hero: 40 },
  font: { body: 'Mukta_500Medium', bold: 'Mukta_700Bold', display: 'Mukta_700Bold', displayHi: 'Mukta_700Bold' },
  touch: 68, gap: 16, pad: 20, icon: 33, border: 2, radius: 18,
};

export type Theme = typeof playful;
export const themes: Record<Mode, Theme> = { playful, comfort };
const Ctx = createContext<Theme>(playful);
export function ThemeProvider({ mode, lang, children }: { mode: Mode; lang: Lang; children: ReactNode }) {
  const font = useScriptFont(lang), bold = font?.bold;
  const theme = useMemo(() => (font ? { ...themes[mode], font } : themes[mode]), [mode, bold]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Ctx.Provider value={theme}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);
