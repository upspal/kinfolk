// Leaves a family, or deletes the caller's account, then erases the private files that belonged to it.
import { admin, serve, uuid } from '../_shared/http.ts';

serve(async (body, db) => {
  if (body.account === true) await db.rpc('delete_account');
  else await db.rpc('leave_family', { p_family: uuid(body.family_id) });
  // The leaving itself is done. Files that fail to go stay on the list for the next run.
  try {
    const server = admin();
    for (let i = 0; i < 10; i++) {
      const paths = await server.rpc<string[]>('media_to_erase');
      if (!paths.length) break;
      await server.removeAll(paths);
      await server.rpc('media_erased', { p_paths: paths });
    }
  } catch (e) { console.error('erase', e); }
  return { ok: true };
});
