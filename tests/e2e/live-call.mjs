// A call in two languages between two browsers, each with a microphone that plays a sound file.
// Same needs as two-people.mjs. With KINFOLK_WEB, VOICE_A and VOICE_B it also checks a deployed demo with real voices.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { start, state } from '../functions/mock-sarvam.ts';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.KINFOLK_WEB ?? 'http://localhost:8099', LIVE = Boolean(process.env.KINFOLK_WEB), OUT = '.artifacts/e2e';
mkdirSync(OUT, { recursive: true });
const step = (m) => console.log('ok -', m), problems = [];
/** Something voice-like: a buzz that swells like syllables for 1.8 s, then 2.5 s of quiet. The browser repeats it. */
function buzz(path, pitch) {
  const rate = 48000, n = rate * 4.3 | 0, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const s = i / rate - 1.5; let v = 0;
    if (s > 0 && s < 1.8) { for (let h = 1; h < 12; h++) v += Math.sin(2 * Math.PI * pitch * (1 + 0.04 * Math.sin(9 * s)) * h * s) / h; v *= 0.22 * Math.abs(Math.sin(Math.PI * 4 * s)); }
    b.writeInt16LE(v * 32767, 44 + i * 2);
  }
  writeFileSync(path, b); return path;
}
const stopMock = LIVE ? () => {} : await start();
state.llm = { prompts: [{ note: 1, question: 'Maa, what colour was the hibiscus?' }, { note: 1, question: 'Who taught you about flowers?' }] };
const browsers = [];
async function phone(name, voice) {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${voice}`] }); browsers.push(b);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const p = await ctx.newPage(); p.setDefaultTimeout(LIVE ? 25000 : 12000);
  p.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  p.shot = (n) => p.screenshot({ path: `${OUT}/call-${name}-${n}.png` });
  p.btn = (n) => p.getByRole('button', { name: n, exact: typeof n === 'string' }).filter({ visible: true }).first();
  p.addLocatorHandler(p.getByRole('button', { name: 'Skip tutorial' }), (b) => b.click());
  p.see = (t) => p.getByText(t).filter({ visible: true }).first().waitFor();
  return p;
}
try {
  const [rohan, maa] = await Promise.all([phone('rohan', process.env.VOICE_A ?? buzz(`${OUT}/a.wav`, 120)), phone('maa', process.env.VOICE_B ?? buzz(`${OUT}/b.wav`, 210))]);
  await rohan.goto(`${BASE}/join/demo`);
  await rohan.btn('Talk to Maa').click();
  await rohan.btn('Talk in your own languages').click();
  await rohan.see('Calling Maa'); await rohan.shot('ringing');
  const [opened] = await Promise.all([rohan.context().waitForEvent('page'), rohan.btn("Open Maa's phone").click()]);
  await opened.waitForURL(/\?as=|\/$/); // the same browser would share a microphone, so a second one stands in for her phone
  const link = opened.url(); await opened.getByRole('button', { name: 'कॉल उठाएँ' }).waitFor({ timeout: 25000 });
  assert.equal(await rohan.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('auth-token') || k.includes('own-tab')).length), 1, 'her sign-in stays in her tab');
  step(`the other phone opens in its own tab and rings (${new URL(link).pathname})`);
  const session = await opened.evaluate(() => sessionStorage.getItem('kinfolk-own-tab')); await opened.close();
  await maa.addInitScript((s) => { sessionStorage.setItem('kinfolk.tab', '1'); if (!sessionStorage.getItem('kinfolk-own-tab')) sessionStorage.setItem('kinfolk-own-tab', s); }, session);
  await maa.goto(BASE); await maa.btn('कॉल उठाएँ').waitFor(); await maa.shot('rings');
  await maa.btn('कॉल उठाएँ').click();
  await Promise.all([rohan.see('Just talk. Maa will hear you.'), maa.btn('कॉल ख़त्म करें').waitFor()]);
  step('she answers in Hindi and both microphones listen without anyone pressing anything');

  const bubble = (p, own) => p.locator(own ? 'div[style*="flex-end"]' : 'div[style*="flex-start"]');
  await Promise.all([maa.see('Rohan बोल रहे हैं'), LIVE ? rohan.see('Maa is speaking') : rohan.see('[en-IN]')]); // the mock's English "voice" is not playable await rohan.shot('talking'); await maa.shot('talking');
  if (!LIVE) { await rohan.see('[en-IN]'); await rohan.see('Maa, what colour was the hibiscus?'); }
  step('each hears and reads the other in their own language');
  if (!LIVE) {
    // Silence for a while: the question on screen speaks up.
    await rohan.btn('Mute').click(); await maa.btn('माइक बंद करें').click();
    await rohan.see('Gone quiet? Ask Maa:'); await rohan.shot('prompt');
    await rohan.btn('Something else').click(); await rohan.see('Who taught you about flowers?');
    step('when the talk goes quiet, a question from their own memories comes forward');
  } else { await rohan.waitForTimeout(18000); await rohan.shot('later'); await maa.shot('later'); console.log((await rohan.locator('body').innerText()).slice(0, 1500)); console.log('---- maa\n', (await maa.locator('body').innerText()).slice(0, 1500)); }

  await rohan.btn('End call').click(); await rohan.see('Lovely to hear you two.'); await maa.see('आप दोनों की बातें'); await rohan.shot('after');
  await rohan.btn('Keep this').click(); await rohan.see('Kept in your memories');
  await rohan.btn('See what grew').click(); await rohan.see('+10'); await rohan.waitForTimeout(400); await rohan.shot('grew');
  step('hanging up ends it for both, a line is kept as a memory and the garden grows');
  assert.deepEqual(problems, []);
} catch (e) { let i = 0; for (const b of browsers) for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/call-failed-${i++}.png` }).catch(() => {}); console.log(problems); throw e; } finally { await Promise.all(browsers.map((b) => b.close())); stopMock(); }
