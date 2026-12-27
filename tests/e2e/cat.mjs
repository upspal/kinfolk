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
p.on('pageerror', (e) => { problems.push(e.message); console.log('page error at', p.url(), e.message.slice(0, 300), (e.stack ?? '').slice(0, 500)); });
const btn = (n) => p.getByRole('button', { name: n, exact: typeof n === 'string' }).filter({ visible: true }).first(), see = (t) => p.getByText(t).filter({ visible: true }).first().waitFor(), shot = (n) => p.screenshot({ path: `${OUT}/cat-${n}.png` });
const say = async (text, llm) => { const { reply, steps = [llm], ...extra } = llm; state.llm = { reply, steps: steps.map((x) => ({ ...none, ...x })), ...extra }; await btn('Ask the cat for help').click(); await p.getByLabel('Type it').fill(text); await p.getByLabel('Type it').press('Enter'); };
try {
  await p.goto(`${BASE}/join/demo`); await btn('Show me around').waitFor(); await p.waitForTimeout(1700); await shot('hello');
  const heard = p.waitForResponse((r) => r.url().includes('/tour/en-0.mp3')); await p.getByRole('button', { name: 'Listen', exact: true }).last().click(); assert.ok((await heard).ok()); await btn('Stop').click();
  await btn('Show me around').click(); await see('Powered by Sarvam Saaras, Translate, Voice Cloning'); await p.waitForTimeout(900); await shot('call');
  await btn('Try it').click(); await btn('Talk in your own languages').waitFor(); await btn('Go back').click();
  await see('Or leave a voice note.'); await btn('Voice').click(); await btn('Go back').click(); // the real button counts too
  await see('it becomes a quest'); await shot('quest'); await btn('Next').click(); await see('any language'); await btn('Next').click(); await p.waitForTimeout(1200); await shot('last');
  await btn('Start exploring').click(); await see('You are Kabir'); await p.reload(); await see('You are Kabir'); await p.waitForTimeout(600);
  assert.equal(await btn('Skip tutorial').count(), 0);
  step('the cat greets a visitor once, shows five things, and lets them wander off at any point');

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
  if (!LIVE) { await p.goto(BASE); await p.waitForTimeout(500); await say('blah', { action: 'finish_quest', quest: 99, reply: 'Done!' }); await see('I did not catch that'); step('when she is not sure, she says so'); }
  await p.goto(BASE); await btn(/^Switch to Maa/).click(); await see('आप'); await p.goto(`${BASE}/settings`);
  await p.getByRole('radio', { name: 'Namaste' }).click(); await see('Sirf likhawat'); await p.waitForTimeout(400); await shot('letters-settings'); await p.goto(BASE); await see(/Maa/); await p.waitForTimeout(1500); await shot('letters-home');
  const shown = async () => (await p.locator('#root').innerText()).replace(/[^\u0900-\u097F]/g, '');
  assert.equal(await shown(), '', 'no Hindi letters are left on Home'); for (const x of ['quests', 'together', 'memories', 'me']) { await p.goto(`${BASE}/${x}`); await p.waitForTimeout(1200); await shot(`letters-${x}`); assert.equal(await shown(), '', x); }
  step('Hindi can be written in English letters, everywhere, and the choice is remembered');
  assert.deepEqual(problems, []);
} catch (e) { await shot('failed'); console.log(problems); throw e; } finally { await browser.close(); stopMock(); }
