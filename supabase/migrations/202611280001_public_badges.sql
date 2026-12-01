-- Aprovada em 2026-11-30; aplicar no SQL Editor.
-- Constraints reais de plans (conferidas em 2026-11-30): status in ('quero_ir','marcado','fui');
-- exatamente um entre event_id/place_id; title nulo ou 1–80 chars.
-- Leitura pública só dos badges CONQUISTADOS de um usuário.
-- user_badges continua fechada (select só do dono); nenhuma policy nova.

create or replace function public.get_public_badges(p_username text)
returns table (code text, name text, description text, awarded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.code, b.name, b.description, ub.awarded_at
  from public.profiles p
  join public.user_badges ub on ub.user_id = p.id
  join public.badges b on b.id = ub.badge_id and b.is_active
  where p.username = p_username
  order by ub.awarded_at;
$$;

revoke all on function public.get_public_badges(text) from public;
-- /profile/[username] responde para visitante deslogado (middleware.ts),
-- por isso anon também.
grant execute on function public.get_public_badges(text) to anon, authenticated;

-- Nome definido no produto para o badge "connected".
update public.badges set name = 'Conectado' where code = 'connected';
