drop policy if exists collaborator_members_public_read on public.collaborator_members;
create policy collaborator_members_self_read on public.collaborator_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
