-- Onboarding de perfil: marca de conclusão, regras de @apelido no banco e
-- perfil inicial sem nenhum dado derivado do e-mail.
-- Aplicar ANTES do deploy do front: o app passa a ler profiles.onboarded_at.

begin;

-- 1. Conclusão do onboarding (null = perfil ainda não configurado).
alter table public.profiles add column if not exists onboarded_at timestamptz;

-- Quem já trocou o apelido automático ("<email>-<8 do id>") já configurou o
-- perfil e não passa pelo onboarding. Os demais são convidados a completar.
update public.profiles
set onboarded_at = now()
where onboarded_at is null
  and username not like '%-' || left(id::text, 8);

-- 2. Limites de texto (maiores valores atuais: nome 40, bio 399).
alter table public.profiles
  add constraint profiles_name_length_check check (char_length(name) <= 50),
  add constraint profiles_bio_length_check check (char_length(bio) <= 400);

-- 3. Regras do apelido. Fonte única para o trigger e para a consulta de
-- disponibilidade; o formato é repetido em src/lib/username.ts para feedback.
create or replace function public.is_username_allowed(p_username text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_username ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'
    and char_length(p_username) between 3 and 30
    and p_username <> all (array[
      -- "edit" colide com a rota /profile/edit
      'edit', 'admin', 'administrador', 'moderador', 'colala', 'usecolala',
      'suporte', 'support', 'ajuda', 'contato', 'oficial', 'equipe', 'root'
    ]);
$$;

-- Só valida quando o apelido muda: os antigos (com hífen, maiúscula etc.)
-- continuam valendo até o dono decidir trocar.
create or replace function public.normalize_profile_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.username is not distinct from old.username then
    return new;
  end if;

  new.username := lower(btrim(new.username));

  if new.username is null or not public.is_username_allowed(new.username) then
    raise exception 'username_not_allowed' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function public.normalize_profile_username() from public, anon, authenticated;

drop trigger if exists trg_profiles_normalize_username on public.profiles;
create trigger trg_profiles_normalize_username
  before insert or update of username on public.profiles
  for each row execute function public.normalize_profile_username();

-- Disponibilidade para a interface. A garantia real continua sendo o índice
-- único em lower(username). SECURITY INVOKER: profiles já é de leitura pública.
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.is_username_allowed(lower(btrim(p_username)))
    and not exists (
      select 1
      from public.profiles p
      where lower(p.username) = lower(btrim(p_username))
        and p.id is distinct from (select auth.uid())
    );
$$;

revoke all on function public.is_username_available(text) from public, anon;
grant execute on function public.is_username_available(text) to authenticated;

-- 4. Perfil inicial neutro. Antes, a parte local do e-mail virava nome e
-- apelido públicos.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, 'user_' || left(replace(new.id::text, '-', ''), 12))
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Contas antigas que ficaram sem linha em profiles.
insert into public.profiles (id, username)
select u.id, 'user_' || left(replace(u.id::text, '-', ''), 12)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- 5. Defesa em profundidade: visitante nunca escreve (a RLS já bloqueava).
revoke insert, update, delete, truncate on public.profiles, public.profile_interests from anon;
revoke truncate on public.profiles, public.profile_interests from authenticated;

commit;
