-- Slug amigável e estável para experiências (/experiencias/<slug>).
-- Gerado só no INSERT: renomear o evento não muda a URL.

alter table public.events add column if not exists slug text;

create or replace function public.slugify_event_name(input text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      trim(both '-' from regexp_replace(
        translate(
          lower(coalesce(input, '')),
          'áàâãäåéèêëíìîïóòôõöúùûüçñý',
          'aaaaaaeeeeiiiiooooouuuucny'
        ),
        '[^a-z0-9]+', '-', 'g'
      )),
      ''
    ),
    'experiencia'
  );
$$;

create or replace function public.unique_event_slug(base text, exclude_id uuid default null)
returns text
language plpgsql
as $$
declare
  candidate text := base;
  n int := 1;
begin
  while exists (
    select 1 from public.events
    where slug = candidate and (exclude_id is null or id <> exclude_id)
  ) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;

create or replace function public.events_set_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := public.unique_event_slug(public.slugify_event_name(new.name));
  else
    new.slug := public.unique_event_slug(public.slugify_event_name(new.slug), new.id);
  end if;
  return new;
end;
$$;

-- Backfill: os mais antigos ficam com o slug sem sufixo.
do $$
declare
  r record;
begin
  for r in select id, name from public.events where slug is null order by created_at, id loop
    update public.events
      set slug = public.unique_event_slug(public.slugify_event_name(r.name), r.id)
      where id = r.id;
  end loop;
end;
$$;

drop trigger if exists events_set_slug on public.events;
create trigger events_set_slug
  before insert on public.events
  for each row execute function public.events_set_slug();

alter table public.events alter column slug set not null;
create unique index if not exists events_slug_key on public.events (slug);
