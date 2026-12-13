-- Inactive curator pages are admin-managed only. A retained membership must
-- not allow publishing events/posts or uploading media while the page is off.
create or replace function private.is_curator_of(p_collaborator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.collaborator_members m
    join public.collaborators c on c.id = m.collaborator_id
    where m.collaborator_id = p_collaborator_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'editor')
      and c.is_active
  );
$$;
revoke all on function private.is_curator_of(uuid) from public;
grant execute on function private.is_curator_of(uuid) to authenticated, anon;

create or replace function public.my_curations()
returns table (collaborator_id uuid, slug text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.slug, m.role
  from public.collaborator_members m
  join public.collaborators c on c.id = m.collaborator_id
  where m.user_id = (select auth.uid())
    and m.role in ('owner', 'editor')
    and c.is_active;
$$;
revoke all on function public.my_curations() from public, anon;
grant execute on function public.my_curations() to authenticated;

-- Reactions are only allowed for posts a visitor could currently see.
drop policy if exists cpr_insert_own on public.curator_post_reactions;
create policy cpr_insert_own on public.curator_post_reactions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.curator_posts p
      join public.collaborators c on c.id = p.collaborator_id
      where p.id = post_id
        and p.status = 'published'
        and p.published_at <= now()
        and c.is_active
    )
  );
