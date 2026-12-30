-- Peça: BANCO. Cria as tabelas e os depósitos de arquivos do painel, já trancados.
-- Onde usar: no Supabase, projeto "painel", SQL Editor. Cole tudo e aperte Run.
-- Pode rodar de novo quando quiser: nada do que já estava guardado é mudado.

begin;

-- 1. Nada nasce aberto: tabela criada depois também começa sem acesso pela internet.
alter default privileges in schema public revoke all on tables from anon, authenticated;
create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

-- 2. As tabelas.
create table if not exists public.dono (
  id uuid primary key references auth.users (id) on delete restrict,
  unico boolean not null default true unique check (unico) -- só cabe uma linha
);
create table if not exists public.computador (
  id smallint primary key default 1 check (id = 1), -- só existe um PC
  visto timestamptz not null default now()
);
-- Coluna da aula 7.08: o que o PC conta sobre um reel que não subiu. Quem já tinha a tabela só ganha a coluna.
alter table public.computador add column if not exists recado text check (char_length(recado) <= 500);
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 255),
  qualidade text not null check (qualidade in ('rapida', 'melhor')),
  tamanho bigint not null check (tamanho between 1 and 50000000),
  estado text not null default 'enviando' check (estado in ('enviando', 'esperando', 'fazendo', 'pronto', 'erro', 'cancelado')),
  porcento smallint not null default 0 check (porcento between 0 and 100),
  mensagem text check (char_length(mensagem) <= 500),
  arquivo text, -- o endereço no depósito "envios"; vazio depois que o arquivo é apagado
  criado timestamptz not null default now(),
  errou timestamptz -- quando deu erro pela última vez: daqui contam os 7 dias
);
create table if not exists public.transcricoes (
  id uuid primary key default gen_random_uuid(),
  pedido uuid unique references public.pedidos (id) on delete set null, -- um resultado por pedido
  nome text not null check (char_length(nome) between 1 and 255),
  qualidade text not null check (qualidade in ('rapida', 'melhor')),
  duracao real not null check (duracao >= 0),
  paragrafos text[] not null,
  legenda text not null default '',
  criado timestamptz not null default now()
);
create table if not exists public.reels (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 200),
  duracao real not null check (duracao >= 0),
  tamanho bigint not null check (tamanho > 0),
  capa text not null, -- os dois são endereços no depósito "reels"
  video text not null,
  criado timestamptz not null default now()
);
create table if not exists public.ideias (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 120),
  detalhes text not null default '' check (char_length(detalhes) <= 2000),
  estado text not null default 'lista' check (estado in ('lista', 'fazendo', 'pronta')),
  ordem double precision not null default extract(epoch from clock_timestamp()), -- ideia nova vai para o fim
  reel uuid references public.reels (id) on delete set null,
  criado timestamptz not null default now()
);

-- 3. A pergunta que toda regra faz: "quem está pedindo é o dono?" Estar logado não basta.
create or replace function privado.e_o_dono() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.dono where id = (select auth.uid())) $$;
revoke all on function privado.e_o_dono() from public, anon;
grant execute on function privado.e_o_dono() to authenticated;

-- 4. A hora do sinal do PC e a hora do erro são as do servidor, não as de quem pede.
create or replace function privado.marcar_hora() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_table_name = 'computador' then new.visto := now();
  elsif new.estado <> 'erro' then new.errou := null;
  elsif tg_op = 'INSERT' or old.estado <> 'erro' then new.errou := now();
  else new.errou := old.errou;
  end if;
  return new;
end $$;
create or replace trigger hora before insert or update on public.computador for each row execute function privado.marcar_hora();
create or replace trigger hora before insert or update on public.pedidos for each row execute function privado.marcar_hora();

-- 5. Os dois depósitos de arquivos, privados e com no máximo 50 MB por arquivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('envios', 'envios', false, 50000000, null),
  ('reels', 'reels', false, 50000000, array['video/mp4', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 6. As trancas. Na tabela "dono", o dono só lê: ninguém troca de dono pela internet, nem ele.
alter table public.dono enable row level security;
alter table public.computador enable row level security;
alter table public.pedidos enable row level security;
alter table public.transcricoes enable row level security;
alter table public.reels enable row level security;
alter table public.ideias enable row level security;
revoke all on public.dono, public.computador, public.pedidos, public.transcricoes, public.reels, public.ideias from anon, authenticated;
grant select on public.dono to authenticated;
grant select, insert, update, delete on public.computador, public.pedidos, public.transcricoes, public.reels, public.ideias to authenticated;

do $$
declare tabela text;
begin
  foreach tabela in array array['computador', 'pedidos', 'transcricoes', 'reels', 'ideias'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = tabela and policyname = 'so o dono') then
      execute format('create policy "so o dono" on public.%I for all to authenticated using ((select privado.e_o_dono())) with check ((select privado.e_o_dono()))', tabela);
    end if;
  end loop;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dono' and policyname = 'so o dono le') then
    create policy "so o dono le" on public.dono for select to authenticated using ((select privado.e_o_dono()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'painel: so o dono') then
    create policy "painel: so o dono" on storage.objects for all to authenticated
      using (bucket_id in ('envios', 'reels') and (select privado.e_o_dono()))
      with check (bucket_id in ('envios', 'reels') and (select privado.e_o_dono()));
  end if;
end $$;

commit;

-- 7. A conferência: devem aparecer 8 linhas, todas "trancado".
select 'tabela ' || c.relname as peca,
  case when c.relrowsecurity and not has_table_privilege('anon', c.oid, 'select, insert, update, delete') then 'trancado' else 'ABERTO' end as situacao
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relname in ('dono', 'computador', 'pedidos', 'transcricoes', 'reels', 'ideias')
union all
select 'deposito ' || b.id, case when b.public then 'ABERTO' else 'trancado' end
from storage.buckets b where b.id in ('envios', 'reels')
order by 1;
