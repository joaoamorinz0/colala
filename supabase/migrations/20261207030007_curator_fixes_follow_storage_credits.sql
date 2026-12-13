alter table public.curator_follows alter column user_id set default auth.uid();
alter table public.curator_follows alter column created_at set default now();
grant update (last_seen_at) on public.curator_follows to authenticated;
drop policy if exists curator_follows_update_own on public.curator_follows;
create policy curator_follows_update_own on public.curator_follows for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.follow_curator(p_collaborator_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login necessário'; end if;
  if not exists (select 1 from public.collaborators where id = p_collaborator_id and is_active) then
    raise exception 'curadoria inválida';
  end if;
  insert into public.curator_follows(user_id, curator_id, last_seen_at)
  values (auth.uid(), p_collaborator_id, now())
  on conflict (user_id, curator_id) do nothing;
  return true;
end $$;
create or replace function public.unfollow_curator(p_collaborator_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.curator_follows where user_id = auth.uid() and curator_id = p_collaborator_id;
  return false;
end $$;
create or replace function public.is_following_curator(p_collaborator_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.curator_follows where user_id = (select auth.uid()) and curator_id = p_collaborator_id);
$$;
grant execute on function public.follow_curator(uuid), public.unfollow_curator(uuid) to authenticated;
grant execute on function public.is_following_curator(uuid) to anon, authenticated;

drop policy if exists storage_curators_select on storage.objects;
create policy storage_curators_select on storage.objects for select to authenticated
  using (bucket_id = 'curators' and (
    (select public.is_admin()) or
    (storage.foldername(name))[1] in (select mc.collaborator_id::text from public.my_curations() mc)));

create or replace function public.curator_credits(p_collaborator_id uuid)
returns table (name text, username text, avatar_url text, label text)
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(p.name), ''), p.username), p.username, p.avatar_url,
         coalesce(m.display_label, 'Colaborador do projeto')
  from public.collaborator_members m
  join public.profiles p on p.id = m.user_id
  join public.collaborators c on c.id = m.collaborator_id and c.is_active
  where m.collaborator_id = p_collaborator_id and m.role = 'contributor'
  order by m.created_at;
$$;
grant execute on function public.curator_credits(uuid) to anon, authenticated;

revoke insert, update, delete, truncate on public.collaborator_members from anon;
revoke insert, update, delete, truncate on public.curator_posts, public.curator_highlights, public.curator_post_reactions from anon;
revoke truncate on public.collaborator_members, public.curator_posts, public.curator_highlights, public.curator_post_reactions, public.curator_follows from authenticated;
