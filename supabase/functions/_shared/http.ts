import { AiError } from './sarvam.ts';

// Plain fetch against Supabase's own REST APIs keeps functions dependency-free.
export const env = (k: string) => Deno.env.get(k) || undefined;
const URL_ = () => env('SUPABASE_URL')!;
const SERVICE = () => env('SUPABASE_SERVICE_ROLE_KEY')!;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export class HttpError extends Error {
  status: number; code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

const AI_STATUS = { ai_not_configured: 503, ai_unavailable: 502, ai_busy: 429, ai_bad_response: 502 } as const;

export function serve(handler: (body: any, db: Db, token: string) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const token = req.headers.get('Authorization')?.replace(/^Bearer /i, '');
      if (!token) throw new HttpError(401, 'not_authenticated');
      const body = await req.json().catch(() => { throw new HttpError(400, 'invalid_json'); });
      return json(await handler(body ?? {}, rest(token), token));
    } catch (e) {
      if (e instanceof AiError) {
        console.error('sarvam', e.code, e.message); // details stay in server logs
        return json({ error: e.code }, AI_STATUS[e.code]);
      }
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      console.error(e);
      return json({ error: 'server_error' }, 500);
    }
  });
}

export type Db = ReturnType<typeof rest>;
/** Runs as whoever owns `token`, so row-level security applies. */
export function rest(token: string, apikey = env('SUPABASE_ANON_KEY')!) {
  // New-style secret keys (sb_secret_...) are not JWTs and only work in the apikey header.
  const auth: Record<string, string> = token.startsWith('sb_') ? {} : { Authorization: `Bearer ${token}` };
  const call = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(URL_() + path, {
      ...init, headers: { apikey, ...auth, 'Content-Type': 'application/json', ...init.headers },
    });
    if (r.status === 401) throw new HttpError(401, 'not_authenticated');
    return r;
  };
  return {
    async select<T = any>(query: string): Promise<T[]> {
      const r = await call(`/rest/v1/${query}`);
      if (!r.ok) throw new HttpError(r.status === 403 ? 403 : 400, 'read_failed');
      return await r.json();
    },
    async one<T = any>(query: string): Promise<T> {
      const rows = await this.select<T>(query);
      if (!rows[0]) throw new HttpError(404, 'not_found');
      return rows[0];
    },
    async rpc<T = any>(name: string, args: object = {}): Promise<T> {
      const r = await call(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });
      if (!r.ok) throw new HttpError(r.status === 403 ? 403 : 400, 'call_failed');
      return await r.json();
    },
    async update(query: string, values: object) {
      const r = await call(`/rest/v1/${query}`, { method: 'PATCH', body: JSON.stringify(values), headers: { Prefer: 'return=minimal' } });
      if (!r.ok) throw new Error(`update failed: ${r.status}`);
    },
    async insertNew(table: string, rows: object[]) {
      const r = await call(`/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal,resolution=ignore-duplicates' } });
      if (!r.ok) throw new Error(`insert failed: ${r.status}`);
    },
    async del(query: string) { await call(`/rest/v1/${query}`, { method: 'DELETE' }); },
    async download(path: string): Promise<Blob> {
      const r = await call(`/storage/v1/object/authenticated/family-media/${encodeURI(path)}`);
      if (!r.ok) throw new HttpError(404, 'audio_not_found');
      return await r.blob();
    },
    async remove(path: string) { await call(`/storage/v1/object/family-media/${encodeURI(path)}`, { method: 'DELETE', body: '{}' }); },
    async put(path: string, body: Uint8Array, type: string) {
      const r = await call(`/storage/v1/object/family-media/${path}`, { method: 'POST', body: body as BodyInit, headers: { 'Content-Type': type } });
      if (!r.ok) throw new Error(`upload failed: ${r.status}`);
    },
    /** A single-use key that signs in the account with this email. Service role only; nothing is emailed. */
    async signInKey(email: string): Promise<string> {
      const r = await call('/auth/v1/admin/generate_link', { method: 'POST', body: JSON.stringify({ type: 'magiclink', email }) });
      const key = r.ok ? (await r.json()).hashed_token : null;
      if (typeof key !== 'string') throw new Error(`sign-in key failed: ${r.status}`);
      return key;
    },
    /** Erases files left by people and families that are gone. Whatever fails stays on the list. */
    async eraseQueued() {
      try {
        for (let i = 0; i < 10; i++) {
          const paths = await this.rpc<string[]>('media_to_erase');
          if (!paths.length) break;
          await this.removeAll(paths);
          await this.rpc('media_erased', { p_paths: paths });
        }
      } catch (e) { console.error('erase', e); }
    },
    async removeAll(paths: string[]) {
      const r = await call('/storage/v1/object/family-media', { method: 'DELETE', body: JSON.stringify({ prefixes: paths }) });
      if (!r.ok) throw new Error(`erase failed: ${r.status}`);
    },
  };
}
export const admin = () => rest(SERVICE(), SERVICE());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(v: unknown): string {
  if (typeof v !== 'string' || !UUID.test(v)) throw new HttpError(400, 'invalid_id');
  return v;
}
export async function spendQuota(db: Db) {
  if (!(await db.rpc<boolean>('consume_ai_quota'))) throw new HttpError(429, 'daily_ai_limit');
}
/** The signed-in user's id. PostgREST has already verified this token by the time it is used. */
export async function me(db: Db, token: string) {
  const { sub } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  return await db.one(`users?id=eq.${uuid(sub)}&select=id,display_name,preferred_language,reading_voice`);
}
