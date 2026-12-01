-- PROPOSTA REVISADA v2 — NÃO APLICAR sem aprovação.
-- Slug curto (16 chars Base64URL, 96 bits) como URL pública de convite.
--
-- DEPENDE DE: migration 202611300001_permanent_plan_invite.sql (já aplicada).
-- PRÉ-REQUISITO: vault secret 'plan_invite_key' existe (já criado).
--
-- ─── ARQUITETURA ──────────────────────────────────────────────────────────────
--
--  plan_invites
--    token_hash  text   — SHA-256(hex_token)  usado pelos convites antigos
--    slug_hash   text   — SHA-256(slug)        usado pelos convites com slug
--    is_permanent bool  — true para link fixo do plano
--    revoked_at  tstz   — não nulo = revogado
--
--  private.plan_invite_secrets
--    invite_id  uuid   — FK para plan_invites
--    token_enc  bytea  — pgp_sym_encrypt(slug_ou_token, vault_key)
--                        slug para convites novos; hex_token para antigos
--
--  VALIDAÇÃO (preview e join):
--    input → SHA-256 → bate contra token_hash OU slug_hash.
--    Hash não é reversível: o slug/token real vive só no Vault.
--
--  RECUPERAÇÃO DO SLUG (get_or_create):
--    Descriptografa token_enc da tabela privada com a chave do Vault.
--    Nenhuma query comum expõe o slug.
--
-- ─── CONVITES ANTIGOS ─────────────────────────────────────────────────────────
--
--  Convites não-permanentes (create_plan_invite, is_permanent=false):
--    Continuam válidos até expires_at. Esta migration não os afeta.
--
--  Convites permanentes antigos (is_permanent=true, slug_hash NULL):
--    get_or_create_plan_invite os PRESERVA: decifra token_enc e devolve
--    o token hex longo. O link antigo /convite/<64chars> continua funcionando.
--    Só muda para slug quando o dono chamar regenerate_plan_invite.
--    Critério de aprovação satisfeito: amanhã o organizador abre o app,
--    get_or_create devolve o mesmo token longo — link idêntico ao de hoje.
--
-- ─── CONCORRÊNCIA ─────────────────────────────────────────────────────────────
--
--  pg_advisory_xact_lock(hashtextextended(plan_id,0)) serializa todas as
--  chamadas de get_or_create, revoke e regenerate para o mesmo plano.
--  join_plan_by_invite usa SELECT ... FOR UPDATE no convite, garantindo
--  que uses_count não seja incrementado duas vezes em acessos simultâneos.
--
-- ─── ÍNDICES E OR ─────────────────────────────────────────────────────────────
--
--  A cláusula (token_hash = h OR slug_hash = h) permite ao PostgreSQL usar
--  Bitmap OR: dois index scans paralelos, um por índice, combinados com OR
--  antes do heap fetch. Com índices parciais (where not null), as varreduras
--  são mínimas. Não é Bitmap AND — a expressão com AND seria de outra forma.
--  Se o índice em token_hash ainda não existir na tabela, adicionamos abaixo.
--
-- ─── GERAÇÃO DO SLUG ──────────────────────────────────────────────────────────
--
--  translate(encode(gen_random_bytes(12),'base64'),'+/','-_')
--  12 bytes → 16 chars Base64URL sem padding (12 % 3 = 0, sem '=').
--  Entropia: 96 bits. Substituição char-a-char: '+' → '-', '/' → '_'.

begin;

-- ─── 1. Schema ────────────────────────────────────────────────────────────────

alter table public.plan_invites
  add column if not exists slug_hash text,
  -- Permite token_hash NULL em novos convites com slug (backward compat).
  alter column token_hash drop not null;

-- Unicidade do slug_hash (apenas onde preenchido). Serve também de índice de busca.
create unique index if not exists plan_invites_slug_hash_uniq
  on public.plan_invites (slug_hash)
  where slug_hash is not null;

-- Garante índice em token_hash para Bitmap OR eficiente.
-- (Já pode existir; IF NOT EXISTS é seguro.)
create index if not exists plan_invites_token_hash_idx
  on public.plan_invites (token_hash)
  where token_hash is not null;

