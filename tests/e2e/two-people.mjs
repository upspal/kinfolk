// Two real browsers, two new accounts, one family: the acceptance criteria end to end.
// Needs: local stack, `npm run build:web`, `npm run serve:web`, and functions served
// with tests/functions/test.env. Run: npm run test:e2e
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { start, state } from '../functions/mock-sarvam.ts';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.KINFOLK_WEB ?? 'http://localhost:8099', OUT = '.artifacts/e2e';
mkdirSync(OUT, { recursive: true });
state.llm = { title: 'मेरी दवाइयाँ ले आना', description: 'घर आते समय थोड़ी सी देखभाल।', category: 'care', difficulty: 'easy', due_day: 'none', due_time: null, location: 'Gupta Medical', objectives: [], xp_reward: 500 };
const stopMock = await start();
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const calls = () => state.calls.map((c) => c.path);
const problems = [], step = (m) => console.log('ok -', m), run = Date.now().toString(36);
async function phone(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  const p = await ctx.newPage(); p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  p.shot = (n) => p.screenshot({ path: `${OUT}/${name}-${n}.png` });
  p.btn = (n, exact = true) => p.getByRole('button', { name: n, exact }).filter({ visible: true }).first();
  p.addLocatorHandler(p.getByRole('button', { name: /^(Skip tutorial|यह परिचय छोड़ें)$/ }), (b) => b.click()); // the cat has its own test
  p.see = (t, exact = false) => p.getByText(t, { exact }).filter({ visible: true }).first().waitFor();
  return p;
}
async function register(p, name, comfort) {
  await p.goto(BASE);
  await p.getByLabel('Email').fill(`${name.toLowerCase()}-${run}@example.test`);
  await p.getByLabel('Password').fill('garden-gate-42');
  // What people type must be on top of the panel's pixel layers, not hidden under them.
  assert.ok(await p.getByLabel('Email').evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2)[0] === el && getComputedStyle(el).position !== 'static'; }), 'typed text is hidden');
  await p.btn('Create account').click();
  await p.getByLabel('Your name at home').fill(name);
  await p.getByRole('radio', { name: comfort ? 'dadi' : 'indigo' }).click();
  if (comfort) await p.getByRole('radio', { name: 'Comfort Mode' }).click();
  await p.btn('Continue').click();
  await p.see('Find your family');
}
try {
  const [maa, kabir] = await Promise.all([phone('maa'), phone('kabir')]);
  await Promise.all([register(maa, 'Maa', true), register(kabir, 'Kabir', false)]);
  step('two people register independently');

  await maa.getByLabel('Family name').fill('Sharma nest');
  await maa.btn('Start a new home').click();
  const code = (await maa.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/).textContent()).trim();
  await maa.shot('invite');
  const stranger = await phone('stranger'); // signed out: the link must lead to sign-in, not a blank page
  await stranger.goto(`${BASE}/join/${code}`); await stranger.btn('Create account').waitFor(); await stranger.context().close();
  await kabir.goto(`${BASE}/join/${code}`);
  await kabir.btn('Join family').waitFor();
  assert.equal((await kabir.getByLabel('Invitation code').inputValue()).replace(/\W/g, ''), code.replace(/\W/g, ''));
  await kabir.btn('Join family').click();
  await kabir.see('Warmth 30/100');
  await maa.see('Warmth 30/100'); // arrives live, no reload
  step('they join one family and see the same world');

  await maa.btn('Ask for something').click();
  await maa.btn('Tap to speak').click();
  await maa.btn('Tap to finish').waitFor();
  await maa.waitForTimeout(1800);
  await maa.btn('Tap to finish').click();
  await maa.see('Is this right?');
  await maa.see('medicines ले आना');
  assert.equal(await maa.getByLabel('Quest title').inputValue(), 'मेरी दवाइयाँ ले आना');
  await maa.shot('voice-draft');
  await maa.btn('Send quest').click();
  await maa.see('Quest sent to Kabir');
  step('a spoken request becomes a confirmed quest (Saaras + LLM contract, mocked models)');

  await kabir.see('मेरी दवाइयाँ ले आना'); // live
  await kabir.btn(/^Notifications, 1$/).click();
  await kabir.see('Maa sent you a quest'); await kabir.shot('notification');
  await kabir.getByText('Maa sent you a quest').click();
  // Hold back the reply to "accept": the quest updates live, and the next button must already work.
  let release; const held = new Promise((ok) => { release = ok; });
  await kabir.route('**/rpc/accept_quest', async (route) => { const r = await route.fetch(); await held; await route.fulfill({ response: r }).catch(() => {}); });
  await kabir.btn('I will do it').click();
  await kabir.see('Accepted');
  await maa.see('Accepted').catch(async () => { await maa.goto(`${BASE}/quests`); await maa.getByRole('radio', { name: 'I asked' }).click(); await maa.see('Accepted'); });
  step('the recipient is notified and accepts');

  await kabir.btn('Mark as done').click();
  await kabir.getByLabel('Add a note (optional)').fill('On the kitchen shelf');
  await kabir.btn('Finish quest').click();
  await kabir.see('Lovely!'); release(); await kabir.see('+5', true); await kabir.see('+2', true);
  await kabir.waitForTimeout(500); await kabir.shot('celebrate');
  await kabir.btn('Back to the garden').click();
  await kabir.see('Warmth 32/100');
  await maa.goto(BASE); await maa.see('Warmth 32/100');
  await maa.see('Kabir finished "मेरी दवाइयाँ ले आना"');
  step('rewards arrive once and both see warmth and history change');

  await maa.btn('Talk to Kabir').click(); // recording starts by itself
  await maa.btn('Tap to finish').waitFor(); await maa.waitForTimeout(2600);
  await maa.btn('Tap to finish').click();
  await maa.btn('Send').click();
  await maa.see('Lovely!');
  await kabir.see('Warmth 36/100');
  await kabir.see('[en-IN]'); // translated for the English reader
  await kabir.shot('home');
  await kabir.btn('Listen').click(); await kabir.btn('Stop').waitFor();
  assert.equal(await kabir.getByRole('button', { name: "Hear it in Maa's voice" }).count(), 0, 'off until she allows it');
  step('an asynchronous voice message is sent, transcribed, translated and played');

  await maa.goto(`${BASE}/settings`); await maa.btn('Turn on').click(); await maa.btn('Turn off').waitFor();
  await kabir.goto(`${BASE}/together`); await kabir.see('A translation spoken by AI. Maa allowed it.');
  await kabir.btn("Hear it in Maa's voice").click(); await kabir.waitForTimeout(1500);
  assert.ok(calls().includes('/voices/clone')); await kabir.shot('own-voice');
  step('a translation is spoken in her voice once she allows it');

  await maa.goto(BASE); await maa.see('Heard').catch(() => {}); await maa.waitForTimeout(800); await maa.shot('home');
  await maa.goto(`${BASE}/settings`);
  await maa.getByRole('radio', { name: 'Playful Mode' }).click(); await maa.btn('Save').click();
  await maa.goto(BASE); await maa.see('Warmth 36/100'); await maa.shot('playful');
  step('switching between Comfort and Playful keeps the same data');

  await kabir.goto(`${BASE}/memories`);
  await kabir.btn('Share a memory').click();
  await kabir.btn('Say it instead').click(); await kabir.btn('Tap to finish').waitFor(); await kabir.waitForTimeout(1500); await kabir.btn('Tap to finish').click();
  await kabir.waitForFunction(() => [...document.querySelectorAll('textarea')].some((x) => x.value.includes('medicines'))); await kabir.shot('caption');
  await kabir.getByLabel('Write a memory').fill('Rain on the tin roof');
  await kabir.btn('Add to the wall').click(); await kabir.see('Lovely!');
  await maa.goto(`${BASE}/memories`); await maa.see('Rain on the tin roof');
  await maa.btn('Hug').click(); await maa.btn('Hug, 1').waitFor();
  await maa.goto(BASE); await maa.goto(`${BASE}/memories?add=1`); await maa.getByLabel('Write a memory').fill('आज आँगन में गुड़हल खिला'); await maa.btn('Add to the wall').click(); await maa.see('Lovely!');
  await kabir.goto(`${BASE}/memories`); await kabir.see('गुड़हल'); await kabir.getByLabel('Find a memory').fill('flower'); await kabir.btn('Search').click();
  await kabir.see('Closest first'); await kabir.getByText('Rain on the tin roof').waitFor({ state: 'detached' }); await kabir.see('गुड़हल'); await kabir.waitForTimeout(700); await kabir.shot('search');
  await kabir.btn('Show all').click(); await kabir.see('Rain on the tin roof');
  step('a caption is spoken, a memory is shared and answered, and found by meaning in another language');

  await kabir.goto(`${BASE}/settings`);
  await kabir.getByRole('radio', { name: 'தமிழ்' }).click();
  await kabir.btn('Save').click();
  await kabir.waitForTimeout(800);
  await kabir.goto(BASE); await kabir.see('நெருக்கம்'); await kabir.waitForTimeout(800); await kabir.shot('tamil');
  await kabir.goto(`${BASE}/notifications`); await kabir.see('வேலை அனுப்பியுள்ளார்'); await kabir.shot('tamil-notices');
  step('the whole app, notifications included, switches to Tamil');

  await maa.goto(BASE); await maa.btn('New quest').or(maa.btn('Ask for something')).click();
  const [files] = await Promise.all([maa.waitForEvent('filechooser'), maa.btn('Choose a photo').click()]);
  await files.setFiles(new URL('../fixtures/shopping-list.jpg', import.meta.url).pathname);
  await maa.see('Is this right?'); await maa.see('On your list'); await maa.see('आटा 5 kg'); await maa.shot('list');
  await maa.btn('Send quest').click(); await maa.see(/Quest sent to/);
  step('a photographed list becomes a quest (Document AI contract, mocked)');

  await maa.goto(`${BASE}/settings`); await maa.btn('Change password').click();
  await maa.getByLabel('Current password').fill('wrong-one'); await maa.getByLabel('New password').fill('garden-gate-43');
  await maa.getByRole('button', { name: 'Change password' }).last().click(); await maa.see('That is not your current password.');
  await maa.getByLabel('Current password').fill('garden-gate-42'); await maa.getByRole('button', { name: 'Change password' }).last().click(); await maa.see('Your password is changed.');
  await kabir.goto(`${BASE}/settings`); await kabir.btn('இந்தக் குடும்பத்தை விட்டு விலகுங்கள்').click(); await kabir.waitForTimeout(500); await kabir.shot('leave');
  await kabir.getByRole('button', { name: 'இந்தக் குடும்பத்தை விட்டு விலகுங்கள்' }).last().click(); await kabir.getByLabel(/./).first().waitFor();
  await maa.goto(`${BASE}/notifications`); await maa.see('Kabir has left the family');
  step('a password can be changed and a family can be left');

  await maa.goto(`${BASE}/settings`); await maa.btn('Sign out').click(); await maa.btn('Create account').waitFor();
  step('signing out works');

  const judge = await phone('judge');
  await judge.goto(BASE); await judge.btn('Try the demo').click();
  await judge.see('Warmth 62/100'); await judge.see('Kabir, I missed you a lot today. Did you eat?'); await judge.see('You are Kabir'); await judge.waitForTimeout(800); await judge.shot('demo');
  await judge.btn('Listen').click(); await judge.btn('Stop').waitFor();
  await judge.goto(`${BASE}/quest/new`); await judge.btn('Type it').click(); await judge.getByLabel('Quest title').fill('Send the pickle recipe'); await judge.btn('Send quest').click(); await judge.see('Quest sent to Maa');
  await judge.goto(BASE); await judge.btn('Switch to Maa').click(); await judge.btn('कबीर बनें (Switch to Kabir)').waitFor(); await judge.see('Send the pickle recipe'); await judge.waitForTimeout(800); await judge.shot('maa-view');
  await judge.goto(`${BASE}/quests`); await judge.getByRole('radio', { name: 'मेरे लिए' }).waitFor(); await judge.see('Send the pickle recipe');
  await judge.goto(BASE); await judge.btn('कबीर बनें (Switch to Kabir)').click(); await judge.btn('Switch to Maa').waitFor(); await judge.see('Weekend groceries');
  await judge.goto(`${BASE}/memories`); await judge.see('Did I get the swing right?');
  await judge.goto(BASE); await judge.btn('Leave the demo and sign in').click(); await judge.btn('Create account').waitFor();
  await judge.goto(BASE); await judge.btn('Create account').waitFor(); // and it stays that way
  const visitor = await phone('visitor'); await visitor.goto(`${BASE}/join/demo`); await visitor.see('Warmth 62/100');
  await visitor.goto(`${BASE}/join/demo`); await visitor.see('Warmth 62/100');
  const bg = (p) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await visitor.goto(`${BASE}/settings`); await visitor.getByRole('radio', { name: 'Dark' }).click(); assert.equal(await bg(visitor), 'rgb(19, 26, 46)');
  await visitor.waitForTimeout(500); await visitor.shot('dark-settings');
  for (const [path, words] of [['', 'Warmth 62/100'], ['/quests', 'Weekend groceries'], ['/memories', 'Did I get the swing right?'], ['/together', 'Maa'], ['/me', 'Kabir'], ['/quest/new', 'Tap to speak']]) {
    await visitor.goto(BASE + path); await visitor.see(words); await visitor.waitForTimeout(900); await visitor.shot(`dark${path.replaceAll('/', '-')}`);
  }
  await visitor.goto(BASE); await visitor.btn('Switch to Maa').click(); await visitor.btn('कबीर बनें (Switch to Kabir)').waitFor(); await visitor.waitForTimeout(900); await visitor.shot('dark-maa');
  step('dark mode is remembered and works on every tab');
  step('a judge gets a living garden from the button or the demo link');

  assert.deepEqual(problems, []);
  step('signing out works and no page errors were raised');
} catch (e) {
  await Promise.all(browser.contexts().flatMap((c) => c.pages()).map((p, i) => p.screenshot({ path: `${OUT}/FAILED-${i}.png` })));
  console.error('FAILED', e.message, problems); process.exitCode = 1;
} finally { await browser.close(); stopMock(); }
