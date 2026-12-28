// Records the demo's Maa once: her hello in every demo garden, and the clips on the front page and /about/how.
// She is a computer voice (Bulbul); her English is that voice copied with Voice Cloning, as in the app.
// To give her another voice, change MAA. Run: SARVAM_API_KEY=... npx tsx scripts/demo-voices.mts, then deploy the `demo` function.
import { readFileSync, writeFileSync } from 'node:fs';
import { createSarvam } from '../supabase/functions/_shared/sarvam';

const MAA = 'simran_enhi_companion';
const sarvam = createSarvam((k) => (k === 'SARVAM_TTS_SPEAKER' ? MAA : process.env[k])), save = (name: string, sound: string) => writeFileSync(`public/tour/maa-${name}.mp3`, Buffer.from(sound, 'base64'));
const [hello, ask] = await Promise.all([sarvam.speak('रोहन, आज तुम्हारी बहुत याद आई। खाना खा लिया?', 'hi-IN'), sarvam.speak('बेटा, कल शाम को, उम्म, नहीं नहीं, परसों शाम को मेरी बीपी की दवा ले आना', 'hi-IN')]);
save('hi', hello); save('ask', ask);
save('en', await sarvam.speakLike(new Blob([Buffer.from(hello, 'base64')], { type: 'audio/mpeg' }), 'maa.mp3', 'Rohan, I missed you a lot today. Did you eat?', 'en-IN'));
const file = 'supabase/functions/demo/files.ts';
writeFileSync(file, readFileSync(file, 'utf8').replace(/(export const HELLO = ')[^']*/, `$1${hello}`));
