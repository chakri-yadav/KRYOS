create table if not exists public.kryos_career_review_state (
  profile_id uuid primary key references public.kryos_profiles(id) on delete cascade,
  revision bigint not null default 1,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.kryos_career_review_state enable row level security;
revoke all on public.kryos_career_review_state from anon, authenticated;
grant select on public.kryos_career_review_state to authenticated;
create policy "Read own review workspace" on public.kryos_career_review_state
  for select to authenticated using (exists (
    select 1 from public.kryos_profiles p where p.id = profile_id and p.user_id = (select auth.uid())
  ));

create or replace function public.kryos_write_career_review(
  p_profile uuid, p_expected_revision bigint, p_payload jsonb
) returns bigint language plpgsql security definer set search_path = '' as $$
declare next_revision bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.kryos_profiles p where p.id = p_profile and p.user_id = auth.uid()
  ) then
    raise exception 'Review workspace access denied' using errcode = '42501';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 or p_payload is null
    or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Invalid review workspace';
  end if;
  if p_expected_revision = 0 then
    insert into public.kryos_career_review_state(profile_id, payload)
    values (p_profile, p_payload)
    on conflict (profile_id) do nothing returning revision into next_revision;
  else
    update public.kryos_career_review_state
    set payload = p_payload, revision = revision + 1, updated_at = now()
    where profile_id = p_profile and revision = p_expected_revision
    returning revision into next_revision;
  end if;
  if next_revision is null then raise exception 'KRYOS_REVIEW_CONFLICT'; end if;
  return next_revision;
end;
$$;
revoke all on function public.kryos_write_career_review(uuid,bigint,jsonb) from public, anon;
grant execute on function public.kryos_write_career_review(uuid,bigint,jsonb) to authenticated;
