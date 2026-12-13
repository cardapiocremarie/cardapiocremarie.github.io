-- CreMarie · LGPD: apagar dados de um cliente e anonimizar pedidos antigos.
-- Ainda NÃO aplicado no banco. Para aplicar: Supabase > SQL Editor > colar e Run.
-- Os pedidos continuam contando nas vendas e no gráfico; só some quem era o cliente.

-- Apaga nome, telefone, endereço e observações de todos os pedidos de um telefone (só o dono).
create or replace function public.apagar_dados_cliente(p_telefone text) returns int
language plpgsql security definer set search_path = '' as $$
declare tel text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'); n int;
begin
  if not public.sou_dono() then raise exception 'SEM_PERMISSAO'; end if;
  if length(tel) < 10 then raise exception 'DADOS'; end if;
  update public.pedidos set cliente = 'Removido a pedido (LGPD)', telefone = '0', endereco = null, observacoes = null
   where telefone = tel;
  get diagnostics n = row_count;
  return n;
end $$;

-- Anonimiza pedidos com mais de 12 meses (só o dono; o painel pode chamar ao abrir).
create or replace function public.anonimizar_pedidos_antigos() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.sou_dono() then raise exception 'SEM_PERMISSAO'; end if;
  update public.pedidos set cliente = 'Cliente (anonimizado)', telefone = '0', endereco = null, observacoes = null
   where criado_em < now() - interval '12 months' and telefone <> '0';
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.apagar_dados_cliente(text), public.anonimizar_pedidos_antigos() from public, anon;
grant execute on function public.apagar_dados_cliente(text), public.anonimizar_pedidos_antigos() to authenticated;
