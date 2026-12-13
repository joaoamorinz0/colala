-- Remove a definer RPC that exposed contributor identities after the public
-- credits feature was removed from the curator page.
drop function if exists public.curator_credits(uuid);

-- Public reaction counts must follow the same visibility boundary as the page:
-- active curator + published, already-published posts only.
create or replace function public.curator_post_reaction_counts(p_post_ids uuid[])
returns table (post_id uuid, amei int, quero_ir int, fui int, mine text[])
language sql stable security definer set search_path = '' as $$
  select p.id,
    count(*) filter (where r.kind='amei')::int,
    count(*) filter (where r.kind='quero_ir')::int,
    count(*) filter (where r.kind='fui')::int,
    coalesce(array_agg(r.kind) filter (where r.user_id = (select auth.uid())), '{}')
  from public.curator_posts p
  left join public.curator_post_reactions r on r.post_id = p.id
  where p.id = any(p_post_ids)
    and p.status = 'published'
    and p.published_at <= now()
    and exists (
      select 1 from public.collaborators c
      where c.id = p.collaborator_id and c.is_active
    )
  group by p.id;
$$;

-- Public recommendation totals exclude highlights outside their visibility window.
create or replace function public.curator_public_stats(p_collaborator_id uuid)
returns table (recommendations int, followers int, went_together int)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.events e
      where e.collaborator_id = p_collaborator_id and e.status='published')::int
    + (select count(*) from public.curator_highlights h
      where h.collaborator_id = p_collaborator_id
        and h.kind in ('place','note')
        and (h.visible_from is null or h.visible_from <= now())
        and (h.visible_until is null or h.visible_until > now()))::int,
    (select count(*) from public.curator_follows f where f.curator_id = p_collaborator_id)::int,
    (select count(distinct u) from (
        select pl.user_id u from public.plans pl join public.events e on e.id = pl.event_id
          where e.collaborator_id = p_collaborator_id and pl.status = 'fui'
        union
        select ck.user_id from public.checkins ck join public.events e on e.id = ck.event_id
          where e.collaborator_id = p_collaborator_id
      ) x)::int
  where exists (
    select 1 from public.collaborators c
    where c.id = p_collaborator_id and c.is_active
  );
$$;
