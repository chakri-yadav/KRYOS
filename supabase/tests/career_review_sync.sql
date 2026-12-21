-- Run as a database administrator. All fixture writes are rolled back.
begin;

do $$
declare
  owner_id uuid;
  review_profile uuid;
  career_before jsonb;
  revision_before bigint;
  saved_revision bigint;
  reloaded jsonb;
  one_item jsonb;
  deferred jsonb;
  fixture jsonb := '{
    "plan":{"day":"2026-12-20","entries":[{"id":"sample","status":"done"},{"id":"next","status":"pending"}]},
    "items":[{"id":"sample","nextDueOn":"2026-12-27"},{"id":"next","nextDueOn":"2026-12-20"}],
    "history":[{"itemId":"sample","kind":"review","outcome":"solid"}]
  }'::jsonb;
begin
  select id, user_id into strict review_profile, owner_id
  from public.kryos_profiles where profile_type = 'personal' order by id limit 1;
  select to_jsonb(b) into career_before from public.kryos_sync_blocks b
  where b.profile_id = review_profile and b.block_key = 'career';
  select revision into revision_before from public.kryos_career_review_state
  where profile_id = review_profile;
  revision_before := coalesce(revision_before, 0);

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  execute 'set local role authenticated';
  saved_revision := public.kryos_write_career_review(review_profile, revision_before, fixture);
  if saved_revision <> revision_before + 1 then
    raise exception 'Review revision did not advance';
  end if;

  -- Drop the first request context, then establish a second authenticated read.
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  execute 'set local role authenticated';
  select payload into strict reloaded from public.kryos_career_review_state
  where profile_id = review_profile and revision = saved_revision;
  if reloaded->'plan' is distinct from fixture->'plan'
    or reloaded->'items' is distinct from fixture->'items'
    or reloaded->'history' is distinct from fixture->'history' then
    raise exception 'Plan, due dates, or history changed after reload';
  end if;
  one_item := jsonb_set(fixture,'{plan}',jsonb_build_object(
    'day','2026-12-20','capacity',1,'entries',jsonb_build_array(fixture->'plan'->'entries'->1)));
  saved_revision := public.kryos_write_career_review(review_profile,saved_revision,one_item);
  select payload into strict reloaded from public.kryos_career_review_state
  where profile_id=review_profile and revision=saved_revision;
  if reloaded->'plan' is distinct from one_item->'plan'
    or reloaded->'items' is distinct from fixture->'items'
    or reloaded->'history' is distinct from fixture->'history' then
    raise exception 'One-item plan did not preserve dates and history';
  end if;
  deferred := jsonb_set(jsonb_set(one_item,'{items,1,deferredUntilOn}','"2026-12-21"'),
    '{history}',(fixture->'history') || '[{"itemId":"next","kind":"deferred","dueOn":"2026-12-20","untilOn":"2026-12-21"}]'::jsonb);
  deferred := jsonb_set(deferred,'{plan,entries,0,status}','"deferred"');
  saved_revision := public.kryos_write_career_review(review_profile,saved_revision,deferred);
  select payload into strict reloaded from public.kryos_career_review_state
  where profile_id=review_profile and revision=saved_revision;
  if reloaded is distinct from deferred
    or reloaded#>>'{items,1,nextDueOn}' is distinct from '2026-12-20'
    or reloaded#>>'{items,1,deferredUntilOn}' is distinct from '2026-12-21' then
    raise exception 'Deferred return and original due date did not round-trip separately';
  end if;
  begin
    perform public.kryos_write_career_review(review_profile, revision_before, '{}'::jsonb);
    raise exception 'Stale review write succeeded';
  exception when raise_exception then
    if sqlerrm <> 'KRYOS_REVIEW_CONFLICT' then raise; end if;
  end;

  execute 'reset role';
  perform set_config('request.jwt.claim.sub', pg_catalog.gen_random_uuid()::text, true);
  execute 'set local role authenticated';
  if exists (select 1 from public.kryos_career_review_state where profile_id = review_profile) then
    raise exception 'Another account could read the review workspace';
  end if;
  begin
    perform public.kryos_write_career_review(review_profile, saved_revision, '{}'::jsonb);
    raise exception 'Another account could write the review workspace';
  exception when insufficient_privilege then null;
  end;

  execute 'reset role';
  if (select to_jsonb(b) from public.kryos_sync_blocks b
      where b.profile_id = review_profile and b.block_key = 'career') is distinct from career_before then
    raise exception 'Career roadmap record changed during review verification';
  end if;
end
$$;

rollback;
select 'PASS: review plans, separate deferred returns and due dates, history, stale writes, account isolation, and unchanged Career data' as result;
