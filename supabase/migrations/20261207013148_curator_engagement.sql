-- Engajamento da curadoria: reações no diário, visitas, novidades, números públicos,
-- impacto semanal, sequência e atividade para a curadora.
-- Privacidade: planos e check-ins continuam privados; a curadora só vê NOMES de quem a segue,
-- o resto aparece agregado ("3 pessoas").

-- 1. Reações no diário ------------------------------------------------------------
create table if not exists public.curator_post_reactions (
  post_id uuid not null references public.curator_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('amei','quero_ir','fui')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);
create index if not exists curator_post_reactions_post_idx on public.curator_post_reactions(post_id);
alter table public.curator_post_reactions enable row level security;
create policy cpr_select_own on public.curator_post_reactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy cpr_insert_own on public.curator_post_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.curator_posts p where p.id = post_id and p.status = 'published'));
create policy cpr_delete_own on public.curator_post_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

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
  where p.id = any(p_post_ids) and p.status = 'published'
  group by p.id;
$$;

-- 2. Visitas à página ----------------------------------------------------------------
create table if not exists public.curator_page_views (
  id bigint generated always as identity primary key,
  collaborator_id uuid not null references public.collaborators(id) on delete cascade,
  viewer_id uuid references auth.users(id) on delete set null,
  visitor_key text,                       -- id anônimo do navegador (deslogado)
  view_date date not null default (now() at time zone 'America/Sao_Paulo')::date,
  viewed_at timestamptz not null default now()
);
create unique index if not exists curator_page_views_daily_uq
  on public.curator_page_views(collaborator_id, coalesce(viewer_id::text, visitor_key), view_date);
create index if not exists curator_page_views_recent_idx on public.curator_page_views(collaborator_id, viewed_at);
alter table public.curator_page_views enable row level security;  -- sem policies: só via RPC

