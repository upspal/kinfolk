import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { db, fails, ok, pair, person, rel, sql } from './helpers.ts';

after(() => db.end());
const say = (call: string, who: string) => { const id = randomUUID(); return sql('insert into call_lines (id, call_id, speaker_id, said, heard) values ($1,$2,$3,$4,$4)', [id, call, who, 'hello']).then(() => id); };

test('a call rings, is answered, and warms the garden once both have spoken', async () => {
  const { mum, kid, family } = await pair(), before = (await rel(family.id)).warmth_score;
  const id = await ok<string>(kid.c.rpc('start_live_call', { p_family: family.id, p_with: mum.id }));
  assert.equal(await ok(kid.c.rpc('start_live_call', { p_family: family.id, p_with: mum.id })), id, 'pressing twice is one call');
  assert.equal((await ok<any[]>(mum.c.rpc('ringing_call')))[0].id, id);
  assert.equal((await ok<any[]>(kid.c.rpc('ringing_call'))).length, 0);
  assert.equal((await sql("select 1 from notifications where user_id=$1 and type='live_call'", [mum.id])).length, 1);
  assert.equal(await ok(kid.c.rpc('answer_live_call', { p_call: id })) as unknown, false, 'only the other person can answer');
  assert.equal(await ok(mum.c.rpc('answer_live_call', { p_call: id })) as unknown, true);
  await say(id, kid.id); await say(id, mum.id);
  const r = await ok<any>(kid.c.rpc('end_live_call', { p_call: id }));
  assert.deepEqual([r.xp, r.warmth], [10, 10]);
  assert.equal((await ok<any>(mum.c.rpc('end_live_call', { p_call: id }))).duplicate, true);
  assert.equal((await rel(family.id)).warmth_score, before + 10);
});

test('a call nobody answered, or where only one spoke, earns nothing', async () => {
  const { mum, kid, family } = await pair();
  const a = await ok<string>(kid.c.rpc('start_live_call', { p_family: family.id, p_with: mum.id }));
  assert.equal((await ok<any>(mum.c.rpc('end_live_call', { p_call: a }))).warmth, 0);
  assert.equal(await ok(mum.c.rpc('answer_live_call', { p_call: a })) as unknown, false);
  const b = await ok<string>(kid.c.rpc('start_live_call', { p_family: family.id, p_with: mum.id }));
  assert.notEqual(a, b);
  assert.equal(await ok(mum.c.rpc('start_live_call', { p_family: family.id, p_with: kid.id })), b, 'calling back while it rings answers it');
  await say(b, kid.id);
  assert.equal((await ok<any>(kid.c.rpc('end_live_call', { p_call: b }))).warmth, 0);
  assert.equal((await sql('select 1 from calls where family_id=$1', [family.id])).length, 0);
});

test('only the two of them can see, hear, answer or end a call, and nobody can write lines', async () => {
  const { mum, kid, family } = await pair(), [dadi, zoya] = await Promise.all([person('Dadi'), person('Zoya')]);
  await sql('update families set max_members=3 where id=$1', [family.id]);
  await ok(dadi.c.rpc('join_family', { p_code: family.invite_code }));
  const id = await ok<string>(kid.c.rpc('start_live_call', { p_family: family.id, p_with: mum.id }));
  await ok(mum.c.rpc('answer_live_call', { p_call: id }));
  const line = await say(id, mum.id); await sql('insert into call_sounds values ($1,$2)', [line, 'data:x']);
  for (const p of [dadi, zoya]) {
    for (const t of ['live_calls', 'call_lines', 'call_sounds']) assert.equal((await ok<any[]>(p.c.from(t).select('*'))).length, 0, `${p.name} sees ${t}`);
    await fails(p.c.rpc('end_live_call', { p_call: id }), /not_allowed/);
    assert.equal(await ok(p.c.rpc('spend_call_line', { p_call: id })) as unknown, false);
  }
  assert.equal((await ok<any[]>(kid.c.from('call_sounds').select('*'))).length, 1);
  await fails(kid.c.from('call_lines').insert({ id: randomUUID(), call_id: id, speaker_id: mum.id, said: 'x', heard: 'x' }), /42501/);
  await fails(kid.c.from('live_calls').update({ status: 'ended' }).eq('id', id).select(), /42501/);
  await fails(zoya.c.rpc('start_live_call', { p_family: family.id, p_with: mum.id }), /not_family_member/);
  assert.equal(await ok(kid.c.rpc('spend_call_line', { p_call: id })) as unknown, true);
  await ok(kid.c.rpc('end_live_call', { p_call: id }));
  assert.equal((await sql('select 1 from call_sounds where line_id=$1', [line])).length, 0, 'the sounds go when the call ends');
  assert.equal(await ok(kid.c.rpc('spend_call_line', { p_call: id })) as unknown, false, 'an ended call spends nothing');
});
