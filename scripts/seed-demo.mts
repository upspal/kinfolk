// Fills a LOCAL stack with a believable family. Run: npm run seed
// Everything goes through the same RPCs the app uses; only dates are moved back.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const env = JSON.parse(out.slice(out.indexOf('{')));
if (!/127\.0\.0\.1|localhost/.test(env.API_URL)) throw new Error('The demo seed only runs against a local stack.');
const PASSWORD = 'kinfolk-demo';
const db = new pg.Client(env.DB_URL);
await db.connect();
await db.query("delete from families where created_by in (select id from auth.users where email like '%@kinfolk.demo')");
await db.query("delete from auth.users where email like '%@kinfolk.demo'");

const ok = async (p: PromiseLike<{ data: any; error: any }>) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
async function person(email: string, profile: object, avatar: string) {
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
  const { user } = await ok(c.auth.signUp({ email, password: PASSWORD }));
  await ok(c.rpc('update_avatar', { p_avatar: avatar }));
  await ok(c.from('users').update({ ...profile, onboarded: true }).eq('id', user.id));
  return { c, id: user.id as string };
}
const maa = await person('maa@kinfolk.demo', { display_name: 'Maa', preferred_language: 'hi', interface_mode: 'comfort', phone: '+91 00000 00001' }, 'dadi');
const kabir = await person('kabir@kinfolk.demo', { display_name: 'Kabir', preferred_language: 'en', interface_mode: 'playful', phone: '+91 00000 00002' }, 'indigo');
const f = await ok(maa.c.rpc('create_family', { p_name: 'Sharma nest' }));
await ok(kabir.c.rpc('join_family', { p_code: f.invite_code }));
const rel = (await db.query('select id from relationships where family_id=$1', [f.id])).rows[0].id;

/** Moves everything that exists so far one day into the past. */
const nextDay = async () => {
  for (const [t, cols] of Object.entries({
    warmth_events: ['created_at'], activity_events: ['created_at'], user_xp_events: ['created_at'], memories: ['created_at'], notifications: ['created_at'], calls: ['created_at'], quests: ['created_at', 'completed_at', 'accepted_at', 'due_date'], relationships: ['last_interaction_at'],
  })) {
    const scope = { warmth_events: 'relationship_id=$1', user_xp_events: 'user_id = any($1)', relationships: 'id=$1' }[t] ?? 'family_id=$1';
    const arg = t === 'user_xp_events' ? [maa.id, kabir.id] : t === 'warmth_events' || t === 'relationships' ? rel : f.id;
    await db.query(`update ${t} set ${cols.map((c) => `${c} = ${c} - interval '1 day'`).join(', ')} where ${scope}`, [arg]);
  }
  await db.query("update warmth_events set event_day = event_day - 1 where relationship_id=$1", [rel]);
  await db.query('update user_xp_events set event_day = event_day - 1 where user_id = any($1)', [[maa.id, kabir.id]]);
  await db.query('update user_progress set last_active_day = last_active_day - 1 where user_id = any($1)', [[maa.id, kabir.id]]);
  await db.query('update relationships set last_streak_day = last_streak_day - 1 where id=$1', [rel]);
};
type P = typeof maa;
const quest = (from: P, to: P, title: string, extra = {}) => ok(from.c.rpc('create_quest', { p_family: f.id, p_assigned_to: to.id, p_title: title, ...extra }));
const done = (who: P, q: { id: string }, note?: string) => ok(who.c.rpc('complete_quest', { p_quest: q.id, p_note: note ?? null }));
const note = (who: P, caption: string, media: string | null = null) => ok(who.c.rpc('share_memory', { p_family: f.id, p_media: media, p_caption: caption }));

await done(kabir, await quest(maa, kabir, 'बिजली का बिल भर देना', { p_category: 'errand' }), 'Paid. Receipt is in your messages.');
await nextDay();
await ok(kabir.c.rpc('log_call', { p_family: f.id, p_with: maa.id }));
await note(maa, 'आज आँगन में गुड़हल खिला। तुम्हारी याद आई।');
await nextDay();
await done(maa, await quest(kabir, maa, 'Send me the rajma recipe', { p_category: 'care', p_difficulty: 'medium' }), 'राजमा रात भर भिगोना मत भूलना');
await nextDay();
const path = `${f.id}/${kabir.id}/postcard.png`;
await ok(kabir.c.storage.from('family-media').upload(path, readFileSync('assets/demo-postcard.png'), { contentType: 'image/png' }));
const m = await note(kabir, 'Drew our old house from memory. Did I get the swing right?', path);
await ok(maa.c.from('memory_reactions').insert({ memory_id: m.id, user_id: maa.id, emoji: 'heart' }));
await nextDay();
await done(kabir, await quest(maa, kabir, 'Video call Nani together', { p_category: 'together', p_difficulty: 'medium' }));
for (const i of ['marigolds', 'lantern']) await ok(kabir.c.rpc('toggle_world_item', { p_family: f.id, p_item: i }));
await ok(kabir.c.rpc('toggle_world_item', { p_family: f.id, p_item: 'cat' }));

// 6 pm tomorrow in India, whatever this machine's clock says.
const tomorrowEvening = `${new Date(Date.now() + 864e5 + 5.5 * 3600e3).toISOString().slice(0, 10)}T18:00:00+05:30`;
await quest(maa, kabir, 'शाम को मेरी दवाइयाँ ले आना', { p_category: 'care', p_due_date: tomorrowEvening, p_location: 'Gupta Medical', p_source: 'voice' });
await ok(kabir.c.rpc('accept_quest', { p_quest: (await quest(maa, kabir, 'Weekend groceries', { p_difficulty: 'medium', p_objectives: ['Tomatoes', 'Coriander', 'Atta, 5 kg', 'Milk'], p_recurrence: 'weekly' })).id }));
await quest(kabir, maa, 'Find a photo of me on the red scooter', { p_category: 'surprise', p_description: 'I want to show my friends. Any year is fine!' });
const w = (await db.query('select warmth_score, current_streak, (select sum(points)::int from warmth_events where relationship_id=r.id) as ledger from relationships r where id=$1', [rel])).rows[0];
await db.end();
console.log(`Demo family ready: warmth ${w.warmth_score} (ledger ${w.ledger}), streak ${w.current_streak}.
Sign in as maa@kinfolk.demo (Hindi, Comfort) or kabir@kinfolk.demo (English, Playful). Password: ${PASSWORD}`);
process.exit(0);
