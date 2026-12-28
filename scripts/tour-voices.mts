// Records the garden cat's tutorial once in every language with Bulbul, as small files the app can play for free.
// Run after changing src/lib/tour.ts or its translations: SARVAM_API_KEY=... npx tsx scripts/tour-voices.mts
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hi } from '../src/locales/hi';
import { catVoice } from '../supabase/functions/_shared/voices';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

const TEXTS = [...readFileSync('src/lib/tour.ts', 'utf8').matchAll(/\{ text: '(.+?)', by:/g)].map((m) => m[1]);
const MAA: Record<string, string> = { en: 'Maa', hi: 'माँ', bn: 'মা', mr: 'मा', te: 'మా', ta: 'மா', gu: 'મા', kn: 'ಮಾ', ml: 'മാ', pa: 'ਮਾਂ' };
const sarvam = createSarvam((k) => process.env[k]);
mkdirSync('public/tour', { recursive: true });
await Promise.all(Object.entries(MAA).map(async ([lang, maa]) => {
  const words: Record<string, string> = lang === 'en' ? {} : lang === 'hi' ? hi : JSON.parse(readFileSync(`src/locales/${lang}.json`, 'utf8'));
  for (const [i, text] of TEXTS.entries()) {
    if (process.argv[2] && Number(process.argv[2]) !== i) continue; // one line only: npx tsx scripts/tour-voices.mts 0
    const audio = await sarvam.speak((words[text] ?? text).replaceAll('{name}', maa), `${lang}-IN`, ...catVoice(lang)), out = `public/tour/${lang}-${i}.mp3`;
    writeFileSync(out, execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-ac', '1', '-b:a', '40k', '-f', 'mp3', '-'], { input: Buffer.from(audio, 'base64') }));
  }
  console.log(lang, TEXTS.length);
}));
