-- Curadoria editorial: membros, publicações, destaques e permissões das curadoras.
-- Curadora (owner/editor) gerencia só a própria curadoria. Admin continua com acesso total.
-- 'contributor' aparece na página como colaborador, sem poder de edição.

-- 1. Membros da curadoria -----------------------------------------------------
create table if not exists public.collaborator_members (
  collaborator_id uuid not null references public.collaborators(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','editor','contributor')),
  display_label text,
  created_at timestamptz not null default now(),
  primary key (collaborator_id, user_id)
);
create index if not exists collaborator_members_user_idx on public.collaborator_members(user_id);
alter table public.collaborator_members enable row level security;

create or replace function private.is_curator_of(p_collaborator_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.collaborator_members m
    where m.collaborator_id = p_collaborator_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner','editor')
  );
$$;
revoke all on function private.is_curator_of(uuid) from public;
grant usage on schema private to authenticated, anon;
grant execute on function private.is_curator_of(uuid) to authenticated, anon;

-- Função pública para o app saber quais curadorias o usuário pode editar.
create or replace function public.my_curations()
returns table (collaborator_id uuid, slug text, role text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, m.role from public.collaborator_members m
  join public.collaborators c on c.id = m.collaborator_id
  where m.user_id = (select auth.uid()) and m.role in ('owner','editor');
$$;
grant execute on function public.my_curations() to authenticated;

-- Só o próprio membro ou um admin pode ler a linha de vínculo (user_id é dado
-- interno). my_curations() e is_curator_of() são security definer e não
-- dependem desta policy, então o editor/dono continua enxergando suas
-- permissões normalmente mesmo com a leitura pública removida.
create policy collaborator_members_self_read on public.collaborator_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy collaborator_members_admin_write on public.collaborator_members
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- 2. Perfil editorial da curadoria ---------------------------------------------
alter table public.collaborators
  add column if not exists tagline text check (tagline is null or char_length(tagline) <= 140),
  add column if not exists about text,
  add column if not exists areas text[] not null default '{}',
  add column if not exists cover_image text,
  add column if not exists layout_theme text not null default 'magazine'
    check (layout_theme in ('magazine','journal','guide'));

create policy collaborators_curator_update on public.collaborators
  for update to authenticated
  using ((select private.is_curator_of(id)))
  with check ((select private.is_curator_of(id)));

-- Curadora não altera campos estruturais (slug, ativação).
create or replace function private.guard_collaborator_structural_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    if new.slug is distinct from old.slug or new.is_active is distinct from old.is_active then
      raise exception 'Somente administradores podem alterar slug ou status da curadoria';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_collaborator_fields on public.collaborators;
create trigger trg_guard_collaborator_fields before update on public.collaborators
  for each row execute function private.guard_collaborator_structural_fields();

-- 3. Eventos criados pelas curadoras --------------------------------------------
alter table public.events
  add column if not exists created_by uuid references auth.users(id) on delete set null default auth.uid();
create index if not exists events_collaborator_starts_idx on public.events(collaborator_id, starts_at);

create policy events_curator_read_own on public.events
  for select to authenticated
  using (collaborator_id is not null and (select private.is_curator_of(collaborator_id)));
create policy events_curator_insert on public.events
  for insert to authenticated
  with check (collaborator_id is not null and (select private.is_curator_of(collaborator_id)));
create policy events_curator_update on public.events
  for update to authenticated
  using (collaborator_id is not null and (select private.is_curator_of(collaborator_id)))
  with check (collaborator_id is not null and (select private.is_curator_of(collaborator_id)));
create policy events_curator_delete on public.events
  for delete to authenticated
  using (collaborator_id is not null and (select private.is_curator_of(collaborator_id)));

-- 4. Publicações curtas ----------------------------------------------------------
create table if not exists public.curator_posts (
  id uuid primary key default gen_random_uuid(),
  collaborator_id uuid not null references public.collaborators(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null default auth.uid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  image_url text,
  is_featured boolean not null default false,
  status text not null default 'published' check (status in ('draft','published')),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists curator_posts_feed_idx on public.curator_posts(collaborator_id, published_at desc);
alter table public.curator_posts enable row level security;
create trigger trg_curator_posts_updated_at before update on public.curator_posts
  for each row execute function public.set_updated_at();

create policy curator_posts_public_read on public.curator_posts
  for select to anon, authenticated
  using (
    (status = 'published' and published_at <= now()
      and exists (select 1 from public.collaborators c where c.id = collaborator_id and c.is_active))
    or (select private.is_curator_of(collaborator_id))
    or (select public.is_admin())
  );
create policy curator_posts_write on public.curator_posts
  for all to authenticated
  using ((select private.is_curator_of(collaborator_id)) or (select public.is_admin()))
  with check ((select private.is_curator_of(collaborator_id)) or (select public.is_admin()));

-- 5. Destaques -------------------------------------------------------------------
create table if not exists public.curator_highlights (
  id uuid primary key default gen_random_uuid(),
  collaborator_id uuid not null references public.collaborators(id) on delete cascade,
  kind text not null check (kind in ('event','place','post','note')),
  event_id uuid references public.events(id) on delete cascade,
  place_id uuid references public.places(id) on delete cascade,
  post_id uuid references public.curator_posts(id) on delete cascade,
  label text check (label is null or char_length(label) <= 60),   -- ex: "Pra esse fim de semana"
  note text check (note is null or char_length(note) <= 400),     -- comentário pessoal da curadora
  sort_order int not null default 0,
  visible_from timestamptz,
  visible_until timestamptz,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint curator_highlights_target check (
    (kind = 'event' and event_id is not null and place_id is null and post_id is null) or
    (kind = 'place' and place_id is not null and event_id is null and post_id is null) or
    (kind = 'post'  and post_id  is not null and event_id is null and place_id is null) or
    (kind = 'note'  and note is not null and event_id is null and place_id is null and post_id is null)
  )
);
create index if not exists curator_highlights_idx on public.curator_highlights(collaborator_id, sort_order);
alter table public.curator_highlights enable row level security;

create policy curator_highlights_public_read on public.curator_highlights
  for select to anon, authenticated
  using (
    ((visible_from is null or visible_from <= now()) and (visible_until is null or visible_until > now())
      and exists (select 1 from public.collaborators c where c.id = collaborator_id and c.is_active))
    or (select private.is_curator_of(collaborator_id))
    or (select public.is_admin())
  );
create policy curator_highlights_write on public.curator_highlights
  for all to authenticated
  using ((select private.is_curator_of(collaborator_id)) or (select public.is_admin()))
  with check ((select private.is_curator_of(collaborator_id)) or (select public.is_admin()));

-- 6. Storage: imagens da curadoria em curators/<collaborator_id>/... --------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curators','curators', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy storage_curators_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'curators' and (
    (select public.is_admin()) or
    (storage.foldername(name))[1] in (select mc.collaborator_id::text from public.my_curations() mc)));
create policy storage_curators_update on storage.objects for update to authenticated
  using (bucket_id = 'curators' and (
    (select public.is_admin()) or
    (storage.foldername(name))[1] in (select mc.collaborator_id::text from public.my_curations() mc)));
create policy storage_curators_delete on storage.objects for delete to authenticated
  using (bucket_id = 'curators' and (
    (select public.is_admin()) or
    (storage.foldername(name))[1] in (select mc.collaborator_id::text from public.my_curations() mc)));
