// Runs the app's own Sarvam adapter against the real API. Run: npm run check:sarvam
import { existsSync } from 'node:fs';
import { localParts, questPrompt, questSchema, validateDraft } from '../supabase/functions/_shared/quest-draft';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

if (existsSync('supabase/functions/.env')) process.loadEnvFile('supabase/functions/.env');
const said = 'बेटा, कल शाम को आते वक्त मेरी medicines ले आना।', timezone = 'Asia/Kolkata', now = new Date();
const using = (over: Record<string, string> = {}) => createSarvam((k) => over[k] ?? process.env[k]);
const s = using();
let failed = false;
async function check<R>(name: string, task: () => Promise<R>, show: (r: R) => unknown): Promise<R | undefined> {
  const t = Date.now();
  try { const r = await task(); console.log(`ok    ${name} (${Date.now() - t} ms)`, show(r)); return r; } catch (e) { failed = true; console.log(`FAIL  ${name}:`, (e as Error).message); }
}
const audio = await check('Bulbul', () => s.speak(said, 'hi-IN'), (a) => `${Math.round(a.length * 0.75 / 1024)} KB of MP3`);
if (audio) await check('Saaras', () => s.transcribe(new Blob([Buffer.from(audio, 'base64')], { type: 'audio/mpeg' }), 'check.mp3'), (r) => r);
await check('Sarvam Translate', () => s.translate(said, 'en-IN', 'hi-IN'), (r) => r);
const { local, weekday } = localParts(now, timezone);
for (const model of ['sarvam-105b', 'deepseekv4.1-flash-1017']) {
  await check(model, async () => validateDraft(await using({ SARVAM_LLM_MODEL: model, SARVAM_LLM_FALLBACK_MODEL: '' }).structured(questPrompt({ language: 'en', localNow: local, weekday }), said, 'family_quest', questSchema), { now, timezone }), (d) => d);
}
process.exitCode = failed ? 1 : 0;