-- Registra 1 visita por pessoa/dia. Chamar ao abrir /curadoria/[slug].
create or replace function public.log_curator_view(p_slug text, p_visitor_key text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := auth.uid();
begin
  select id into v_id from public.collaborators where slug = p_slug and is_active;
  if v_id is null then return; end if;
  if v_uid is null and (p_visitor_key is null or length(p_visitor_key) not between 8 and 64) then return; end if;
  if v_uid is not null and private.is_curator_of(v_id) then return; end if; -- a curadora não conta
  insert into public.curator_page_views(collaborator_id, viewer_id, visitor_key)
  values (v_id, v_uid, case when v_uid is null then p_visitor_key end)
  on conflict do nothing;
end $$;
grant execute on function public.log_curator_view(text, text) to anon, authenticated;

-- 3. Novidades desde a última visita (seguidores) ------------------------------------
alter table public.curator_follows add column if not exists last_seen_at timestamptz;

create or replace function public.mark_curator_seen(p_collaborator_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.curator_follows set last_seen_at = now()
  where curator_id = p_collaborator_id and user_id = (select auth.uid());
$$;
grant execute on function public.mark_curator_seen(uuid) to authenticated;

-- Itens (post, evento, destaque) da curadoria com flag is_new para o usuário.
-- Deslogado/não seguidor: is_new = publicado nos últimos 7 dias.
create or replace function public.curator_updates(p_collaborator_id uuid, p_limit int default 12)
returns table (kind text, item_id uuid, title text, image_url text, created_at timestamptz, is_new boolean)
language sql stable security definer set search_path = '' as $$
  with seen as (
    select coalesce(
      (select f.last_seen_at from public.curator_follows f
        where f.curator_id = p_collaborator_id and f.user_id = (select auth.uid())),
      now() - interval '7 days') as t
  ), items as (
    select 'post'::text, p.id, p.title, p.image_url, p.published_at
      from public.curator_posts p
      where p.collaborator_id = p_collaborator_id and p.status='published' and p.published_at <= now()
    union all
    select 'event', e.id, e.name, e.cover_image, e.created_at
      from public.events e
      where e.collaborator_id = p_collaborator_id and e.status='published'
        and coalesce(e.ends_at, e.starts_at, e.start_date::timestamptz) >= now() - interval '1 day'
    union all
    select 'highlight', h.id, coalesce(h.label, 'Destaque'), null, h.created_at
      from public.curator_highlights h
      where h.collaborator_id = p_collaborator_id
        and (h.visible_from is null or h.visible_from <= now())
        and (h.visible_until is null or h.visible_until > now())
  )
  select i.*, i.published_at > (select t from seen)
  from items i(kind, item_id, title, image_url, published_at)
  where exists (select 1 from public.collaborators c where c.id = p_collaborator_id and c.is_active)
  order by i.published_at desc
  limit least(greatest(p_limit,1), 50);
$$;
grant execute on function public.curator_updates(uuid, int) to anon, authenticated;

-- Para o Discover: anel colorido no avatar = curadoria com novidade para mim.
create or replace function public.curators_with_updates()
returns table (collaborator_id uuid, has_new boolean, is_following boolean)
language sql stable security definer set search_path = '' as $$
  select c.id,
    coalesce(greatest(
      (select max(p.published_at) from public.curator_posts p where p.collaborator_id=c.id and p.status='published' and p.published_at<=now()),
      (select max(e.created_at) from public.events e where e.collaborator_id=c.id and e.status='published'),
      (select max(h.created_at) from public.curator_highlights h where h.collaborator_id=c.id)
    ) > coalesce(f.last_seen_at, now() - interval '7 days'), false),
    f.user_id is not null
  from public.collaborators c
  left join public.curator_follows f on f.curator_id = c.id and f.user_id = (select auth.uid())
  where c.is_active;
$$;
grant execute on function public.curators_with_updates() to anon, authenticated;

-- 4. Números públicos + interesse por evento -------------------------------------------
create or replace function public.curator_public_stats(p_collaborator_id uuid)
returns table (recommendations int, followers int, went_together int)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.events e where e.collaborator_id = p_collaborator_id and e.status='published')::int
    + (select count(*) from public.curator_highlights h where h.collaborator_id = p_collaborator_id and h.kind in ('place','note'))::int,
    (select count(*) from public.curator_follows f where f.curator_id = p_collaborator_id)::int,
    (select count(distinct u) from (
        select pl.user_id u from public.plans pl join public.events e on e.id = pl.event_id
          where e.collaborator_id = p_collaborator_id and pl.status = 'fui'
        union
        select ck.user_id from public.checkins ck join public.events e on e.id = ck.event_id
          where e.collaborator_id = p_collaborator_id
      ) x)::int
  where exists (select 1 from public.collaborators c where c.id = p_collaborator_id and c.is_active);
$$;
grant execute on function public.curator_public_stats(uuid) to anon, authenticated;

create or replace function public.event_interest_counts(p_event_ids uuid[])
returns table (event_id uuid, want_to_go int)
language sql stable security definer set search_path = '' as $$
  select e.id, count(distinct pl.user_id)::int
  from public.events e
  left join public.plans pl on pl.event_id = e.id and pl.status in ('quero_ir','marcado')
  where e.id = any(p_event_ids) and e.status = 'published'
  group by e.id;
$$;
grant execute on function public.event_interest_counts(uuid[]) to anon, authenticated;

-- "Você já foi a N rolês da Steph"
create or replace function public.my_curator_progress(p_collaborator_id uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(distinct ev)::int from (
    select pl.event_id ev from public.plans pl join public.events e on e.id = pl.event_id
      where pl.user_id = (select auth.uid()) and pl.status='fui' and e.collaborator_id = p_collaborator_id
    union
    select ck.event_id from public.checkins ck join public.events e on e.id = ck.event_id
      where ck.user_id = (select auth.uid()) and e.collaborator_id = p_collaborator_id
  ) x;
$$;
grant execute on function public.my_curator_progress(uuid) to authenticated;

-- 5. Painel da curadora (só curadora/admin) -------------------------------------------
create or replace function public.curator_weekly_stats(p_collaborator_id uuid)
returns table (page_views int, new_followers int, want_to_go int, people_went int, reactions int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_curator_of(p_collaborator_id) or public.is_admin()) then
    raise exception 'sem permissão';
  end if;
  return query select
    (select count(*) from public.curator_page_views v where v.collaborator_id=p_collaborator_id and v.viewed_at >= now()-interval '7 days')::int,
    (select count(*) from public.curator_follows f where f.curator_id=p_collaborator_id and f.created_at >= now()-interval '7 days')::int,
    ((select count(*) from public.plans pl join public.events e on e.id=pl.event_id
        where e.collaborator_id=p_collaborator_id and pl.status in ('quero_ir','marcado') and pl.created_at >= now()-interval '7 days')
     + (select count(*) from public.curator_post_reactions r join public.curator_posts p on p.id=r.post_id
        where p.collaborator_id=p_collaborator_id and r.kind='quero_ir' and r.created_at >= now()-interval '7 days'))::int,
    (select count(distinct u) from (
        select pl.user_id u from public.plans pl join public.events e on e.id=pl.event_id
          where e.collaborator_id=p_collaborator_id and pl.status='fui' and pl.updated_at >= now()-interval '7 days'
        union
        select ck.user_id from public.checkins ck join public.events e on e.id=ck.event_id
          where e.collaborator_id=p_collaborator_id and ck.created_at >= now()-interval '7 days') x)::int,
    (select count(*) from public.curator_post_reactions r join public.curator_posts p on p.id=r.post_id
        where p.collaborator_id=p_collaborator_id and r.created_at >= now()-interval '7 days')::int;
end $$;
grant execute on function public.curator_weekly_stats(uuid) to authenticated;

-- Semanas seguidas (seg–dom, fuso SP) com post, evento ou destaque criado.
create or replace function public.curator_streak(p_collaborator_id uuid)
returns table (weeks int, active_this_week boolean)
language plpgsql stable security definer set search_path = '' as $$
declare wk date := date_trunc('week', now() at time zone 'America/Sao_Paulo')::date; n int := 0; this_week boolean; ws date[];
begin
  if not (private.is_curator_of(p_collaborator_id) or public.is_admin()) then
    raise exception 'sem permissão';
  end if;
  select coalesce(array_agg(distinct date_trunc('week', t at time zone 'America/Sao_Paulo')::date), '{}') into ws from (
    select created_at t from public.curator_posts where collaborator_id=p_collaborator_id
    union all select created_at from public.events where collaborator_id=p_collaborator_id
    union all select created_at from public.curator_highlights where collaborator_id=p_collaborator_id) s;
  this_week := wk = any(ws);
  if not this_week then wk := wk - 7; end if;
  while wk = any(ws) loop n := n + 1; wk := wk - 7; end loop;
  return query select n, this_week;
end $$;
grant execute on function public.curator_streak(uuid) to authenticated;

-- "Quem foi com você": nome só de quem segue a curadoria; o resto agregado.
create or replace function public.curator_activity(p_collaborator_id uuid, p_limit int default 15)
returns table (happened_at timestamptz, kind text, user_name text, avatar_url text, people int, item_title text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_curator_of(p_collaborator_id) or public.is_admin()) then
    raise exception 'sem permissão';
  end if;
  return query
  with followers as (select f.user_id, f.created_at from public.curator_follows f where f.curator_id = p_collaborator_id),
  raw as (
    select pl.updated_at t, 'went'::text k, pl.user_id u, e.name ttl
      from public.plans pl join public.events e on e.id=pl.event_id
      where e.collaborator_id=p_collaborator_id and pl.status='fui'
    union all
    select pl.created_at, 'want', pl.user_id, e.name
      from public.plans pl join public.events e on e.id=pl.event_id
      where e.collaborator_id=p_collaborator_id and pl.status in ('quero_ir','marcado')
    union all
    select r.created_at, 'reaction_'||r.kind, r.user_id, p.title
      from public.curator_post_reactions r join public.curator_posts p on p.id=r.post_id
      where p.collaborator_id=p_collaborator_id
    union all
    select fo.created_at, 'follow', fo.user_id, null from followers fo
  ), named as (
    select r.t, r.k, pr.name, pr.avatar_url, 1 as n, r.ttl
      from raw r join followers fo on fo.user_id = r.u
      left join public.profiles pr on pr.id = r.u
  ), anon_grouped as (
    select max(r.t) t, r.k, null::text nm, null::text av, count(distinct r.u)::int n, r.ttl
      from raw r where not exists (select 1 from followers fo where fo.user_id = r.u)
      group by r.k, r.ttl, date_trunc('day', r.t)
  )
  select * from (select * from named union all select * from anon_grouped) a
  order by 1 desc limit least(greatest(p_limit,1),50);
end $$;
grant execute on function public.curator_activity(uuid, int) to authenticated;

-- Selo para quem vai a 3 rolês da mesma curadoria (concedido pelo app via award existente ou cron).
insert into public.badges (code, name, description, is_active)
values ('curator_regular', 'Olhar de Curadoria', 'Foi a 3 rolês indicados pela mesma curadora', true)
on conflict (code) do nothing;
