-- CreMarie: acompanhamento do pedido e notificações no celular do cliente.
-- O cliente acompanha o próprio pedido pelo número + telefone (sem precisar de conta).
-- Quando o dono muda o status, o painel chama a função notificar-pedido,
-- que manda o aviso para os celulares inscritos naquele pedido.

create table if not exists public.push_inscricoes (
  id bigint generated always as identity primary key,
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  criado_em timestamptz not null default now(),
  unique (pedido_id, endpoint)
);
alter table public.push_inscricoes enable row level security;
-- sem políticas: ninguém lê ou escreve direto; só pelas funções abaixo e pela função do servidor
revoke all on public.push_inscricoes from anon, authenticated;

-- status do pedido para o próprio cliente (número + telefone, até 24 h depois do pedido)
create or replace function public.acompanhar_pedido(p_numero bigint, p_telefone text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('status', status, 'modo', modo, 'pagamento', pagamento)
  from pedidos
  where numero = p_numero
    and telefone = regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')
    and criado_em > now() - interval '24 hours'
  limit 1;
$$;
revoke all on function public.acompanhar_pedido(bigint, text) from public;
grant execute on function public.acompanhar_pedido(bigint, text) to anon, authenticated;

-- inscreve o celular para receber avisos de um pedido (até 6 h depois do pedido, no máximo 5 aparelhos)
create or replace function public.salvar_inscricao(p_numero bigint, p_telefone text, p_endpoint text, p_p256dh text, p_auth text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  pid uuid;
begin
  select id into pid from pedidos
  where numero = p_numero
    and telefone = regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g')
    and criado_em > now() - interval '6 hours'
    and status not in ('entregue', 'cancelado');
  if pid is null then return false; end if;
  if (select count(*) from push_inscricoes where pedido_id = pid) >= 5 then return false; end if;
  insert into push_inscricoes (pedido_id, endpoint, p256dh, auth)
  values (pid, p_endpoint, p_p256dh, p_auth)
  on conflict (pedido_id, endpoint) do nothing;
  return true;
end;
$$;
revoke all on function public.salvar_inscricao(bigint, text, text, text, text) from public;
grant execute on function public.salvar_inscricao(bigint, text, text, text, text) to anon, authenticated;
