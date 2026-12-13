-- Reconcile curator badges against active owner/editor memberships.
-- The previous revoke migration referenced collaborator_members.id, but the
-- table uses the composite key (collaborator_id, user_id).
create or replace function public.grant_curator_badge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_badge_id uuid;
  v_user_id uuid;
  v_user_ids uuid[];
begin
  select id into v_badge_id
  from public.badges
  where code = 'curator';

  if v_badge_id is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_table_name = 'collaborator_members' then
    if tg_op = 'INSERT' then
      v_user_ids := array[new.user_id];
    elsif tg_op = 'DELETE' then
      v_user_ids := array[old.user_id];
    else
      v_user_ids := array[old.user_id, new.user_id];
    end if;

    foreach v_user_id in array v_user_ids loop
      if v_user_id is null then
        continue;
      end if;

      if exists (
        select 1
        from public.collaborator_members m
        join public.collaborators c on c.id = m.collaborator_id
        where m.user_id = v_user_id
          and m.role in ('owner', 'editor')
          and c.is_active
      ) then
        insert into public.user_badges (user_id, badge_id)
        values (v_user_id, v_badge_id)
        on conflict (user_id, badge_id) do nothing;
      else
        delete from public.user_badges
        where user_id = v_user_id
          and badge_id = v_badge_id;
      end if;
    end loop;
  elsif tg_table_name = 'collaborators' then
    -- A curator badge represents an active page, so activation/deactivation
    -- must update every member's badge without affecting other active pages.
    for v_user_id in
      select distinct m.user_id
      from public.collaborator_members m
      where m.collaborator_id = new.id
    loop
      if exists (
        select 1
        from public.collaborator_members m
        join public.collaborators c on c.id = m.collaborator_id
        where m.user_id = v_user_id
          and m.role in ('owner', 'editor')
          and c.is_active
      ) then
        insert into public.user_badges (user_id, badge_id)
        values (v_user_id, v_badge_id)
        on conflict (user_id, badge_id) do nothing;
      else
        delete from public.user_badges
        where user_id = v_user_id
          and badge_id = v_badge_id;
      end if;
    end loop;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_grant_curator_badge on public.collaborator_members;
create trigger trg_grant_curator_badge
  after insert or update of role, user_id, collaborator_id or delete
  on public.collaborator_members
  for each row execute function public.grant_curator_badge();

drop trigger if exists trg_sync_curator_badge_on_page_status on public.collaborators;
create trigger trg_sync_curator_badge_on_page_status
  after update of is_active on public.collaborators
  for each row
  when (old.is_active is distinct from new.is_active)
  execute function public.grant_curator_badge();

-- Reconcile badges that were granted before this active-page check existed.
delete from public.user_badges ub
using public.badges b
where ub.badge_id = b.id
  and b.code = 'curator'
  and not exists (
    select 1
    from public.collaborator_members m
    join public.collaborators c on c.id = m.collaborator_id
    where m.user_id = ub.user_id
      and m.role in ('owner', 'editor')
      and c.is_active
  );

insert into public.user_badges (user_id, badge_id)
select distinct m.user_id, b.id
from public.collaborator_members m
join public.collaborators c on c.id = m.collaborator_id and c.is_active
cross join public.badges b
where m.role in ('owner', 'editor')
  and b.code = 'curator'
on conflict (user_id, badge_id) do nothing;

-- Make the storage UPDATE boundary explicit for both old and new object paths.
drop policy if exists storage_curators_update on storage.objects;
create policy storage_curators_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'curators' and (
      (select public.is_admin()) or
      (storage.foldername(name))[1] in (
        select mc.collaborator_id::text from public.my_curations() mc
      )
    )
  )
  with check (
    bucket_id = 'curators' and (
      (select public.is_admin()) or
      (storage.foldername(name))[1] in (
        select mc.collaborator_id::text from public.my_curations() mc
      )
    )
  );

-- Trigger functions do not need client EXECUTE privileges.
revoke all on function public.grant_curator_badge() from public, anon, authenticated;
revoke all on function private.guard_collaborator_structural_fields() from public, anon, authenticated;

-- RPCs that expose only public editorial aggregates/content remain callable
-- by visitors; make that intent explicit instead of inheriting PUBLIC grants.
revoke all on function public.curator_post_reaction_counts(uuid[]) from public;
grant execute on function public.curator_post_reaction_counts(uuid[]) to anon, authenticated;

revoke all on function public.log_curator_view(text, text) from public;
grant execute on function public.log_curator_view(text, text) to anon, authenticated;

revoke all on function public.curator_updates(uuid, integer) from public;
grant execute on function public.curator_updates(uuid, integer) to anon, authenticated;

revoke all on function public.curators_with_updates() from public;
grant execute on function public.curators_with_updates() to anon, authenticated;

revoke all on function public.curator_public_stats(uuid) from public;
grant execute on function public.curator_public_stats(uuid) to anon, authenticated;

revoke all on function public.event_interest_counts(uuid[]) from public;
grant execute on function public.event_interest_counts(uuid[]) to anon, authenticated;

revoke all on function public.curator_credits(uuid) from public;
grant execute on function public.curator_credits(uuid) to anon, authenticated;

-- These RPCs expose personal state or curator-only analytics. They must never
-- inherit anon access from PostgreSQL's default PUBLIC EXECUTE privilege.
revoke all on function public.my_curations() from public, anon;
grant execute on function public.my_curations() to authenticated;

revoke all on function public.mark_curator_seen(uuid) from public, anon;
grant execute on function public.mark_curator_seen(uuid) to authenticated;

revoke all on function public.my_curator_progress(uuid) from public, anon;
grant execute on function public.my_curator_progress(uuid) to authenticated;

revoke all on function public.curator_weekly_stats(uuid) from public, anon;
grant execute on function public.curator_weekly_stats(uuid) to authenticated;

revoke all on function public.curator_streak(uuid) from public, anon;
grant execute on function public.curator_streak(uuid) to authenticated;

revoke all on function public.curator_activity(uuid, integer) from public, anon;
grant execute on function public.curator_activity(uuid, integer) to authenticated;

revoke all on function public.follow_curator(uuid) from public, anon;
grant execute on function public.follow_curator(uuid) to authenticated;

revoke all on function public.unfollow_curator(uuid) from public, anon;
grant execute on function public.unfollow_curator(uuid) to authenticated;

revoke all on function public.is_following_curator(uuid) from public, anon;
grant execute on function public.is_following_curator(uuid) to authenticated;
