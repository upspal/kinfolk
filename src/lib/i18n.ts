import bn from '@/locales/bn.json';
import gu from '@/locales/gu.json';
import kn from '@/locales/kn.json';
import ml from '@/locales/ml.json';
import mr from '@/locales/mr.json';
import pa from '@/locales/pa.json';
import ta from '@/locales/ta.json';
import te from '@/locales/te.json';
import bnRoman from '@/locales/roman/bn.json';
import guRoman from '@/locales/roman/gu.json';
import hiRoman from '@/locales/roman/hi.json';
import knRoman from '@/locales/roman/kn.json';
import mlRoman from '@/locales/roman/ml.json';
import mrRoman from '@/locales/roman/mr.json';
import paRoman from '@/locales/roman/pa.json';
import taRoman from '@/locales/roman/ta.json';
import teRoman from '@/locales/roman/te.json';
import { errors, hi, server } from '@/locales/hi';
import type { Lang } from './languages';
import { inEnglishLetters, useEnglishLetters } from './letters';
import { learn, romanize } from './roman';
import { useMe } from './session';

export type T = (key: string, vars?: Record<string, string | number>) => string;
const dictionaries: Record<Exclude<Lang, 'en'>, Record<string, string>> = { hi: { ...hi, ...server }, bn, mr, te, ta, gu, kn, ml, pa };
const roman: typeof dictionaries = { hi: hiRoman, bn: bnRoman, mr: mrRoman, te: teRoman, ta: taRoman, gu: guRoman, kn: knRoman, ml: mlRoman, pa: paRoman };
const learnt: Partial<Record<Lang, Map<string, string>>> = {};
/** Anything a person said or wrote, in English letters. */
export const inLatin = (lang: Lang, text: string) => romanize(text, lang, lang === 'en' ? undefined : learnt[lang] ??= learn(dictionaries[lang], roman[lang]));
const fill = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((x, [k, v]) => x.replace(`{${k}}`, () => String(v)), s);
/** English is the key. A missing entry falls back to English. `spoken` keeps the language's own script, which voices need. */
export const translate = (lang: Lang, key: string, vars: Record<string, string | number> = {}, spoken = false) =>
  fill((lang === 'en' ? undefined : (inEnglishLetters() && !spoken ? roman : dictionaries)[lang][key]) ?? (key.startsWith('err.') ? errors[key.slice(4)] ?? errors.generic : key), vars);

// "{name} sent you a quest" -> a pattern that recognises the sentence the database wrote.
const patterns = Object.keys(server).filter((k) => k.includes('{')).sort((a, b) => b.length - a.length).map((key) => {
  const names = [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  return { key, names, re: new RegExp('^' + key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '(.+)') + '$') };
});
/** Translates text that came from the database: decorations, rituals, warmth words and notifications. */
export function say(lang: Lang, text: string, spoken = false): string {
  if (lang === 'en' || !text) return text;
  if (server[text]) return translate(lang, text, {}, spoken);
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (m) return translate(lang, p.key, Object.fromEntries(p.names.map((n, i) => [n, n === 'x' ? say(lang, m[i + 1], spoken) : m[i + 1]])), spoken);
  }
  return text;
}
export function useT() {
  const { lang } = useMe(), latin = useEnglishLetters() || lang === 'en';
  const t: T = (key, vars) => translate(lang, key, vars);
  return { t, lang, latin, locale: `${lang}-IN`, say: (text: string, spoken = false) => say(lang, text, spoken) };
}
export const dates = (locale: string) => (inEnglishLetters() ? 'en-IN' : locale);
export function ago(iso: string, t: T, locale: string) {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return t('just now');
  if (m < 60) return t('{n} min ago', { n: m });
  if (m < 1440) return t('{n} h ago', { n: Math.floor(m / 60) });
  if (m < 10080) return t('{n} d ago', { n: Math.floor(m / 1440) });
  return new Date(iso).toLocaleDateString(dates(locale), { day: 'numeric', month: 'short' });
}
export function when(iso: string, t: T, locale: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
  const time = d.toLocaleTimeString(dates(locale), { hour: 'numeric', minute: '2-digit' });
  const day = days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : d.toLocaleDateString(dates(locale), { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}
