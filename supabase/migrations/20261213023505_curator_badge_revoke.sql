create or replace function public.grant_curator_badge()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_badge_id uuid; v_user_id uuid;
begin
  select id into v_badge_id from public.badges where code = 'curator';
  v_user_id := coalesce(new.user_id, old.user_id);

  if (tg_op in ('INSERT','UPDATE')) and new.role in ('owner','editor') then
    insert into public.user_badges (user_id, badge_id)
    values (v_user_id, v_badge_id)
    on conflict do nothing;
  end if;

  if (tg_op = 'UPDATE' and old.role in ('owner','editor') and new.role not in ('owner','editor'))
     or tg_op = 'DELETE' then
    if not exists (
      select 1 from public.collaborator_members m
      where m.user_id = v_user_id and m.role in ('owner','editor')
        and m.id is distinct from old.id
    ) then
      delete from public.user_badges where user_id = v_user_id and badge_id = v_badge_id;
    end if;
  end if;

  return coalesce(new, old);
end $$;

drop trigger if exists trg_grant_curator_badge on public.collaborator_members;
create trigger trg_grant_curator_badge
  after insert or update of role or delete on public.collaborator_members
  for each row execute function public.grant_curator_badge();

revoke all on function public.grant_curator_badge() from public, anon, authenticated;
