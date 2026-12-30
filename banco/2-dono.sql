-- Peça: BANCO. Diz ao painel quem é o dono: a única conta que existe agora no projeto.
-- Onde usar: no Supabase, projeto "painel", SQL Editor, depois de criar a sua conta de dono.
-- Rodar de novo não troca o dono. Se houver mais de uma conta, ele para sem mudar nada.

do $$
begin
  if exists (select 1 from public.dono) then return; end if;
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Nada foi mudado. Precisa existir exatamente uma conta em Authentication > Users, a sua. Agora existem %.', (select count(*) from auth.users);
  end if;
  insert into public.dono (id) select id from auth.users;
end $$;

select count(*) as donos, 'O painel ja tem dono' as situacao from public.dono;
