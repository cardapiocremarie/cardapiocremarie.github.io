/* Ajuda para instalar o app na tela do celular.
   Android (Chrome): botão de instalar de verdade.
   iPhone: a Apple não deixa instalar por botão, então mostramos o passo a passo. */
const Instalar = (() => {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const app = (/Instagram/.test(ua) && "Instagram") || (/FBAN|FBAV|FB_IAB|FBIOS/.test(ua) && "Facebook") ||
    (/musical_ly|Bytedance|TikTok/i.test(ua) && "TikTok") || (/WhatsApp/i.test(ua) && "WhatsApp") ||
    (/Line\/|Snapchat|Twitter/.test(ua) && "outro app") || (android && /; wv\)/.test(ua) && "outro app") || "";
  const outroNavegadorIOS = ios && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  const K = "cremarie.instalar.v1";
  let pedido = null; // evento de instalação do Chrome no Android

  const instalado = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const temAjuda = () => !instalado() && (ios || android || !!pedido);
  const ler = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  const gravar = (v) => { try { localStorage.setItem(K, JSON.stringify(Object.assign(ler(), v))); } catch (e) { /* sem armazenamento */ } };
  const repintar = () => { if (window.CreMarie && window.CreMarie.rota() === "inicio") window.CreMarie.render(); };

  const SVG = {
    compartilhar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H6v10h12V10h-2"/></svg>',
    adicionar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/><path d="M12 8v8M8 12h8"/></svg>',
    tres: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
    tresV: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>',
    celular: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19"/><path d="M10.5 18.5h3"/></svg>',
    fechar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  /* legenda do vídeo do iPhone, pelo tempo do vídeo (segundos) */
  const LEGENDAS = [
    [0, "<b>1.</b> Toque no ícone <b>☰</b> dentro da barra de endereço."],
    [1.0, "<b>2.</b> Toque em <b>Compartilhar</b>."],
    [4.0, "<b>3.</b> Role a lista e toque em <b>Adicionar à Tela de Início</b>."],
    [10.1, "<b>4.</b> Toque em <b>Adicionar</b>, no canto de cima."],
    [12.5, "<b>Pronto!</b> A CreMarie aparece na sua tela."]
  ];
  function ligarVideo(raiz) {
    const v = raiz.querySelector(".inst-video video");
    const l = raiz.querySelector(".inst-legenda");
    if (!v || !l) return;
    let atual = 0;
    v.addEventListener("timeupdate", () => {
      let i = 0;
      LEGENDAS.forEach(([t], k) => { if (v.currentTime >= t) i = k; });
      if (i !== atual) { atual = i; l.innerHTML = LEGENDAS[i][1]; }
    });
    v.addEventListener("click", () => { if (v.paused) v.play(); else v.pause(); });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) v.removeAttribute("autoplay");
    v.play().catch(() => {});
  }
  const passo = (n, icone, texto) => `<li><span class="inst-num">${n}</span>${icone ? `<span class="inst-ic">${SVG[icone]}</span>` : ""}<span>${texto}</span></li>`;

  function passos() {
    if (app) {
      const nav = ios ? "Safari" : "Chrome";
      return `<p class="inst-aviso">Você abriu pelo ${app}. Por aqui não dá para instalar: primeiro abra no ${nav}.</p>
        <ol class="inst-passos">
          ${passo(1, ios ? "tres" : "tresV", `Toque nos <b>três pontinhos</b> no canto da tela.`)}
          ${passo(2, null, `Escolha <b>Abrir no ${nav}</b> (ou “Abrir no navegador”).`)}
          ${passo(3, null, `No ${nav}, toque em <b>Instalar o app</b> de novo.`)}
        </ol>
        <p class="inst-mini">Não achou? Copie o link e cole no ${nav}:</p>
        <div class="inst-link"><input readonly value="${location.origin + location.pathname}" aria-label="Link do app"><button type="button" data-instalar="copiar">Copiar</button></div>`;
    }
    if (ios) {
      return `${outroNavegadorIOS ? "" : `<div class="inst-video">
          <video src="assets/instalar-iphone.mp4" poster="assets/instalar-iphone.jpg" muted autoplay loop playsinline preload="metadata" aria-label="Vídeo mostrando como instalar no iPhone"></video>
          <div class="inst-video-texto"><small>Veja como faz</small><p class="inst-legenda" aria-live="polite">${LEGENDAS[0][1]}</p><span class="inst-video-dica">O círculo mostra onde tocar.</span></div>
        </div>`}
        <ol class="inst-passos">
          ${passo(1, "compartilhar", outroNavegadorIOS
            ? `Toque em <b>Compartilhar</b>, no alto da tela, ao lado do endereço.`
            : `Toque no ícone <b>☰</b> dentro da barra de endereço (ou nos <b>três pontinhos ⋯</b>) e depois em <b>Compartilhar</b>.`)}
          ${passo(2, "adicionar", `Role a lista e toque em <b>Adicionar à Tela de Início</b>.`)}
          ${passo(3, null, `Toque em <b>Adicionar</b>, no canto de cima. Pronto!`)}
        </ol>
        ${outroNavegadorIOS ? "" : `<div class="inst-seta" aria-hidden="true">O Safari fica aqui embaixo <span>↓</span></div>`}`;
    }
    return `<ol class="inst-passos">
        ${passo(1, "tresV", `No Chrome, toque nos <b>três pontinhos ⋮</b>, no canto de cima.`)}
        ${passo(2, "adicionar", `Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.`)}
        ${passo(3, null, `Confirme em <b>Instalar</b>. Pronto!`)}
      </ol>`;
  }

  function abrir() {
    fecharFaixa();
    let raiz = document.getElementById("instalar-root");
    if (!raiz) { raiz = document.createElement("div"); raiz.id = "instalar-root"; document.body.appendChild(raiz); }
    raiz.innerHTML = `<div class="inst-fundo" data-instalar="fechar"></div>
      <section class="inst-folha" role="dialog" aria-modal="true" aria-labelledby="inst-titulo">
        <button type="button" class="inst-x" data-instalar="fechar" aria-label="Fechar">${SVG.fechar}</button>
        <img class="inst-icone" src="assets/icone-192.png" alt="">
        <h2 id="inst-titulo">Instale o app da CreMarie</h2>
        <p class="inst-sub">Fica na tela do celular como um aplicativo. Não ocupa espaço e abre até sem internet.</p>
        ${pedido && !app ? `<button type="button" class="acao-rosa inst-botao" data-instalar="agora">Instalar agora</button>` : passos()}
      </section>`;
    ligarVideo(raiz);
    document.body.classList.add("sem-rolagem");
    const x = raiz.querySelector(".inst-x");
    if (x) x.focus({ preventScroll: true });
  }
  function fechar() {
    const raiz = document.getElementById("instalar-root");
    if (raiz) raiz.innerHTML = "";
    document.body.classList.remove("sem-rolagem");
  }

  /* faixa que aparece sozinha uma vez (volta depois de 14 dias se a pessoa fechar) */
  function mostrarFaixa() {
    const rota = window.CreMarie ? window.CreMarie.rota() : "inicio";
    const ultimo = ler().fechado || 0;
    if (!temAjuda() || !["inicio", "cardapio"].includes(rota) || Date.now() - ultimo < 14 * 864e5 || document.getElementById("inst-faixa")) return;
    if (document.querySelector(".ficha, #instalar-root .inst-folha")) return;
    const faixa = document.createElement("div");
    faixa.id = "inst-faixa";
    faixa.className = "inst-faixa";
    faixa.innerHTML = `<img src="assets/icone-192.png" alt=""><p><b>Tenha a CreMarie no celular</b><span>Peça mais rápido, direto da tela inicial.</span></p>
      <button type="button" data-instalar="${pedido && !app ? "agora" : "abrir"}">${pedido && !app ? "Instalar" : "Como instalar"}</button>
      <button type="button" class="inst-faixa-x" data-instalar="dispensar" aria-label="Agora não">${SVG.fechar}</button>`;
    document.body.appendChild(faixa);
  }
  function fecharFaixa() { const f = document.getElementById("inst-faixa"); if (f) f.remove(); }

  async function instalarAgora() {
    if (!pedido) { abrir(); return; }
    fecharFaixa();
    const evento = pedido;
    pedido = null;
    evento.prompt();
    const escolha = await evento.userChoice.catch(() => ({}));
    fechar();
    if (escolha.outcome === "accepted") { gravar({ fechado: Date.now() }); if (window.CreMarie) window.CreMarie.toast("Instalando... o ícone vai aparecer na sua tela."); }
    repintar();
  }

  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedido = e; repintar(); });
  addEventListener("appinstalled", () => { pedido = null; fecharFaixa(); fechar(); repintar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-instalar]");
    if (!b) return;
    const acao = b.dataset.instalar;
    if (acao === "abrir") abrir();
    else if (acao === "fechar") fechar();
    else if (acao === "agora") instalarAgora();
    else if (acao === "dispensar") { gravar({ fechado: Date.now() }); fecharFaixa(); }
    else if (acao === "copiar") {
      const campo = b.previousElementSibling;
      try { await navigator.clipboard.writeText(campo.value); b.textContent = "Copiado!"; }
      catch (erro) { campo.focus(); campo.select(); b.textContent = "Segure e copie"; }
    }
  });
  addEventListener("hashchange", fecharFaixa);
  setTimeout(mostrarFaixa, 5000);

  return {
    /* bloco da tela inicial */
    cartao: () => temAjuda() ? `<section class="inst-cartao" aria-label="Instalar o app">
        <span class="inst-ic">${SVG.celular}</span>
        <p><b>Instale o app</b><span>${ios ? "No iPhone leva 3 toques. A gente mostra onde." : "Fica na tela do celular, como um aplicativo."}</span></p>
        <button type="button" class="acao-contorno" data-instalar="${pedido && !app ? "agora" : "abrir"}">${pedido && !app ? "Instalar" : "Como instalar"}</button>
      </section>` : "",
    abrir,
    disponivel: temAjuda
  };
})();
