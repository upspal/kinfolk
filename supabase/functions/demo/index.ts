// Gives a new demo account its own private, already lived-in family, and lets the visitor switch between its two characters.
import { admin, HttpError, serve } from '../_shared/http.ts';
import { HELLO, POSTCARD } from './files.ts';

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
serve(async (body, db) => {
  if (body.swap === true) {
    // The database decides who the caller may become; nothing the browser sends has a say.
    const email = await db.rpc<string | null>('demo_partner');
    if (!email) throw new HttpError(403, 'not_allowed');
    return { key: await admin().signInKey(email) };
  }
  const d = await db.rpc<{ family: string; me: string; maa: string }>('start_demo', { p_lang: typeof body.lang === 'string' ? body.lang : 'en' });
  const server = admin(), extras = Promise.all([
    server.put(`${d.family}/${d.maa}/hello.mp3`, bytes(HELLO), 'audio/mpeg'),
    server.put(`${d.family}/${d.me}/postcard.png`, bytes(POSTCARD), 'image/png'),
    server.eraseQueued(), // files of demos that have just expired
  ]);
  // The garden can be shown while its two files are still being put away.
  extras.catch((e) => console.error('demo files', e));
  (globalThis as any).EdgeRuntime?.waitUntil?.(extras);
  await server.update(`users?id=eq.${d.maa}`, { voice_clone: true }); // she is a computer voice to begin with
  return { ok: true, family: d.family };
});
