// Leaves a family, or deletes the caller's account, then erases the private files that belonged to it.
import { admin, serve, uuid } from '../_shared/http.ts';

serve(async (body, db) => {
  if (body.account === true) await db.rpc('delete_account');
  else await db.rpc('leave_family', { p_family: uuid(body.family_id) });
  await admin().eraseQueued();
  return { ok: true };
});
