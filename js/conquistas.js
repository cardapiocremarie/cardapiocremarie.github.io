/* Conquistas do cliente: selos por número de pedidos feitos com a conta.
   A tela de parabéns aparece na hora em que o pedido completa um nível. */
const Conquistas = (() => {
  const esc = (v = "") => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const NIVEIS = [
    { n: 1, nome: "Primeira xícara", cor: "#2bb8c2", tinta: "#00191b",
      msg: "Seu primeiro pedido na CreMarie! Obrigado por escolher a gente. Já estamos preparando tudo com carinho." },
    { n: 10, nome: "Cliente da casa", cor: "#3f8fe6", tinta: "#ffffff",
      msg: "10 pedidos! Você já é de casa por aqui. Obrigado pela confiança de sempre." },
    { n: 20, nome: "Freguês fiel", cor: "#1f5fae", tinta: "#ffffff",
      msg: "20 pedidos com a gente. É por clientes como você que a CreMarie abre as portas todo dia." },
    { n: 30, nome: "Cliente especial", cor: "#123e70", tinta: "#9fe3e8",
      msg: "30 pedidos! Você está entre os clientes mais especiais da casa. Obrigado de coração." },
    { n: 50, nome: "Cliente ouro", cor: "#d9a548", tinta: "#2a1a00",
      msg: "50 pedidos! Meio caminho até os 100. Obrigado por fazer parte da nossa história." },
    { n: 75, nome: "Cliente diamante", cor: "#bfe3f2", tinta: "#0b2a44",
      msg: "75 pedidos! Poucos chegam até aqui. Ter você com a gente é um presente." },
    { n: 100, nome: "Lenda da CreMarie", cor: "#0b0d10", tinta: "#e9c46a", borda: "#e9c46a",
      msg: "100 pedidos! Você é uma lenda da CreMarie. Muito obrigado por cada um deles." }
  ];

  const nivelDe = (n) => NIVEIS.find((x) => x.n === n) || null;
  const atual = (total) => [...NIVEIS].reverse().find((x) => total >= x.n) || null;
  const proximo = (total) => NIVEIS.find((x) => total < x.n) || null;

  /* contorno de selo com bordinha ondulada */
  function contorno(r = 46, ondas = 22, fundo = 3) {
    let d = "";
    for (let i = 0; i <= ondas * 2; i++) {
      const a = (Math.PI * i) / ondas - Math.PI / 2;
      const rr = i % 2 ? r - fundo : r;
      d += `${i ? "L" : "M"}${(50 + rr * Math.cos(a)).toFixed(2)} ${(50 + rr * Math.sin(a)).toFixed(2)}`;
    }
    return d + "Z";
  }
  const CONTORNO = contorno();

  function selo(nivel, { ganho = true, classe = "" } = {}) {
    const borda = nivel.borda || nivel.tinta;
    return `<svg class="selo ${ganho ? "" : "selo-bloqueado"} ${classe}" viewBox="0 0 100 100" role="img" aria-label="${nivel.nome}${ganho ? "" : " (ainda não conquistado)"}">
      <path d="${CONTORNO}" fill="${ganho ? nivel.cor : "transparent"}" stroke="${ganho ? "rgba(255,255,255,.18)" : "rgba(247,244,238,.28)"}" stroke-width="1.5"/>
      <circle cx="50" cy="50" r="34" fill="none" stroke="${ganho ? borda : "rgba(247,244,238,.22)"}" stroke-opacity="${ganho ? 0.55 : 1}" stroke-width="1.6" stroke-dasharray="${ganho ? "0" : "3 4"}"/>
      <text x="50" y="${nivel.n >= 100 ? 57 : 59}" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="900" font-size="${nivel.n >= 100 ? 26 : 30}" fill="${ganho ? nivel.tinta : "rgba(247,244,238,.4)"}">${nivel.n}</text>
      <text x="50" y="72" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="700" font-size="7.5" letter-spacing=".6" fill="${ganho ? nivel.tinta : "rgba(247,244,238,.35)"}" opacity=".85">${nivel.n === 1 ? "pedido" : "pedidos"}</text>
    </svg>`;
  }

  /* cartão do perfil: progresso até o próximo selo e a coleção */
  function cartao(total) {
    if (total == null) return "";
    const prox = proximo(total);
    const ant = atual(total);
    const base = ant ? ant.n : 0;
    const pct = prox ? Math.round(((total - base) / (prox.n - base)) * 100) : 100;
    const falta = prox ? prox.n - total : 0;
    const frase = !total
      ? "Faça seu primeiro pedido com a conta para ganhar o primeiro selo."
      : prox
        ? `Faltam <strong>${falta} ${falta === 1 ? "pedido" : "pedidos"}</strong> para o selo ${prox.nome}.`
        : "Você conquistou todos os selos. Obrigado por tudo!";
    return `<section class="conquistas" aria-label="Suas conquistas">
      <div class="conquistas-topo">
        <div><h2 class="conta-sec">Suas conquistas</h2><p class="conquistas-nivel">${ant ? esc(ant.nome) : "Ainda sem selo"}</p></div>
        <div class="conquistas-total"><strong>${total}</strong><span>${total === 1 ? "pedido" : "pedidos"}</span></div>
      </div>
      <div class="conquistas-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${Math.max(pct, total ? 4 : 0)}%"></span></div>
      <p class="conquistas-frase">${frase}</p>
      <ul class="conquistas-selos">${NIVEIS.map((x) => `<li class="${total >= x.n ? "ganho" : ""}">${selo(x, { ganho: total >= x.n })}<span>${x.nome}</span></li>`).join("")}</ul>
    </section>`;
  }

  /* lembrar o maior selo já comemorado neste aparelho, para não repetir a festa */
  const chave = (id) => `cremarie.conquista.${id}`;
  function jaComemorado(id) { try { return Number(localStorage.getItem(chave(id))) || 0; } catch (e) { return 0; } }
  function marcar(id, n) { try { localStorage.setItem(chave(id), String(n)); } catch (e) {} }

  /* chamado logo depois do pedido: comemora se este pedido completou um nível */
  function aoFazerPedido(idConta, total, nome) {
    const nivel = nivelDe(total);
    if (!nivel || jaComemorado(idConta) >= nivel.n) return false;
    marcar(idConta, nivel.n);
    festa(nivel, nome, total);
    return true;
  }

  function festa(nivel, nome, total) {
    fechar();
    const prox = proximo(total);
    const primeiro = String(nome || "").trim().split(" ")[0];
    const el = document.createElement("div");
    el.className = "festa";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "festa-titulo");
    el.innerHTML = `<canvas class="festa-confete" aria-hidden="true"></canvas>
      <div class="festa-cartao" style="--cor:${nivel.cor}">
        <div class="festa-luz" aria-hidden="true"></div>
        <div class="festa-selo">${selo(nivel)}<span class="festa-brilho" aria-hidden="true"></span></div>
        <p class="festa-conquista">Selo conquistado · ${esc(nivel.nome)}</p>
        <h2 id="festa-titulo">Parabéns${primeiro ? `, ${esc(primeiro)}` : ""}!</h2>
        <p class="festa-msg">${esc(nivel.msg)}</p>
        ${prox ? `<p class="festa-prox">Próximo selo: <strong>${esc(prox.nome)}</strong>, com ${prox.n} pedidos.</p>` : ""}
        <button class="btn btn-primario btn-bloco" data-festa="fechar">Obrigado, CreMarie!</button>
        <a class="festa-link" href="#/conta" data-festa="fechar">Ver minhas conquistas</a>
        <img src="assets/logo-faixa.webp" alt="CreMarie" class="festa-logo">
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add("festa-aberta");
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target.closest("[data-festa='fechar']")) fechar();
    });
    document.addEventListener("keydown", aoTeclar);
    requestAnimationFrame(() => el.classList.add("visivel"));
    setTimeout(() => { const b = el.querySelector("button"); if (b) b.focus({ preventScroll: true }); }, 400);
    if (navigator.vibrate) { try { navigator.vibrate([30, 40, 30]); } catch (e) {} }
    confete(el.querySelector("canvas"), nivel);
  }
  function aoTeclar(e) { if (e.key === "Escape") fechar(); }
  function fechar() {
    const el = document.querySelector(".festa");
    document.removeEventListener("keydown", aoTeclar);
    document.body.classList.remove("festa-aberta");
    if (!el) return;
    el.classList.remove("visivel");
    el.classList.add("saindo");
    setTimeout(() => el.remove(), 260);
  }

  /* confete nas cores da casa, por ~3 segundos */
  function confete(canvas, nivel) {
    if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = (canvas.width = innerWidth * dpr), H = (canvas.height = innerHeight * dpr);
    const cores = ["#2bb8c2", "#5fd3db", "#3f8fe6", "#9cc5ec", "#ffffff", nivel.n >= 50 ? "#e9c46a" : "#123e70"];
    const pecas = Array.from({ length: 140 }, (_, i) => {
      const lado = i % 2 ? 1 : -1;
      return {
        x: W / 2 + lado * W * 0.05, y: H * 0.42,
        vx: lado * (2 + Math.random() * 9) * dpr, vy: (-9 - Math.random() * 10) * dpr,
        w: (5 + Math.random() * 6) * dpr, h: (8 + Math.random() * 8) * dpr,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
        cor: cores[i % cores.length], tipo: i % 5 === 0 ? "bola" : "fita"
      };
    });
    const inicio = performance.now();
    function quadro(t) {
      const passou = t - inicio;
      if (!canvas.isConnected || passou > 3400) { ctx.clearRect(0, 0, W, H); return; }
      ctx.clearRect(0, 0, W, H);
      const alfa = passou > 2600 ? 1 - (passou - 2600) / 800 : 1;
      for (const p of pecas) {
        p.vy += 0.32 * dpr; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.globalAlpha = alfa; ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.cor;
        if (p.tipo === "bola") { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 7); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
        ctx.restore();
      }
      requestAnimationFrame(quadro);
    }
    requestAnimationFrame(quadro);
  }

  return { NIVEIS, cartao, aoFazerPedido, festa, fechar, selo };
})();
