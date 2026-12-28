// Rough handling: broken links, impatient tapping, pages opened directly, and no connection. Needs `npm run serve:web` and the local stack.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const B = 'http://localhost:8099', browser = await chromium.launch(), x = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await x.newPage(), errors = [], made = [];
p.setDefaultTimeout(10_000); p.on('pageerror', (e) => errors.push(e.message));
p.on('request', (r) => { const m = /rpc\/(create_quest|accept_quest|complete_quest)$/.exec(r.url()); if (m && r.method() === 'POST') made.push(m[1]); });
const button = (name) => p.getByRole('button', { name, exact: typeof name === 'string' }).last(), text = async () => (await p.locator('#root').innerText()).replace(/\s+/g, ' ');
const mash = (l) => l.evaluate((e) => { for (let i = 0; i < 10; i++) e.click(); }), on = (n) => p.waitForFunction((i) => document.querySelectorAll('[role=tab]')[i]?.getAttribute('aria-selected') === 'true', n);
const ok = (s) => console.log('ok -', s);

await p.goto(`${B}/join/demo`); await p.getByText('this bar fills').first().waitFor(); await button(/^Skip/).click(); await p.waitForTimeout(500);

await p.goto(B); await button(/^Flowers that remember\. 8$/).waitFor(); await p.getByRole('button', { name: /^Flowers that remember\. Rohan called Maa$/ }).first().click();
await p.waitForURL(/\/flowers\?at=/); await p.getByText('The secret of my rajma').first().waitFor(); 
const days = p.getByRole('button', { name: / \w+\. (Maa|Papa|Isha|Rohan) (called|left)/ }), played = [];
p.on('request', (r) => { const m = /tour\/(papa-hi|isha-en|maa-sweater-hi)\.mp3/.exec(r.url()); if (m) played.push(m[1]); });
assert.equal(await days.count(), 8);
for (let i = 0; i < 8; i++) {
  const d = days.nth(i), left = / left /.test(await d.getAttribute('aria-label')); await d.click(); await p.waitForTimeout(300);
  assert.equal(await p.getByRole('button', { name: 'Listen', exact: true }).filter({ visible: true }).count(), left ? 1 : 0, 'every voice note can be played');
  if (left && i) { await button('Listen').click(); await p.waitForTimeout(500); }
}
assert.deepEqual(played.sort(), ['isha-en', 'maa-sweater-hi', 'papa-hi']);
ok('a flower in the garden goes back to the day of the call, with the line that was kept, and every voice note plays');
await p.goto(`${B}/flowers`); await p.getByRole('button', { name: /Isha called Maa/ }).click(); await p.getByText('Isha called Maa').waitFor(); assert.equal(await p.getByText('No words were kept').count(), 0, 'nothing to say about somebody else\'s call');
await p.goto(`${B}/together`); await p.getByText('Waiting for Maa, Papa, Isha, no rush').first().waitFor();
await p.goto(`${B}/memories`); await p.getByText('Kept from a call').first().waitFor(); await p.getByText('सबसे आख़िर में एक चम्मच घी').first().waitFor();
await p.goto(B); await p.getByRole('radio', { name: /^Papa\. Warmth 47/ }).click(); await button('Talk to Papa').click(); await p.getByText('only Rohan and Maa can pick up').waitFor();
await p.goto(`${B}/warmth`); await p.getByText('47', { exact: true }).waitFor(); await p.goto(B); await p.getByRole('radio', { name: /^Maa/ }).click(); await button('Talk to Maa').waitFor();
ok('choosing Papa shows the warmth shared with him, and the choice is remembered');
await p.goto(`${B}/about/kinfolk`); await p.getByText('The garden pays you to talk').waitFor(); await p.waitForTimeout(1500);
assert.ok(await p.evaluate(() => [...document.images].filter((i) => i.src.includes('/shots/')).length >= 8 && [...document.images].every((i) => !i.complete || i.naturalWidth > 0)), 'every picture is there');
ok('the page about Kinfolk shows its pictures');

for (const u of ['/quest/not-a-uuid', '/live/abc', '/celebrate?r=null', '/celebrate?r=%7Bbad', '/celebrate?r=%7B%22unlocked%22%3A5%7D', '/voice?to=zzz', '/about/zzz', '/nowhere/at/all']) {
  await p.goto(B + u); await p.waitForTimeout(2200); assert.ok((await text()).length > 20, `${u} shows something`);
}
await p.goto(`${B}/live/abc`); await button('Try again').waitFor(); for (let i = 0; i < 12; i++) { await p.waitForTimeout(500); assert.ok(await button('Try again').isVisible(), 'the message stays'); }
ok('broken links always lead somewhere');

await p.goto(`${B}/quest/new?say=bring%20mangoes`); await button('Send quest').waitFor(); await p.waitForTimeout(100); await mash(button('Send quest'));
await p.waitForURL(`${B}/`); await p.waitForTimeout(500); assert.equal(made.filter((m) => m === 'create_quest').length, 1);
ok('ten taps on Send make one quest, and a page opened directly goes home');

await p.locator('[role=button]').filter({ hasText: 'From Maa' }).filter({ hasText: 'New' }).last().click();
await p.waitForURL(/quest\/[0-9a-f-]{36}/); await mash(button('I will do it')); await button('Mark as done').waitFor(); await p.waitForTimeout(500);
await button('Mark as done').click(); await mash(button('Finish quest')); await p.waitForURL(/celebrate/);
assert.deepEqual(made.filter((m) => m !== 'create_quest'), ['accept_quest', 'complete_quest']);
ok('ten taps on accept and finish count once');

await p.goto(`${B}/`); await button(/^Talk to/).waitFor(); await p.waitForTimeout(800); await x.setOffline(true);
for (const i of [1, 2, 3, 4, 0]) { await p.getByRole('tab').nth(i).click(); await on(i); }
await x.setOffline(false); await p.goto(`${B}/quest/new?say=bring%20curd`); await button('Send quest').waitFor(); await p.waitForTimeout(500); await x.setOffline(true);
await button('Send quest').click(); await p.getByText(/You seem to be offline/).first().waitFor(); assert.equal(await p.getByLabel('Quest title').inputValue(), 'bring curd', 'the words are kept');
await x.setOffline(false); await button('Send quest').click(); await p.waitForURL(`${B}/`);
ok('without a connection every tab opens, nothing typed is lost, and it can be sent when the line is back');

await p.goto(`${B}/quests`); await button(/वीडियो कॉल/).click(); await p.getByText('Teach me to make a video call').last().waitFor(); await button('I will do it').click(); await button('Mark as done').click(); await button('Finish quest').click(); await p.waitForURL(/celebrate/);
await p.getByText('Teach me to make a video call').last().waitFor(); await p.getByText('फ़ोन पर वीडियो कॉल करना सिखा देना').last().waitFor(); await p.goto(B);
ok('a finished favour is named in both languages');

assert.deepEqual(errors, []); ok('no page errors were raised'); await browser.close(); process.exit(0);
