-- CreMarie: contagem anônima de visitas e instalações do app.
-- Cada aparelho recebe um código aleatório (sem nome, telefone, IP ou localização).
-- Visita: conta 1 vez por aparelho por dia. Instalação: conta 1 vez por aparelho.
-- Ninguém lê a tabela diretamente: o app só registra pela função registrar_visita
-- e só os donos veem os números pela função resumo_visitas.

create table if not exists public.visitas (
  dia date not null,
  tipo text not null check (tipo in ('visita', 'instalacao')),
  aparelho text not null check (aparelho ~ '^[a-z0-9]{12,40}$'),
  criado_em timestamptz not null default now(),
  primary key (dia, tipo, aparelho)
);
create index if not exists visitas_tipo_aparelho on public.visitas (tipo, aparelho);

alter table public.visitas enable row level security;
-- sem políticas: acesso direto bloqueado para todos
revoke all on public.visitas from anon, authenticated;

create or replace function public.registrar_visita(p_tipo text, p_aparelho text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_tipo is null or p_tipo not in ('visita', 'instalacao') then return; end if;
  if p_aparelho is null or p_aparelho !~ '^[a-z0-9]{12,40}$' then return; end if;
  if p_tipo = 'instalacao'
     and exists (select 1 from visitas where tipo = 'instalacao' and aparelho = p_aparelho) then
    return;
  end if;
  insert into visitas (dia, tipo, aparelho) values (hoje, p_tipo, p_aparelho)
  on conflict do nothing;
end;
$$;
revoke all on function public.registrar_visita(text, text) from public;
grant execute on function public.registrar_visita(text, text) to anon, authenticated;

create or replace function public.resumo_visitas(p_dias int default 30)
returns json
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  n int := least(greatest(coalesce(p_dias, 30), 1), 90);
  resultado json;
begin
  if not public.sou_dono() then raise exception 'SEM_PERMISSAO'; end if;
  select json_build_object(
    'dias', (
      select json_agg(json_build_object(
        'dia', d::date,
        'visitas', (select count(*) from visitas v where v.dia = d::date and v.tipo = 'visita'),
        'instalacoes', (select count(*) from visitas v where v.dia = d::date and v.tipo = 'instalacao')
      ) order by d)
      from generate_series(hoje - (n - 1), hoje, interval '1 day') d
    ),
    'unicos_7', (select count(distinct aparelho) from visitas where tipo = 'visita' and dia > hoje - 7),
    'unicos_30', (select count(distinct aparelho) from visitas where tipo = 'visita' and dia > hoje - 30),
    'instalacoes_total', (select count(*) from visitas where tipo = 'instalacao')
  ) into resultado;
  return resultado;
end;
$$;
revoke all on function public.resumo_visitas(int) from public;
grant execute on function public.resumo_visitas(int) to authenticated;

-- (opcional, LGPD) apaga registros com mais de 1 ano
create or replace function public.limpar_visitas_antigas()
returns void language sql security definer set search_path = public as $$
  delete from visitas where dia < (now() at time zone 'America/Sao_Paulo')::date - 365;
$$;
revoke all on function public.limpar_visitas_antigas() from public;
