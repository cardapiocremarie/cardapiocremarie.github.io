/* Service worker da CreMarie Caffè e Gastronomia
   Estratégia: rede primeiro (cardápio sempre atualizado quando há internet)
   e cache como reserva para uso offline. */

const CACHE = "cremarie-v63";
const ESSENCIAIS = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./js/intro.js",
  "./js/data.js",
  "./js/icones.js",
  "./js/arte.js",
  "./js/conta.js",
  "./js/conquistas.js",
  "./js/app.js",
  "./js/instalar.js",
  "./js/loja.js",
  "./js/dono.js",
  "./assets/capa.jpg",
  "./assets/fonts/archivo.woff2",
  "./assets/fonts/space-mono-400.woff2",
  "./assets/fonts/space-mono-700.woff2",
  "./assets/fotos/hero-cremarie.webp",
  "./assets/icone-192.png",
  "./assets/icone-512.png",
  "./assets/icone-maskable-192.png",
  "./assets/icone-maskable-512.png",
  "./manifest.webmanifest"
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ESSENCIAIS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const requisicao = evento.request;
  if (requisicao.method !== "GET" || new URL(requisicao.url).hostname.endsWith(".supabase.co")) return;

  /* fotos e fontes: do cache na hora (instantâneo) e atualiza em segundo plano */
  const url = new URL(requisicao.url);
  /* vídeo: o Safari pede em partes (range); deixa direto com a rede */
  if (/\.mp4$/.test(url.pathname)) return;
  if (url.origin === self.location.origin && /\/assets\//.test(url.pathname)) {
    evento.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const guardada = await cache.match(requisicao);
        const daRede = fetch(requisicao).then((r) => { if (r && r.ok) cache.put(requisicao, r.clone()); return r; }).catch(() => guardada);
        if (guardada) { evento.waitUntil(daRede); return guardada; }
        return daRede;
      })
    );
    return;
  }

  evento.respondWith(
    fetch(requisicao, new URL(requisicao.url).origin === self.location.origin ? { cache: "no-cache" } : {})
      .then((resposta) => {
        if (resposta && resposta.ok && new URL(requisicao.url).origin === self.location.origin) {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put(requisicao, copia));
        }
        return resposta;
      })
      .catch(async () => {
        const guardada = await caches.match(requisicao);
        if (guardada) return guardada;
        if (requisicao.mode === "navigate") {
          const pagina = await caches.match("./index.html");
          if (pagina) return pagina;
        }
        throw new Error("Sem conexão e sem cópia em cache.");
      })
  );
});

/* Notificações do pedido (enviadas pela CreMarie quando o status muda) */
self.addEventListener("push", (evento) => {
  let d = {};
  try { d = evento.data ? evento.data.json() : {}; } catch (e) { d = { title: "CreMarie", body: evento.data ? evento.data.text() : "" }; }
  evento.waitUntil(self.registration.showNotification(d.title || "CreMarie", {
    body: d.body || "Seu pedido foi atualizado.",
    icon: "assets/icone-192.png",
    badge: "assets/icone-192.png",
    tag: d.tag || "pedido",
    renotify: true,
    data: { url: d.url || "./#/confirmacao" }
  }));
});
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  /* abre sempre no endereço atual do app (vale mesmo se o link do app mudar) */
  const alvo = self.registration.scope + "#/confirmacao";
  evento.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
    for (const j of janelas) {
      if ("focus" in j) { j.navigate && j.navigate(alvo).catch(() => {}); return j.focus(); }
    }
    return self.clients.openWindow(alvo);
  }));
});
