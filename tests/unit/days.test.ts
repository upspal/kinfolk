import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayIn, keepsDay } from '../../supabase/functions/_shared/days.ts';

test('the day after tomorrow is noticed in every language, and ordinary words are left alone', () => {
  for (const t of ['परसों शाम को दवा ले आना', 'parso aana', 'পরশু এসো', 'परवा ये', 'પરમ દિવસે આવજે', 'ਪਰਸੋਂ ਆਵੀਂ']) assert.equal(dayIn(t), 'either', t);
  for (const t of ['நாளை மறுநாள் வா', 'ఎల్లుండి రా', 'ನಾಡಿದ್ದು ಬಾ', 'മറ്റന്നാൾ വരണം', 'Come the day after tomorrow']) assert.equal(dayIn(t), 'after', t);
  for (const t of ['முந்தாநாள் வந்தேன்', 'మొన్న వచ్చాను', 'ಮೊನ್ನೆ ಬಂದೆ', 'മിനിഞ്ഞാന്ന് വന്നു']) assert.equal(dayIn(t), 'before', t);
  for (const t of ['कल शाम को आना', 'मुझे परवाह नहीं', 'परवानगी', 'Come tomorrow', 'a person at the door', 'நாளை வா', 'నేను వస్తాను']) assert.equal(dayIn(t), null, t);
});
test('a translation must name the same day', () => {
  assert.ok(keepsDay('Bring it the day after tomorrow.', 'en', 'either')); assert.ok(keepsDay('I went the day before yesterday.', 'en', 'either'));
  for (const t of ['Bring it tomorrow evening.', 'Bring it the evening after tomorrow.', 'Bring it the evening after the day after tomorrow.', 'I went to the doctor the day after tomorrow.']) assert.equal(keepsDay(t, 'en', 'either'), false, t);
  assert.ok(keepsDay('I saw your note, please come the day after tomorrow.', 'en', 'after')); assert.equal(keepsDay('ఎల్లుండి రా', 'te', 'before'), false); assert.equal(keepsDay('আগামীকাল এসো', 'bn', 'after'), false); assert.equal(keepsDay('उद्या परवा ये', 'mr', 'after'), false);
});
