-- CreMarie · Contas de clientes (dez/2026)
-- Perfil (nome, contato, endereço, foto/ícone), pedidos ligados à conta e
-- exclusão da conta pelo próprio cliente. O painel do dono continua protegido
-- pela tabela public.donos: uma conta de cliente não vê nada da casa.

create table if not exists public.clientes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '' check (length(nome) <= 80),
  telefone text not null default '' check (length(telefone) <= 20),
  endereco text not null default '' check (length(endereco) <= 300),
  bairro text not null default '' check (length(bairro) <= 80),
  referencia text not null default '' check (length(referencia) <= 140),
  avatar text not null default 'icone:xicara' check (
    avatar ~ '^icone:[a-z-]{1,20}$'
    or avatar like 'https://ofyteaukssyyvlyouwsq.supabase.co/storage/v1/object/public/avatares/%'),
  atualizado_em timestamptz not null default now());
alter table public.clientes enable row level security;
grant select, insert, update, delete on public.clientes to authenticated;
drop policy if exists cli_ler on public.clientes;
drop policy if exists cli_ins on public.clientes;
drop policy if exists cli_upd on public.clientes;
drop policy if exists cli_del on public.clientes;
create policy cli_ler on public.clientes for select to authenticated using (user_id = auth.uid());
create policy cli_ins on public.clientes for insert to authenticated with check (user_id = auth.uid());
create policy cli_upd on public.clientes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cli_del on public.clientes for delete to authenticated using (user_id = auth.uid());

-- pedidos feitos com a conta aparecem em "Meus pedidos" (só para o dono da conta)
alter table public.pedidos add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists pedidos_user_idx on public.pedidos (user_id, criado_em desc);
drop policy if exists ped_cliente on public.pedidos;
create policy ped_cliente on public.pedidos for select to authenticated using (user_id = auth.uid());

-- criar_pedido agora grava quem pediu (auth.uid(); nulo para quem pede sem conta)
create or replace function public.criar_pedido(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; x jsonb; g jsonb; pr public.produtos; esc text; op numeric; unit numeric; tot numeric := 0;
  tel text := regexp_replace(coalesce(p->>'telefone',''), '\D', '', 'g'); num bigint; its jsonb := '[]'; ads jsonb;
begin
  select adicionais into ads from public.loja where id = 1;
  if (select l.modo from public.loja l where l.id = 1) = 'fechado' then raise exception 'LOJA_FECHADA'; end if;
  if jsonb_typeof(p->'itens') is distinct from 'array' or jsonb_array_length(p->'itens') not between 1 and 40
    or length(p::text) > 30000 or length(tel) not between 10 and 13
    or length(trim(coalesce(p->>'cliente',''))) < 2 then raise exception 'DADOS'; end if;
  if (select count(*) from public.pedidos o where o.telefone = tel and o.criado_em > now() - interval '10 minutes') >= 5
    or (select count(*) from public.pedidos o where o.criado_em > now() - interval '10 minutes') >= 60 then raise exception 'MUITOS'; end if;
  for r in select i->>'produtoId' pid, sum((i->>'qtd')::int) q, min((i->>'qtd')::int) mi, max((i->>'qtd')::int) ma
           from jsonb_array_elements(p->'itens') i group by 1 order by 1 loop
    if r.mi is null or r.mi < 1 or r.ma > 50 then raise exception 'DADOS'; end if;
    select * into pr from public.produtos where id = r.pid and ativo and preco is not null for update;
    if not found then raise exception 'INDISPONIVEL'; end if;
    if pr.estoque is not null then
      if pr.estoque < r.q then raise exception 'ESGOTADO:%', pr.nome; end if;
      update public.produtos set estoque = estoque - r.q where id = r.pid;
    end if;
  end loop;
  for x in select * from jsonb_array_elements(p->'itens') loop
    select * into pr from public.produtos where id = x->>'produtoId';
    unit := pr.preco;
    for g in select * from jsonb_array_elements(pr.grupos) loop
      esc := null; op := null;
      select o->>'escolha' into esc from jsonb_array_elements(x->'opcoes') o where o->>'rotulo' = g->>'rotulo' limit 1;
      select coalesce((o->>'preco')::numeric, 0) into op from jsonb_array_elements(g->'opcoes') o where o->>'nome' = esc limit 1;
      if op is null and (esc is not null or coalesce((g->>'obrigatorio')::boolean, false)) then raise exception 'INDISPONIVEL'; end if;
      unit := unit + coalesce(op, 0);
    end loop;
    if pr.adicionais then
      unit := unit + coalesce((select sum((a->>'preco')::numeric) from jsonb_array_elements(ads) a
        where a->>'nome' in (select z->>'nome' from jsonb_array_elements(x->'adicionais') z)), 0);
    end if;
    tot := tot + unit * (x->>'qtd')::int;
    its := its || jsonb_build_object('produtoId', pr.id, 'nome', pr.nome, 'qtd', (x->>'qtd')::int, 'unit', unit,
      'controlado', pr.estoque is not null, 'opcoes', x->'opcoes', 'adicionais', x->'adicionais', 'obs', left(x->>'obs', 140));
  end loop;
  if abs(tot - coalesce((p->>'total')::numeric, -1)) > 0.009 then raise exception 'PRECO'; end if;
  insert into public.pedidos (cliente, telefone, modo, endereco, pagamento, observacoes, itens, total, user_id)
  values (left(trim(p->>'cliente'), 80), tel, case when p->>'modo' = 'entrega' then 'entrega' else 'retirada' end,
    left(p->>'endereco', 300), left(p->>'pagamento', 60), left(p->>'observacoes', 300), its, tot, auth.uid()) returning numero into num;
  insert into public.movimentos (produto_id, delta, motivo)
    select i->>'produtoId', -sum((i->>'qtd')::int), 'Pedido #' || num from jsonb_array_elements(its) i
    where (i->>'controlado')::boolean group by 1;
  return jsonb_build_object('numero', num, 'total', tot);
end $$;
revoke execute on function public.criar_pedido(jsonb) from public;
grant execute on function public.criar_pedido(jsonb) to anon, authenticated;

-- fotos de perfil: cada conta só mexe na própria pasta (avatares/<id da conta>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists avatar_ver on storage.objects;
drop policy if exists avatar_ins on storage.objects;
drop policy if exists avatar_upd on storage.objects;
drop policy if exists avatar_del on storage.objects;
create policy avatar_ver on storage.objects for select to authenticated using (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_ins on storage.objects for insert to authenticated with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_upd on storage.objects for update to authenticated using (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_del on storage.objects for delete to authenticated using (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);

-- o cliente exclui a própria conta (LGPD): os pedidos ficam nas vendas, sem identificar a pessoa
create or replace function public.excluir_minha_conta() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SEM_PERMISSAO'; end if;
  if public.sou_dono() then raise exception 'DONO'; end if;
  update public.pedidos set cliente = 'Conta excluída', telefone = '0', endereco = null, observacoes = null, user_id = null
   where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- número da casa separado da rua (dez/2026)
alter table public.clientes add column if not exists numero text not null default '' check (length(numero) <= 10);
