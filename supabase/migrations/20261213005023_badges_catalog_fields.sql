-- Campos de catálogo para badges (cor, categoria, critério, ordem) e
-- normalização do Instagram já salvo. Não concede nenhum badge novo.

alter table public.badges
  add column if not exists color text,
  add column if not exists category text,
  add column if not exists criteria text,
  add column if not exists sort_order integer not null default 0;

update public.badges set category = 'comunidade', color = '#D97757', sort_order = 10 where code = 'first_checkin';
update public.badges set category = 'comunidade', color = '#D97757', sort_order = 20 where code = 'five_places';
update public.badges set category = 'identificacao', color = '#D97757', sort_order = 30 where code = 'connected';
update public.badges set category = 'curadoria', color = '#D97757', sort_order = 5,
  criteria = 'Concedido automaticamente a quem é owner/editor de uma página de curadoria ativa (collaborator_members).'
  where code = 'curator';
update public.badges set category = 'comunidade', color = '#D97757', sort_order = 40 where code = 'curator_regular';

-- Catálogo adicional do produto, criado DESATIVADO: sem critério de concessão
-- automática definido ainda, então nenhum usuário recebe estes badges agora.
insert into public.badges (code, name, description, category, color, sort_order, is_active)
values
  ('verified', 'Verificado', 'Identidade confirmada pela equipe do Colalá.', 'identificacao', '#D97757', 1, false),
  ('official', 'Perfil oficial', 'Conta oficial de uma marca ou instituição parceira.', 'identificacao', '#D97757', 2, false),
  ('founding_member', 'Membro fundador', 'Esteve entre os primeiros usuários do Colalá.', 'comunidade', '#D97757', 15, false),
  ('collaborator', 'Colaborador', 'Contribuiu ativamente com o projeto Colalá.', 'comunidade', '#D97757', 25, false)
on conflict (code) do nothing;

-- Backfill: normaliza Instagram já salvo (minúsculas, sem espaços nas pontas).
update public.profiles
set instagram = lower(trim(instagram))
where instagram is not null and instagram <> lower(trim(instagram));
