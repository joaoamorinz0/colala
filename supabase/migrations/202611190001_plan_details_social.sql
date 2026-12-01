-- Plan details: collaborative-invite toggle and participant-safe plan detail read.
-- This migration is intentionally not applied by the application.
begin;

create schema if not exists private;

alter table public.plans
  add column if not exists allow_participant_invites boolean not null default false;

create or replace function private.can_invite_to_plan(p_plan_id uuid, p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.plans p
    where p.id = p_plan_id and (
      p.user_id = p_user_id or (
        p.allow_participant_invites
        and exists (select 1 from public.plan_participants pp
                    where pp.plan_id = p.id and pp.user_id = p_user_id)
      )
    )
  )
$$;
revoke all on function public.update_plan_details(uuid,timestamptz,boolean), public.get_plan_detail(uuid) from public, anon, authenticated;

create or replace function public.update_plan_details(p_plan_id uuid, p_scheduled_for timestamptz default null,
  p_allow_participant_invites boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  update public.plans set
    scheduled_for = coalesce(p_scheduled_for, scheduled_for),
    allow_participant_invites = coalesce(p_allow_participant_invites, allow_participant_invites),
    status = case when p_scheduled_for is not null and status = 'quero_ir' then 'marcado' else status end,
    updated_at = now()
  where id = p_plan_id and user_id = auth.uid();
  if not found then raise exception 'plan not found or not owned'; end if;
end $$;

create or replace function public.get_plan_detail(p_plan_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result jsonb;
begin
  if v_user is null then raise exception 'authentication required'; end if;
  if not (exists (select 1 from public.plans x where x.id = p_plan_id and x.user_id = v_user)
    or exists (select 1 from public.plan_participants x where x.plan_id = p_plan_id and x.user_id = v_user)) then
    raise exception 'plan not found';
  end if;
  select jsonb_build_object(
    'id', p.id, 'user_id', p.user_id, 'status', p.status, 'scheduled_for', p.scheduled_for,
    'allow_participant_invites', p.allow_participant_invites,
    'event', case when e.id is null then null else jsonb_build_object('id',e.id,'name',e.name,'start_date',e.start_date,'start_time',e.start_time,'end_date',e.end_date,'location_name',e.location_name,'cover_image',e.cover_image) end,
    'place', case when pl.id is null then null else jsonb_build_object('id',pl.id,'name',pl.name,'cover_image',pl.cover_image,'city',pl.city) end,
    'members', coalesce((select jsonb_agg(x order by (x->>'is_owner') desc, x->>'name') from (
      select jsonb_build_object('id',pr.id,'name',pr.name,'username',pr.username,'avatar_url',pr.avatar_url,
        'is_owner',pr.id=p.user_id,'status','accepted',
        'checked_in_at',ci.created_at) x
      from public.profiles pr left join public.plan_participants pp on pp.user_id=pr.id and pp.plan_id=p.id
      left join lateral (select c.created_at from public.checkins c where c.user_id=pr.id and ((p.event_id is not null and c.event_id=p.event_id) or (p.place_id is not null and c.place_id=p.place_id and c.created_at >= p.created_at and (p.scheduled_for is null or c.checkin_date = (p.scheduled_for at time zone 'America/Sao_Paulo')::date))) order by c.created_at desc limit 1) ci on true
      where pr.id=p.user_id or pp.plan_id is not null
    ) s), '[]'::jsonb)
  ) into v_result from public.plans p left join public.events e on e.id=p.event_id left join public.places pl on pl.id=p.place_id where p.id=p_plan_id;
  return v_result;
end $$;

revoke all on function public.update_plan_details(uuid,timestamptz,boolean), public.get_plan_detail(uuid) from public, anon, authenticated;
grant execute on function public.update_plan_details(uuid,timestamptz,boolean), public.get_plan_detail(uuid) to authenticated;
-- Enforcement no servidor, independente do corpo de create_plan_invite:
-- só o dono, ou participante com o toggle ligado, cria link para o plano.
create or replace function private.enforce_plan_invite_permission()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.can_invite_to_plan(new.plan_id, auth.uid()) then
    raise exception 'not allowed to invite';
  end if;
  return new;
end $$;
revoke all on function private.enforce_plan_invite_permission() from public, anon, authenticated;
drop trigger if exists trg_enforce_plan_invite_permission on public.plan_invites;
create trigger trg_enforce_plan_invite_permission before insert on public.plan_invites
  for each row execute function private.enforce_plan_invite_permission();

commit;
