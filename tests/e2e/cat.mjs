// The garden cat: her short tutorial, then asking her to do things. Same needs as two-people.mjs.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { start, state } from '../functions/mock-sarvam.ts';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.KINFOLK_WEB ?? 'http://localhost:8099', LIVE = Boolean(process.env.KINFOLK_WEB), OUT = '.artifacts/e2e'; mkdirSync(OUT, { recursive: true });
const stopMock = LIVE ? () => {} : await start(), browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), step = (m) => console.log('ok -', m), problems = [];
const none = { person: 0, quest: 0, text: '', screen: 'none', language: 'none' };
const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], timezoneId: 'Asia/Kolkata', locale: 'en-IN' })).newPage(); p.setDefaultTimeout(LIVE ? 25000 : 12000);
await p.addInitScript(() => { window.sounds = []; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!window.sounds.includes(this)) window.sounds.push(this); return play.call(this); }; });
p.on('pageerror', (e) => { problems.push(e.message); console.log('page error at', p.url(), e.message.slice(0, 300), (e.stack ?? '').slice(0, 500)); });
const btn = (n) => p.getByRole('button', { name: n, exact: typeof n === 'string' }).filter({ visible: true }).first(), see = (t) => p.getByText(t).filter({ visible: true }).first().waitFor(), shot = (n) => p.screenshot({ path: `${OUT}/cat-${n}.png` });
const say = async (text, llm) => { const { reply, steps = [llm], ...extra } = llm; state.llm = { reply, steps: steps.map((x) => ({ ...none, ...x })), ...extra }; await btn('Ask the cat for help').click(); await p.getByLabel('Type it').fill(text); await p.getByLabel('Type it').press('Enter'); };
try {
  await p.goto(`${BASE}/join/demo`); await see('this bar fills'); await p.waitForTimeout(1700); await shot('hello');
  const heard = p.waitForResponse((r) => r.url().includes('/tour/en-0.mp3')); await p.getByRole('button', { name: 'Listen', exact: true }).last().click(); assert.ok((await heard).ok()); await p.waitForTimeout(600);
  // Moving on in the middle of a line speaks the next one, and only that one.
  const following = p.waitForResponse((r) => r.url().includes('/tour/en-1.mp3')); await btn('Next').click(); assert.ok((await following).ok()); await p.waitForTimeout(500);
  assert.deepEqual(await p.evaluate(() => window.sounds.filter((a) => !a.paused).map((a) => a.src.split('/').pop().split('?')[0])), ['en-1.mp3']); await btn('Stop').click();
  // The faces hop one after another. Trying Papa changes the bar and the buttons, and moving on brings Maa back.
  await see('Tap a face to switch'); const faces = ['Maa', 'Papa', 'Isha'].map((n) => p.getByRole('radio', { name: new RegExp(`^${n}`) })), high = [0, 0, 0], rest = [1e9, 1e9, 1e9], peak = [0, 0, 0]; await p.waitForTimeout(700);
  const began = Date.now();
  for (let i = 0; i < 60; i++) { const y = await p.evaluate(() => [...document.querySelectorAll('[role=radio]')].map((e) => e.getBoundingClientRect().top)); y.forEach((v, k) => { if (v < rest[k]) { rest[k] = v; peak[k] = Date.now() - began; } high[k] = Math.max(high[k], v); }); await p.waitForTimeout(16); }
  assert.ok(high.every((h, k) => h - rest[k] > 6), 'each face hops'); assert.equal(new Set(peak).size, 3, 'and not together'); await shot('people');
  await faces[1].click(); await btn('Talk to Papa').waitFor(); assert.equal(await p.getByText('For Papa', { exact: true }).count(), 2); await see('For everyone'); await shot('papa');
  await btn('Next').click(); await btn('Talk to Maa').waitFor(); assert.equal(await p.getByText('For Maa', { exact: true }).count(), 2);
  await see('Powered by Sarvam Saaras, Translate, Voice Cloning');
  const top = () => btn('Talk to Maa').evaluate((e) => e.getBoundingClientRect().top), tops = new Set(); await p.waitForTimeout(900); for (let i = 0; i < 12; i++) { tops.add(Math.round(await top())); await p.waitForTimeout(90); }
  assert.ok(tops.size > 2, 'the button she points at bounces'); await shot('call');
  await btn('Talk to Maa').click(); await btn('Talk in your own languages').waitFor(); await btn('Go back').click(); // the real button counts too
  await see('it becomes a quest for Maa.'); await p.waitForTimeout(900); await shot('quest'); await btn('Next').click(); await see('any language'); await btn('Next').click();
  await see('you earn XP'); await p.waitForTimeout(1000); await shot('waiting'); await btn('Next').click(); await see('hear it in your own language'); await p.waitForTimeout(1000); await shot('note');
  await btn('Next').click(); await p.waitForTimeout(1200); await shot('last');
  await btn('Start exploring').click(); await see('You are Rohan'); await p.waitForTimeout(500); const still = await top(); await p.waitForTimeout(300); assert.equal(await top(), still); await p.reload(); await see('You are Rohan'); await p.waitForTimeout(600);
  assert.equal(await btn('Skip tutorial').count(), 0);
  step('the cat greets a visitor once, bounces what she talks about, and lets them wander off at any point');

  await btn('Ask the cat for help').click(); await see('Tell me what you want'); await p.waitForTimeout(600); await shot('ask'); await btn('Go back').click();
  await say('what do I have to do today', { action: 'answer', reply: 'Maa needs her medicines tomorrow evening.' });
  await see(LIVE ? /medicine/i : 'Maa needs her medicines'); await shot('answer'); await btn('Go back').click();
  await say('show me the garden decorations', { action: 'open', screen: 'garden', reply: 'Here is your garden.' }); await p.waitForURL(/\/garden/); await btn('Go back').click();
  await say('make the text bigger', { action: 'bigger_text', reply: 'Shall I make everything bigger?' });
  await btn('Comfort Mode').waitFor(); await p.waitForTimeout(600); await shot('confirm'); await btn('Comfort Mode').click(); await btn('Talk to Maa').waitFor(); await p.waitForTimeout(500); await shot('comfort');
  step('asked in plain words, she answers, opens a screen, and makes the text bigger after a yes');
  await say('switch to light colours, then ask Maa to get vegetables, and open the garden', { reply: 'Shall I do all three?', steps: [{ action: 'light' }, { action: 'ask_favour', text: 'get vegetables' }, { action: 'open', screen: 'garden' }], title: 'Get vegetables', description: '', category: 'errand', difficulty: 'easy', due_day: 'none', due_time: null, location: null, objectives: [] });
  await btn('Yes, do all of it').waitFor(); await p.waitForTimeout(600); await shot('several'); await btn('Yes, do all of it').click(); await see('Is this right?'); await btn('Send quest').click();
  await see('Shall we do the next thing?'); await p.waitForTimeout(500); await shot('next'); await btn('Your garden').click(); await p.waitForURL(/\/garden/); await btn('Go back').click();
  step('three things asked in one breath all happen, one after another');
  await say('tell Maa to call the plumber', { action: 'ask_favour', text: 'Maa, please call the plumber', reply: 'Let us write that down.', title: 'Call the plumber', description: '', category: 'care', difficulty: 'easy', due_day: 'none', due_time: null, location: null, objectives: [] }); // one answer for both questions
  await see('Is this right?'); await shot('favour'); await p.goto(BASE);
  await say('call Maa', { action: 'call', person: 1, reply: 'Shall I call Maa?' }); await btn('No, something else').waitFor(); await p.getByRole('button', { name: 'Call Maa', exact: true }).last().click(); await see('Calling Maa'); await Promise.all([p.waitForResponse((r) => r.url().includes('end_live_call') && r.request().method() === 'POST'), btn('Stop calling').click()]);
  step('a favour becomes a quest to check, and a call starts after a yes');
  if (!LIVE) {
    const quest = { title: 'Pick up medicines', description: '', category: 'care', difficulty: 'easy', due_day: 'none', due_time: null, location: null, objectives: [] };
    const speak = async () => { state.llm = quest; await p.goto(`${BASE}/quest/new`); await btn('Tap to speak').click(); await p.waitForTimeout(2500); await btn('Tap to finish').click(); };
    state.prism = ['message', 0.95, 0.02]; await speak(); await see('That sounds like a message'); await p.waitForTimeout(400); await shot('message');
    await btn('No, make it a quest').click(); await see('Is this right?');
    await speak(); await btn('Send it as a voice message').click(); await btn('Send').waitFor(); await btn(/^Listen/).click(); await btn(/^Stop/).waitFor(); await shot('message-voice');
    await btn('Send').click(); await p.waitForURL(/celebrate/);
    step('a spoken message is offered as a voice note, and the same recording is sent');
    state.prism = ['task', 0.95, 0.9]; await speak(); await btn('Send quest').click(); await see('Please check this first'); await p.waitForTimeout(500); await shot('medicine');
    await btn('Change something').click(); await see('Is this right?'); await p.waitForTimeout(500); await btn('Send quest').click(); await btn('Yes, send it').click(); await see(/Quest sent to/);
    state.prism = ['neither', 0.95, 0.02]; await speak(); await see('I am not sure what you need'); await shot('unsure'); await btn('Say it again').click(); await btn('Tap to speak').waitFor();
    state.prism = ['message', 0.95, 0.02]; await p.goto(BASE); await p.waitForTimeout(500); await say('tell Maa I miss her', { action: 'ask_favour', person: 1, text: 'I miss you', reply: 'Shall I ask her?' }); await p.waitForURL(/\/voice/); await see('Say it in your own voice'); await shot('instead');
    state.prism = ['task', 0.95, 0.03]; step('medicines get a second look, unclear words are asked again, and the cat opens the recorder for a message');
  }
  if (!LIVE) { await p.goto(BASE); await p.waitForTimeout(500); await say('blah', { action: 'finish_quest', quest: 99, reply: 'Done!' }); await see('I did not catch that'); step('when she is not sure, she says so'); }
  await p.goto(BASE); const own = p.waitForResponse((r) => r.url().includes('/tour/maa-en.mp3')); await btn("Hear it in Maa's voice").click(); assert.ok((await own).ok()); await p.waitForTimeout(400); await btn('Stop').click();
  await btn('Ask the cat for help').click(); await see('Try saying'); await btn('Turn on dark mode, and ask Maa to bring milk tomorrow').waitFor(); await p.waitForTimeout(500); await shot('try'); await p.getByRole('button', { name: 'Go back' }).last().click();
  step('her demo note plays at once in her voice, and the cat suggests two things in one breath');
  await p.goto(`${BASE}/me`); await btn('Change your character').click(); const pick = (n) => p.getByRole('radio', { name: n, exact: true });
  await pick('Hibiscus clip').click(); await p.getByRole('radio', { name: 'Hibiscus clip', checked: true }).waitFor(); await p.waitForTimeout(1200); await p.reload(); await p.getByRole('radio', { name: 'Hibiscus clip', checked: true }).waitFor(); await pick('None').click(); await p.waitForTimeout(800);
  step('a hat can be put on, stays on, and comes off');
  await p.goto(`${BASE}/settings`); const tried = p.waitForResponse((r) => r.url().includes('/tour/voice-en-shubh.mp3')); await p.getByRole('radio', { name: 'Shubh' }).click(); assert.ok((await tried).ok());
  await p.waitForTimeout(1200); await p.reload(); await p.getByRole('radio', { name: 'Shubh', checked: true }).waitFor(); await p.getByRole('radio', { name: 'Shubh' }).scrollIntoViewIfNeeded(); await shot('voices');
  step('the voice that reads aloud can be heard, chosen and is remembered');
  await p.goto(BASE); await btn(/^Switch to Maa/).click(); await btn('English letters (Hinglish)').waitFor(); await p.waitForTimeout(600); await shot('letters'); await btn('English letters (Hinglish)').click(); await btn('Rohan banen (Switch to Rohan)').waitFor(); await see(/Aap Maa hain/); await p.goto(`${BASE}/settings`);
  await p.getByRole('radio', { name: 'Namaste' }).click(); await see('Sirf likhawat'); await p.waitForTimeout(400); await shot('letters-settings'); await p.goto(BASE); await see(/Maa/); await p.waitForTimeout(1500); await shot('letters-home');
  const shown = async () => (await p.locator('#root').innerText()).replace(/[^\u0900-\u097F]/g, '');
  assert.equal(await shown(), '', 'no Hindi letters are left on Home'); for (const x of ['quests', 'together', 'memories', 'me']) { await p.goto(`${BASE}/${x}`); await p.waitForTimeout(1200); await shot(`letters-${x}`); assert.equal(await shown(), '', x); }
  step('Hindi can be written in English letters, everywhere, and the choice is remembered');
  assert.deepEqual(problems, []);
} catch (e) { await shot('failed'); console.log(problems); throw e; } finally { await browser.close(); stopMock(); }
