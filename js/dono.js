/* Área do Proprietário */
const Dono = (() => {
  const C = window.CreMarie;
  const { esc, moeda, toast, icone } = C;
  const STATUS = { recebido: "Recebido", preparo: "Em preparo", caminho: "A caminho", entregue: "Entregue", cancelado: "Cancelado" };
  const PROX = { recebido: "preparo", preparo: "caminho", caminho: "entregue" };
  /* retirada não passa por "A caminho" */
  const proximo = (p) => (p.modo !== "entrega" && p.status === "preparo" ? "entregue" : PROX[p.status]);
  /* só é venda o pedido confirmado e marcado como Entregue */
  const vendido = (p) => p.status === "entregue";
  const emAberto = (p) => ["recebido", "preparo", "caminho"].includes(p.status);
  const ehPix = (p) => /pix/i.test(p.pagamento || "");
  let d = null, aba = "painel", busca = "", erro = "", carregando = false, editando = null, hist = null, cancelar = null, remover = false, soAlerta = false, periodo = 7;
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
    let falhou = 0;
    for (const [id, novo] of lista) {
      try { await Loja.rpc("ajustar_estoque", { p_id: id, p_novo: novo }); pendentes.delete(id); }
      catch (e) { falhou += 1; }
    }
    salvando = false;
    await carregar();
    await Loja.carregar().catch(() => {});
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
      } else if (await sincronizar(produtos)) {
        produtos = await Loja.privado("/rest/v1/produtos?select=*&order=ordem,nome");
      }
      const [pedidos, loja] = await Promise.all([
        Loja.privado(`/rest/v1/pedidos?select=*&criado_em=gte.${desde}&order=criado_em.desc&limit=1000`),
        Loja.privado("/rest/v1/loja?select=modo")]);
      d = { produtos, pedidos, modo: loja[0].modo };
    } catch (e) { erro = falha(e); }
    carregando = false;
    pintar();
  }
  async function fazer(fn, ok) {
    try {
      await fn();
      await carregar();
      await Loja.carregar().catch(() => {});
      if (ok) toast(ok);
      return true;
    } catch (e) { toast(falha(e)); pintar(); return false; }
  }

  /* ---- telas ---- */
  const campo = (rot, html) => `<label class="campo"><span class="campo-rotulo">${rot}</span>${html}</label>`;
  const topo = (t, s = "") => `<header class="topo-pagina"><p class="olho">Área do Proprietário</p><h1>${t}</h1>${s}</header>`;
  function telaEntrar() {
    return `${topo("Entrar")}<form class="bloco" method="post" action="#/dono" data-dono-form="entrar">
      ${campo("E-mail", `<input name="email" type="email" autocomplete="username" required>`)}
      ${campo("Senha", `<input name="senha" type="password" autocomplete="current-password" required>`)}
      ${erro ? `<p class="msg-erro">${esc(erro)}</p>` : ""}
      <button class="btn btn-primario btn-bloco">Entrar</button></form>`;
  }
  /* itens visíveis no cardápio com estoque controlado e na faixa de alerta (inclui esgotados) */
  const emAlerta = () => d.produtos.filter((p) => p.ativo && p.estoque != null && p.estoque <= ESTOQUE_ALERTA)
    .sort((a, b) => a.estoque - b.estoque);
  function alerta() {
    const l = emAlerta();
    if (!l.length) return "";
    const zerados = l.filter((p) => p.estoque <= 0).length;
    const titulo = zerados ? `${zerados} ${zerados === 1 ? "item esgotou" : "itens esgotaram"}${l.length > zerados ? ` e ${l.length - zerados} ${l.length - zerados === 1 ? "está acabando" : "estão acabando"}` : ""}`
      : `${l.length} ${l.length === 1 ? "item está acabando" : "itens estão acabando"}`;
    return `<section class="alerta-estoque" role="status"><h2>${icone("sino")}${titulo}</h2>
      <ul>${l.slice(0, 6).map((p) => `<li class="${p.estoque <= 0 ? "zero" : ""}"><span>${esc(p.nome)}</span><strong>${p.estoque <= 0 ? "Esgotado" : `Restam ${p.estoque}`}</strong></li>`).join("")}</ul>
      ${l.length > 6 ? `<p class="mini">E mais ${l.length - 6}.</p>` : ""}
      <button class="btn btn-primario btn-bloco" data-dono="so-alerta">${soAlerta ? "Mostrar todo o estoque" : "Repor agora"}</button></section>`;
  }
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
      return { k, rotulo: periodo === 7 ? nomes[semana] : String(dd), data: `${String(dd).padStart(2, "0")}/${String(m).padStart(2, "0")}`, ...(porDia[k] || { total: 0, qtd: 0 }) };
    });
    const total = dias.reduce((s, x) => s + x.total, 0);
    const pedidos = dias.reduce((s, x) => s + x.qtd, 0);
    const ticket = pedidos ? total / pedidos : 0;
    const max = Math.max(...dias.map((x) => x.total), 1);
    const melhor = dias.reduce((a, b) => (b.total > a.total ? b : a), dias[0]);
    let comparacao = "";
    if (periodo === 7) {
      const inicioAnt = dia(Date.now() - 13 * 864e5), fimAnt = dia(Date.now() - 7 * 864e5);
      const anterior = validos.filter((p) => { const k = dia(p.criado_em); return k >= inicioAnt && k <= fimAnt; }).reduce((s, p) => s + Number(p.total), 0);
      if (anterior > 0) {
        const pct = Math.round(((total - anterior) / anterior) * 100);
        comparacao = `<p class="graf-comp ${pct >= 0 ? "sobe" : "desce"}">${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}% em relação aos 7 dias anteriores</p>`;
      }
    }
    const W = 320, H = 150, base = 128, topo = 18, gap = periodo === 7 ? 10 : 3;
    const larg = (W - gap * (periodo - 1)) / periodo;
    const curto = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace(".", ",")} mil` : `${Math.round(v)}`);
    const barras = dias.map((x, i) => {
      const h = x.total ? Math.max(4, ((base - topo) * x.total) / max) : 2;
      const xx = i * (larg + gap);
      const hoje = i === periodo - 1;
      const mostraRotulo = periodo === 7 || i % 5 === 4 || hoje;
      return `<g><title>${x.data}: ${moeda(x.total)} · ${x.qtd} pedido(s)</title>
        <rect x="${xx.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${larg.toFixed(1)}" height="${h.toFixed(1)}" class="graf-barra ${hoje ? "hoje" : ""} ${x.total ? "" : "vazia"}"/>
        ${periodo === 7 && x.total ? `<text x="${(xx + larg / 2).toFixed(1)}" y="${(base - h - 5).toFixed(1)}" class="graf-valor">${curto(x.total)}</text>` : ""}
        ${mostraRotulo ? `<text x="${(hoje && periodo === 30 ? xx + larg : xx + larg / 2).toFixed(1)}" y="${H - 4}" class="graf-dia ${hoje ? "hoje" : ""}" ${hoje && periodo === 30 ? 'text-anchor="end" style="text-anchor:end"' : ""}>${hoje ? "hoje" : x.rotulo}</text>` : ""}</g>`;
    }).join("");
    const chip = (v, r) => `<button class="chip ${periodo === v ? "ativo" : ""}" data-dono="periodo" data-v="${v}">${r}</button>`;
    return `<section class="bloco graf">
      <div class="graf-topo"><h2 class="bloco-titulo">Vendas</h2><div class="chips">${chip(7, "7 dias")}${chip(30, "30 dias")}</div></div>
      <p class="graf-total">${moeda(total)}</p>
      <p class="mini">vendido nos últimos ${periodo} dias</p>
      ${comparacao}
      <svg class="graf-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vendas por dia nos últimos ${periodo} dias">
        <line x1="0" y1="${base + 0.5}" x2="${W}" y2="${base + 0.5}" class="graf-eixo"/>${barras}
      </svg>
      <div class="graf-resumo">
        <div><strong>${pedidos}</strong><span>pedidos</span></div>
        <div><strong>${moeda(ticket)}</strong><span>média por pedido</span></div>
        <div><strong>${melhor.total ? (periodo === 7 ? nomes[new Date(Date.UTC(...melhor.k.split("-").map((n, j) => (j === 1 ? Number(n) - 1 : Number(n))), 12)).getUTCDay()] : melhor.data) : "—"}</strong><span>melhor dia</span></div>
      </div>
      <p class="mini graf-nota">Só contam os pedidos marcados como <strong>Entregue</strong>. Pedidos em aberto (Pix sem comprovante, em preparo, a caminho) e cancelados não entram. O lucro é esse valor menos os custos da casa.</p>
    </section>`;
  }
  function painel() {
    const hoje = d.pedidos.filter((p) => dia(p.criado_em) === dia(Date.now()) && vendido(p));
    const abertos = d.pedidos.filter(emAberto);
    const baixos = emAlerta();
    const vendas = {};
    d.pedidos.filter(vendido).forEach((p) => p.itens.forEach((i) => { vendas[i.nome] = (vendas[i.nome] || 0) + i.qtd; }));
    const top = Object.entries(vendas).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const m = (v, r) => `<button class="chip ${d.modo === v ? "ativo" : ""}" data-dono="modo" data-v="${v}">${r}</button>`;
    return `${alerta()}<section class="bloco"><h2 class="bloco-titulo">Loja</h2><div class="chips">${m("auto", "Seguir horário")}${m("aberto", "Aberta")}${m("fechado", "Fechada")}</div></section>
      <div class="dono-nums"><div class="bloco"><strong>${hoje.length}</strong><span>vendas hoje</span></div><div class="bloco"><strong>${moeda(hoje.reduce((s, p) => s + Number(p.total), 0))}</strong><span>faturamento hoje</span></div><button class="bloco dono-abertos ${abertos.length ? "tem" : ""}" data-dono="aba" data-v="pedidos"><strong>${abertos.length}</strong><span>a confirmar</span></button></div>
      ${abertos.length ? `<p class="mini dono-abertos-nota">${abertos.length} ${abertos.length === 1 ? "pedido em aberto" : "pedidos em aberto"} (${moeda(abertos.reduce((s, p) => s + Number(p.total), 0))}). Viram venda quando você marcar <strong>Entregue</strong>.</p>` : ""}
      ${grafico()}
      <section class="bloco"><h2 class="bloco-titulo">Mais vendidos <small>(30 dias)</small></h2>${top.length ? top.map(([n, q]) => `<div class="resumo-linha"><span>${esc(n)}</span><strong>${q}</strong></div>`).join("") : `<p class="mini">Ainda não há vendas.</p>`}</section>
      ${estoque()}`;
  }
  const filtrados = () => d.produtos.filter((p) => C.normalizar(p.nome).includes(C.normalizar(busca))
    && (!soAlerta || aba !== "painel" || (p.estoque != null && p.estoque <= ESTOQUE_ALERTA)));
  const campoBusca = () => `<div class="busca">${icone("busca")}<input data-dono-busca type="search" placeholder="Buscar item..." value="${esc(busca)}"></div>`;
  const estoque = () => `<h2 class="dono-h2" id="dono-estoque">${soAlerta ? "Itens para repor" : "Estoque"}</h2>${campoBusca()}<p class="mini">“Sem controle” vende sempre. Digite uma quantidade para controlar; deixe vazio para desligar.</p><div id="dono-lista">${listaEstoque()}</div>`;
  function listaEstoque() {
    return filtrados().map((p) => {
      const mudou = pendentes.has(p.id);
      const n = mudou ? pendentes.get(p.id) : p.estoque;
      const s = mudou ? ["pendente", n == null ? "Sem controle · não salvo" : `${n} · não salvo`] : n == null ? ["", "Sem controle"] : n <= 0 ? ["zero", "Esgotado"] : n <= ESTOQUE_ALERTA ? ["baixo", `Acabando · restam ${n}`] : ["", `Em estoque · ${n}`];
      return `<div class="bloco dono-item ${s[0]}"><div><strong>${esc(p.nome)}</strong><span class="dono-tag">${s[1]}${p.ativo ? "" : " · oculto"}</span></div>
        <div class="dono-linha"><button class="btn-mini" data-dono="delta" data-id="${p.id}" data-v="-1" aria-label="Tirar 1" ${n ? "" : "disabled"}>−</button>
        <input class="dono-qtd" data-dono-qtd="${p.id}" inputmode="numeric" value="${n == null ? "" : n}" placeholder="—" aria-label="Quantidade de ${esc(p.nome)}">
        <button class="btn-mini" data-dono="delta" data-id="${p.id}" data-v="1" aria-label="Somar 1">+</button>
        <button class="btn-mini ghost" data-dono="hist" data-id="${p.id}">Histórico</button></div>
        ${hist && hist.id === p.id ? `<div class="mini">${hist.l.length ? hist.l.map((x) => `<div>${hora(x.criado_em)} · ${x.delta > 0 ? "+" : ""}${x.delta} · ${esc(x.motivo)}</div>`).join("") : "Sem movimentação."}</div>` : ""}</div>`;
    }).join("") || `<p class="mini">Nada encontrado.</p>`;
  }
  /* Aba Vitrine: só os doces. Quem tem quantidade maior que zero aparece
     no início como "Hoje na vitrine"; zerado sai da vitrine. */
  function vitrine() {
    const doces = d.produtos.filter((p) => p.cat === "doces");
    const valor = (p) => (pendentes.has(p.id) ? pendentes.get(p.id) : p.estoque);
    const naVitrine = doces.filter((p) => valor(p) != null && valor(p) > 0);
    const cartao = (p) => {
      const n = valor(p), mudou = pendentes.has(p.id), dentro = n != null && n > 0;
      return `<div class="bloco dono-item vitrine-item ${mudou ? "pendente" : ""} ${dentro ? "dentro" : ""}">
        ${p.foto ? `<img class="vitrine-mini" src="${esc(p.foto)}" alt="">` : ""}
        <div class="vitrine-info"><strong>${esc(p.nome)}</strong>
          <span class="dono-tag">${dentro ? `Na vitrine · ${n} ${n === 1 ? "unidade" : "unidades"}` : "Fora da vitrine hoje"}${mudou ? " · não salvo" : ""}${p.ativo ? "" : " · oculto"}</span>
          <span class="dono-tag">${p.preco == null ? esc(p.nota || "Consultar") : moeda(p.preco)}</span></div>
        <div class="dono-linha">
          <button class="btn-mini" data-dono="delta" data-id="${p.id}" data-v="-1" aria-label="Tirar 1" ${n ? "" : "disabled"}>−</button>
          <input class="dono-qtd" data-dono-qtd="${p.id}" inputmode="numeric" value="${n == null ? "" : n}" placeholder="0" aria-label="Quantidade de ${esc(p.nome)}">
          <button class="btn-mini" data-dono="delta" data-id="${p.id}" data-v="1" aria-label="Somar 1">+</button>
          ${dentro ? `<button class="btn-mini ghost" data-dono="vitrine-tirar" data-id="${p.id}">Tirar</button>` : `<button class="btn-mini" data-dono="vitrine-por" data-id="${p.id}">Pôr na vitrine</button>`}
          <button class="btn-mini ghost" data-dono="editar" data-id="${p.id}">Editar</button>
        </div></div>`;
    };
    return `<section class="bloco"><p class="mini">Coloque a quantidade de cada doce que está na vitrine hoje e toque em <strong>Salvar alterações</strong>. No início do app aparece <strong>"Hoje na vitrine"</strong> com esses doces. Zerado sai da vitrine.</p>
      <p class="vitrine-resumo"><strong>${naVitrine.length}</strong> ${naVitrine.length === 1 ? "doce na vitrine" : "doces na vitrine"} hoje</p>
      <div class="dono-linha"><button class="btn-mini ghost" data-dono="vitrine-limpar" ${naVitrine.length ? "" : "disabled"}>Esvaziar vitrine (novo dia)</button>
      <button class="btn-mini" data-dono="novo-doce">+ Novo doce</button></div></section>
      ${doces.length ? doces.map(cartao).join("") : `<p class="mini">Nenhum doce cadastrado. Toque em "+ Novo doce".</p>`}`;
  }
  function pedidos() {
    if (!d.pedidos.length) return `<p class="mini">Nenhum pedido nos últimos 30 dias.</p>`;
    const abertos = d.pedidos.filter(emAberto);
    const ordem = [...abertos, ...d.pedidos.filter((p) => !emAberto(p))];
    return `<p class="mini dono-pedidos-ajuda">Pedido só vira venda quando você marca <strong>Entregue</strong>. No Pix, confira o comprovante no WhatsApp antes de preparar.</p>
      ${abertos.length ? `<h2 class="dono-h2">Em aberto (${abertos.length})</h2>` : ""}
      ${ordem.map((p, i) => `${i === abertos.length && abertos.length ? `<h2 class="dono-h2">Finalizados</h2>` : ""}<div class="bloco dono-pedido st-${p.status}"><div class="resumo-linha"><strong>#${p.numero} · ${esc(p.cliente)}</strong><strong>${moeda(p.total)}</strong></div>
      <p class="mini"><span class="dono-status st-${p.status}">${esc(STATUS[p.status])}</span> ${hora(p.criado_em)} · ${p.modo === "entrega" ? "Entrega" : "Retirada"} · ${esc(p.pagamento || "")}</p>
      ${ehPix(p) && p.status === "recebido" ? `<p class="dono-pix-pendente">⏳ Pix: confira o comprovante no WhatsApp antes de preparar</p>` : ""}
      <p class="mini">${C.linkTel(p.telefone)}${p.endereco ? ` · ${esc(p.endereco)}` : ""}</p>
      <ul class="dono-itens">${p.itens.map((i) => `<li>${Number(i.qtd)}x ${esc(i.nome)}${(i.opcoes || []).map((o) => ` · ${esc(o.escolha)}`).join("")}${(i.adicionais || []).map((o) => ` + ${esc(o.nome)}`).join("")}${i.obs ? ` <em>(${esc(i.obs)})</em>` : ""}</li>`).join("")}</ul>
      ${p.observacoes ? `<p class="mini">Obs.: ${esc(p.observacoes)}</p>` : ""}
      ${p.status === "cancelado" || p.status === "entregue" ? "" : cancelar === p.id ? `<div class="dono-linha"><span class="mini">Cancelar e devolver o estoque?</span><button class="btn-mini" data-dono="status" data-id="${p.id}" data-v="cancelado">Sim</button><button class="btn-mini ghost" data-dono="cancelar" data-id="">Não</button></div>`
        : `<div class="dono-linha"><button class="btn-mini" data-dono="status" data-id="${p.id}" data-v="${proximo(p)}">${rotuloAcao(p)}</button><button class="btn-mini ghost" data-dono="cancelar" data-id="${p.id}">Cancelar</button></div>`}</div>`).join("")}`;
  }
  function rotuloAcao(p) {
    const prox = proximo(p);
    if (p.status === "recebido") return ehPix(p) ? "Pix conferido · preparar" : "Confirmar · preparar";
    if (prox === "entregue") return "Marcar entregue (vira venda)";
    return STATUS[prox];
  }
  const cardapio = () => `<button class="btn btn-primario btn-bloco" data-dono="novo">Adicionar item</button><br><br>${campoBusca()}<div id="dono-lista">${listaCardapio()}</div>`;
  const listaCardapio = () => filtrados().map((p) => `<div class="bloco dono-item"><div><strong>${esc(p.nome)}</strong><span class="dono-tag">${p.preco == null ? esc(p.nota || "Consultar") : moeda(p.preco)}${p.ativo ? "" : " · oculto"}</span></div>
      <div class="dono-linha"><button class="btn-mini" data-dono="editar" data-id="${p.id}">Editar</button><button class="btn-mini ghost" data-dono="ativo" data-id="${p.id}">${p.ativo ? "Ocultar" : "Mostrar"}</button></div></div>`).join("") || `<p class="mini">Nada encontrado.</p>`;
  function formulario() {
    const p = editando;
    const gs = p.grupos && p.grupos.length ? p.grupos : [{ id: "sabor", titulo: "Escolha o sabor", rotulo: "Sabor", obrigatorio: true, opcoes: [] }];
    return `<form class="bloco" data-dono-form="item">
      ${campo("Nome", `<input name="nome" value="${esc(p.nome || "")}" maxlength="80" required>`)}
      ${campo("Categoria", `<select name="cat" class="dono-select">${CATEGORIAS.map((c) => `<option value="${c.id}" ${c.id === p.cat ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select>`)}
      ${campo("Preço (R$) <small>vazio = consultar</small>", `<input name="preco" inputmode="decimal" value="${p.preco == null ? "" : Number(p.preco).toFixed(2).replace(".", ",")}">`)}
      ${campo("Descrição curta", `<textarea name="descricao" maxlength="200">${esc(p.descricao || "")}</textarea>`)}
      ${campo("Detalhes <small>(opcional)</small>", `<textarea name="detalhes" maxlength="400">${esc(p.detalhes || "")}</textarea>`)}
      ${campo("Foto", `<input name="foto" type="file" accept="image/*">`)}
      ${p.foto ? `<img class="dono-foto" src="${esc(p.foto)}" alt="Foto atual"><label class="check-linha"><input type="checkbox" name="semfoto"> Tirar a foto</label><br>` : ""}
      ${gs.map((g, i) => campo(`${esc(g.rotulo)} <small>uma opção por linha; acréscimo: Nome | 2,00</small>`, `<textarea name="g${i}" rows="4">${esc(g.opcoes.map((o) => o.nome + (o.preco ? ` | ${Number(o.preco).toFixed(2).replace(".", ",")}` : "")).join("\n"))}</textarea>`)).join("")}
      <button class="btn btn-primario btn-bloco">Salvar</button>
      <div class="dono-linha"><button type="button" class="btn-mini ghost" data-dono="voltar">Voltar</button>
      ${p.id ? remover ? `<span class="mini">Apagar de vez?</span><button type="button" class="btn-mini" data-dono="apagar">Sim, apagar</button>` : `<button type="button" class="link-perigo" data-dono="remover">Apagar item</button>` : ""}</div></form>`;
  }
  const conta = () => `<p class="mini">Conectado como ${esc(Loja.email)}</p><form class="bloco" method="post" action="#/dono" data-dono-form="senha"><h2 class="bloco-titulo">Alterar senha</h2>
      ${campo("Senha atual", `<input name="atual" type="password" autocomplete="current-password" required>`)}${campo("Senha nova", `<input name="nova" type="password" minlength="8" autocomplete="new-password" required>`)}
      <button class="btn btn-primario btn-bloco">Salvar senha</button></form><br><button class="btn btn-contorno btn-bloco" data-dono="sair">Sair</button>`;

  function vista() {
    if (!Loja.logado) return telaEntrar();
    if (!d) {
      if (!carregando && !erro) setTimeout(carregar, 0);
      return topo("Painel") + (erro ? `<p class="msg-erro">${esc(erro)}</p><button class="btn btn-contorno" data-dono="recarregar">Tentar de novo</button>` : `<p class="mini">Carregando...</p>`);
    }
    const abas = { painel: "Painel", vitrine: "Vitrine", pedidos: "Pedidos", cardapio: "Cardápio", conta: "Conta" };
    const corpo = editando ? formulario() : { painel, vitrine, pedidos, cardapio, conta }[aba]();
    const nAlerta = emAlerta().length;
    const nAbertos = d.pedidos.filter(emAberto).length;
    return `${topo(editando ? (editando.id ? "Editar item" : "Novo item") : abas[aba])}
      <div class="chips">${Object.entries(abas).map(([k, r]) => `<button class="chip ${k === aba ? "ativo" : ""}" data-dono="aba" data-v="${k}">${r}${k === "painel" && nAlerta ? ` <span class="chip-alerta" aria-label="${nAlerta} para repor">${nAlerta}</span>` : ""}${k === "pedidos" && nAbertos ? ` <span class="chip-alerta chip-abertos" aria-label="${nAbertos} a confirmar">${nAbertos}</span>` : ""}</button>`).join("")}<button class="chip" data-dono="recarregar">Atualizar</button></div>${corpo}${barraSalvar()}`;
  }

  /* ---- ações ---- */
  const patch = (id, corpo) => Loja.privado(`/rest/v1/produtos?id=eq.${id}`, { metodo: "PATCH", corpo });
  async function reduzir(arquivo) {
    const img = await createImageBitmap(arquivo);
    const k = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
  }
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-dono]");
    if (!b) return;
    const { id, v } = b.dataset;
    const item = d && id && d.produtos.find((p) => p.id === id);
    switch (b.dataset.dono) {
      case "periodo": periodo = Number(v) === 30 ? 30 : 7; pintar(); break;
      case "aba": aba = v; editando = null; busca = ""; hist = null; soAlerta = false; pintar(); break;
      case "so-alerta": {
        soAlerta = !soAlerta; busca = ""; pintar();
        const alvo = document.getElementById(soAlerta ? "dono-estoque" : "app");
        if (alvo) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      }
      case "recarregar": if (pendentes.size) { toast("Salve ou desfaça as alterações antes de atualizar."); break; } erro = ""; carregar(); break;
      case "modo": fazer(() => Loja.privado("/rest/v1/loja?id=eq.1", { metodo: "PATCH", corpo: { modo: v } }), "Loja atualizada."); break;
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
      case "status": b.disabled = true; cancelar = null; fazer(() => Loja.rpc("mudar_status", { p_id: id, p_status: v }), "Pedido atualizado."); break;
      case "cancelar": cancelar = id || null; pintar(); break;
      case "ativo": fazer(() => patch(id, { ativo: !item.ativo }), item.ativo ? "Item oculto." : "Item visível."); break;
      case "novo": editando = { cat: CATEGORIAS[0].id, grupos: [] }; remover = false; pintar(); scrollTo(0, 0); break;
      case "editar": editando = item; remover = false; pintar(); scrollTo(0, 0); break;
      case "voltar": editando = null; pintar(); break;
      case "remover": remover = true; pintar(); break;
      case "apagar": { const alvo = editando.id; editando = null; fazer(() => Loja.privado(`/rest/v1/produtos?id=eq.${alvo}`, { metodo: "DELETE" }), "Item apagado."); break; }
      case "sair": Loja.sair(); d = null; erro = ""; aba = "painel"; pintar(); break;
    }
  });
  document.addEventListener("input", (ev) => {
    if (!ev.target.matches("[data-dono-busca]")) return;
    busca = ev.target.value;
    document.getElementById("dono-lista").innerHTML = aba === "painel" ? listaEstoque() : listaCardapio();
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
        if (arq && arq.size) corpo.foto = await Loja.enviarFoto(await reduzir(arq), `${Date.now()}-${slug(corpo.nome)}.jpg`);
        else if (dados.get("semfoto")) corpo.foto = null;
        const ok = await fazer(async () => {
          if (p.id) await patch(p.id, corpo);
          else await Loja.privado("/rest/v1/produtos", { metodo: "POST", corpo: Object.assign(corpo, { id: `${slug(corpo.nome)}-${Date.now().toString(36)}`, ordem: 999 }) });
          editando = null;
        }, "Item salvo.");
        if (ok) scrollTo(0, 0);
      }
    } catch (e) {
      const m = tipo === "item" && !e.status && e.message === "Preço inválido." ? e.message : e.message === "Esta conta não é do proprietário." ? e.message : falha(e);
      if (tipo === "entrar") { erro = m; pintar(); } else toast(m);
    }
    botao.disabled = false;
  });
  setInterval(() => { if (visivel() && d && aba === "pedidos" && !document.hidden && !cancelar) carregar(); }, 30000);
  return { vista };
})();
if (window.CreMarie.rota() === "dono") window.CreMarie.render();
