// Finds memories by meaning, across languages: "flower" finds "गुड़हल खिला".
import { admin, env, HttpError, serve, spendQuota, uuid } from '../_shared/http.ts';
import { closest } from '../_shared/search.ts';
import { createSarvam } from '../_shared/sarvam.ts';

serve(async (body, db) => {
  const family = uuid(body.family_id), query = typeof body.query === 'string' ? body.query.trim().slice(0, 200) : '';
  if (query.length < 2) throw new HttpError(400, 'invalid_query');
  await db.one(`families?id=eq.${family}&select=id`); // RLS: members only
  const memories = await db.select(`memories?family_id=eq.${family}&caption=not.is.null&select=id,caption&order=created_at.desc&limit=200`);
  if (!memories.length) return { ids: [] };

  const server = admin();
  const known = new Map((await server.select(`memory_vectors?family_id=eq.${family}&select=memory_id,embedding`)).map((v) => [v.memory_id, v.embedding as number[]]));
  const missing = memories.filter((m) => !known.has(m.id));
  await spendQuota(db);
  const [wanted, ...fresh] = await createSarvam(env).embed([query, ...missing.map((m) => m.caption)]);
  missing.forEach((m, i) => known.set(m.id, fresh[i]));
  // A memory deleted in the meantime makes this fail; the search itself is still good.
  if (missing.length) await server.insertNew('memory_vectors', missing.map((m, i) => ({ memory_id: m.id, family_id: family, embedding: fresh[i] }))).catch((e) => console.error(e.message));
  return { ids: closest(query, wanted, memories.map((m) => ({ id: m.id, caption: m.caption, vector: known.get(m.id)! }))) };
});