-- ─── 2. get_or_create_plan_invite (REESCRITA) ─────────────────────────────────
--
-- CRITÉRIO DE APROVAÇÃO:
--   Convite permanente antigo (slug_hash NULL): decifra token_enc e devolve
--   o token hex longo. Link /convite/<64chars> continua idêntico.
--   Convite com slug: decifra token_enc e devolve o slug curto.
--   Sem convite: cria com slug, armazena cifrado.
--   Limite atingido: levanta 'invite_limit_reached', não auto-gera novo.

create or replace function public.get_or_create_plan_invite(p_plan_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key  text;
  v_inv  public.plan_invites%rowtype;
  v_slug text;
  v_id   uuid;
begin
  if auth.uid() is null
     or not private.can_invite_to_plan(p_plan_id, auth.uid()) then
    raise exception 'not allowed to invite';
  end if;

  -- Serializa: apenas uma execução por plano por vez.
  perform pg_advisory_xact_lock(hashtextextended(p_plan_id::text, 0));

  -- Lê chave do Vault (somente após o lock, para evitar deadlock).
  select decrypted_secret into v_key
  from vault.decrypted_secrets where name = 'plan_invite_key';
  if v_key is null then
    raise exception 'invite key missing';
  end if;

  -- Busca convite permanente ativo.
  select * into v_inv
  from public.plan_invites
  where plan_id    = p_plan_id
    and is_permanent
    and revoked_at is null;

  if found then
    if v_inv.uses_count >= v_inv.max_uses then
      raise exception 'invite_limit_reached'
        using detail = 'O link atingiu o limite de entradas. '
                       'O dono do rolê pode gerar um novo link.';
    end if;

    -- Convite ativo (com ou sem slug): decifra token_enc e devolve.
    -- Antigo (slug_hash NULL): devolve hex token longo — link preservado.
    -- Novo  (slug_hash preenchido): devolve slug curto.
    return extensions.pgp_sym_decrypt(
      (select token_enc
       from private.plan_invite_secrets
       where invite_id = v_inv.id),
      v_key
    );
  end if;

  -- Nenhum convite permanente: cria com slug curto.
  v_slug := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_');

  insert into public.plan_invites
    (plan_id, token_hash, slug_hash, created_by, expires_at, max_uses, is_permanent)
  values
    (p_plan_id,
     null,
     encode(extensions.digest(v_slug, 'sha256'), 'hex'),
     auth.uid(),
     'infinity'::timestamptz,
     100,
     true)
  returning id into v_id;

  insert into private.plan_invite_secrets (invite_id, token_enc)
  values (v_id, extensions.pgp_sym_encrypt(v_slug, v_key));

  return v_slug;
end;
$$;

-- ─── 3. revoke_plan_invite (SEM ALTERAÇÃO DE LÓGICA) ─────────────────────────
-- Só o dono pode revogar. Revoga o convite permanente ativo e apaga o segredo.
-- Convites não-permanentes (create_plan_invite) não são afetados.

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

-- ─── 4. regenerate_plan_invite (SEM ALTERAÇÃO) ───────────────────────────────
-- Revoga link atual e cria novo com slug. Devolve o novo slug.
-- Convites antigos que passem por aqui recebem slug pela primeira vez.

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

-- ─── 5. preview_plan_invite (REESCRITA — aceita slug ou token legado) ─────────
-- SHA-256 do input é calculado uma vez (CTE).
-- Bitmap OR: PostgreSQL pode usar plan_invites_token_hash_idx e
-- plan_invites_slug_hash_idx simultaneamente via Bitmap OR antes do heap fetch.
-- Links antigos (token_hash, slug_hash NULL) continuam funcionando.

create or replace function public.preview_plan_invite(p_token text)
returns table(
  plan_id     uuid,
  event_id    uuid,
  place_id    uuid,
  plan_status text,
  owner_name  text,
  expires_at  timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with h as (
    select encode(extensions.digest(p_token, 'sha256'), 'hex') as val
  )
  select p.id, p.event_id, p.place_id, p.status, pr.name, i.expires_at
  from   public.plan_invites i
  join   h            on (i.token_hash = h.val or i.slug_hash = h.val)
  join   public.plans p  on p.id = i.plan_id
  left   join public.profiles pr on pr.id = p.user_id
  where  i.revoked_at is null
    and  (i.expires_at = 'infinity'::timestamptz or i.expires_at > now())
    and  i.uses_count < i.max_uses;
$$;

-- ─── 6. join_plan_by_invite (REESCRITA — aceita slug ou token legado) ─────────
-- Hash calculado uma vez. FOR UPDATE mantido para serializar acessos simultâneos.
-- ON CONFLICT DO NOTHING e get diagnostics preservados.

create or replace function public.join_plan_by_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_hash text;
  v_inv  public.plan_invites%rowtype;
  v_rows integer;
begin
  if v_user is null then raise exception 'authentication required'; end if;

  v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');

  select * into v_inv
  from public.plan_invites i
  where (i.token_hash = v_hash or i.slug_hash = v_hash)
    and i.revoked_at  is null
    and (i.expires_at = 'infinity'::timestamptz or i.expires_at > now())
  for update;

  if not found then raise exception 'invite invalid or expired'; end if;

  -- Dono ou participante existente: não consome uso.
  if exists (
    select 1 from public.plans p
    where p.id = v_inv.plan_id and p.user_id = v_user
  ) or exists (
    select 1 from public.plan_participants pp
    where pp.plan_id = v_inv.plan_id and pp.user_id = v_user
  ) then
    return v_inv.plan_id;
  end if;

  if v_inv.uses_count >= v_inv.max_uses then
    raise exception 'invite invalid or expired';
  end if;

  insert into public.plan_participants (plan_id, user_id)
  values (v_inv.plan_id, v_user)
  on conflict do nothing;

  get diagnostics v_rows = row_count;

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

grant execute on function public.preview_plan_invite(text) to anon, authenticated;
grant execute on function public.join_plan_by_invite(text) to anon, authenticated;

commit;

-- ─── Testes manuais (SQL Editor, pós-aplicação) ───────────────────────────────
--
-- Substitua <plan_id> por um UUID real de plano seu.
--
-- 1. Idempotência — mesmo resultado em chamadas repetidas:
--    select public.get_or_create_plan_invite('<plan_id>');
--    select public.get_or_create_plan_invite('<plan_id>');
--    -- Resultado deve ser idêntico nas duas chamadas.
--    -- Se já havia convite antigo: retorna token hex longo (64 chars).
--    -- Se não havia convite: retorna slug Base64URL (16 chars).
--
-- 2. Preview com slug:
--    select * from public.preview_plan_invite('<slug acima>');
--    -- Deve retornar 1 linha com plan_id, event_id/place_id, etc.
--
-- 3. Preview com token antigo (se existir linha com token_hash preenchido):
--    select * from public.preview_plan_invite('<hex64chars>');
--    -- Deve retornar 1 linha — backward compat confirmado.
--
-- 4. Join autenticado:
--    -- (autenticado como outro usuário)
--    select public.join_plan_by_invite('<slug>');   -- retorna plan_id
--    select public.join_plan_by_invite('<slug>');   -- segunda vez: mesmo plan_id, uses_count não muda
--
-- 5. Revogação imediata:
--    select public.revoke_plan_invite('<plan_id>');
--    select * from public.preview_plan_invite('<slug revogado>');  -- vazio
--
-- 6. Regeneração — novo slug, link antigo inválido:
--    select public.regenerate_plan_invite('<plan_id>');   -- novo slug
--    select * from public.preview_plan_invite('<slug antigo>');  -- vazio
--    select * from public.preview_plan_invite('<slug novo>');    -- 1 linha
--
-- 7. Limite (ajuste pontual para teste):
--    update plan_invites set max_uses = 1 where plan_id = '<plan_id>' and is_permanent;
--    -- entra com outra conta pelo slug
--    select public.get_or_create_plan_invite('<plan_id>');
--    -- deve levantar: invite_limit_reached
--    -- restaurar: update plan_invites set max_uses = 100 where ...
--
-- 8. Índices usados (verificação do planner):
--    explain select * from public.plan_invites
--    where (token_hash = 'x' or slug_hash = 'x')
--      and revoked_at is null;
--    -- Esperado: Bitmap OR de plan_invites_token_hash_idx e plan_invites_slug_hash_idx
