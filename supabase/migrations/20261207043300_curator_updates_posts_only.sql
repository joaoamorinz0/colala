create or replace function public.curator_updates(p_collaborator_id uuid, p_limit int default 12)
returns table (kind text, item_id uuid, title text, image_url text, created_at timestamptz, is_new boolean)
language sql stable security definer set search_path = '' as $$
  with seen as (
    select coalesce(
      (select f.last_seen_at from public.curator_follows f
        where f.curator_id = p_collaborator_id and f.user_id = (select auth.uid())),
      now() - interval '7 days') as t
  )
  select 'post'::text, p.id, p.title, p.image_url, p.published_at, p.published_at > (select t from seen)
  from public.curator_posts p
  where p.collaborator_id = p_collaborator_id and p.status = 'published' and p.published_at <= now()
    and exists (select 1 from public.collaborators c where c.id = p_collaborator_id and c.is_active)
  order by p.published_at desc
  limit least(greatest(p_limit,1), 50);
$$;

create or replace function public.curators_with_updates()
returns table (collaborator_id uuid, has_new boolean, is_following boolean)
language sql stable security definer set search_path = '' as $$
  select c.id,
    coalesce((select max(p.published_at) from public.curator_posts p
              where p.collaborator_id = c.id and p.status = 'published' and p.published_at <= now())
             > coalesce(f.last_seen_at, now() - interval '7 days'), false),
    f.user_id is not null
  from public.collaborators c
  left join public.curator_follows f on f.curator_id = c.id and f.user_id = (select auth.uid())
  where c.is_active;
$$;
