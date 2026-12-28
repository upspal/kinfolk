import { BalooDa2_500Medium } from '@expo-google-fonts/baloo-da-2/500Medium';
import { BalooDa2_700Bold } from '@expo-google-fonts/baloo-da-2/700Bold';
import { BalooThambi2_500Medium } from '@expo-google-fonts/baloo-thambi-2/500Medium';
import { BalooThambi2_700Bold } from '@expo-google-fonts/baloo-thambi-2/700Bold';
import { BalooTammudu2_500Medium } from '@expo-google-fonts/baloo-tammudu-2/500Medium';
import { BalooTammudu2_700Bold } from '@expo-google-fonts/baloo-tammudu-2/700Bold';
import { BalooBhai2_500Medium } from '@expo-google-fonts/baloo-bhai-2/500Medium';
import { BalooBhai2_700Bold } from '@expo-google-fonts/baloo-bhai-2/700Bold';
import { BalooTamma2_500Medium } from '@expo-google-fonts/baloo-tamma-2/500Medium';
import { BalooTamma2_700Bold } from '@expo-google-fonts/baloo-tamma-2/700Bold';
import { BalooChettan2_500Medium } from '@expo-google-fonts/baloo-chettan-2/500Medium';
import { BalooChettan2_700Bold } from '@expo-google-fonts/baloo-chettan-2/700Bold';
import { BalooPaaji2_500Medium } from '@expo-google-fonts/baloo-paaji-2/500Medium';
import { BalooPaaji2_700Bold } from '@expo-google-fonts/baloo-paaji-2/700Bold';
import { Mukta_500Medium } from '@expo-google-fonts/mukta/500Medium';
import { Mukta_700Bold } from '@expo-google-fonts/mukta/700Bold';
import { loadAsync } from 'expo-font';
import { useEffect, useState } from 'react';
import type { Lang } from '@/lib/languages';

/** Comfort Mode's letters. On the web they are fetched only when it is on. */
export const COMFORT_FONTS = { Mukta_500Medium, Mukta_700Bold };
/** Baloo has a sibling for each script. Only the chosen language's pair is loaded. English, Hindi and Marathi use the default fonts. */
const FONTS: Partial<Record<Lang, Record<string, number>>> = {
  bn: { BalooDa2_500Medium, BalooDa2_700Bold },
  ta: { BalooThambi2_500Medium, BalooThambi2_700Bold },
  te: { BalooTammudu2_500Medium, BalooTammudu2_700Bold },
  gu: { BalooBhai2_500Medium, BalooBhai2_700Bold },
  kn: { BalooTamma2_500Medium, BalooTamma2_700Bold },
  ml: { BalooChettan2_500Medium, BalooChettan2_700Bold },
  pa: { BalooPaaji2_500Medium, BalooPaaji2_700Bold },
};
export function useScriptFont(lang: Lang) {
  const [ready, setReady] = useState<Lang>();
  useEffect(() => {
    if (FONTS[lang]) loadAsync(FONTS[lang]).then(() => setReady(lang)).catch(() => {}); // the device's own font still shows the text
  }, [lang]);
  if (ready !== lang) return null;
  const [body, bold] = Object.keys(FONTS[lang]!);
  return { body, bold, display: bold, displayHi: bold };
}
