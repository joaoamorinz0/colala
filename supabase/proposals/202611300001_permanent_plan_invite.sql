-- PROPOSTA REVISADA — NÃO APLICAR sem aprovação.
-- Link permanente por rolê; token 256 bits, hash SHA-256, token cifrado em private.
--
-- PRÉ-REQUISITO (executar UMA VEZ manualmente antes desta migration):
--   select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'plan_invite_key');
-- Confirmar: select count(*) from vault.decrypted_secrets where name='plan_invite_key'; → 1
--
-- CONFIRMADO nas funções reais do banco:
--   hash   = encode(extensions.digest(token,'sha256'),'hex')    ✓
--   token  = encode(extensions.gen_random_bytes(32),'hex')       ✓ (hex, 256 bits)
--   private.can_invite_to_plan(plan_id, user_id) existe          ✓
--   pgcrypto em schema "extensions"                               ✓ (digest, gen_random_bytes usados)
--   Vault habilitado (0 secrets ainda)                            ✓ (precisa do create_secret acima)
--   RLS habilitado em plan_invites                                ✓ (funções são SECURITY DEFINER, bypassam)

begin;

-- ─── 1. Schema ────────────────────────────────────────────────────────────────

alter table public.plan_invites
  add column if not exists is_permanent boolean not null default false,
  add column if not exists revoked_at   timestamptz;

-- Garante um único convite permanente ativo por plano no banco (não só na função).
create unique index if not exists plan_invites_one_active_permanent
  on public.plan_invites (plan_id)
  where is_permanent and revoked_at is null;

-- Tabela privada: token cifrado. Não exposta pela REST API (schema private).
create table if not exists private.plan_invite_secrets (
  invite_id uuid primary key references public.plan_invites(id) on delete cascade,
  token_enc bytea not null
);
revoke all on private.plan_invite_secrets from public, anon, authenticated;

-- ─── 2. get_or_create_plan_invite ─────────────────────────────────────────────
-- Dono ou participante autorizado recebe sempre o mesmo token.
-- Ao atingir max_uses, levanta exceção — NÃO gera link novo automaticamente.
-- O dono usa regenerate_plan_invite para trocar o link.

create or replace function public.get_or_create_plan_invite(p_plan_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key  text;
  v_inv  public.plan_invites%rowtype;
  v_token text;
  v_id   uuid;
begin
  -- Guarda: apenas dono ou participante com toggle ligado.
  if auth.uid() is null
     or not private.can_invite_to_plan(p_plan_id, auth.uid()) then
    raise exception 'not allowed to invite';
  end if;

  -- Serializa criação e leitura pelo mesmo plano.
  perform pg_advisory_xact_lock(hashtextextended(p_plan_id::text, 0));

  -- Lê chave do Vault.
  select decrypted_secret into v_key
  from vault.decrypted_secrets where name = 'plan_invite_key';
  if v_key is null then
    raise exception 'invite key missing; run vault.create_secret before using this function';
  end if;

  -- Busca convite permanente ativo.
  select * into v_inv
  from public.plan_invites
  where plan_id    = p_plan_id
    and is_permanent
    and revoked_at is null;

  if found then
    if v_inv.uses_count >= v_inv.max_uses then
      -- Limite atingido: informa ao chamador; dono deve regenerar.
      raise exception 'invite_limit_reached'
        using detail = 'O link de convite atingiu o limite de entradas. '
                       'O dono do rolê pode gerar um novo link.';
    end if;
    -- Convite ativo e dentro do limite: devolve token original.
    return extensions.pgp_sym_decrypt(
      (select token_enc from private.plan_invite_secrets where invite_id = v_inv.id),
      v_key
    );
  end if;

  -- Nenhum convite permanente: cria o primeiro.
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.plan_invites
    (plan_id, token_hash, created_by, expires_at, max_uses, is_permanent)
  values
    (p_plan_id,
     encode(extensions.digest(v_token, 'sha256'), 'hex'),
     auth.uid(),
     'infinity'::timestamptz,   -- sem expiração por tempo
     100,                        -- limite de entradas (decisão confirmada)
     true)
  returning id into v_id;

  insert into private.plan_invite_secrets (invite_id, token_enc)
  values (v_id, extensions.pgp_sym_encrypt(v_token, v_key));

  return v_token;
end;
$$;

-- ─── 3. revoke_plan_invite ────────────────────────────────────────────────────
-- Só o dono pode revogar. Revoga apenas o convite permanente ativo do plano.
-- Convites temporários (create_plan_invite) não são afetados.

create or replace function public.revoke_plan_invite(p_plan_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from public.plans where id = p_plan_id and user_id = auth.uid()
  ) then
    raise exception 'only the plan owner can revoke the invite';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_plan_id::text, 0));

  -- Marca como revogado e apaga o segredo cifrado (invalidação imediata).
  update public.plan_invites
  set revoked_at = now()
  where plan_id    = p_plan_id
    and is_permanent
    and revoked_at is null
  returning id into v_id;

  if v_id is not null then
    delete from private.plan_invite_secrets where invite_id = v_id;
  end if;
