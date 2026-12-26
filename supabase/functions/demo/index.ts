// Gives a new demo account its own private, already lived-in family.
import { admin, serve } from '../_shared/http.ts';
import { HELLO, POSTCARD } from './files.ts';

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
serve(async (body, db) => {
  const d = await db.rpc<{ family: string; me: string; maa: string }>('start_demo', { p_lang: typeof body.lang === 'string' ? body.lang : 'en' });
  const server = admin();
  await Promise.all([
    server.put(`${d.family}/${d.maa}/hello.mp3`, bytes(HELLO), 'audio/mpeg'),
    server.put(`${d.family}/${d.me}/postcard.png`, bytes(POSTCARD), 'image/png'),
    server.update(`users?id=eq.${d.maa}`, { voice_clone: true }), // she is a computer voice to begin with
    server.eraseQueued(), // files of demos that have just expired
  ]);
  return { ok: true };
});
