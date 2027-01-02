-- Corrige "Excluir conta". O Storage passou a recusar DELETE direto em
-- storage.objects, o que cancelava a função inteira para qualquer usuário.
-- As fotos agora são apagadas antes, pela Storage API
-- (deleteAccount em src/services/auth.service.ts).

begin;

-- Única referência a auth.users que ainda impedia a exclusão.
alter table public.place_qr_tokens
  drop constraint place_qr_tokens_rotated_by_fkey,
  add constraint place_qr_tokens_rotated_by_fkey
    foreign key (rotated_by) references auth.users (id) on delete set null;

create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid := auth.uid();
begin
  if target_user_id is null then
    raise exception 'Usuário não autenticado';
  end if;

  -- Versões antigas do app em cache não apagam as fotos: melhor recusar do que
  -- deixá-las públicas e sem dono.
  if exists (
    select 1
    from storage.objects
    where bucket_id = 'avatars'
      and (storage.foldername(name))[1] = target_user_id::text
  ) then
    raise exception 'Não foi possível remover suas fotos. Atualize a página e tente de novo.';
  end if;

  -- Os dados pessoais em public saem por ON DELETE CASCADE.
  delete from auth.users where id = target_user_id;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

commit;
