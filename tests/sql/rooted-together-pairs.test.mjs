// Local-only integration test using disposable in-memory PostgreSQL via PGlite.
// Run: ROOTED_PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite/dist/index.js node tests/sql/rooted-together-pairs.test.mjs
// No network, production credentials, or shared database needed. Actual Study Together schema is used;
// only Supabase auth UID and beta gate are simulated. Real concurrent clients and PostgREST/staging
// permissions still require follow-up tests before deployment.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.ROOTED_PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const [A,B,C,D,E] = [1,2,3,4,5].map(uuid);
const root = new URL('../../', import.meta.url);
const file = name => readFile(new URL(name, root), 'utf8');
const check = async (label, fn) => { await fn(); console.log('PASS', label); };
const as = async (u,role='authenticated') => {
  await db.exec('RESET ROLE; SET ROLE '+role);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [u || '']);
};
const owner = () => db.exec('RESET ROLE');
const call = async (name,args=[]) => (await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as result',args)).rows[0].result;
const deny = (f, match=/permission denied|unavailable|requires|must choose|Only the invited|Invalid|cannot be created|Sign in first|invite-only|Choose a username|Use the private|cannot be shared|Choose a different friend|Use leave/) => assert.rejects(f, match);
const week = (s,n) => s.weeks.find(w=>w.week === n);
const friend = async (a,b) => { await owner(); await db.query("insert into public.friend_links(requester,addressee,status,accepted_at) values ($1,$2,'accepted',now()) on conflict do nothing",[a,b]); };
let id, secondId;
try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
    grant usage on schema auth to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;
    create function public.beta_allows_me() returns boolean language sql stable as $$
      select coalesce(current_setting('test.beta',true),'true') <> 'false'
    $$;
  `);
  await db.exec(await file('supabase/study-together.sql'));
  await db.exec(await file('supabase/migrations/20261228190031_rooted_together_pairs.sql'));
  for (const [i,u] of [A,B,C,D,E].entries()) {
    await db.query('insert into auth.users(id) values($1)',[u]);
    if (u !== E) await db.query('insert into public.profiles(user_id,username,display_name) values($1,$2,$3)',[u,'person_'+i,'Person '+i]);
  }
  await friend(A,B); await friend(A,C); await friend(B,D);
  await check('RLS enabled, tables and internal helpers denied, invoker-only public functions',async()=>{
    const rows=(await db.query("select relname,relrowsecurity from pg_class where relnamespace='rooted_private'::regnamespace and relkind='r'")).rows;
    assert.equal(rows.length,3); assert(rows.every(r=>r.relrowsecurity));
    const funcs=(await db.query("select proname,prosecdef,has_function_privilege('anon',oid,'execute') as anon_exec,has_function_privilege('authenticated',oid,'execute') as user_exec from pg_proc where pronamespace='public'::regnamespace and proname like 'rooted_pair_%'")).rows;
    assert.equal(funcs.length,6); assert(funcs.every(r=>!r.prosecdef&&!r.anon_exec&&r.user_exec));
    await as(A); await deny(()=>db.query('select * from rooted_private.weeks')); await deny(()=>db.query('select * from rooted_private.pairs'));
    await deny(()=>db.query('select rooted_private.snapshot($1,$2)',[A,uuid(999)]));
    await deny(()=>db.query('select rooted_private.lock_identities($1,$2)',[A,B]));
    await as(null,'anon'); await deny(()=>call('rooted_pair_state'));
    await as(null); await deny(()=>call('rooted_pair_state'));
    await as(E); await deny(()=>call('rooted_pair_state'));
    await as(A); await db.exec("select set_config('test.beta','false',false)");
    await deny(()=>call('rooted_pair_state')); await db.exec("select set_config('test.beta','true',false)");
  });
  await check('named accepted friend only; no self, stranger, or generic study group bypass',async()=>{
    await as(A); assert.equal(await call('rooted_pair_state'),null);
    await deny(()=>call('rooted_pair_invite',[A]));
    await deny(()=>call('rooted_pair_invite',[D]));
    await deny(()=>call('start_study_group',['rooted-together',52]));
    // Existing unrelated groups retain their behavior.
    assert.equal((await call('start_study_group',['existing-study',7])).plan_id,'existing-study');
  });
  await check('explicit invitation, mutual opt-in, exclusivity, no content before acceptance',async()=>{
    const s=await call('rooted_pair_invite',[B]); id=s.id;
    assert.equal(s.status,'pending'); assert.equal(s.is_inviter,true); assert.equal(s.partner.user_id,B); assert.deepEqual(s.weeks,[]);
    assert.equal((await call('rooted_pair_invite',[B])).id,id);
    await deny(()=>call('rooted_pair_respond',[id,true]));
    await deny(()=>call('rooted_pair_set_done',[id,1,true,0]));
    await deny(()=>call('rooted_pair_set_commitment',[id,1,'Personal text',0]));
    await deny(()=>call('rooted_pair_invite',[C]));
    await as(C); assert.equal(await call('rooted_pair_state'),null);
    await deny(()=>call('rooted_pair_respond',[id,true]));
    await deny(()=>call('rooted_pair_set_done',[id,1,true,0]));
    assert.equal(await call('rooted_pair_leave',[id]),null); // must not change A/B
    await as(B);
    const retry=await call('rooted_pair_invite',[A]); assert.equal(retry.status,'pending'); assert.equal(retry.is_inviter,false);
    await deny(()=>call('rooted_pair_invite',[D]));
    const linked=await call('rooted_pair_respond',[id,true]); assert.equal(linked.status,'linked');
    assert.equal((await call('rooted_pair_respond',[id,true])).status,'linked');
    await deny(()=>call('rooted_pair_respond',[id,false]));
    await as(A); assert.equal((await call('rooted_pair_state')).status,'linked');
  });
  await check('canonical shared completion; separate revisions; retries and stale undo/redo',async()=>{
    let r=await call('rooted_pair_set_done',[id,1,true,0]); assert.equal(r.status,'ok');
    const stamp=week(r.state,1).done_at; assert(stamp); assert.equal(week(r.state,1).done_revision,1);
    await as(B);
    assert.equal(week(await call('rooted_pair_state'),1).done,true);
    r=await call('rooted_pair_set_done',[id,1,true,0]); assert.equal(r.status,'ok'); assert.equal(week(r.state,1).done_revision,1); assert.equal(week(r.state,1).done_at,stamp);
    r=await call('rooted_pair_set_done',[id,2,true,0]); assert.equal(week(r.state,2).done,true);
    r=await call('rooted_pair_set_done',[id,1,false,0]); assert.equal(r.status,'conflict'); assert.equal(week(r.state,1).done,true);
    r=await call('rooted_pair_set_done',[id,1,false,1]); assert.equal(r.status,'ok'); assert.equal(week(r.state,1).done_revision,2); assert.equal(week(r.state,1).done_at,null);
    await as(A);
    r=await call('rooted_pair_set_done',[id,1,true,0]); assert.equal(r.status,'conflict'); assert.equal(week(r.state,1).done,false);
    r=await call('rooted_pair_set_done',[id,1,true,2]); assert.equal(r.status,'ok'); assert.equal(week(r.state,1).done_revision,3); assert.equal(week(r.state,2).done,true);
    await deny(()=>call('rooted_pair_set_done',[id,0,true,0]));
    await deny(()=>call('rooted_pair_set_done',[id,53,true,0]));
    await deny(()=>call('rooted_pair_set_done',[id,1,null,0]));
    await deny(()=>call('rooted_pair_set_done',[id,1,false,-1]));
  });
  await check('explicit shared commitment is not completion; independent editing/CAS/clear',async()=>{
    let r=await call('rooted_pair_set_commitment',[id,1,'Walk together after supper.',0]); assert.equal(r.status,'ok'); assert.equal(week(r.state,1).commitment_revision,1); assert.equal(week(r.state,1).done_revision,3);
    await as(B);
    assert.equal(week(await call('rooted_pair_state'),1).commitment,'Walk together after supper.');
    r=await call('rooted_pair_set_commitment',[id,1,'Walk together after supper.',0]); assert.equal(r.status,'ok'); assert.equal(week(r.state,1).commitment_revision,1);
    r=await call('rooted_pair_set_commitment',[id,1,'Different text',0]); assert.equal(r.status,'conflict');
    r=await call('rooted_pair_set_commitment',[id,1,null,1]); assert.equal(r.status,'ok'); assert.equal(week(r.state,1).commitment,null); assert.equal(week(r.state,1).commitment_revision,2);
    r=await call('rooted_pair_set_commitment',[id,1,'Walk together after supper.',0]); assert.equal(r.status,'conflict');
    await deny(()=>call('rooted_pair_set_commitment',[id,1,'x'.repeat(501),2]));
    await deny(()=>call('rooted_pair_set_commitment',[id,1,'fuck',2]));
    await as(C); assert.equal(await call('rooted_pair_state'),null); await deny(()=>call('rooted_pair_set_commitment',[id,1,'Read other person',2]));
  });
  await check('leave destroys shared data; fresh invite consent and empty state; stale session denied',async()=>{
    await as(B); await call('rooted_pair_leave',[id]); assert.equal(await call('rooted_pair_state'),null);
    await as(A); assert.equal(await call('rooted_pair_state'),null);
    await deny(()=>call('rooted_pair_set_done',[id,1,true,3]));
    const s=await call('rooted_pair_invite',[B]); secondId=s.id; assert.notEqual(secondId,id);
    await as(B); const linked=await call('rooted_pair_respond',[secondId,true]); assert.deepEqual(linked.weeks,[]);
    await deny(()=>call('rooted_pair_set_commitment',[id,1,'Old stale action',2]));
    await owner(); assert.equal((await db.query('select count(*)::int as n from rooted_private.weeks where pair_id=$1',[id])).rows[0].n,0);
  });
  await check('blocking revokes immediately and unblock/refriend cannot resume old session',async()=>{
    await as(A); await call('rooted_pair_set_commitment',[secondId,52,'Private couple plan',0]);
    await as(B); await call('block_user',[A]); assert.equal(await call('rooted_pair_state'),null);
    await as(A); assert.equal(await call('rooted_pair_state'),null); await deny(()=>call('rooted_pair_invite',[B]));
    await as(B); await call('unblock_user',[A]); await friend(A,B);
    await as(A); assert.equal(await call('rooted_pair_state'),null); await deny(()=>call('rooted_pair_set_done',[secondId,52,true,0]));
    await owner(); assert.equal((await db.query('select count(*)::int n from rooted_private.weeks where pair_id=$1',[secondId])).rows[0].n,0);
  });
  await check('decline and unfriend invalidate; account deletion cascades slots and content',async()=>{
    await as(A); const pending=await call('rooted_pair_invite',[C]);
    await as(C); await call('rooted_pair_respond',[pending.id,false]); assert.equal(await call('rooted_pair_state'),null);
    await as(A); assert.equal(await call('rooted_pair_state'),null);
    const s=await call('rooted_pair_invite',[B]); await as(B); await call('rooted_pair_respond',[s.id,true]);
    await call('remove_friend',[A]); assert.equal(await call('rooted_pair_state'),null);
    await friend(A,B); await as(A); const fresh=await call('rooted_pair_invite',[B]); await as(B); await call('rooted_pair_respond',[fresh.id,true]);
    await call('rooted_pair_set_commitment',[fresh.id,2,'Shared promise',0]); await owner();
    await db.query('delete from auth.users where id=$1',[B]);
    await as(A); assert.equal(await call('rooted_pair_state'),null);
    await as(B); await deny(()=>call('rooted_pair_state'));
    await owner();
    for (const t of ['slots','pairs','weeks']) assert.equal((await db.query('select count(*)::int n from rooted_private.'+t)).rows[0].n,0);
  });
  await check('profile deletion and revoked friend status cannot resurrect consent',async()=>{
    await as(A); const s=await call('rooted_pair_invite',[C]); await as(C); await call('rooted_pair_respond',[s.id,true]);
    await owner(); await db.query("update public.friend_links set status='pending' where requester=$1 and addressee=$2",[A,C]);
    await as(A); assert.equal(await call('rooted_pair_state'),null);
    await owner(); await db.query("update public.friend_links set status='accepted' where requester=$1 and addressee=$2",[A,C]);
    await as(A); const fresh=await call('rooted_pair_invite',[C]); assert.notEqual(fresh.id,s.id);
    await as(C); await call('rooted_pair_respond',[fresh.id,true]);
    await owner(); await db.query('delete from public.profiles where user_id=$1',[C]);
    await as(A); assert.equal(await call('rooted_pair_state'),null);
    await owner(); await db.query("insert into public.profiles(user_id,username) values($1,'new_name')",[C]);
    await as(C); assert.equal(await call('rooted_pair_state'),null); await deny(()=>call('rooted_pair_set_commitment',[fresh.id,1,'Old session',0]));
  });
  console.log('All Rooted Together local transaction/RLS tests passed.');
} finally { await db.close(); }
