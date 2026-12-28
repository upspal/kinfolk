import { useEffect, useSyncExternalStore } from 'react';
import { errors, hi, server } from '@/locales/hi';
import type { Lang } from './languages';
import { inEnglishLetters, useEnglishLetters } from './letters';
import { learn, romanize } from './roman';
import { useMe } from './session';

export type T = (key: string, vars?: Record<string, string | number>) => string;
type Words = Record<string, string>;
const dictionaries: Partial<Record<Lang, Words>> = { hi: { ...hi, ...server } }, roman: Partial<Record<Lang, Words>> = {};
/** Each language is a separate file, fetched only by the people who use it. */
const FILES: Partial<Record<Lang, () => Promise<{ default: Words }[]>>> = {
  hi: () => Promise.all([import('@/locales/roman/hi.json')]),
  bn: () => Promise.all([import('@/locales/roman/bn.json'), import('@/locales/bn.json')]),
  mr: () => Promise.all([import('@/locales/roman/mr.json'), import('@/locales/mr.json')]),
  te: () => Promise.all([import('@/locales/roman/te.json'), import('@/locales/te.json')]),
  ta: () => Promise.all([import('@/locales/roman/ta.json'), import('@/locales/ta.json')]),
  gu: () => Promise.all([import('@/locales/roman/gu.json'), import('@/locales/gu.json')]),
  kn: () => Promise.all([import('@/locales/roman/kn.json'), import('@/locales/kn.json')]),
  ml: () => Promise.all([import('@/locales/roman/ml.json'), import('@/locales/ml.json')]),
  pa: () => Promise.all([import('@/locales/roman/pa.json'), import('@/locales/pa.json')]),
};
let arrived = 0;
const watching = new Set<() => void>(), asked = new Set<Lang>(), watch = (w: () => void) => { watching.add(w); return () => { watching.delete(w); }; };
const fetchWords = (lang: Lang) => {
  if (!FILES[lang] || asked.has(lang)) return;
  asked.add(lang);
  FILES[lang]().then(([r, own]) => { roman[lang] = r.default; if (own) dictionaries[lang] = own.default; arrived++; watching.forEach((w) => w()); }).catch(() => { asked.delete(lang); setTimeout(() => fetchWords(lang), 3000); });
};
/** Redraws when a language arrives. True once this one can be shown. */
export function useWords(lang: Lang) {
  useSyncExternalStore(watch, () => arrived, () => 0);
  const latin = useEnglishLetters();
  useEffect(() => fetchWords(lang), [lang]);
  return lang === 'en' || Boolean(latin ? roman[lang] : dictionaries[lang]);
}
const learnt: Partial<Record<Lang, Map<string, string>>> = {};
/** Anything a person said or wrote, in English letters. */
export const inLatin = (lang: Lang, text: string) => romanize(text, lang, lang === 'en' || !roman[lang] || !dictionaries[lang] ? undefined : learnt[lang] ??= learn(dictionaries[lang], roman[lang]));
const fill = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, () => String(v)), s);
/** English is the key. A missing entry falls back to English. `spoken` keeps the language's own script, which voices need. */
export const translate = (lang: Lang, key: string, vars: Record<string, string | number> = {}, spoken = false) =>
  fill((lang === 'en' ? undefined : (inEnglishLetters() && !spoken ? roman : dictionaries)[lang]?.[key]) ?? (key.startsWith('err.') ? errors[key.slice(4)] ?? errors.generic : key), vars);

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
  const { lang } = useMe(); useWords(lang);
  const latin = useEnglishLetters() || lang === 'en';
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
