-- Separate joining a plan from explicitly confirming attendance intent.
alter table public.plan_participants
  add column if not exists presence_confirmed_at timestamptz;

drop policy if exists plan_participants_update_own_confirmation
  on public.plan_participants;

create policy plan_participants_update_own_confirmation
  on public.plan_participants
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke update on public.plan_participants from authenticated;
grant update (presence_confirmed_at) on public.plan_participants to authenticated;

create or replace function public.get_plan_detail(p_plan_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  if v_user is null then raise exception 'authentication required'; end if;
  if not (
    exists (select 1 from public.plans x where x.id = p_plan_id and x.user_id = v_user)
    or exists (select 1 from public.plan_participants x where x.plan_id = p_plan_id and x.user_id = v_user)
  ) then raise exception 'plan not found'; end if;

  select jsonb_build_object(
    'id', p.id, 'user_id', p.user_id, 'status', p.status,
    'scheduled_for', p.scheduled_for,
    'allow_participant_invites', p.allow_participant_invites,
    'title', p.title,
    'event', case when e.id is null then null else jsonb_build_object(
      'id',e.id,'name',e.name,'start_date',e.start_date,'start_time',e.start_time,
      'end_date',e.end_date,'location_name',e.location_name,'cover_image',e.cover_image
    ) end,
    'place', case when pl.id is null then null else jsonb_build_object(
      'id',pl.id,'name',pl.name,'cover_image',pl.cover_image,'city',pl.city
    ) end,
    'members', coalesce((
      select jsonb_agg(x order by (x->>'is_owner') desc, x->>'name')
      from (
        select jsonb_build_object(
          'id',pr.id,'name',pr.name,'username',pr.username,'avatar_url',pr.avatar_url,
          'is_owner',pr.id=p.user_id,'status','joined',
          'presence_confirmed_at',pp.presence_confirmed_at,
          'checked_in_at',ci.created_at
        ) x
        from public.profiles pr
        left join public.plan_participants pp
          on pp.user_id=pr.id and pp.plan_id=p.id
        left join lateral (
          select c.created_at from public.checkins c
          where c.user_id=pr.id and (
            (p.event_id is not null and c.event_id=p.event_id)
            or (p.place_id is not null and c.place_id=p.place_id
              and c.created_at >= p.created_at
              and (p.scheduled_for is null or c.checkin_date =
                (p.scheduled_for at time zone 'America/Sao_Paulo')::date))
          )
          order by c.created_at desc limit 1
        ) ci on true
        where pr.id=p.user_id or pp.plan_id is not null
      ) s
    ), '[]'::jsonb)
  )
  into v_result
  from public.plans p
  left join public.events e on e.id=p.event_id
  left join public.places pl on pl.id=p.place_id
  where p.id=p_plan_id;
  return v_result;
end
$function$;
