/* Área do Proprietário */
const Dono = (() => {
  const C = window.CreMarie;
  const { esc, moeda, toast, icone } = C;
  const STATUS = { recebido: "Recebido", preparo: "Em preparo", caminho: "A caminho", entregue: "Entregue", cancelado: "Cancelado" };
  const PROX = { recebido: "preparo", preparo: "caminho", caminho: "entregue" };
  /* retirada não passa por "A caminho" */
  /* avisa o celular do cliente (se ele ativou os avisos); se falhar, o app do cliente ainda mostra o andamento */
  const avisarCliente = (id) => { Loja.privado("/functions/v1/notificar-pedido", { metodo: "POST", corpo: { pedido_id: id } }).catch(() => {}); };
  const proximo = (p) => (p.modo !== "entrega" && p.status === "preparo" ? "entregue" : PROX[p.status]);
  /* só é venda o pedido confirmado e marcado como Entregue */
  const vendido = (p) => p.status === "entregue";
  const emAberto = (p) => ["recebido", "preparo", "caminho"].includes(p.status);
  const ehPix = (p) => /pix/i.test(p.pagamento || "");
  let horas = null, horasMudou = false;
  let d = null, aba = "painel", busca = "", erro = "", carregando = false, editando = null, hist = null, cancelar = null, remover = false, soAlerta = false, periodo = 7, verFechados = false, soSemFoto = false;
  /* Mudanças de estoque esperando o dono tocar em "Salvar alterações" (id -> quantidade ou null) */
  const pendentes = new Map();

  const dia = (data) => new Date(data).toLocaleDateString("en-CA", { timeZone: CASA.fuso });
  const hora = (data) => new Date(data).toLocaleString("pt-BR", { timeZone: CASA.fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const slug = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "item";
  const visivel = () => C.rota() === "dono";
  const pintar = () => { if (visivel()) C.render(); };
  function falha(e) {
    const m = e.status === 401 || e.message === "SEM_PERMISSAO" ? "Sua sessão acabou. Entre novamente."
      : e.codigo === "invalid_credentials" ? "E-mail ou senha incorretos."
      : e.codigo === "weak_password" ? "Senha fraca. Use 8 ou mais caracteres, com letras e números."
      : e.codigo === "same_password" ? "A senha nova precisa ser diferente."
      : e.status ? `Não deu certo: ${e.message}` : "Sem conexão com o banco. Tente de novo.";
    if (e.status === 401) { Loja.sair(); d = null; }
    return m;
  }
  /* Leva para o banco os itens novos do cardápio (js/data.js) e as CORRECOES.
     Não mexe em estoque, preço ou foto que o dono já tenha alterado. */
  async function sincronizar(produtos) {
    let mudou = false;
    /* adicionais (bacon, cheddar...): o banco confere o preço com esta lista */
    try {
      const lj = await Loja.privado("/rest/v1/loja?id=eq.1&select=adicionais");
      if (lj && lj[0] && JSON.stringify(lj[0].adicionais) !== JSON.stringify(ADICIONAIS)) {
        await Loja.privado("/rest/v1/loja?id=eq.1", { metodo: "PATCH", corpo: { adicionais: ADICIONAIS } });
      }
    } catch (e) { /* segue sem travar o painel */ }
    const noBanco = new Map(produtos.map((p) => [p.id, p]));
    const novos = Loja.PADRAO.map((p, i) => [p, i]).filter(([p]) => !noBanco.has(p.id)).map(([p, i]) => Loja.paraBanco(p, i));
    if (novos.length) {
      await Loja.privado("/rest/v1/produtos", { metodo: "POST", corpo: novos });
      mudou = true;
    }
    for (const c of (typeof CORRECOES === "undefined" ? [] : CORRECOES)) {
      const atual = noBanco.get(c.id);
      const padrao = Loja.PADRAO.find((p) => p.id === c.id);
      if (!atual || !padrao) continue;
      const certo = Loja.paraBanco(padrao, atual.ordem);
      const chave = c.campo === "desc" ? "descricao" : c.campo;
      const valorAtual = chave === "preco" && atual.preco != null ? Number(atual.preco) : atual[chave];
      if (JSON.stringify(valorAtual) === JSON.stringify(certo[chave])) continue;
      if ("de" in c && JSON.stringify(valorAtual) !== JSON.stringify(c.de)) continue;
      await Loja.privado(`/rest/v1/produtos?id=eq.${encodeURIComponent(c.id)}`, { metodo: "PATCH", corpo: { [chave]: certo[chave] } });
      mudou = true;
    }
    return mudou;
  }

  let salvando = false;
  async function salvarPendentes() {
    if (salvando || !pendentes.size) return;
    salvando = true; pintar();
    const lista = [...pendentes.entries()];
    const res = await Promise.allSettled(lista.map(([id, novo]) => Loja.rpc("ajustar_estoque", { p_id: id, p_novo: novo }).then(() => pendentes.delete(id))));
    const falhou = res.filter((r) => r.status === "rejected").length;
    salvando = false;
    await atualizar("produtos").catch(() => {});
    pintar();
    Loja.carregar().catch(() => {});
    toast(falhou ? `Não deu para salvar ${falhou} item(ns). Tente de novo.` : "Alterações salvas! Os clientes já veem o estoque novo.");
  }
  const barraSalvar = () => pendentes.size ? `<div class="dono-salvar" role="region" aria-label="Alterações não salvas">
      <p><strong>${pendentes.size}</strong> ${pendentes.size === 1 ? "mudança" : "mudanças"} sem salvar</p>
      <div class="dono-salvar-botoes"><button class="btn-mini ghost" data-dono="desfazer-estoque" ${salvando ? "disabled" : ""}>Desfazer</button>
      <button class="btn btn-primario" data-dono="salvar-estoque" ${salvando ? "disabled" : ""}>${salvando ? "Salvando..." : "Salvar alterações"}</button></div></div>` : "";
  window.addEventListener("beforeunload", (ev) => { if (pendentes.size) { ev.preventDefault(); ev.returnValue = ""; } });

  async function carregar() {
    if (carregando) return;
    carregando = true; erro = "";
    try {
      const desde = new Date(Date.now() - 30 * 864e5).toISOString();
      let produtos = await Loja.privado("/rest/v1/produtos?select=*&order=ordem,nome");
      if (!produtos.length) { // primeira entrada: leva o cardápio atual para o banco
        await Loja.privado("/rest/v1/loja?id=eq.1", { metodo: "PATCH", corpo: { adicionais: ADICIONAIS } });
        await Loja.privado("/rest/v1/produtos", { metodo: "POST", corpo: Loja.PADRAO.map(Loja.paraBanco) });
        produtos = await Loja.privado("/rest/v1/produtos?select=*&order=ordem,nome");
      } else if (!sincronizado && await sincronizar(produtos)) {
        produtos = await Loja.privado("/rest/v1/produtos?select=*&order=ordem,nome");
      }
      const [pedidos, loja, visitas] = await Promise.all([
        Loja.privado(PEDIDOS_30D()),
        Loja.privado("/rest/v1/loja?select=*"),
        Loja.rpc("resumo_visitas", { p_dias: 30 }).catch(() => null)]); // null: contagem ainda não instalada no banco
      sincronizado = true;
      d = { produtos: produtos.filter(visivelNoPainel), pedidos, modo: loja[0].modo, visitas, temHorario: "horarios" in loja[0] };
      Horario.aplicar(loja[0].horarios);
      if (!horasMudou) horas = copiaHoras();
    } catch (e) { erro = falha(e); }
    carregando = false;
    pintar();
  }
  /* itens apagados que vieram do cardápio original ficam marcados (não voltam na sincronização) */
  const REMOVIDO = "_removido";
  const visivelNoPainel = (p) => p.cat !== REMOVIDO;
  let sincronizado = false;
  /* recarrega só o que mudou, num pedido só */
  const PEDIDOS_30D = () => `/rest/v1/pedidos?select=*&criado_em=gte.${new Date(Date.now() - 30 * 864e5).toISOString()}&order=criado_em.desc&limit=1000`;
  async function atualizar(parte) {
    if (!d) return carregar();
    if (parte === "produtos") d.produtos = (await Loja.privado("/rest/v1/produtos?select=*&order=ordem,nome")).filter(visivelNoPainel);
    else if (parte === "pedidos") d.pedidos = await Loja.privado(PEDIDOS_30D());
    else if (parte === "loja") { const lj = (await Loja.privado("/rest/v1/loja?select=*"))[0]; d.modo = lj.modo; d.temHorario = "horarios" in lj; Horario.aplicar(lj.horarios); }
    else if (parte === "tudo") {
      const [produtos, pedidos] = await Promise.all([Loja.privado("/rest/v1/produtos?select=*&order=ordem,nome"), Loja.privado(PEDIDOS_30D())]);
      d.produtos = produtos.filter(visivelNoPainel); d.pedidos = pedidos;
    }
  }
  /* faz a ação, avisa na hora e atualiza a tela; o catálogo dos clientes atualiza em segundo plano */
  async function fazer(fn, ok, parte = "produtos", local) {
    try {
      await fn();
      if (local && d) { local(d); pintar(); }
      if (ok) toast(ok);
      await atualizar(parte).catch(() => {});
      pintar();
      if (parte !== "pedidos") Loja.carregar().then(() => { if (!visivel()) C.render(); }).catch(() => {});
      return true;
    } catch (e) { toast(falha(e)); pintar(); return false; }
  }

  /* ---- horário de funcionamento ---- */
  const copiaHoras = () => { const o = {}; for (let i = 0; i < 7; i++) o[i] = { abre: HORARIOS[i].abre, fecha: HORARIOS[i].fecha, fechado: !!HORARIOS[i].fechado }; return o; };
  const DIAS_CURTOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const OPCOES_HORA = Array.from({ length: 48 }, (_, k) => `${String(Math.floor(k / 2)).padStart(2, "0")}:${k % 2 ? "30" : "00"}`);
  const selHora = (i, campo, valor) => {
    const ops = OPCOES_HORA.includes(valor) ? OPCOES_HORA : [...OPCOES_HORA, valor].sort();
    return `<select data-hora="${i}" data-campo="${campo}" aria-label="${DIAS_CURTOS[i]}: ${campo === "abre" ? "abre às" : "fecha às"}">${ops.map((o) => `<option value="${o}"${o === valor ? " selected" : ""}>${o}</option>`).join("")}</select>`;
  };
  function cartaoHorario() {
    if (!horas) horas = copiaHoras();
    const linha = (i) => { const h = horas[i]; return `<div class="pd-hora ${h.fechado ? "fechado" : ""}">
        <span class="pd-hora-dia">${DIAS_CURTOS[i]}</span>
        <button class="pd-hora-chave ${h.fechado ? "" : "ligada"}" data-dono="hora-abre" data-v="${i}" role="switch" aria-checked="${!h.fechado}" aria-label="${DIAS_CURTOS[i]}: ${h.fechado ? "fechado" : "aberto"}"><i></i></button>
        ${h.fechado ? `<span class="pd-hora-fechado">Fechado o dia todo</span>` : `<span class="pd-hora-campos">
          ${selHora(i, "abre", h.abre)}
          <em>às</em>
          ${selHora(i, "fecha", h.fecha)}</span>`}
      </div>`; };
    return `<section class="pd-cartao" id="pd-horario">
      <div class="pd-cartao-topo"><h2>Horário de funcionamento</h2>${horasMudou ? `<span class="pd-pilula">Não salvo</span>` : ""}</div>
      <p class="pd-sub">No modo Automático, o app abre e fecha sozinho neste horário. Os clientes veem esse horário no app.</p>
      <div class="pd-horas">${[1, 2, 3, 4, 5, 6, 0].map(linha).join("")}</div>
      <button class="pd-link" data-dono="hora-copiar">Usar o horário de segunda de segunda a sexta</button>
      ${horasMudou ? `<div class="pd-acoes-hora"><button class="btn btn-contorno" data-dono="hora-desfazer">Desfazer</button><button class="btn btn-primario" data-dono="hora-salvar">Salvar horário</button></div>` : ""}
    </section>`;
  }
  async function salvarHorario() {
    for (let i = 0; i < 7; i++) {
      const h = horas[i];
      if (h.fechado) continue;
      if (!Horario.valida(h.abre) || !Horario.valida(h.fecha)) { toast(`Confira o horário de ${DIAS_CURTOS[i]}.`); return; }
      if (h.abre === h.fecha) { toast(`${DIAS_CURTOS[i]}: a hora de abrir e de fechar estão iguais.`); return; }
    }
    if (d && d.temHorario === false) { toast("Falta ativar o horário no banco. Fale com o Breno."); return; }
    const novo = Horario.paraBanco(horas);
    const ok = await fazer(() => Loja.privado("/rest/v1/loja?id=eq.1", { metodo: "PATCH", corpo: { horarios: novo } }), "Horário salvo! Os clientes já veem o novo horário.", "loja", () => { Horario.aplicar(novo); });
    if (ok) { horasMudou = false; horas = copiaHoras(); pintar(); }
  }

  /* ---- telas ---- */
  const campo = (rot, html) => `<label class="campo"><span class="campo-rotulo">${rot}</span>${html}</label>`;
  const topo = (t, s = "") => `<header class="pd-topo"><div><p class="pd-ola">Painel da CreMarie</p><h1>${t}</h1>${s}</div></header>`;
  function telaEntrar() {
    return `<section class="pd-entrar">
      <img src="assets/logo-faixa.webp" alt="CreMarie" class="pd-entrar-logo">
      <h1>Painel da loja</h1>
      <p class="pd-sub">Entre com o e-mail e a senha da CreMarie para ver pedidos, vendas e estoque.</p>
      <form class="pd-cartao" method="post" action="#/dono" data-dono-form="entrar">
        ${campo("E-mail", `<input name="email" type="email" autocomplete="username" required>`)}
        ${campo("Senha", `<input name="senha" type="password" autocomplete="current-password" required>`)}
        ${erro ? `<p class="msg-erro">${esc(erro)}</p>` : ""}
        <button class="btn btn-primario btn-bloco">Entrar</button>
      </form></section>`;
  }
  /* itens visíveis no cardápio com estoque controlado e na faixa de alerta (inclui esgotados) */
  const emAlerta = () => d.produtos.filter((p) => p.ativo && p.estoque != null && p.estoque <= ESTOQUE_ALERTA)
    .sort((a, b) => a.estoque - b.estoque);

  /* Gráfico de vendas: barras por dia. Só contam pedidos entregues. */
  function grafico() {
    const validos = d.pedidos.filter(vendido);
    const porDia = {};
    validos.forEach((p) => { const k = dia(p.criado_em); porDia[k] = porDia[k] || { total: 0, qtd: 0 }; porDia[k].total += Number(p.total); porDia[k].qtd += 1; });
    const nomes = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    const dias = Array.from({ length: periodo }, (_, i) => {
      const t = Date.now() - (periodo - 1 - i) * 864e5;
      const k = dia(t);
      const [a, m, dd] = k.split("-").map(Number);
      const semana = new Date(Date.UTC(a, m - 1, dd, 12)).getUTCDay();
      return { k, semana, rotulo: periodo === 7 ? nomes[semana] : String(dd), data: `${String(dd).padStart(2, "0")}/${String(m).padStart(2, "0")}`, ...(porDia[k] || { total: 0, qtd: 0 }) };
    });
    const total = dias.reduce((s, x) => s + x.total, 0);
    const pedidosN = dias.reduce((s, x) => s + x.qtd, 0);
    const ticket = pedidosN ? total / pedidosN : 0;
    const max = Math.max(...dias.map((x) => x.total), 1);
    const melhor = dias.reduce((a, b) => (b.total > a.total ? b : a), dias[0]);
    let comparacao = "";
    if (periodo === 7) {
      const inicioAnt = dia(Date.now() - 13 * 864e5), fimAnt = dia(Date.now() - 7 * 864e5);
      const anterior = validos.filter((p) => { const k = dia(p.criado_em); return k >= inicioAnt && k <= fimAnt; }).reduce((s, p) => s + Number(p.total), 0);
      if (anterior > 0) {
        const pct = Math.round(((total - anterior) / anterior) * 100);
        comparacao = `<span class="pd-comp ${pct >= 0 ? "sobe" : "desce"}">${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs. semana anterior</span>`;
      }
    }
    const W = 320, H = 150, base = 128, topoG = 18, gap = periodo === 7 ? 10 : 3;
    const larg = (W - gap * (periodo - 1)) / periodo;
    const curto = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace(".", ",")} mil` : `${Math.round(v)}`);
    const barras = dias.map((x, i) => {
      const h = x.total ? Math.max(4, ((base - topoG) * x.total) / max) : 2;
      const xx = i * (larg + gap);
      const hoje = i === periodo - 1;
      const mostraRotulo = periodo === 7 || i % 5 === 4 || hoje;
      return `<g><title>${x.data}: ${moeda(x.total)} · ${x.qtd} venda(s)</title>
        <rect x="${xx.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${larg.toFixed(1)}" height="${h.toFixed(1)}" rx="${periodo === 7 ? 6 : 2}" class="graf-barra ${hoje ? "hoje" : ""} ${x.total ? "" : "vazia"}"/>
        ${periodo === 7 && x.total ? `<text x="${(xx + larg / 2).toFixed(1)}" y="${(base - h - 5).toFixed(1)}" class="graf-valor">${curto(x.total)}</text>` : ""}
        ${mostraRotulo ? `<text x="${(hoje && periodo === 30 ? xx + larg : xx + larg / 2).toFixed(1)}" y="${H - 4}" class="graf-dia ${hoje ? "hoje" : ""}" ${hoje && periodo === 30 ? 'text-anchor="end" style="text-anchor:end"' : ""}>${hoje ? "hoje" : x.rotulo}</text>` : ""}</g>`;
    }).join("");
    const seg = (v, r) => `<button class="${periodo === v ? "ativo" : ""}" data-dono="periodo" data-v="${v}">${r}</button>`;
    return `<section class="pd-cartao">
      <div class="pd-cartao-topo"><h2>Vendas</h2><div class="pd-seg">${seg(7, "7 dias")}${seg(30, "30 dias")}</div></div>
      <p class="pd-grande">${moeda(total)}</p>
      <p class="pd-sub">vendidos nos últimos ${periodo} dias ${comparacao}</p>
      <svg class="graf-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vendas por dia nos últimos ${periodo} dias">
        <line x1="0" y1="${base + 0.5}" x2="${W}" y2="${base + 0.5}" class="graf-eixo"/>${barras}
      </svg>
      <div class="pd-mini-nums">
        <div><strong>${pedidosN}</strong><span>vendas</span></div>
        <div><strong>${moeda(ticket)}</strong><span>média por venda</span></div>
        <div><strong>${melhor.total ? (periodo === 7 ? nomes[melhor.semana] : melhor.data) : "—"}</strong><span>melhor dia</span></div>
      </div>
      <p class="pd-nota">Só entram pedidos marcados como <strong>Entregue</strong>.</p>
    </section>`;
  }

  /* Visitas e instalações do app (contagem anônima) */
  function cartaoVisitas() {
    const v = d.visitas;
    if (!v || !Array.isArray(v.dias)) return "";
    const dias = v.dias.slice(-periodo);
    const hoje = v.dias[v.dias.length - 1] || { visitas: 0, instalacoes: 0 };
    const max = Math.max(1, ...dias.map((x) => x.visitas));
    const instMes = v.dias.reduce((s, x) => s + x.instalacoes, 0);
    const pedidosMes = d.pedidos.filter((p) => p.status !== "cancelado").length;
    const conv = v.unicos_30 ? Math.round((pedidosMes / v.unicos_30) * 100) : 0;
    const W = 320, H = 86, base = 70, gap = periodo === 7 ? 10 : 3, larg = (W - gap * (dias.length - 1)) / dias.length;
    const nomes = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    const barras = dias.map((x, i) => {
      const h = x.visitas ? Math.max(4, ((base - 12) * x.visitas) / max) : 2;
      const xx = i * (larg + gap), ehHoje = i === dias.length - 1;
      const [a, m, dd] = String(x.dia).split("-").map(Number);
      const rot = periodo === 7 ? nomes[new Date(Date.UTC(a, m - 1, dd, 12)).getUTCDay()] : String(dd);
      return `<g><title>${String(dd).padStart(2, "0")}/${String(m).padStart(2, "0")}: ${x.visitas} visita(s), ${x.instalacoes} instalação(ões)</title>
        <rect x="${xx.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${larg.toFixed(1)}" height="${h.toFixed(1)}" rx="${periodo === 7 ? 5 : 2}" class="graf-barra visitas ${ehHoje ? "hoje" : ""} ${x.visitas ? "" : "vazia"}"/>
        ${periodo === 7 && x.visitas ? `<text x="${(xx + larg / 2).toFixed(1)}" y="${(base - h - 4).toFixed(1)}" class="graf-valor">${x.visitas}</text>` : ""}
        ${periodo === 7 || i % 5 === 4 || ehHoje ? `<text x="${(xx + larg / 2).toFixed(1)}" y="${H - 2}" class="graf-dia ${ehHoje ? "hoje" : ""}">${ehHoje ? "hoje" : rot}</text>` : ""}</g>`;
    }).join("");
    return `<section class="pd-cartao">
      <div class="pd-cartao-topo"><h2>Visitas ao app</h2><span class="pd-sub">${periodo} dias</span></div>
      <div class="pd-mini-nums pd-visitas-nums">
        <div><strong>${hoje.visitas}</strong><span>hoje</span></div>
        <div><strong>${periodo === 7 ? v.unicos_7 : v.unicos_30}</strong><span>pessoas em ${periodo} dias</span></div>
        <div><strong>${v.instalacoes_total}</strong><span>instalaram${instMes ? ` (+${instMes} no mês)` : ""}</span></div>
      </div>
      <svg class="graf-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Visitas por dia"><line x1="0" y1="${base + 0.5}" x2="${W}" y2="${base + 0.5}" class="graf-eixo"/>${barras}</svg>
      ${v.unicos_30 ? `<p class="pd-nota">Nos últimos 30 dias, <strong>${v.unicos_30}</strong> ${v.unicos_30 === 1 ? "pessoa abriu" : "pessoas abriram"} o app e foram feitos <strong>${pedidosMes}</strong> ${pedidosMes === 1 ? "pedido" : "pedidos"} (${conv}% de conversão).</p>` : `<p class="pd-nota">As visitas começam a aparecer aqui assim que os clientes abrirem o app.</p>`}
      <p class="pd-nota">Contagem anônima: cada celular conta 1 vez por dia. Os celulares dos donos não entram.</p>
    </section>`;
  }

  /* Resumo: o que importa agora, em ordem */
  function painel() {
    const hoje = d.pedidos.filter((p) => dia(p.criado_em) === dia(Date.now()) && vendido(p));
    const abertos = d.pedidos.filter(emAberto);
    const baixos = emAlerta();
    const vendas = {};
    d.pedidos.filter(vendido).forEach((p) => p.itens.forEach((i) => { vendas[i.nome] = (vendas[i.nome] || 0) + i.qtd; }));
    const top = Object.entries(vendas).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxTop = top.length ? top[0][1] : 1;
    const m = (v, r, sub) => `<button class="${d.modo === v ? "ativo" : ""}" data-dono="modo" data-v="${v}"><strong>${r}</strong><small>${sub}</small></button>`;
    return `
      ${abertos.length ? `<button class="pd-alerta pd-alerta-pedidos" data-dono="aba" data-v="pedidos">
        <span class="pd-alerta-ic">${icone("relogio")}</span>
        <span><strong>${abertos.length} ${abertos.length === 1 ? "pedido esperando você" : "pedidos esperando você"}</strong><small>Toque para confirmar e acompanhar</small></span>
        <span class="pd-seta">${icone("seta")}</span></button>` : ""}
      <div class="pd-nums">
        <div class="pd-num"><span>Vendas hoje</span><strong>${hoje.length}</strong></div>
        <div class="pd-num"><span>Faturamento hoje</span><strong>${moeda(hoje.reduce((s, p) => s + Number(p.total), 0))}</strong></div>
      </div>
      <section class="pd-cartao">
        <div class="pd-cartao-topo"><h2>Loja</h2><span class="pd-pilula ${d.modo === "fechado" ? "" : "ok"}">${d.modo === "auto" ? "Abre e fecha sozinha" : d.modo === "aberto" ? "Aberta agora" : "Fechada agora"}</span></div>
        <div class="pd-modo">${m("auto", "Automático", "segue o horário")}${m("aberto", "Aberta", "agora")}${m("fechado", "Fechada", "agora")}</div>
      </section>
      ${cartaoHorario()}
      ${baixos.length ? `<button class="pd-alerta pd-alerta-estoque" data-dono="so-alerta">
        <span class="pd-alerta-ic">${icone("sino")}</span>
        <span><strong>${baixos.length} ${baixos.length === 1 ? "item acabando" : "itens acabando"}</strong><small>${esc(baixos.slice(0, 3).map((p) => p.nome).join(", "))}${baixos.length > 3 ? "..." : ""}</small></span>
        <span class="pd-seta">${icone("seta")}</span></button>` : ""}
      ${grafico()}
      ${cartaoVisitas()}
      <section class="pd-cartao">
        <div class="pd-cartao-topo"><h2>Mais vendidos</h2><span class="pd-sub">30 dias</span></div>
        ${top.length ? `<ol class="pd-top">${top.map(([n, q]) => `<li><span class="pd-top-nome">${esc(n)}</span><span class="pd-top-barra"><i style="width:${Math.round((q / maxTop) * 100)}%"></i></span><strong>${q}</strong></li>`).join("")}</ol>` : `<p class="pd-vazio">Ainda não há vendas entregues.</p>`}
      </section>`;
  }

  const filtrados = () => d.produtos.filter((p) => C.normalizar(p.nome).includes(C.normalizar(busca))
    && (!soSemFoto || aba !== "cardapio" || !fotoDe(p))
    && (!soAlerta || aba !== "estoque" || (p.estoque != null && p.estoque <= ESTOQUE_ALERTA)));
  const campoBusca = (ph = "Buscar item...") => `<div class="pd-busca">${icone("busca")}<input data-dono-busca type="search" placeholder="${ph}" value="${esc(busca)}"></div>`;
  const fotoDe = (p) => (p.foto === "" ? null : p.foto || (Loja.PADRAO.find((x) => x.id === p.id) || {}).foto || null);
  const miniUrl = (u) => (/^assets\/fotos\/[a-z0-9-]+\.webp$/.test(u || "") ? u.replace("assets/fotos/", "assets/fotos/p/") : /__g\.jpg$/.test(u || "") ? u.replace(/__g\.jpg$/, "__p.jpg") : u);
  const miniFoto = (p) => { const f = fotoDe(p); return f ? `<img class="pd-foto" src="${esc(miniUrl(f))}" alt="" loading="lazy" decoding="async">` : `<span class="pd-foto pd-foto-vazia" title="Sem foto">${icone("cardapio")}</span>`; };
  const passo = (p, n) => `<div class="pd-passo">
      <button data-dono="delta" data-id="${p.id}" data-v="-1" aria-label="Tirar 1" ${n ? "" : "disabled"}>${icone("menos")}</button>
      <input class="dono-qtd" data-dono-qtd="${p.id}" inputmode="numeric" value="${n == null ? "" : n}" placeholder="—" aria-label="Quantidade de ${esc(p.nome)}">
      <button data-dono="delta" data-id="${p.id}" data-v="1" aria-label="Somar 1">${icone("mais")}</button></div>`;

  /* Estoque */
  const estoque = () => `
    <p class="pd-ajuda">Use <strong>−</strong> e <strong>+</strong> ou digite a quantidade. Deixe vazio para o item vender sem controle. Depois toque em <strong>Salvar alterações</strong>.</p>
    ${campoBusca()}
    <div class="pd-seg pd-seg-largo"><button class="${soAlerta ? "" : "ativo"}" data-dono="filtro-estoque" data-v="todos">Todos</button><button class="${soAlerta ? "ativo" : ""}" data-dono="filtro-estoque" data-v="repor">Para repor${emAlerta().length ? ` (${emAlerta().length})` : ""}</button></div>
    <div id="dono-lista" class="pd-lista">${listaEstoque()}</div>`;
  function listaEstoque() {
    return filtrados().map((p) => {
      const mudou = pendentes.has(p.id);
      const n = mudou ? pendentes.get(p.id) : p.estoque;
      const s = mudou ? ["pendente", n == null ? "Sem controle · não salvo" : `${n} · não salvo`] : n == null ? ["", "Sem controle"] : n <= 0 ? ["zero", "Esgotado"] : n <= ESTOQUE_ALERTA ? ["baixo", `Acabando · restam ${n}`] : ["ok", `Em estoque · ${n}`];
      return `<div class="pd-linha ${s[0]}">${miniFoto(p)}
        <div class="pd-linha-info"><strong>${esc(p.nome)}</strong><span class="pd-tag ${s[0]}">${s[1]}</span>${p.ativo ? "" : `<span class="pd-tag">Oculto no cardápio</span>`}
          <button class="pd-link" data-dono="hist" data-id="${p.id}">${hist && hist.id === p.id ? "Fechar histórico" : "Ver histórico"}</button>
          ${hist && hist.id === p.id ? `<div class="pd-hist">${hist.l.length ? hist.l.map((x) => `<div>${hora(x.criado_em)} · <b>${x.delta > 0 ? "+" : ""}${x.delta}</b> · ${esc(x.motivo)}</div>`).join("") : "Sem movimentação."}</div>` : ""}
        </div>${passo(p, n)}</div>`;
    }).join("") || `<p class="pd-vazio">Nada encontrado.</p>`;
  }

  /* Vitrine: só os doces. Quantidade maior que zero aparece no início como "Hoje na vitrine". */
  function vitrine() {
    const doces = d.produtos.filter((p) => p.cat === "doces");
    const valor = (p) => (pendentes.has(p.id) ? pendentes.get(p.id) : p.estoque);
    const naVitrine = doces.filter((p) => valor(p) != null && valor(p) > 0);
    const cartao = (p) => {
      const n = valor(p), mudou = pendentes.has(p.id), dentro = n != null && n > 0;
      return `<div class="pd-linha ${mudou ? "pendente" : ""} ${dentro ? "ok" : "fora"}">${miniFoto(p)}
        <div class="pd-linha-info"><strong>${esc(p.nome)}</strong>
          <span class="pd-tag ${dentro ? "ok" : ""}">${dentro ? `Na vitrine · ${n} ${n === 1 ? "unidade" : "unidades"}` : "Fora da vitrine"}${mudou ? " · não salvo" : ""}</span>
          <span class="pd-preco">${p.preco == null ? esc(p.nota || "Consultar") : moeda(p.preco)}</span>
          <div class="pd-acoes-mini">${dentro ? `<button class="pd-link" data-dono="vitrine-tirar" data-id="${p.id}">Tirar da vitrine</button>` : `<button class="pd-link forte" data-dono="vitrine-por" data-id="${p.id}">Pôr na vitrine</button>`}<button class="pd-link" data-dono="editar" data-id="${p.id}">Editar</button></div>
        </div>${passo(p, n)}</div>`;
    };
    return `<div class="pd-nums">
        <div class="pd-num"><span>Na vitrine hoje</span><strong>${naVitrine.length} ${naVitrine.length === 1 ? "doce" : "doces"}</strong></div>
        <button class="pd-num pd-num-acao" data-dono="novo-doce"><span>Cadastrar</span><strong>${icone("mais")} Novo doce</strong></button>
      </div>
      <p class="pd-ajuda">Coloque quanto tem de cada doce e toque em <strong>Salvar alterações</strong>. No app aparece <strong>"Hoje na vitrine"</strong> com eles. Zerado sai da vitrine.</p>
      ${naVitrine.length ? `<button class="pd-link pd-link-centro" data-dono="vitrine-limpar">Esvaziar vitrine (começar um novo dia)</button>` : ""}
      <div class="pd-lista">${doces.length ? doces.map(cartao).join("") : `<p class="pd-vazio">Nenhum doce cadastrado. Toque em "Novo doce".</p>`}</div>`;
  }

  /* Pedidos: em aberto primeiro, um botão grande com o próximo passo */
  function pedidos() {
    const abertos = d.pedidos.filter(emAberto);
    const fechados = d.pedidos.filter((p) => !emAberto(p));
    const lista = verFechados ? fechados : abertos;
    const seg = `<div class="pd-seg pd-seg-largo"><button class="${verFechados ? "" : "ativo"}" data-dono="ver-pedidos" data-v="abertos">Em aberto (${abertos.length})</button><button class="${verFechados ? "ativo" : ""}" data-dono="ver-pedidos" data-v="fechados">Finalizados (${fechados.length})</button></div>`;
    const cartao = (p) => `<article class="pd-pedido st-${p.status}">
      <div class="pd-pedido-topo"><span class="pd-status st-${p.status}">${esc(STATUS[p.status])}</span><span class="pd-hora">${hora(p.criado_em)}</span></div>
      <div class="pd-pedido-nome"><strong>${esc(p.cliente)}</strong><span>Pedido #${p.numero}</span></div>
      <ul class="pd-pedido-itens">${p.itens.map((i) => `<li><b>${Number(i.qtd)}x</b> ${esc(i.nome)}${(i.opcoes || []).map((o) => ` · ${esc(o.escolha)}`).join("")}${(i.adicionais || []).map((o) => ` + ${esc(o.nome)}`).join("")}${i.obs ? ` <em>(${esc(i.obs)})</em>` : ""}</li>`).join("")}</ul>
      ${p.observacoes ? `<p class="pd-obs">Obs.: ${esc(p.observacoes)}</p>` : ""}
      <div class="pd-pedido-info">
        <span>${icone(p.modo === "entrega" ? "entrega" : "balcao")} ${p.modo === "entrega" ? esc(p.endereco || "Entrega") : "Retirada no balcão"}</span>
        <span>${icone(ehPix(p) ? "pix" : /dinheiro/i.test(p.pagamento || "") ? "dinheiro" : "cartao")} ${esc(p.pagamento || "")}</span>
        <span>${icone("whatsapp")} ${C.linkTel(p.telefone)}</span>
      </div>
      <div class="pd-pedido-total"><span>Total</span><strong>${moeda(p.total)}</strong></div>
      ${ehPix(p) && p.status === "recebido" ? `<p class="pd-aviso-pix">⏳ Confira o comprovante do Pix no WhatsApp antes de preparar.</p>` : ""}
      ${emAberto(p) ? (cancelar === p.id
        ? `<div class="pd-confirmar"><p>Cancelar o pedido #${p.numero} e devolver os itens ao estoque?</p><div><button class="btn btn-contorno" data-dono="cancelar" data-id="">Não</button><button class="btn pd-btn-perigo" data-dono="status" data-id="${p.id}" data-v="cancelado">Sim, cancelar</button></div></div>`
        : `<button class="btn btn-primario btn-bloco pd-proximo" data-dono="status" data-id="${p.id}" data-v="${proximo(p)}">${rotuloAcao(p)}</button>
           <button class="pd-link pd-link-centro" data-dono="cancelar" data-id="${p.id}">Cancelar pedido</button>`) : ""}
    </article>`;
    return `${seg}
      ${!verFechados ? `<p class="pd-ajuda">Toque no botão de cada pedido para avançar. Ele só vira venda quando você marca <strong>Entregue</strong>.</p>` : ""}
      <div class="pd-lista">${lista.length ? lista.map(cartao).join("") : `<p class="pd-vazio">${verFechados ? "Nenhum pedido finalizado nos últimos 30 dias." : "Nenhum pedido esperando. Tudo em dia!"}</p>`}</div>`;
  }
  function rotuloAcao(p) {
    const prox = proximo(p);
    if (p.status === "recebido") return ehPix(p) ? "Pix conferido · começar a preparar" : "Confirmar e começar a preparar";
    if (prox === "caminho") return "Saiu para entrega";
    if (prox === "entregue") return p.modo === "entrega" ? "Foi entregue ✓" : "Cliente retirou ✓";
    return STATUS[prox];
  }

  /* Cardápio */
  const cardapio = () => `<button class="btn btn-primario btn-bloco" data-dono="novo">${icone("mais")} Adicionar item ao cardápio</button>
    ${campoBusca("Buscar no cardápio...")}
    <div class="pd-seg pd-seg-largo"><button class="${soSemFoto ? "" : "ativo"}" data-dono="filtro-foto" data-v="todos">Todos (${d.produtos.length})</button><button class="${soSemFoto ? "ativo" : ""}" data-dono="filtro-foto" data-v="sem">Sem foto (${d.produtos.filter((p) => !fotoDe(p)).length})</button></div>
    <div id="dono-lista" class="pd-lista">${listaCardapio()}</div>`;
  const listaCardapio = () => filtrados().map((p) => `<div class="pd-linha ${p.ativo ? "" : "fora"}">${miniFoto(p)}
      <div class="pd-linha-info"><strong>${esc(p.nome)}</strong><span class="pd-preco">${p.preco == null ? esc(p.nota || "Consultar") : moeda(p.preco)}</span>${p.ativo ? "" : `<span class="pd-tag">Oculto: o cliente não vê</span>`}</div>
      <div class="pd-linha-botoes"><button class="pd-btn" data-dono="editar" data-id="${p.id}">Editar</button><button class="pd-btn ghost" data-dono="ativo" data-id="${p.id}">${p.ativo ? "Ocultar" : "Mostrar"}</button></div></div>`).join("") || `<p class="pd-vazio">Nada encontrado.</p>`;
  function formulario() {
    const p = editando;
    const gs = p.grupos && p.grupos.length ? p.grupos : [{ id: "sabor", titulo: "Escolha o sabor", rotulo: "Sabor", obrigatorio: true, opcoes: [] }];
    return `<button class="pd-voltar" data-dono="voltar">${icone("voltar")} Voltar</button>
      <form class="pd-cartao pd-form" data-dono-form="item">
      ${campo("Nome", `<input name="nome" value="${esc(p.nome || "")}" maxlength="80" required>`)}
      ${campo("Categoria", `<select name="cat" class="dono-select">${CATEGORIAS.map((c) => `<option value="${c.id}" ${c.id === p.cat ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select>`)}
      ${campo("Preço (R$) <small>deixe vazio para \"consultar\"</small>", `<input name="preco" inputmode="decimal" placeholder="Ex.: 25,90" value="${p.preco == null ? "" : Number(p.preco).toFixed(2).replace(".", ",")}">`)}
      ${campo("Descrição curta", `<textarea name="descricao" maxlength="200" placeholder="O que vem no item">${esc(p.descricao || "")}</textarea>`)}
      ${campo("Detalhes <small>(opcional)</small>", `<textarea name="detalhes" maxlength="400">${esc(p.detalhes || "")}</textarea>`)}
      <div class="campo"><span class="campo-rotulo">Foto</span>
        <div class="pd-foto-campo">${fotoDe(p) ? `<img class="pd-foto-grande" src="${esc(miniUrl(fotoDe(p)))}" alt="Foto atual" data-foto-previa>` : `<span class="pd-foto-grande pd-foto-vazia" data-foto-previa>${icone("cardapio")}</span>`}
        <label class="pd-btn">${fotoDe(p) ? "Trocar foto" : "Escolher foto"}<input name="foto" type="file" accept="image/*" hidden data-dono-foto></label>
        ${fotoDe(p) ? `<label class="check-linha"><input type="checkbox" name="semfoto"> Tirar a foto</label>` : ""}</div>
        <small class="pd-nota">Pode tirar com o celular na hora. O app deixa a foto leve sozinho.</small></div>
      <details class="pd-avancado"><summary>Opções do item (sabores, tamanhos)</summary>
      ${gs.map((g, i) => campo(`${esc(g.rotulo)} <small>uma opção por linha. Para cobrar a mais: Nome | 2,00</small>`, `<textarea name="g${i}" rows="4">${esc(g.opcoes.map((o) => o.nome + (o.preco ? ` | ${Number(o.preco).toFixed(2).replace(".", ",")}` : "")).join("\n"))}</textarea>`)).join("")}
      </details>
      <button class="btn btn-primario btn-bloco">Salvar item</button>
      ${p.id ? remover ? `<div class="pd-confirmar"><p>Apagar "${esc(p.nome)}" de vez? Isso não tem volta. Se for só por um tempo, use "Ocultar".</p><div><button type="button" class="btn btn-contorno" data-dono="voltar">Não</button><button type="button" class="btn pd-btn-perigo" data-dono="apagar">Sim, apagar</button></div></div>` : `<button type="button" class="pd-link pd-link-centro perigo" data-dono="remover">Apagar item</button>` : ""}
      </form>`;
  }
  const conta = () => `<section class="pd-cartao"><div class="pd-cartao-topo"><h2>Conta</h2></div><p class="pd-sub">Conectado como <strong>${esc(Loja.email)}</strong></p></section>
    <form class="pd-cartao" method="post" action="#/dono" data-dono-form="senha"><div class="pd-cartao-topo"><h2>Trocar senha</h2></div>
      ${campo("Senha atual", `<input name="atual" type="password" autocomplete="current-password" required>`)}${campo("Senha nova <small>8 ou mais caracteres, com letras e números</small>", `<input name="nova" type="password" minlength="8" autocomplete="new-password" required>`)}
      <button class="btn btn-primario btn-bloco">Salvar senha</button></form>
    <button class="btn btn-contorno btn-bloco" data-dono="sair">Sair do painel</button>`;

  function vista() {
    if (!Loja.logado) return telaEntrar();
    if (!d) {
      if (!carregando && !erro) setTimeout(carregar, 0);
      return topo("Painel") + (erro ? `<p class="msg-erro">${esc(erro)}</p><button class="btn btn-contorno" data-dono="recarregar">Tentar de novo</button>` : `<div class="pd-carregando"><span></span><span></span><span></span></div>`);
    }
    const nAlerta = emAlerta().length;
    const nAbertos = d.pedidos.filter(emAberto).length;
    const abas = [
      ["painel", "Resumo", "inicio", 0],
      ["pedidos", "Pedidos", "sacola", nAbertos],
      ["vitrine", "Vitrine", "estrela", 0],
      ["cardapio", "Cardápio", "cardapio", 0],
      ["estoque", "Estoque", "sino", nAlerta]
    ];
    const titulos = { painel: "Resumo", pedidos: "Pedidos", vitrine: "Vitrine de doces", cardapio: "Cardápio", estoque: "Estoque", conta: "Conta" };
    const corpo = editando ? formulario() : { painel, vitrine, pedidos, cardapio, estoque, conta }[aba]();
    return `<div class="pd">
      <header class="pd-topo"><div><p class="pd-ola">Painel da CreMarie</p><h1>${editando ? (editando.id ? "Editar item" : "Novo item") : titulos[aba]}</h1></div>
        <div class="pd-topo-botoes"><button class="pd-icone" data-dono="recarregar" aria-label="Atualizar">↻</button><button class="pd-icone ${aba === "conta" ? "ativo" : ""}" data-dono="aba" data-v="conta" aria-label="Conta e senha">${icone("cadeado")}</button></div></header>
      <nav class="pd-abas" aria-label="Seções do painel">${abas.map(([k, r, ic, n]) => `<button class="${k === aba && !editando ? "ativo" : ""}" data-dono="aba" data-v="${k}" ${k === aba ? 'aria-current="page"' : ""}>${icone(ic)}<span>${r}</span>${n ? `<i class="pd-badge ${k === "pedidos" ? "amarelo" : ""}">${n}</i>` : ""}</button>`).join("")}</nav>
      ${corpo}${barraSalvar()}</div>`;
  }

  /* ---- ações ---- */
  const patch = (id, corpo) => Loja.privado(`/rest/v1/produtos?id=eq.${id}`, { metodo: "PATCH", corpo });
  /* deixa a foto leve: grande com 720 px para a ficha do item e pequena com 320 px para a lista */
  async function reduzir(arquivo, max, qualidade) {
    const img = await createImageBitmap(arquivo);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, "image/jpeg", qualidade));
  }
  async function enviarFotoDoItem(arquivo, nome) {
    const base = `${Date.now()}-${slug(nome) || "item"}`;
    const [grande, pequena] = await Promise.all([reduzir(arquivo, 720, 0.8), reduzir(arquivo, 320, 0.72)]);
    const [url] = await Promise.all([Loja.enviarFoto(grande, `${base}__g.jpg`), Loja.enviarFoto(pequena, `${base}__p.jpg`)]);
    return url;
  }
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-dono]");
    if (!b) return;
    const { id, v } = b.dataset;
    const item = d && id && d.produtos.find((p) => p.id === id);
    switch (b.dataset.dono) {
      case "periodo": periodo = Number(v) === 30 ? 30 : 7; pintar(); break;
      case "aba": aba = v; editando = null; busca = ""; hist = null; soAlerta = false; cancelar = null; pintar(); scrollTo(0, 0); break;
      case "so-alerta": aba = "estoque"; soAlerta = true; busca = ""; editando = null; pintar(); scrollTo(0, 0); break;
      case "filtro-estoque": soAlerta = v === "repor"; pintar(); break;
      case "filtro-foto": soSemFoto = v === "sem"; pintar(); break;
      case "ver-pedidos": verFechados = v === "fechados"; cancelar = null; pintar(); break;
      case "recarregar": if (pendentes.size) { toast("Salve ou desfaça as alterações antes de atualizar."); break; } erro = ""; carregar(); break;
      case "modo": { const antes = d.modo; d.modo = v; pintar(); fazer(() => Loja.privado("/rest/v1/loja?id=eq.1", { metodo: "PATCH", corpo: { modo: v } }), "Loja atualizada.", "loja").then((ok) => { if (!ok) { d.modo = antes; pintar(); } }); break; }
      case "delta": {
        const atual = pendentes.has(id) ? pendentes.get(id) : item.estoque;
        pendentes.set(id, Math.max(0, (atual || 0) + Number(v)));
        if (pendentes.get(id) === item.estoque) pendentes.delete(id);
        pintar(); break;
      }
      case "salvar-estoque": salvarPendentes(); break;
      case "vitrine-por": pendentes.set(id, Math.max(1, Number(pendentes.get(id) || item.estoque || 0)) || 1); if (pendentes.get(id) === item.estoque) pendentes.delete(id); pintar(); break;
      case "vitrine-tirar": if (item.estoque === 0) pendentes.delete(id); else pendentes.set(id, 0); pintar(); break;
      case "vitrine-limpar":
        d.produtos.filter((p) => p.cat === "doces").forEach((p) => { if (p.estoque === 0) pendentes.delete(p.id); else pendentes.set(p.id, 0); });
        pintar(); toast("Vitrine esvaziada. Coloque os doces de hoje e salve."); break;
      case "novo-doce": editando = { cat: "doces", grupos: [] }; remover = false; pintar(); scrollTo(0, 0); break;
      case "desfazer-estoque": pendentes.clear(); pintar(); toast("Alterações desfeitas."); break;
      case "hist":
        if (hist && hist.id === id) { hist = null; pintar(); break; }
        try { hist = { id, l: await Loja.privado(`/rest/v1/movimentos?produto_id=eq.${id}&order=id.desc&limit=15`) }; } catch (e) { toast(falha(e)); }
        pintar(); break;
      case "status": {
        b.disabled = true; cancelar = null;
        const ped = d.pedidos.find((x) => x.id === id);
        fazer(() => Loja.rpc("mudar_status", { p_id: id, p_status: v }).then((r) => { avisarCliente(id); return r; }), v === "entregue" ? "Entregue! Já conta como venda." : v === "cancelado" ? "Pedido cancelado." : "Pedido atualizado.", v === "cancelado" ? "tudo" : "pedidos", () => { if (ped) ped.status = v; })
          ;
        break;
      }
      case "cancelar": cancelar = id || null; pintar(); break;
      case "ativo": { const novo = !item.ativo; fazer(() => patch(id, { ativo: novo }), novo ? "Item visível no cardápio." : "Item oculto do cardápio.", "produtos", () => { item.ativo = novo; }); break; }
      case "novo": editando = { cat: CATEGORIAS[0].id, grupos: [] }; remover = false; pintar(); scrollTo(0, 0); break;
      case "editar": editando = item; remover = false; pintar(); scrollTo(0, 0); break;
      case "voltar": editando = null; pintar(); break;
      case "remover": remover = true; pintar(); break;
      case "apagar": {
        const alvo = editando.id; editando = null; remover = false;
        const doCardapioOriginal = Loja.PADRAO.some((p) => p.id === alvo);
        fazer(() => doCardapioOriginal
            ? patch(alvo, { ativo: false, cat: REMOVIDO })
            : Loja.privado(`/rest/v1/produtos?id=eq.${encodeURIComponent(alvo)}`, { metodo: "DELETE" }),
          "Item apagado.", "produtos", (dd) => { dd.produtos = dd.produtos.filter((p) => p.id !== alvo); });
        scrollTo(0, 0);
        break;
      }
      case "hora-abre": { const h = horas[v]; h.fechado = !h.fechado; horasMudou = true; pintar(); break; }
      case "hora-copiar": { const seg = horas[1]; for (let i = 2; i <= 5; i++) horas[i] = { abre: seg.abre, fecha: seg.fecha, fechado: seg.fechado }; horasMudou = true; pintar(); toast("Horário de segunda copiado até sexta. Toque em Salvar horário."); break; }
      case "hora-desfazer": horas = copiaHoras(); horasMudou = false; pintar(); toast("Alterações desfeitas."); break;
      case "hora-salvar": salvarHorario(); break;
      case "sair": Loja.sair(); d = null; erro = ""; aba = "painel"; pintar(); break;
    }
  });
  /* mudou uma hora: guarda e mostra o botão Salvar (sem redesenhar enquanto digita) */
  document.addEventListener("change", (ev) => {
    const i = ev.target.dataset.hora;
    if (i == null || !horas) return;
    const v = ev.target.value;
    if (!Horario.valida(v)) { toast("Hora inválida."); pintar(); return; }
    horas[i][ev.target.dataset.campo] = v;
    const antes = horasMudou; horasMudou = true;
    if (!antes) pintar();
  });
  document.addEventListener("input", (ev) => {
    if (!ev.target.matches("[data-dono-busca]")) return;
    busca = ev.target.value;
    document.getElementById("dono-lista").innerHTML = aba === "estoque" ? listaEstoque() : listaCardapio();
  });
  /* mostra a foto escolhida antes de salvar, para o dono conferir */
  document.addEventListener("change", (ev) => {
    if (!ev.target.matches("[data-dono-foto]")) return;
    const arq = ev.target.files && ev.target.files[0];
    const previa = document.querySelector("[data-foto-previa]");
    if (!arq || !previa) return;
    const img = document.createElement("img");
    img.className = "pd-foto-grande"; img.alt = "Foto escolhida"; img.setAttribute("data-foto-previa", "");
    img.src = URL.createObjectURL(arq);
    previa.replaceWith(img);
    const rot = ev.target.closest("label");
    if (rot && rot.firstChild) rot.firstChild.textContent = "Trocar foto";
    toast("Foto escolhida. Toque em Salvar item.");
  });
  document.addEventListener("change", (ev) => {
    const id = ev.target.dataset.donoQtd;
    if (!id) return;
    const t = ev.target.value.trim();
    if (t && !/^\d{1,5}$/.test(t)) { toast("Digite só números."); pintar(); return; }
    const item = d && d.produtos.find((p) => p.id === id);
    const novo = t ? Number(t) : null;
    if (item && novo === item.estoque) pendentes.delete(id); else pendentes.set(id, novo);
    pintar();
  });
  document.addEventListener("submit", async (ev) => {
    const tipo = ev.target.dataset.donoForm;
    if (!tipo) return;
    ev.preventDefault();
    const f = ev.target, dados = new FormData(f), txt = (k) => String(dados.get(k) || "").trim();
    const botao = f.querySelector(".btn-primario");
    botao.disabled = true;
    try {
      if (tipo === "entrar") {
        erro = "";
        await Loja.entrar(txt("email"), dados.get("senha"));
        d = null; pintar();
      } else if (tipo === "senha") {
        await Loja.trocarSenha(dados.get("atual"), dados.get("nova"));
        f.reset(); toast("Senha alterada.");
      } else if (tipo === "item") {
        const p = editando;
        const precoTxt = txt("preco");
        const preco = precoTxt ? C.valorEmReais(precoTxt) : null;
        if (precoTxt && !(preco > 0)) throw new Error("Preço inválido.");
        const base = p.grupos && p.grupos.length ? p.grupos : [{ id: "sabor", titulo: "Escolha o sabor", rotulo: "Sabor", obrigatorio: true }];
        const grupos = base.map((g, i) => Object.assign({}, g, { opcoes: txt(`g${i}`).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const [n, x] = l.split("|"); const o = { nome: n.trim() }; const add = x ? C.valorEmReais(x) : 0; if (add > 0) o.preco = add; return o;
        }).filter((o) => o.nome) })).filter((g) => g.opcoes.length);
        const corpo = { nome: txt("nome"), cat: txt("cat"), preco, descricao: txt("descricao"), detalhes: txt("detalhes") || null, grupos };
        if (preco == null) corpo.nota = p.nota || "Consultar";
        const arq = dados.get("foto");
        if (arq && arq.size) {
          if (!/^image\//.test(arq.type || "image/")) throw new Error("Escolha uma foto (imagem).");
          toast("Enviando a foto...");
          corpo.foto = await enviarFotoDoItem(arq, corpo.nome);
        } else if (dados.get("semfoto")) corpo.foto = "";
        const ok = await fazer(async () => {
          if (p.id) await patch(p.id, corpo);
          else await Loja.privado("/rest/v1/produtos", { metodo: "POST", corpo: Object.assign(corpo, { id: `${slug(corpo.nome)}-${Date.now().toString(36)}`, ordem: 999 }) });
          editando = null;
        }, "Item salvo.");
        if (ok) scrollTo(0, 0);
      }
    } catch (e) {
      const m = tipo === "item" && !e.status && ["Preço inválido.", "Escolha uma foto (imagem)."].includes(e.message) ? e.message : e.message === "Esta conta não é do proprietário." ? e.message : falha(e);
      if (tipo === "entrar") { erro = m; pintar(); } else toast(m);
    }
    botao.disabled = false;
  });
  setInterval(() => { if (visivel() && d && aba === "pedidos" && !document.hidden && !cancelar) carregar(); }, 30000);
  return { vista };
})();
if (window.CreMarie.rota() === "dono") window.CreMarie.render();