end;
$$;

-- ─── 4. regenerate_plan_invite ────────────────────────────────────────────────
-- Revoga o link atual e cria um novo na mesma transação; devolve o novo token.

create or replace function public.regenerate_plan_invite(p_plan_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.revoke_plan_invite(p_plan_id);
  return public.get_or_create_plan_invite(p_plan_id);
end;
$$;

-- ─── 5. preview_plan_invite (REESCRITA COMPLETA) ──────────────────────────────
-- Adicionado: and i.revoked_at is null
-- Mantido: token_hash, expires_at, uses_count < max_uses, STABLE, SECURITY DEFINER

create or replace function public.preview_plan_invite(p_token text)
returns table(
  plan_id    uuid,
  event_id   uuid,
  place_id   uuid,
  plan_status text,
  owner_name text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.event_id, p.place_id, p.status, pr.name, i.expires_at
  from public.plan_invites i
  join public.plans    p  on p.id  = i.plan_id
  left join public.profiles pr on pr.id = p.user_id
  where i.token_hash  = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and i.revoked_at  is null
    and (i.expires_at = 'infinity'::timestamptz or i.expires_at > now())
    and i.uses_count  < i.max_uses;
$$;

-- ─── 6. join_plan_by_invite (REESCRITA COMPLETA) ─────────────────────────────
-- Adicionado: and i.revoked_at is null no SELECT ... FOR UPDATE
-- Mantido: FOR UPDATE, ON CONFLICT DO NOTHING, get diagnostics, todas as guardas originais

create or replace function public.join_plan_by_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_inv  public.plan_invites%rowtype;
  v_rows integer;
begin
  if v_user is null then raise exception 'authentication required'; end if;

  -- FOR UPDATE serializa acessos simultâneos ao mesmo convite.
  select * into v_inv
  from public.plan_invites i
  where i.token_hash  = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and i.revoked_at  is null
    and (i.expires_at = 'infinity'::timestamptz or i.expires_at > now())
  for update;

  if not found then raise exception 'invite invalid or expired'; end if;

  -- Dono ou quem já participa: não consome uso.
  if exists (select 1 from public.plans p
             where p.id = v_inv.plan_id and p.user_id = v_user)
     or exists (select 1 from public.plan_participants pp
                where pp.plan_id = v_inv.plan_id and pp.user_id = v_user) then
    return v_inv.plan_id;
  end if;

  if v_inv.uses_count >= v_inv.max_uses then
    raise exception 'invite invalid or expired';
  end if;

  insert into public.plan_participants (plan_id, user_id)
  values (v_inv.plan_id, v_user)
  on conflict do nothing;

  get diagnostics v_rows = row_count;

  -- Só consome um uso se um participante novo foi realmente inserido.
  if v_rows > 0 then
    update public.plan_invites
    set uses_count = uses_count + 1
    where id = v_inv.id;
  end if;

  return v_inv.plan_id;
end;
$$;

-- ─── 7. Permissões ────────────────────────────────────────────────────────────

revoke all on function
  public.get_or_create_plan_invite(uuid),
  public.revoke_plan_invite(uuid),
  public.regenerate_plan_invite(uuid)
from public, anon;

grant execute on function
  public.get_or_create_plan_invite(uuid),
  public.revoke_plan_invite(uuid),
  public.regenerate_plan_invite(uuid)
to authenticated;

-- Restaura GRANTs das funções reescritas (confirmados pelo usuário antes de aplicar).
grant execute on function public.preview_plan_invite(text) to anon, authenticated;
grant execute on function public.join_plan_by_invite(text) to anon, authenticated;

commit;
