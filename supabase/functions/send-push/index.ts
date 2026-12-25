// Called by the database trigger on notifications. Delivers through Expo Push.
import { admin, env, HttpError, json, uuid } from '../_shared/http.ts';

const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

Deno.serve(async (req) => {
  try {
    const secret = env('PUSH_WEBHOOK_SECRET');
    if (!secret || !same(req.headers.get('x-push-secret') ?? '', secret)) return json({ error: 'forbidden' }, 403);
    const db = admin();
    const n = await db.one(`notifications?id=eq.${uuid((await req.json()).notification_id)}&select=*`);
    const tokens = (await db.select(`push_tokens?user_id=eq.${n.user_id}&select=token`)).map((t) => t.token);
    if (!tokens.length) return json({ sent: 0 });
    const access = env('EXPO_ACCESS_TOKEN');
    const res = await fetch(env('EXPO_PUSH_URL') || 'https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(access ? { Authorization: `Bearer ${access}` } : {}) },
      body: JSON.stringify(tokens.map((to) => ({ to, title: n.title, body: n.body, sound: 'default', data: { type: n.type, id: n.reference_id } }))),
      signal: AbortSignal.timeout(10_000),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(`expo ${res.status}`);
    // Tickets come back in order; forget devices that uninstalled the app.
    for (const [i, t] of (out.data ?? []).entries()) {
      if (t?.details?.error === 'DeviceNotRegistered') await db.del(`push_tokens?token=eq.${encodeURIComponent(tokens[i])}`);
    }
    return json({ sent: tokens.length });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code }, e.status);
    console.error(e);
    return json({ error: 'push_failed' }, 502);
  }
});
