// Records the garden cat's tutorial once in every language with Bulbul, as small files the app can play for free.
// Run after changing src/lib/tour.ts or its translations: SARVAM_API_KEY=... npx tsx scripts/tour-voices.mts
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hi } from '../src/locales/hi';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

const TEXTS = [...readFileSync('src/lib/tour.ts', 'utf8').matchAll(/\{ text: '(.+?)', by:/g)].map((m) => m[1]);
const MAA: Record<string, string> = { en: 'Maa', hi: 'माँ', bn: 'মা', mr: 'मा', te: 'మా', ta: 'மா', gu: 'મા', kn: 'ಮಾ', ml: 'മാ', pa: 'ਮਾਂ' };
// In English and Hindi the cat has a voice of her own, a little quick. Elsewhere she has that language's first reading voice.
const CAT = 'ritu_hi_kids', own = (lang: string) => lang === 'en' || lang === 'hi';
const cat = createSarvam((k) => (k === 'SARVAM_TTS_SPEAKER' ? CAT : process.env[k])), sarvam = createSarvam((k) => process.env[k]);
mkdirSync('public/tour', { recursive: true });
await Promise.all(Object.entries(MAA).map(async ([lang, maa]) => {
  const words: Record<string, string> = lang === 'en' ? {} : lang === 'hi' ? hi : JSON.parse(readFileSync(`src/locales/${lang}.json`, 'utf8'));
  for (const [i, text] of TEXTS.entries()) {
    const audio = await (own(lang) ? cat : sarvam).speak((words[text] ?? text).replaceAll('{name}', maa), `${lang}-IN`, null, own(lang) ? 1.08 : undefined), out = `public/tour/${lang}-${i}.mp3`;
    writeFileSync(out, execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-ac', '1', '-b:a', '40k', '-f', 'mp3', '-'], { input: Buffer.from(audio, 'base64') }));
  }
  console.log(lang, TEXTS.length);
}));
