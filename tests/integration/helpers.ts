import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import pg from 'pg';

type Env = { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; DB_URL: string; FUNCTIONS_URL: string };
const load = (): Env => {
  if (process.env.KINFOLK_TEST_ENV) return JSON.parse(process.env.KINFOLK_TEST_ENV);
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.slice(out.indexOf('{')));
};
export const env = load();
if (!/127\.0\.0\.1|localhost/.test(env.API_URL)) throw new Error('Integration tests only run against a local stack.');

export const db = new pg.Pool({ connectionString: env.DB_URL, max: 4 });
export const sql = async (q: string, p: unknown[] = []) => (await db.query(q, p)).rows;

export type Person = { id: string; name: string; email: string; c: SupabaseClient };
export async function person(name: string, props: Record<string, unknown> = {}): Promise<Person> {
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const { data, error } = await c.auth.signUp({ email, password: 'garden-gate-42', options: { data: { display_name: name } } });
  if (error) throw error;
  if (Object.keys(props).length) await ok(c.from('users').update(props).eq('id', data.user!.id));
  return { id: data.user!.id, name, email, c };
}
export async function ok<T>(p: PromiseLike<{ data: any; error: any }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) throw new Error(`${error.code ?? ''} ${error.message}`);
  return data as NonNullable<T>;
}
export async function fails(p: PromiseLike<{ data: unknown; error: any }>, match: RegExp) {
  const { data, error } = await p;
  if (!error) throw new Error(`expected ${match} but got ${JSON.stringify(data)}`);
  if (!match.test(`${error.code} ${error.message}`)) throw new Error(`expected ${match} but got ${error.code} ${error.message}`);
}
export async function pair(a = 'Asha', b = 'Kabir', bProps = {}) {
  const [mum, kid] = await Promise.all([person(a), person(b, bProps)]);
  const family = await ok<any>(mum.c.rpc('create_family', { p_name: 'Test Nest', p_timezone: 'Asia/Kolkata' }));
  await ok(kid.c.rpc('join_family', { p_code: family.invite_code }));
  return { mum, kid, family: family as { id: string; invite_code: string } };
}
export const rel = async (family: string) => (await sql('select * from relationships where family_id=$1', [family]))[0];
export const ledger = async (relId: string) =>
  Number((await sql('select coalesce(sum(points),0) s from warmth_events where relationship_id=$1', [relId]))[0].s);
export const xp = async (user: string) => Number((await sql('select total_xp from user_progress where user_id=$1', [user]))[0].total_xp);
export const quest = (from: Person, to: Person, family: string, extra = {}) =>
  ok<any>(from.c.rpc('create_quest', { p_family: family, p_assigned_to: to.id, p_title: 'Buy vegetables', ...extra }));
export async function upload(p: Person, family: string, ext = 'png', type = 'image/png', body: Uint8Array = new Uint8Array([1, 2, 3])) {
  const path = `${family}/${p.id}/${randomUUID()}.${ext}`;
  await ok(p.c.storage.from('family-media').upload(path, body, { contentType: type }));
  return path;
}
