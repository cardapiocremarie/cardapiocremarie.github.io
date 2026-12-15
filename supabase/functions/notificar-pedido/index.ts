// CreMarie: manda a notificação do pedido para o celular do cliente.
// Chamada pelo painel do dono depois de mudar o status de um pedido.
// Segredos necessários (Edge Functions > Secrets): VAPID_PUBLIC, VAPID_PRIVATE.
// Desligue "Enforce JWT verification" nesta função: a conferência do dono é feita aqui dentro.
import webpush from "npm:web-push@3.6.7";

const URL_BASE = Deno.env.get("SUPABASE_URL") ?? "https://ofyteaukssyyvlyouwsq.supabase.co";
const CHAVE_PUBLICA_APP = "sb_publishable_E0PZgGGSvYMMlUE9fSyIkg_fsKXcmCT";
const SITE = "https://jefersonbreno771-cell.github.io/cremarie/";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function chaveServidor(): string {
  const direta = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("CREMARIE_SERVICE_KEY");
  if (direta) return direta;
  try {
    const lista = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return lista.default ?? Object.values(lista)[0] ?? "";
  } catch { return ""; }
}
function cabecalhosServidor(): Record<string, string> {
  const k = chaveServidor();
  return k.startsWith("sb_secret_") ? { apikey: k } : { apikey: k, Authorization: `Bearer ${k}` };
}
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function mensagem(p: { numero: number; status: string; modo: string; pagamento: string | null }) {
  const n = `#${p.numero}`;
  const pix = /pix/i.test(p.pagamento ?? "");
  switch (p.status) {
    case "preparo":
      return { title: `Pedido ${n} em preparo 👨‍🍳`, body: pix ? "Pagamento confirmado! A CreMarie já está preparando seu pedido." : "A CreMarie já começou a preparar seu pedido." };
    case "caminho":
      return { title: `Pedido ${n} saiu para entrega 🛵`, body: "Seu pedido já está a caminho. Já já chega aí!" };
    case "entregue":
      return p.modo === "entrega"
        ? { title: `Pedido ${n} entregue 😋`, body: "Bom apetite! Obrigado por pedir na CreMarie." }
        : { title: `Pedido ${n} retirado ✅`, body: "Obrigado por pedir na CreMarie! Volte sempre." };
    case "cancelado":
      return { title: `Pedido ${n} cancelado`, body: "Se tiver alguma dúvida, fale com a CreMarie pelo WhatsApp." };
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ erro: "método" }, 405);
  try {
    // 1) só o dono pode disparar
    const autorizacao = req.headers.get("Authorization") ?? "";
    const dono = await fetch(`${URL_BASE}/rest/v1/rpc/sou_dono`, {
      method: "POST",
      headers: { apikey: CHAVE_PUBLICA_APP, Authorization: autorizacao, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!dono.ok || (await dono.json()) !== true) return resposta({ erro: "sem permissão" }, 403);

    const { pedido_id } = await req.json();
    if (!/^[0-9a-f-]{36}$/i.test(String(pedido_id ?? ""))) return resposta({ erro: "pedido" }, 400);

    // 2) pedido e celulares inscritos
    const h = cabecalhosServidor();
    const [pedidos, inscricoes] = await Promise.all([
      fetch(`${URL_BASE}/rest/v1/pedidos?id=eq.${pedido_id}&select=numero,status,modo,pagamento`, { headers: h }).then((r) => r.json()),
      fetch(`${URL_BASE}/rest/v1/push_inscricoes?pedido_id=eq.${pedido_id}&select=id,endpoint,p256dh,auth`, { headers: h }).then((r) => r.json()),
    ]);
    const pedido = Array.isArray(pedidos) ? pedidos[0] : null;
    if (!pedido) return resposta({ enviados: 0, motivo: "pedido não encontrado" });
    const msg = mensagem(pedido);
    if (!msg || !Array.isArray(inscricoes) || !inscricoes.length) return resposta({ enviados: 0 });

    // 3) envia
    webpush.setVapidDetails("mailto:selencremarie5@gmail.com", Deno.env.get("VAPID_PUBLIC")!, Deno.env.get("VAPID_PRIVATE")!);
    const carga = JSON.stringify({ ...msg, url: `${SITE}#/confirmacao`, tag: `pedido-${pedido.numero}` });
    const vencidas: number[] = [];
    let enviados = 0;
    await Promise.all(inscricoes.map(async (s: { id: number; endpoint: string; p256dh: string; auth: string }) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 3600, urgency: "high" });
        enviados += 1;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) vencidas.push(s.id);
      }
    }));

    // 4) limpa inscrições vencidas e as de pedidos finalizados
    const final = ["entregue", "cancelado"].includes(pedido.status);
    const filtro = final ? `pedido_id=eq.${pedido_id}` : vencidas.length ? `id=in.(${vencidas.join(",")})` : "";
    if (filtro) await fetch(`${URL_BASE}/rest/v1/push_inscricoes?${filtro}`, { method: "DELETE", headers: h });

    return resposta({ enviados });
  } catch (e) {
    return resposta({ erro: String(e) }, 500);
  }
});
