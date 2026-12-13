-- Badge "Curador(a)", derivado de collaborator_members (owner/editor).
-- collaborator_members continua sendo a única fonte de verdade: este trigger
-- só espelha o fato em user_badges para reaproveitar o passaporte existente
-- (get_public_badges, fetchOwnPassport) em vez de criar uma UI/tabela nova.

insert into public.badges (code, name, description, is_active)
values (
  'curator',
  'Curador(a)',
  'Conduz uma página de curadoria ativa no Colalá.',
  true
)
on conflict (code) do nothing;

create or replace function public.grant_curator_badge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_badge_id uuid;
begin
  if new.role in ('owner', 'editor') then
    select id into v_badge_id from public.badges where code = 'curator';
    if v_badge_id is not null then
      insert into public.user_badges (user_id, badge_id)
      values (new.user_id, v_badge_id)
      on conflict (user_id, badge_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_grant_curator_badge on public.collaborator_members;
create trigger trg_grant_curator_badge
  after insert or update of role on public.collaborator_members
  for each row
  execute function public.grant_curator_badge();

-- Backfill para quem já é owner/editor.
insert into public.user_badges (user_id, badge_id)
select cm.user_id, b.id
from public.collaborator_members cm
cross join public.badges b
where cm.role in ('owner', 'editor') and b.code = 'curator'
on conflict (user_id, badge_id) do nothing;
