/* =========================================================
   CreMarie Caffè e Gastronomia
   Aplicativo de cardápio e pedidos.
   ========================================================= */
(() => {
  "use strict";

  /* ---------------- utilidades ---------------- */
  const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
  const $$ = (seletor, raiz = document) => Array.from(raiz.querySelectorAll(seletor));
  const esc = (valor = "") =>
    String(valor).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const fmtMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const moeda = (valor) => fmtMoeda.format(Number(valor) || 0).replace(/\u00a0/g, " ");
  const normalizar = (texto) =>
    String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  const produtoPorId = (id) => PRODUTOS.find((p) => p.id === id);
  const categoriaPorId = (id) => CATEGORIAS.find((c) => c.id === id);
  /* seção (Refeições, Doces, Bebidas) de uma categoria; aceita também o id da própria seção */
  /* miniatura leve (320px) para listas e cartões; a foto grande fica só no item aberto */
  /* miniatura: fotos do app ficam em assets/fotos/p/; fotos enviadas pelo dono têm "__g" (grande) e "__p" (pequena) */
  const mini = (url) => (/^assets\/fotos\/[a-z0-9-]+\.webp$/.test(url || "") ? url.replace("assets/fotos/", "assets/fotos/p/")
    : /__g\.jpg$/.test(url || "") ? url.replace(/__g\.jpg$/, "__p.jpg") : url);
  /* deixa as miniaturas já baixadas e decodificadas na memória: trocar de aba não pisca */
  const imagensProntas = [];
  /* Baixa as miniaturas das fotos com calma, depois que a tela já abriu e o celular está parado,
     em lotes pequenos para não competir com o que o cliente está vendo. Em internet lenta ou
     com economia de dados ligada, não pré-carrega. */
  let aquecido = false;
  function aquecerImagens() {
    if (aquecido) return;
    const c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g|slow/.test(c.effectiveType || ""))) return;
    aquecido = true;
    const ocioso = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    const depois = () => ocioso(aquecerAgora, { timeout: 4000 });
    if (document.readyState === "complete") setTimeout(depois, 1200);
    else window.addEventListener("load", () => setTimeout(depois, 1200), { once: true });
  }
  function aquecerAgora() {
    const urls = new Set();
    PRODUTOS.forEach((p) => p.foto && urls.add(mini(p.foto)));
    SECOES.forEach((x) => urls.add(mini(x.foto)));
    (CASA.fotosVitrine || []).forEach((f) => urls.add(mini(f)));
    const fila = [...urls].filter((u) => !imagensProntas.some((x) => x.getAttribute("src") === u));
    const lote = () => {
      const parte = fila.splice(0, 6);
      if (!parte.length) return;
      Promise.all(parte.map((u) => new Promise((ok) => { const im = new Image(); im.onload = im.onerror = ok; im.src = u; imagensProntas.push(im); }))).then(() => setTimeout(lote, 80));
    };
    lote();
  }
  const n2g = (n) => String(n).padStart(2, "0");
  const secaoDe = (id) => SECOES.find((x) => x.id === id) || SECOES.find((x) => x.cats.includes(id)) || null;
  function categoriaDoProduto(produto) {
    return categoriaPorId(produto.cat) || { nome: "Cardápio", arte: "cafe" };
  }
  function hashSimples(texto) {
    let h = 0;
    for (let i = 0; i < texto.length; i += 1) h = (h * 31 + texto.charCodeAt(i)) % 9973;
    return h;
  }
  function midia(entidade, tipoArte, semente = 0) {
    if (entidade.foto) {
      return `<img class="midia-foto" src="${esc(entidade.foto)}" alt="" loading="lazy" decoding="async">`;
    }
    return arte(tipoArte, semente);
  }

  let __uidSeq = 0;
  function uid() {
    __uidSeq += 1;
    return `${Date.now().toString(36)}-${__uidSeq}-${Math.random().toString(36).slice(2, 7)}`;
  }

  const CHAVES = {
    carrinho: "cremarie.carrinho.v1",
    cliente: "cremarie.cliente.v1",
    modo: "cremarie.modo.v1"
  };
  function lerStorage(chave, padrao) {
    try {
      const bruto = localStorage.getItem(chave);
      return bruto ? JSON.parse(bruto) : padrao;
    } catch (erro) {
      return padrao;
    }
  }
  function salvarStorage(chave, valor) {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
    } catch (erro) {
      /* armazenamento indisponível: o app continua funcionando na sessão */
    }
  }

  function mascaraTelefone(valor) {
    let digitos = String(valor).replace(/\D/g, "");
    if (digitos.length > 11 && digitos.startsWith("55")) digitos = digitos.slice(2);
    const d = digitos.slice(0, 11);
    if (!d) return "";
    if (d.length <= 2) return `(${d}`;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  function mascaraValor(valor) {
    const limpo = String(valor).replace(/[^\d,]/g, "");
    const partes = limpo.split(",");
    let inteiro = partes[0].replace(/^0+(?=\d)/, "").slice(0, 7);
    if (partes.length === 1) return inteiro;
    return `${inteiro},${partes.slice(1).join("").slice(0, 2)}`;
  }
  function valorEmReais(texto) {
    const limpo = String(texto).replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
    const numero = parseFloat(limpo);
    return Number.isFinite(numero) ? numero : 0;
  }
  function formatarData(iso) {
    if (!iso) return "";
    const [ano, mes, dia] = iso.split("-");
    return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso;
  }
  function primeiroNome(nome) {
    return String(nome || "").trim().split(/\s+/)[0] || "cliente";
  }

  /* ---------------- horário da casa ---------------- */
  function agoraNaCasa() {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: CASA.fuso,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());
    const mapa = {};
    partes.forEach((p) => { mapa[p.type] = p.value; });
    const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dia = dias[mapa.weekday] != null ? dias[mapa.weekday] : new Date().getDay();
    let hora = parseInt(mapa.hour, 10);
    if (hora === 24) hora = 0;
    const minuto = parseInt(mapa.minute, 10) || 0;
    return { dia, minutos: hora * 60 + minuto };
  }

  /* aberto nesse dia e minuto? Aceita horário que passa da meia-noite (ex.: 18:00 às 01:00). */
  function abertoEm(dia, minutos) {
    const h = HORARIOS[dia], ontem = HORARIOS[(dia + 6) % 7];
    if (!ontem.fechado && Horario.min(ontem.fecha) <= Horario.min(ontem.abre) && minutos < Horario.min(ontem.fecha)) return ontem;
    if (h.fechado) return null;
    const a = Horario.min(h.abre), f = Horario.min(h.fecha);
    if (f > a ? minutos >= a && minutos < f : minutos >= a) return h;
    return null;
  }
  function proximaAbertura(dia, minutos) {
    for (let k = 0; k < 8; k++) {
      const d = (dia + k) % 7, h = HORARIOS[d];
      if (h.fechado) continue;
      if (k === 0 && minutos >= Horario.min(h.abre)) continue;
      const quando = k === 0 ? "" : k === 1 ? "amanhã " : `${h.rotulo.split("-")[0].toLowerCase()} `;
      return `abre ${quando}às ${Horario.txt(h.abre)}`;
    }
    return "sem horário definido";
  }
  /* "Seg fechado · Ter a qui, 10h às 20h · Sex a dom, 10h às 22h" a partir do horário salvo */
  function resumoSemana() {
    const curto = { 1: "seg", 2: "ter", 3: "qua", 4: "qui", 5: "sex", 6: "sáb", 0: "dom" };
    const ordem = [1, 2, 3, 4, 5, 6, 0], grupos = [];
    ordem.forEach((d) => { const f = Horario.faixa(HORARIOS[d]); const g = grupos[grupos.length - 1]; if (g && g.f === f) g.dias.push(d); else grupos.push({ f, dias: [d] }); });
    const nome = (dias) => dias.length === 1 ? curto[dias[0]] : dias.length === 2 ? `${curto[dias[0]]} e ${curto[dias[1]]}` : `${curto[dias[0]]} a ${curto[dias[dias.length - 1]]}`;
    return grupos.map((g) => { const n = nome(g.dias); return `${n[0].toUpperCase()}${n.slice(1)}${g.f === "Fechado" ? " fechado" : `, ${g.f}`}`; }).join(" · ");
  }
  function statusCasa() {
    const { dia, minutos } = agoraNaCasa();
    if (Loja.modo === "fechado") return { aberto: false, manual: true, texto: "Fechado no momento", dia };
    if (Loja.modo === "aberto") return { aberto: true, texto: "Aberto agora", dia };
    const turno = abertoEm(dia, minutos);
    if (turno) return { aberto: true, texto: `Aberto agora · até ${Horario.txt(turno.fecha)}`, dia };
    return { aberto: false, texto: `Fechado — ${proximaAbertura(dia, minutos)}`, dia };
  }

  function linkWhatsApp(texto) {
    return `https://wa.me/${CASA.whatsapp}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
  }
  function abrirWhatsApp(texto) {
    window.open(linkWhatsApp(texto), "_blank", "noopener");
  }

  /* ---------------- estado ---------------- */
  const clienteSalvo = lerStorage(CHAVES.cliente, {});
  const estado = {
    rota: "inicio",
    carrinho: lerStorage(CHAVES.carrinho, []),
    cliente: Object.assign({ nome: "", telefone: "", endereco: "", numero: "", bairro: "", referencia: "" }, clienteSalvo || {}),
    modo: lerStorage(CHAVES.modo, "retirada") === "entrega" ? "entrega" : "retirada",
    pagamento: "pix",
    trocoAtivo: false,
    troco: "",
    observacoes: "",
    busca: "",
    filtroCategoria: "todas",
    filtroPreco: "todos",
    ficha: null,
    erros: {},
    confirmacao: null,
    limparConfirmando: false
  };

  function salvarCarrinho() { salvarStorage(CHAVES.carrinho, estado.carrinho); }
  function salvarCliente() { salvarStorage(CHAVES.cliente, estado.cliente); }
  function quantidadeCarrinho() { return estado.carrinho.reduce((soma, item) => soma + item.qtd, 0); }
  function subtotalCarrinho() { return estado.carrinho.reduce((soma, item) => soma + item.unit * item.qtd, 0); }

  function menorPreco(produto) {
    if (produto.preco == null) return null;
    let valor = produto.preco;
    (produto.grupos || []).forEach((grupo) => {
      if (!grupo.obrigatorio) return;
      valor += Math.min(...grupo.opcoes.map((opcao) => Number(opcao.preco) || 0));
    });
    return valor;
  }
  function temVariacaoDePreco(produto) {
    return (produto.grupos || []).some((grupo) =>
      grupo.opcoes.some((opcao) => Number(opcao.preco) > 0)
    );
  }
  function rotuloPreco(produto) {
    if (produto.preco == null) return produto.nota || "Consultar";
    if (temVariacaoDePreco(produto)) return `a partir de ${moeda(menorPreco(produto))}`;
    return moeda(produto.preco);
  }
  /* Mostra ao cliente quantas unidades ainda tem (o esgotado já aparece no preço).
     Itens "sem controle" de estoque não mostram nada. */
  function seloEstoque(produto) {
    const n = produto.estoque;
    if (n == null || n <= 0) return "";
    if (n <= ESTOQUE_ALERTA) return `<span class="selo-estoque">${n === 1 ? "Última unidade" : `Últimas ${n} unidades`}</span>`;
    return `<span class="selo-estoque ok">${n} em estoque</span>`;
  }
  /* ---------------- avisos ---------------- */
  let __toastTimer = null;
  function mostrarToast(mensagem) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = mensagem;
    el.classList.add("visivel");
    clearTimeout(__toastTimer);
    __toastTimer = setTimeout(() => el.classList.remove("visivel"), 2600);
  }

  /* ---------------- navegação ---------------- */
  const ROTAS = ["inicio", "cardapio", "encomendas", "contato", "carrinho", "finalizar", "confirmacao", "dono", "privacidade", "termos", "conta"];
  function rotaDoHash() {
    const rota = location.hash.replace(/^#\/?/, "");
    return ROTAS.includes(rota) ? rota : "inicio";
  }
  function ir(rota) {
    if (rotaDoHash() === rota) render();
    else location.hash = `#/${rota}`;
  }

  /* o código do painel do dono só é baixado por quem abre o painel */
  let donoCarregando = null;
  function carregarDono() {
    if (donoCarregando) return donoCarregando;
    donoCarregando = new Promise((ok, falha) => {
      const sc = document.createElement("script");
      sc.src = "js/dono.js";
      sc.onload = () => { ok(); if (estado.rota === "dono") render(); };
      sc.onerror = () => { donoCarregando = null; falha(); mostrarToast("Não deu para abrir o painel. Confira a internet."); };
      document.body.appendChild(sc);
    });
    return donoCarregando;
  }
  /* Contagem anônima de visitas e instalações (sem nome, telefone, IP ou localização).
     Visita: 1 vez por dia por aparelho. Instalação: quando instala ou abre pela tela inicial.
     Aparelhos do dono (logado no painel) não entram na conta. */
  function contarVisita() {
    try {
      if (Loja.logado || navigator.webdriver) return;
      let id = localStorage.getItem("cremarie.aparelho");
      if (!/^[a-z0-9]{12,40}$/.test(id || "")) {
        const b = new Uint8Array(12); crypto.getRandomValues(b);
        id = Array.from(b, (x) => (x % 36).toString(36)).join("") + Date.now().toString(36);
        localStorage.setItem("cremarie.aparelho", id);
      }
      const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
      const enviar = (tipo, chave, valor) => {
        if (localStorage.getItem(chave) === valor) return;
        Loja.registrarVisita(tipo, id).then(() => localStorage.setItem(chave, valor)).catch(() => {});
      };
      enviar("visita", "cremarie.visita-dia", hoje);
      const instalado = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
      if (instalado) enviar("instalacao", "cremarie.instalacao", "1");
      addEventListener("appinstalled", () => enviar("instalacao", "cremarie.instalacao", "1"), { once: true });
    } catch (e) {}
  }
  function render() {
    estado.rota = rotaDoHash();
    if (estado.ficha) fecharFicha(false);
    const app = $("#app");
    const vistas = {
      inicio: vistaInicio,
      cardapio: vistaCardapio,
      encomendas: vistaEncomendas,
      contato: vistaContato,
      carrinho: vistaCarrinho,
      finalizar: vistaFinalizar,
      confirmacao: vistaConfirmacao,
      privacidade: vistaPrivacidade,
      conta: vistaConta,
      termos: vistaTermos,
      dono: () => (typeof Dono === "undefined" ? (carregarDono(), `<div class="pd-carregando"><span></span><span></span><span></span></div>`) : Dono.vista())
    };
    app.innerHTML = lembretePix() + (vistas[estado.rota] || vistaInicio)();
    app.className = `app app-${estado.rota}`;
    renderTopo();
    renderNav();
    renderBarraCarrinho();
    renderAvisoPrivacidade();
    if (estado.rota === "conta" && Conta.logado && contaEstado.pedidos == null && !contaEstado.carregando) {
      contaEstado.carregando = true;
      aoAbrirConta().finally(() => { contaEstado.carregando = false; });
    }
    const barraTopo = $(".topbar");
    if (barraTopo) document.documentElement.style.setProperty("--topo-h", `${Math.round(barraTopo.getBoundingClientRect().height)}px`);
    if (estado.rota === "cardapio" && (estado.irPara || estado.focarBusca)) {
      const id = estado.irPara, focar = estado.focarBusca;
      estado.irPara = null; estado.focarBusca = false;
      requestAnimationFrame(() => {
        if (id) irParaSecao(id, false);
        if (focar) { const b = $("#busca-cardapio"); if (b) b.focus(); }
      });
    }
  }

  /* ---------------- CONTA DO CLIENTE ---------------- */
  function avatarHTML(perfil, classe = "") {
    const a = perfil && perfil.avatar ? perfil.avatar : "icone:xicara";
    if (/^https:\/\//.test(a)) return `<img class="avatar ${classe}" src="${esc(a)}" alt="">`;
    const ic = AVATARES[a.replace("icone:", "")] || AVATARES.xicara;
    return `<span class="avatar ${classe}" style="background:${ic.fundo};color:${ic.tinta}"><svg viewBox="0 0 50 50" fill="currentColor" aria-hidden="true">${ic.svg}</svg></span>`;
  }
  const totalSalvo = () => { try { return Number(localStorage.getItem("cremarie.entregues." + Conta.id)) || 0; } catch (e) { return 0; } };
  const contaEstado = { modo: "entrar", erro: "", ocupado: false, escolhendo: false, pedidos: null, excluir: false };
  const nivelConta = () => (contaEstado.totalPedidos != null ? contaEstado.totalPedidos : totalSalvo());
  function vistaConta() {
    if (!Conta.logado) {
      const criar = contaEstado.modo === "criar";
      return `<section class="conta">
        <div class="conta-capa">${avatarHTML(null, "avatar-grande")}</div>
        <h1 class="conta-titulo">${criar ? "Criar sua conta" : "Entrar na sua conta"}</h1>
        <p class="conta-sub">Seus dados de entrega ficam salvos, você escolhe sua foto e acompanha seus pedidos.</p>
        <div class="conta-alternar" role="tablist">
          <button role="tab" aria-selected="${!criar}" class="${!criar ? "ativa" : ""}" data-acao="conta-modo" data-modo="entrar">Entrar</button>
          <button role="tab" aria-selected="${criar}" class="${criar ? "ativa" : ""}" data-acao="conta-modo" data-modo="criar">Criar conta</button>
        </div>
        <form class="conta-form" data-form="conta" novalidate>
          ${criar ? `<label class="campo"><span class="campo-rotulo">Seu nome</span><input id="conta-nome" autocomplete="name" placeholder="Como quer ser chamado" maxlength="80" value="${esc(contaEstado.nome || "")}"></label>` : ""}
          <label class="campo"><span class="campo-rotulo">E-mail</span><input id="conta-email" type="email" autocomplete="email" inputmode="email" placeholder="voce@email.com" value="${esc(contaEstado.email || "")}"></label>
          <label class="campo"><span class="campo-rotulo">Senha</span><input id="conta-senha" type="password" autocomplete="${criar ? "new-password" : "current-password"}" placeholder="${criar ? "Mínimo de 6 caracteres" : "Sua senha"}"></label>
          ${contaEstado.erro ? `<p class="erro-geral">${esc(contaEstado.erro)}</p>` : ""}
          <button type="submit" class="btn btn-primario btn-bloco" ${contaEstado.ocupado ? "disabled" : ""}>${contaEstado.ocupado ? "Aguarde..." : criar ? "Criar conta" : "Entrar"}</button>
          ${criar ? `<p class="mini centro">Ao criar a conta, você concorda com os <a href="#/termos">Termos</a> e a <a href="#/privacidade">Política de Privacidade</a>.</p>` : ""}
        </form>
        <a class="conta-pular" href="#/cardapio">Continuar sem conta</a>
      </section>`;
    }
    const p = Conta.perfil || {};
    const pedidos = contaEstado.pedidos;
    const completo = !!(p.nome && p.telefone && p.endereco && p.numero && p.bairro);
    const r = contaEstado.rascunho || {};
    const editando = contaEstado.editando || !completo;
    const nomesStatus = { recebido: "Recebido", preparo: "Em preparo", caminho: "A caminho", entregue: "Entregue", cancelado: "Cancelado" };
    return `<section class="conta">
      <div class="conta-perfil">
        <button class="conta-avatar-botao" data-acao="conta-escolher" ${/^https:\/\//.test(p.avatar || "") ? `data-ver-foto="${esc(p.avatar)}" aria-label="Trocar foto. Segure para ver a foto inteira"` : 'aria-label="Trocar foto"'}>${Conquistas.moldura(avatarHTML(p, "avatar-grande"), nivelConta())}<span class="conta-lapis">${icone("mais")}</span></button>
        <div><h1 class="conta-titulo">Olá, ${esc((p.nome || "cliente").split(" ")[0])}</h1>${Conquistas.etiqueta(nivelConta())}<p class="conta-sub">${esc(Conta.email)}</p>${/^https:\/\//.test(p.avatar || "") ? `<span class="conta-dica">Segure a foto para ver inteira</span>` : ""}</div>
      </div>
      ${contaEstado.escolhendo ? `<div class="conta-escolha">
        <p class="conta-rotulo">Escolha um ícone ou use uma foto sua</p>
        <div class="avatar-grade">${Object.entries(AVATARES).map(([id, ic]) => `<button class="avatar-opcao ${p.avatar === "icone:" + id ? "ativo" : ""}" data-acao="conta-icone" data-icone="${id}" aria-label="${ic.nome}">${avatarHTML({ avatar: "icone:" + id })}</button>`).join("")}</div>
        <label class="btn btn-secundario btn-bloco conta-foto">${icone("mais")} Usar foto da galeria<input type="file" accept="image/*" id="conta-arquivo" hidden></label>
      </div>` : ""}
      ${editando ? `<form class="conta-form conta-dados" data-form="conta-dados" novalidate>
        <div class="conta-sec-linha"><h2 class="conta-sec">Seus dados</h2>${completo ? `<button type="button" class="conta-cancelar" data-acao="conta-editar-fechar">Cancelar</button>` : ""}</div>
        <p class="mini">Usamos para preencher seus pedidos automaticamente.</p>
        <label class="campo"><span class="campo-rotulo">Nome</span><input id="perfil-nome" value="${esc(r.nome ?? p.nome ?? "")}" maxlength="80" autocomplete="name"></label>
        <label class="campo"><span class="campo-rotulo">WhatsApp</span><input id="perfil-telefone" value="${esc(r.telefone ?? p.telefone ?? "")}" inputmode="tel" maxlength="20" placeholder="(16) 99999-9999" autocomplete="tel"></label>
        <div class="campos-linha">
          <label class="campo"><span class="campo-rotulo">Rua</span><input id="perfil-endereco" value="${esc(r.endereco ?? p.endereco ?? "")}" maxlength="300" placeholder="Nome da rua" autocomplete="address-line1"></label>
          <label class="campo campo-numero"><span class="campo-rotulo">Número</span><input id="perfil-numero" value="${esc(r.numero ?? p.numero ?? "")}" maxlength="10" placeholder="Nº" inputmode="numeric"></label>
        </div>
        <label class="campo"><span class="campo-rotulo">Bairro</span><input id="perfil-bairro" value="${esc(r.bairro ?? p.bairro ?? "")}" maxlength="80"></label>
        <label class="campo"><span class="campo-rotulo">Referência <small>(opcional)</small></span><input id="perfil-referencia" value="${esc(r.referencia ?? p.referencia ?? "")}" maxlength="140" placeholder="Ex.: próximo à praça"></label>
        ${contaEstado.erro ? `<p class="erro-geral">${esc(contaEstado.erro)}</p>` : ""}
        <button type="submit" class="btn btn-primario btn-bloco" ${contaEstado.ocupado ? "disabled" : ""}>${contaEstado.ocupado ? "Salvando..." : "Salvar dados"}</button>
      </form>` : `<button class="conta-linha" data-acao="conta-editar">
        <span class="conta-linha-icone"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></span>
        <span><strong>Alterar dados</strong><small>${esc([mascaraTelefone(p.telefone || ""), [p.endereco, p.numero].filter(Boolean).join(", "), p.bairro].filter(Boolean).join(" · "))}</small></span>
        <span class="conta-linha-seta" aria-hidden="true">${icone("seta")}</span>
      </button>`}
      ${mensagemDaCasa(p, pedidos)}
      ${Conquistas.cartao(contaEstado.totalPedidos)}
      <h2 class="conta-sec">Meus pedidos</h2>
      ${pedidos == null ? `<p class="mini">Carregando...</p>` : !pedidos.length ? `<p class="mini">Você ainda não fez pedidos com esta conta.</p>` : `<ul class="meus-pedidos">${pedidos.map((x) => `<li>
          <div><strong>Pedido #${x.numero}</strong><span>${new Date(x.criado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} · ${(x.itens || []).map((i) => `${i.qtd}x ${esc(i.nome)}`).join(", ")}</span></div>
          <div class="meus-pedidos-dir"><strong>${moeda(Number(x.total))}</strong><span class="status-${x.status}">${nomesStatus[x.status] || x.status}</span></div>
        </li>`).join("")}</ul>`}
      <div class="conta-rodape">
        <button class="btn btn-secundario btn-bloco" data-acao="conta-sair">Sair da conta</button>
        ${contaEstado.excluir
          ? `<div class="conta-excluir"><p>Excluir a conta apaga seus dados e sua foto. Isso não pode ser desfeito.</p><div class="conta-excluir-botoes"><button class="btn btn-secundario" data-acao="conta-excluir-nao">Cancelar</button><button class="btn btn-perigo" data-acao="conta-excluir-sim">Excluir conta</button></div></div>`
          : `<button class="conta-link-excluir" data-acao="conta-excluir">Excluir minha conta</button>`}
      </div>
    </section>`;
  }
  /* recado da CreMarie: quem já pediu ganha um "pedir de novo"; quem nunca pediu, um convite */
  function mensagemDaCasa(p, pedidos) {
    if (pedidos == null) return "";
    const primeiro = esc(((p && p.nome) || "").split(" ")[0]);
    const ultimo = pedidos[0] && pedidos[0].itens && pedidos[0].itens[0] ? pedidos[0].itens[0].nome : "";
    const texto = pedidos.length
      ? `${primeiro ? `${primeiro}, que` : "Que"} bom ter você de volta! ${ultimo ? `Que tal repetir o ${esc(ultimo)} hoje? ` : ""}Tem doce novo na vitrine todo dia.`
      : `${primeiro ? `Oi, ${primeiro}! ` : ""}Qual vai ser o pedido de hoje? Tem café fresquinho e doce novo na vitrine esperando por você.`;
    return `<div class="recado-casa">
      <img src="assets/logo-faixa.webp" alt="" class="recado-logo">
      <div><p class="recado-de">CreMarie</p><p>${texto}</p>
      <a class="botao-cheio recado-botao" href="#/cardapio">${pedidos.length ? "Pedir de novo" : "Fazer meu pedido"}</a></div>
    </div>`;
  }

  /* preenche o pedido com os dados da conta (sem apagar o que a pessoa já digitou) */
  function preencherComConta() {
    const p = Conta.perfil;
    if (!p) return;
    ["nome", "telefone", "endereco", "numero", "bairro", "referencia"].forEach((k) => { if (!estado.cliente[k] && p[k]) estado.cliente[k] = p[k]; });
    salvarCliente();
  }
  async function aoAbrirConta() {
    if (!Conta.logado) return;
    try {
      await Conta.carregarPerfil();
      contaEstado.pedidos = await Conta.meusPedidos();
      contaEstado.totalPedidos = await Conta.contarPedidos().catch(() => contaEstado.pedidos.filter((x) => x.status === "entregue").length);
      try { localStorage.setItem("cremarie.entregues." + Conta.id, String(contaEstado.totalPedidos)); } catch (e) {}
      if (estado.rota !== "dono") Conquistas.verificar(Conta.id, contaEstado.totalPedidos, Conta.perfil && Conta.perfil.nome);
    } catch (e) {
      contaEstado.pedidos = contaEstado.pedidos || [];
      if (/Entre na sua conta/.test(e.message)) { mostrarToast("Sua sessão expirou. Entre de novo."); }
    }
    preencherComConta();
    if (estado.rota === "conta") render();
    else renderTopo();
  }
  async function contaEnviar(tipo) {
    if (contaEstado.ocupado) return;
    contaEstado.ocupado = true; contaEstado.erro = "";
    try {
      if (tipo === "conta") {
        const email = ($("#conta-email") || {}).value.trim();
        contaEstado.email = email;
        const nomeDigitado = $("#conta-nome"); if (nomeDigitado) contaEstado.nome = nomeDigitado.value;
        const senha = ($("#conta-senha") || {}).value;
        const nomeEl = $("#conta-nome");
        const nomeConta = (contaEstado.nome || "").trim();
        if (contaEstado.modo === "criar" && nomeConta.length < 2) throw new Error("Digite seu nome.");
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Confira o e-mail digitado.");
        if (senha.length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
        render();
        if (contaEstado.modo === "criar") await Conta.cadastrar(nomeConta, email, senha);
        else await Conta.entrar(email, senha);
        contaEstado.ocupado = false; contaEstado.pedidos = null;
        mostrarToast(contaEstado.modo === "criar" ? "Conta criada! Escolha sua foto." : "Você entrou na sua conta.");
        contaEstado.escolhendo = contaEstado.modo === "criar";
        render();
        aoAbrirConta();
        return;
      }
      const v = (id) => ($(`#perfil-${id}`) || {}).value.trim();
      const dados = { nome: v("nome"), telefone: v("telefone"), endereco: v("endereco"), numero: v("numero"), bairro: v("bairro"), referencia: v("referencia") };
      contaEstado.rascunho = dados;
      const falta = !dados.nome ? "seu nome" : dados.telefone.replace(/\D/g, "").length < 10 ? "um WhatsApp com DDD" : !dados.endereco ? "a rua" : !dados.numero ? "o número da casa (ou s/n)" : !dados.bairro ? "o bairro" : "";
      if (falta) throw new Error(`Preencha ${falta}.`);
      render();
      await Conta.salvarPerfil(dados);
      Object.assign(estado.cliente, dados); salvarCliente();
      contaEstado.editando = false;
      contaEstado.rascunho = null;
      mostrarToast("Dados salvos.");
      scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      contaEstado.erro = e.message;
      if (tipo !== "conta") mostrarToast(e.message);
    }
    contaEstado.ocupado = false;
    render();
  }

  /* ---------------- PRIVACIDADE E TERMOS (LGPD, Lei 13.709/2018) ---------------- */
  const K_AVISO = "cremarie.aviso-privacidade.v1";
  function controlador() {
    const partes = [CASA.razaoSocial || CASA.nome];
    if (CASA.cnpj) partes.push(`CNPJ ${CASA.cnpj}`);
    partes.push(`${CASA.endereco}, ${CASA.complemento}`);
    return partes.map(esc).join(" · ");
  }
  function canaisDeContato() {
    return `pelo WhatsApp <a href="${linkWhatsApp("Olá! Tenho uma solicitação sobre meus dados pessoais (LGPD).")}" target="_blank" rel="noopener">${CASA.whatsappExibicao}</a>${CASA.emailPrivacidade ? ` ou pelo e-mail <a href="mailto:${esc(CASA.emailPrivacidade)}">${esc(CASA.emailPrivacidade)}</a>` : ""}`;
  }
  function paginaLegal(olho, titulo, secoes) {
    return `<section class="secao legal">
      <p class="olho">${olho}</p>
      <h1 class="topo-titulo">${titulo}</h1>
      <p class="mini">Atualizada em ${esc(CASA.politicaAtualizada)}</p>
      <nav class="legal-indice" aria-label="Nesta página">${secoes.map((x, i) => `<a href="#leg-${i}" data-acao="ir-ancora" data-alvo="leg-${i}">${i + 1}. ${x[0]}</a>`).join("")}</nav>
      ${secoes.map((x, i) => `<article class="legal-bloco" id="leg-${i}"><h2><span class="mono">${String(i + 1).padStart(2, "0")}</span> ${x[0]}</h2>${x[1]}</article>`).join("")}
    </section>`;
  }
  function vistaPrivacidade() {
    return paginaLegal("Seus dados", "Política de Privacidade", [
      ["Quem cuida dos seus dados", `<p>O responsável (controlador) pelos dados pessoais tratados neste app é: <strong>${controlador()}</strong>.</p><p>Fale com a gente sobre seus dados ${canaisDeContato()}.</p>`],
      ["Quais dados coletamos", `<ul>
        <li><strong>No pedido:</strong> nome, telefone (WhatsApp), forma de pagamento, observações e, na entrega, endereço, bairro e referência.</li>
        <li><strong>Itens do pedido:</strong> produtos, quantidades, opções e valor total.</li>
        <li><strong>Se você criar uma conta (opcional):</strong> e-mail, senha (guardada de forma criptografada, nem a casa vê), nome, WhatsApp, endereço de entrega, o ícone ou a foto de perfil que você escolher e o histórico dos pedidos feitos com a conta.</li>
        <li><strong>No seu aparelho:</strong> o carrinho e os dados de entrega ficam salvos no próprio celular para você não digitar de novo (veja o item 6).</li>
      </ul><p><strong>Estatística anônima:</strong> para a casa saber quantas pessoas usam o app, contamos as visitas (uma por dia) e as instalações com um código aleatório do aparelho, sem nome, telefone, endereço ou localização. Esse código não identifica você.</p><p>Não pedimos CPF, não guardamos dados de cartão e não usamos cookies de propaganda nem rastreamento entre sites.</p>`],
      ["Para que usamos", `<ul><li>Receber, preparar e entregar o seu pedido ou encomenda.</li><li>Manter sua conta: entrar, preencher seus dados no pedido e mostrar "Meus pedidos".</li><li>Falar com você sobre o pedido (confirmação, troco, atraso, entrega).</li><li>Controlar estoque e vendas da casa.</li></ul><p>Base legal: execução do pedido que você fez (art. 7º, V, da LGPD) e, quando for o caso, cumprimento de obrigação legal (art. 7º, II). <strong>Não vendemos seus dados</strong> e não mandamos propaganda sem você pedir.</p>`],
      ["Com quem compartilhamos", `<ul>
        <li><strong>WhatsApp (Meta):</strong> o resumo do pedido é enviado pela conversa do WhatsApp que você mesmo abre.</li>
        <li><strong>Supabase:</strong> serviço de banco de dados onde o pedido fica registrado com segurança, acessível só pela equipe da casa.</li>
        <li><strong>GitHub Pages:</strong> hospedagem do app, que pode registrar dados técnicos de acesso (como IP) para segurança.</li>
        <li>Autoridades, só quando a lei exigir.</li>
      </ul><p>Alguns desses serviços podem guardar dados fora do Brasil, com as garantias previstas na LGPD.</p>`],
      ["Por quanto tempo guardamos", `<p>Os pedidos ficam guardados pelo tempo necessário para atender você, resolver problemas com o pedido e cumprir obrigações legais. Depois disso são apagados ou deixam de identificar você. Você pode pedir a exclusão antes, pelos canais do item 1.</p><p>A conta fica ativa até você excluir. Em <a href="#/conta">Minha conta → Excluir minha conta</a> você apaga na hora seu cadastro e sua foto; os pedidos antigos continuam nas vendas da casa, sem seu nome, telefone ou endereço.</p>`],
      ["Dados salvos no seu aparelho", `<p>Se você entrou na sua conta, o app também guarda no celular o acesso à conta, para você não precisar digitar a senha toda vez (use "Sair da conta" para remover). O app guarda no próprio celular (armazenamento local do navegador) o carrinho e os dados de entrega do último pedido. Isso não é enviado a ninguém até você finalizar um pedido. Você pode apagar agora:</p>
        <button type="button" class="btn btn-secundario" data-acao="apagar-dados-locais">Apagar dados salvos neste aparelho</button>`],
      ["Seus direitos", `<p>Pela LGPD (art. 18) você pode, a qualquer momento: confirmar se tratamos seus dados, acessar, corrigir, pedir a exclusão ou a anonimização, saber com quem compartilhamos e revogar consentimentos. Peça ${canaisDeContato()}. Respondemos em até 15 dias. Se não ficar satisfeito, você também pode procurar a ANPD (Autoridade Nacional de Proteção de Dados).</p>`],
      ["Segurança", `<p>O app usa conexão criptografada (HTTPS). Os pedidos ficam num banco com regras de acesso: só a equipe da casa, com login, consegue ver. Preços e totais são conferidos no servidor.</p>`],
      ["Crianças", `<p>Pedidos devem ser feitos por maiores de 18 anos ou com autorização dos pais ou responsáveis.</p>`],
      ["Mudanças nesta política", `<p>Se esta política mudar, a data no topo é atualizada. Mudanças importantes serão avisadas no app.</p><p>Veja também os <a href="#/termos">Termos de Uso</a>.</p>`]
    ]);
  }
  function vistaTermos() {
    return paginaLegal("Regras do app", "Termos de Uso", [
      ["Sobre o app", `<p>Este app é o cardápio digital e canal de pedidos de <strong>${controlador()}</strong>. Ao usar o app e enviar um pedido, você concorda com estes termos e com a <a href="#/privacidade">Política de Privacidade</a>.</p>`],
      ["Pedidos", `<p>O pedido é enviado pelo WhatsApp e só fica confirmado quando a casa responder. Confira os itens, o endereço e o telefone antes de enviar.</p>`],
      ["Preços, estoque e fotos", `<p>Os preços do app valem no momento do pedido e podem mudar sem aviso. Itens dependem do estoque do dia (a vitrine de doces muda diariamente). Algumas imagens são ilustrativas: o produto pode variar na aparência.</p>`],
      ["Entrega e retirada", `<p>A taxa e o tempo de entrega são combinados pelo WhatsApp e dependem do endereço. Na retirada, o pedido fica no balcão no horário de funcionamento.</p>`],
      ["Pagamento", `<p>O pagamento é feito na entrega ou na retirada, pelas formas aceitas pela casa (Pix, cartão ou dinheiro). O app não cobra nem guarda dados de cartão.</p>`],
      ["Cancelamento e problemas", `<p>Para cancelar ou trocar um pedido, fale com a casa pelo WhatsApp o quanto antes. Pedidos já em preparo podem não ser cancelados. Seus direitos de consumidor (Código de Defesa do Consumidor) continuam valendo.</p>`],
      ["Alergias e restrições", `<p>Se você tem alergia ou restrição alimentar, escreva nas observações do pedido e confirme pelo WhatsApp. A cozinha manipula leite, ovos, trigo, glúten, castanhas e outros alérgenos.</p>`],
      ["Uso correto", `<p>Não é permitido enviar pedidos falsos, usar dados de outra pessoa ou tentar burlar o app. Pedidos assim podem ser cancelados.</p>`],
      ["Contato", `<p>Dúvidas sobre estes termos: ${canaisDeContato()}.</p>`]
    ]);
  }
  /* Aviso discreto, uma vez só: o app guarda apenas o essencial no aparelho */
  function renderAvisoPrivacidade() {
    let aviso = $("#aviso-privacidade");
    let visto = false;
    try { visto = !!localStorage.getItem(K_AVISO); } catch (e) { visto = true; }
    if (visto || ["dono", "privacidade", "termos"].includes(estado.rota)) { if (aviso) aviso.remove(); document.body.classList.remove("com-aviso"); return; }
    if (aviso) return;
    aviso = document.createElement("div");
    aviso.id = "aviso-privacidade";
    aviso.className = "aviso-privacidade";
    aviso.setAttribute("role", "region");
    aviso.setAttribute("aria-label", "Aviso de privacidade");
    aviso.innerHTML = `<p>Este app guarda só o essencial no seu aparelho (carrinho e dados de entrega) e conta visitas de forma anônima, sem identificar você. <a href="#/privacidade">Política de Privacidade</a></p>
      <button type="button" class="btn-mini" data-acao="aceitar-aviso">Entendi</button>`;
    document.body.appendChild(aviso);
    document.body.classList.add("com-aviso");
  }

  /* Barra do topo: marca, acesso do dono e faixa de status com o relógio da casa. */
  function horaDaCasa() {
    return new Intl.DateTimeFormat("pt-BR", { timeZone: CASA.fuso, hour: "2-digit", minute: "2-digit" }).format(new Date());
  }
  function renderTopo() {
    const topo = $("#topo");
    if (!topo) return;
    const status = statusCasa();
    topo.innerHTML = `<div class="topbar-linha topbar-app">
        <a class="marca" href="#/inicio" aria-label="CreMarie Caffè e Gastronomia, início">
          <span class="marca-nome">Cre<span class="marca-azul">Marie</span></span>
        </a>
        <span class="status-pilula ${status.aberto ? "aberto" : ""}"><span class="faixa-ponto" aria-hidden="true"></span>${(() => { const t = status.texto.replace("Aberto agora · ", "Aberto · "); const m = t.match(/^(.+?)( [—·] .+)$/); return m ? `${esc(m[1])}<span class="pilula-resto">${esc(m[2])}</span>` : esc(t); })()}</span>
        <a class="topbar-conta ${Conta.logado && nivelConta() ? "com-moldura" : ""}" href="#/conta" aria-label="${Conta.logado ? "Minha conta" : "Entrar ou criar conta"}">${Conta.logado ? Conquistas.moldura(avatarHTML(Conta.perfil), nivelConta()) : `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 20a8 8 0 0 1 16 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`}</a>
        <a class="topbar-dono" href="#/dono" aria-label="Área do Proprietário">${icone("cadeado")}</a>
      </div>`;
  }
  setInterval(() => { if (document.visibilityState === "visible") renderTopo(); }, 30000);

  function renderNav() {
    const rota = estado.rota;
    const estaAtivo = (r) =>
      r === rota || (r === "carrinho" && ["finalizar", "confirmacao"].includes(rota));
    const itens = [
      ["inicio", "Início", "inicio"],
      ["cardapio", "Cardápio", "cardapio"],
      ["encomendas", "Encomendas", "encomendas"],
      ["contato", "Contato", "contato"],
      ["carrinho", "Carrinho", "carrinho"]
    ];
    const quantidade = quantidadeCarrinho();
    $("#bottom-nav").innerHTML = `<div class="bottom-nav-inner">${itens
      .map(([r, rotulo, ic]) => {
        const ativo = estaAtivo(r);
        return `<a class="nav-item ${ativo ? "ativo" : ""}" href="#/${r}" draggable="false" ${ativo ? 'aria-current="page"' : ""}>
          <span class="nav-icone">${icone(ic)}${r === "carrinho" && quantidade ? `<span class="nav-badge">${quantidade}</span>` : ""}</span>
          <span class="nav-rotulo">${rotulo}</span>
        </a>`;
      })
      .join("")}<span class="nav-bolha" aria-hidden="true"></span></div>`;
    posicionarBolha(itens.findIndex(([r]) => estaAtivo(r)));
  }

  /* Bolha de vidro da barra de baixo: desliza entre as abas e acompanha o dedo
     quando a pessoa arrasta em cima da barra (como no iOS novo). */
  let bolhaIndice = -1;
  function larguraAba() {
    const inner = $(".bottom-nav-inner");
    return inner ? inner.clientWidth / 5 : 0;
  }
  function moverBolha(x, animar) {
    const bolha = $(".nav-bolha");
    if (!bolha) return;
    bolha.classList.toggle("sem-animacao", !animar);
    bolha.style.transform = `translateX(${x}px)`;
  }
  function posicionarBolha(indice) {
    const bolha = $(".nav-bolha");
    if (!bolha) return;
    if (indice < 0) { bolha.style.opacity = "0"; bolhaIndice = -1; return; }
    bolha.style.opacity = "1";
    const w = larguraAba();
    if (bolhaIndice >= 0 && bolhaIndice !== indice) {
      moverBolha(bolhaIndice * w, false);
      requestAnimationFrame(() => requestAnimationFrame(() => moverBolha(indice * w, true)));
    } else moverBolha(indice * w, false);
    bolhaIndice = indice;
  }
  (() => {
    const nav = $("#bottom-nav");
    if (!nav) return;
    let arrastando = false, moveu = false, inicioX = 0;
    const indiceNoX = (clienteX) => {
      const inner = $(".bottom-nav-inner");
      if (!inner) return 0;
      const r = inner.getBoundingClientRect();
      return Math.max(0, Math.min(4, Math.floor(((clienteX - r.left) / r.width) * 5)));
    };
    const seguir = (clienteX) => {
      const inner = $(".bottom-nav-inner");
      if (!inner) return;
      const r = inner.getBoundingClientRect(), w = r.width / 5;
      const x = Math.max(0, Math.min(r.width - w, clienteX - r.left - w / 2));
      moverBolha(x, false);
      const alvo = indiceNoX(clienteX);
      $$(".nav-item").forEach((el, i) => el.classList.toggle("sob-dedo", i === alvo));
    };
    nav.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      arrastando = true; moveu = false; inicioX = e.clientX;
      try { nav.setPointerCapture(e.pointerId); } catch (erro) { /* ok */ }
      $(".nav-bolha")?.classList.add("apertada");
    });
    nav.addEventListener("pointermove", (e) => {
      if (!arrastando) return;
      if (!moveu && Math.abs(e.clientX - inicioX) < 8) return;
      moveu = true;
      seguir(e.clientX);
    });
    const soltar = (e) => {
      if (!arrastando) return;
      arrastando = false;
      $(".nav-bolha")?.classList.remove("apertada");
      $$(".nav-item.sob-dedo").forEach((el) => el.classList.remove("sob-dedo"));
      if (!moveu) return;
      const i = indiceNoX(e.clientX);
      const link = $$(".nav-item")[i];
      moverBolha(i * larguraAba(), true);
      if (link) {
        const destino = link.getAttribute("href");
        if (location.hash !== destino) location.hash = destino;
        else posicionarBolha(i);
      }
    };
    nav.addEventListener("pointerup", soltar);
    nav.addEventListener("dragstart", (e) => e.preventDefault());
    nav.addEventListener("pointercancel", () => { arrastando = false; $(".nav-bolha")?.classList.remove("apertada"); if (bolhaIndice >= 0) moverBolha(bolhaIndice * larguraAba(), true); });
    /* depois de arrastar, o toque não vira clique */
    nav.addEventListener("click", (e) => { if (moveu) { e.preventDefault(); moveu = false; } }, true);
    addEventListener("resize", () => { if (bolhaIndice >= 0) moverBolha(bolhaIndice * larguraAba(), false); });
  })();

  /* Botão flutuante do WhatsApp com o balão "Fale conosco".
     Sobe quando a barra do carrinho aparece, para não ficar por cima dela. */
  function renderZap() {
    const zap = $("#zap-flutuante");
    if (!zap) return;
    const esconder = ["finalizar", "confirmacao", "dono"].includes(estado.rota);
    zap.hidden = esconder;
    if (esconder) return;
    zap.classList.toggle("acima", !$("#cart-bar").hidden);
    if (zap.dataset.pronto) return;
    zap.dataset.pronto = "1";
    setTimeout(() => zap.classList.add("so-botao"), 7000);
    const link = linkWhatsApp(`Olá! Vim pelo app da ${CASA.nome} e gostaria de falar com vocês.`);
    zap.innerHTML = `<a class="zap-balao" href="${link}" target="_blank" rel="noopener">Fale conosco</a>
      <a class="zap-botao" href="${link}" target="_blank" rel="noopener" aria-label="Fale conosco pelo WhatsApp">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.7a10.7 10.7 0 0 1-5.5-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.7 10.7 0 1 1 16 26.7zm5.9-8c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a8.8 8.8 0 0 1-4.4-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.8.9 3.9.8a3.3 3.3 0 0 0 2.1-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.2-.3-.3-.6-.4z"/></svg>
      </a>`;
  }

  function renderBarraCarrinho() {
    const barra = $("#cart-bar");
    const quantidade = quantidadeCarrinho();
    const esconder = !quantidade || ["carrinho", "finalizar", "confirmacao", "dono"].includes(estado.rota);
    if (esconder) {
      barra.hidden = true;
      barra.innerHTML = "";
      renderZap();
      return;
    }
    barra.hidden = false;
    renderZap();
    barra.innerHTML = `<a class="cart-bar-link" href="#/carrinho">
      <span class="cart-bar-esq">${icone("carrinho")}<span class="cart-bar-texto">Ver carrinho <span class="ponto">·</span> <strong>${moeda(subtotalCarrinho())}</strong></span></span>
      <span class="cart-bar-seta">${icone("seta")}</span>
    </a>`;
  }

  /* ---------------- início ---------------- */
  /* Vitrine de doces: os doces mudam todo dia. Os que estiverem com estoque
     maior que zero (o dono marca no painel) aparecem como "Hoje na vitrine". */
  function vitrineDeDoces() {
    const doces = PRODUTOS.filter((p) => p.cat === "doces");
    const hoje = doces.filter((p) => p.estoque != null && p.estoque > 0);
    const fotos = (CASA.fotosVitrine || []).slice(0, 4);
    return `<div class="vitrine" aria-labelledby="h-vitrine">
      ${fotos.length ? `<div class="vitrine-fotos">${fotos.map((f, i) => `<img src="${esc(f)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>`).join("")}<span class="vitrine-selo">Muda todo dia</span></div>` : ""}
      <div class="vitrine-texto">
        <p class="vitrine-olho">Vitrine de doces</p>
        <h2 id="h-vitrine">Conheça nossa vitrine de doces</h2>
        ${hoje.length
          ? `<p class="vitrine-hoje"><strong>Hoje na vitrine:</strong> ${hoje.map((p) => esc(p.nome)).join(" · ")}</p>`
          : `<p class="vitrine-hoje">Todo dia tem doce novo no balcão. Consulte o do dia ou peça já o seu.</p>`}
      </div>
      <div class="hero-acoes">
        <a class="acao-azul" href="${linkWhatsApp(`Olá! Quais doces têm na vitrine da ${CASA.nome} hoje?`)}" target="_blank" rel="noopener">${icone("whatsapp")} Consulte o do dia</a>
        <button class="acao-rosa" data-acao="ver-categoria" data-cat="doces">Peça já o seu</button>
      </div>
    </div>`;
  }

  function vistaInicio() {
    const status = statusCasa();
    const hoje = HORARIOS[status.dia];
    const destaques = DESTAQUES.map((id) => produtoPorId(id)).filter(Boolean);
    const doces = PRODUTOS.filter((p) => p.cat === "doces");
    const naVitrine = doces.filter((p) => p.estoque != null && p.estoque > 0);
    const precoCurto = (p) => Loja.esgotado(p) ? "Esgotado" : p.preco == null ? "Consultar" : temVariacaoDePreco(p) ? `a partir de ${moeda(menorPreco(p))}` : moeda(p.preco);
    return `
    <section class="loja-cab" aria-label="${esc(CASA.nome)}">
      <div class="loja-capa"><img src="${esc((CASA.fotosVitrine || [])[0] || CASA.fotoHero)}" alt="" fetchpriority="high"></div>
      <div class="loja-id">
        <img class="loja-logo" src="assets/logo-faixa.webp" alt="Logo CreMarie">
        <div>
          <h1 class="loja-nome">${esc(CASA.nome)}</h1>
          <p class="loja-meta"><span class="loja-nota">${icone("estrela")} ${CASA.avaliacao}</span> <span>(${CASA.avaliacoes})</span> <span class="ponto" aria-hidden="true"></span> <span class="${status.aberto ? "aberto" : "fechado"}">${esc(status.texto)}</span></p>
        </div>
      </div>
      <div class="loja-pilulas">
        <span>${icone("entrega")} Entrega</span>
        <span>${icone("balcao")} Retirada</span>
        <span>${icone("relogio")} Hoje ${hoje.fechado ? "fechado" : Horario.faixa(hoje)}</span>
      </div>
      <a class="loja-busca" href="#/cardapio" data-acao="focar-busca">${icone("busca")}<span>Buscar no cardápio</span></a>
    </section>

    <nav class="secoes-redondas" aria-label="Seções do cardápio">
      ${SECOES.map((secao) => `<button data-acao="ver-categoria" data-cat="${secao.id}">
        <img src="${esc(mini(secao.foto))}" alt=""><span>${esc(secao.nome)}</span>
      </button>`).join("")}
    </nav>

    <section class="trilho-sec" aria-labelledby="h-destaques">
      <div class="trilho-cab"><h2 id="h-destaques">Mais pedidos</h2><a href="#/cardapio">Ver cardápio</a></div>
      <div class="trilho">
        ${destaques.map((p) => `<button class="mini-card ${Loja.esgotado(p) ? "esgotado" : ""}" data-acao="abrir-item" data-id="${p.id}">
          ${p.foto ? `<img src="${esc(mini(p.foto))}" alt="">` : `<span class="mini-sem-foto item-marca"><b><i>C</i></b></span>`}
          <strong>${esc(p.nome)}</strong>
          <span class="mini-preco">${precoCurto(p)}</span>
        </button>`).join("")}
      </div>
    </section>

    ${doces.length ? `<section class="vitrine-cartao" aria-labelledby="h-vitrine">
      <div class="vitrine-cartao-fotos">${(CASA.fotosVitrine || []).slice(0, 3).map((f) => `<img src="${esc(mini(f))}" alt="">`).join("")}</div>
      <div class="vitrine-cartao-texto">
        <h2 id="h-vitrine">Vitrine de doces</h2>
        <p>${naVitrine.length ? `Hoje: ${naVitrine.map((p) => esc(p.nome)).join(", ")}` : "Muda todo dia. Veja o que tem hoje ou peça o seu."}</p>
        <div class="vitrine-cartao-acoes">
          <button class="botao-cheio" data-acao="ver-categoria" data-cat="doces">Ver doces</button>
          <a class="botao-leve" href="${linkWhatsApp(`Olá! Quais doces têm na vitrine da ${CASA.nome} hoje?`)}" target="_blank" rel="noopener">${icone("whatsapp")} Perguntar</a>
        </div>
      </div>
    </section>` : ""}

    <a class="atalho-linha" href="#/encomendas">
      <span class="atalho-icone">${icone("encomendas")}</span>
      <span><strong>Festas e encomendas</strong><small>Mini salgados para aniversários e eventos</small></span>
      <span class="atalho-seta" aria-hidden="true">${icone("seta")}</span>
    </a>

    ${typeof Instalar === "undefined" ? "" : Instalar.cartao()}

    <footer class="rodape-simples">
      <p><strong>${esc(CASA.endereco)}</strong>, ${esc(CASA.complemento)}</p>
      <p>${esc(resumoSemana())}</p>
      <p class="rodape-links">
        <a href="${CASA.mapa}" target="_blank" rel="noopener">Como chegar</a>
        <a href="${CASA.instagram}" target="_blank" rel="noopener">Instagram</a>
        <a href="#/privacidade">Privacidade</a>
        <a href="#/termos">Termos</a>
        <a href="#/dono">Área do dono</a>
        ${typeof Instalar === "undefined" || !Instalar.disponivel() ? "" : `<button type="button" class="link-botao" data-instalar="abrir">Instalar o app</button>`}
      </p>
    </footer>`;
  }

  /* Picolés pequenos caindo atrás do título da home (some com "reduzir movimento"). */
  function chuvaDePicoles() {
    const cores = [["#2bb8c2", "#7fdde3"], ["#3f8fe6", "#9cc5ec"], ["#f7f4ee", "#ffffff"], ["#7a4a2e", "#a0663f"]];
    const picoles = Array.from({ length: 14 }, (_, i) => {
      const [cor, brilho] = cores[i % cores.length];
      const x = (i * 37 + 11) % 100;
      const tam = 12 + ((i * 7) % 3) * 4;
      const dur = 7 + ((i * 5) % 6);
      const atraso = -((i * 1.7) % dur).toFixed(1);
      const giro = ((i % 2 ? 1 : -1) * (10 + (i * 13) % 25));
      return `<span class="picole" style="left:${x}%;width:${tam}px;animation-duration:${dur}s;animation-delay:${atraso}s;--giro:${giro}deg">
        <svg viewBox="0 0 20 40" aria-hidden="true"><rect x="8.5" y="24" width="3" height="15" rx="1.5" fill="#d9b48a"/><path d="M2 9a8 8 0 0 1 16 0v15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" fill="${cor}"/><path d="M5 8a4 4 0 0 1 3-4" stroke="${brilho}" stroke-width="2" fill="none" stroke-linecap="round"/></svg>
      </span>`;
    }).join("");
    return `<div class="chuva-picoles" aria-hidden="true">${picoles}</div>`;
  }

  function estrelas() {
    return `<span class="estrelas" aria-hidden="true">${Array.from({ length: 5 }, () => icone("estrela")).join("")}</span>`;
  }

  /* ---------------- cardápio ---------------- */
  function produtosFiltrados() {
    const busca = normalizar(estado.busca.trim());
    return PRODUTOS.filter((produto) => {
      if (estado.filtroCategoria !== "todas" && (secaoDe(produto.cat) || {}).id !== estado.filtroCategoria) return false;
      if (estado.filtroPreco !== "todos") {
        if (produto.preco == null) return false;
        const valor = produto.preco;
        if (estado.filtroPreco === "ate10" && !(valor <= 10)) return false;
        if (estado.filtroPreco === "10a20" && !(valor > 10 && valor <= 20)) return false;
        if (estado.filtroPreco === "acima20" && !(valor > 20)) return false;
      }
      if (busca) {
        const alvo = normalizar(
          [
            produto.nome,
            produto.desc,
            produto.detalhes || "",
            categoriaDoProduto(produto).nome,
            ...(produto.grupos || []).flatMap((grupo) => grupo.opcoes.map((opcao) => opcao.nome))
          ].join(" ")
        );
        if (!alvo.includes(busca)) return false;
      }
      return true;
    });
  }

  function textoResultado() {
    const total = produtosFiltrados().length;
    const sufixo = estado.busca.trim() ? ` para “${estado.busca.trim()}”` : "";
    return `${total} ${total === 1 ? "item" : "itens"}${sufixo}`;
  }

  function chipCategoria(id, rotulo) {
    return `<button class="chip ${estado.filtroCategoria === id ? "ativo" : ""}" data-acao="filtrar-categoria" data-valor="${id}">${esc(rotulo)}</button>`;
  }
  function chipPreco(id, rotulo) {
    return `<button class="chip ${estado.filtroPreco === id ? "ativo" : ""}" data-acao="filtrar-preco" data-valor="${id}">${esc(rotulo)}</button>`;
  }

  function cardProduto(produto) {
    const consultar = produto.preco == null;
    const esgotado = Loja.esgotado(produto);
    const preco = esgotado ? "Esgotado" : consultar ? "Consultar valor"
      : temVariacaoDePreco(produto) ? `<small>a partir de</small> ${moeda(menorPreco(produto))}` : moeda(produto.preco);
    return `<article class="prato ${produto.foto ? "com-foto" : ""} ${esgotado ? "esgotado" : ""}" data-acao="abrir-item" data-id="${produto.id}" tabindex="0" role="button" aria-label="${esc(produto.nome)}">
      <div class="prato-texto">
        <h3>${esc(produto.nome)}</h3>
        ${produto.desc ? `<p>${esc(produto.desc)}</p>` : ""}
        <span class="prato-preco ${consultar || esgotado ? "suave" : ""}">${preco}</span>
        ${seloEstoque(produto)}
      </div>
      ${produto.foto ? `<div class="prato-foto"><img src="${esc(mini(produto.foto))}" alt="" loading="lazy" decoding="async"><span class="prato-mais" aria-hidden="true">${icone("mais")}</span></div>` : ""}
    </article>`;
  }

  function listaProdutos() {
    const lista = produtosFiltrados();
    if (!lista.length) {
      return `<div class="vazio-lista">
        <div class="vazio-icone">${icone("busca")}</div>
        <h2>Nada por aqui</h2>
        <p>Tente outro termo ou remova os filtros.</p>
        <button class="btn btn-contorno" data-acao="limpar-filtros">Limpar filtros</button>
      </div>`;
    }
    return SECOES.map((secao, i) => {
      const blocos = secao.cats
        .map((id) => ({ categoria: categoriaPorId(id), itens: lista.filter((produto) => produto.cat === id) }))
        .filter((b) => b.categoria && b.itens.length);
      const total = blocos.reduce((n, b) => n + b.itens.length, 0);
      if (!total) return "";
      const comSubtitulo = blocos.length > 1;
      return `<section class="grupo-menu" id="secao-${secao.id}">
          <h2 class="secao-titulo">${esc(secao.nome)}</h2>
          ${blocos.map((b) => `${comSubtitulo ? `<h3 class="sub-categoria">${esc(b.categoria.nome)}</h3>` : ""}<div class="itens-lista">${b.itens.map(cardProduto).join("")}</div>`).join("")}
        </section>`;
    }).join("");
  }

  function vistaCardapio() {
    return `
    <div class="menu-topo">
      <div class="busca">
        ${icone("busca")}
        <input id="busca-cardapio" type="search" placeholder="Buscar no cardápio" value="${esc(estado.busca)}" autocomplete="off" aria-label="Buscar no cardápio">
        <button class="busca-limpar" data-acao="limpar-busca" aria-label="Limpar busca" ${estado.busca ? "" : "hidden"}>${icone("fechar")}</button>
      </div>
      <nav class="abas-menu" aria-label="Seções do cardápio">
        ${SECOES.map((secao, i) => `<button class="aba-menu ${i === 0 ? "ativa" : ""}" data-acao="ir-secao" data-secao="${secao.id}">${esc(secao.nome)}</button>`).join("")}
      </nav>
    </div>
    <p class="resultado-info" id="resultado-info" ${estado.busca.trim() ? "" : "hidden"}>${textoResultado()}</p>
    <div id="lista-produtos">${listaProdutos()}</div>`;
  }

  /* Rola até a seção e marca a aba (estilo app de delivery) */
  function irParaSecao(id, suave = true) {
    const alvo = document.getElementById(`secao-${id}`);
    const topo = $(".menu-topo");
    if (!alvo) return;
    const desconto = (topo ? topo.getBoundingClientRect().height : 0) + ($("#topo") ? $("#topo").getBoundingClientRect().height : 0) + 4;
    scrollTo({ top: alvo.getBoundingClientRect().top + scrollY - desconto, behavior: suave ? "smooth" : "auto" });
    marcarAba(id);
  }
  function marcarAba(id) {
    $$(".aba-menu").forEach((b) => {
      const ativa = b.dataset.secao === id;
      b.classList.toggle("ativa", ativa);
      if (ativa && b.parentElement) b.parentElement.scrollTo({ left: b.offsetLeft - 16, behavior: "smooth" });
    });
  }
  let rolagemAgendada = false;
  addEventListener("scroll", () => {
    if (estado.rota !== "cardapio" || rolagemAgendada) return;
    rolagemAgendada = true;
    requestAnimationFrame(() => {
      rolagemAgendada = false;
      const topo = $(".menu-topo");
      const limite = (topo ? topo.getBoundingClientRect().bottom : 0) + 24;
      let atual = SECOES[0].id;
      SECOES.forEach((x) => { const el = document.getElementById(`secao-${x.id}`); if (el && el.getBoundingClientRect().top <= limite) atual = x.id; });
      const ativa = $(".aba-menu.ativa");
      if (!ativa || ativa.dataset.secao !== atual) marcarAba(atual);
    });
  }, { passive: true });

  function atualizarLista() {
    const lista = $("#lista-produtos");
    if (lista) lista.innerHTML = listaProdutos();
    const info = $("#resultado-info");
    if (info) info.textContent = textoResultado();
    const limpar = $(".busca-limpar");
    if (limpar) limpar.hidden = !estado.busca;
    $$(".chip[data-acao='filtrar-categoria']").forEach((chip) =>
      chip.classList.toggle("ativo", chip.dataset.valor === estado.filtroCategoria)
    );
    $$(".chip[data-acao='filtrar-preco']").forEach((chip) =>
      chip.classList.toggle("ativo", chip.dataset.valor === estado.filtroPreco)
    );
  }

  /* ---------------- encomendas ---------------- */
  function vistaEncomendas() {
    return `
    <header class="topo-pagina">
      <p class="olho">Encomendas</p>
      <h1>Mini salgados sob encomenda</h1>
      <p class="topo-sub">Para festas e comemorações. Preencha o que quiser e fale com a gente no WhatsApp.</p>
    </header>
    <div class="encomenda-banner">${arte("encomenda", 1)}</div>
    <form class="bloco formulario" data-form="encomenda">
      <label class="campo">
        <span class="campo-rotulo">Data <small>(opcional)</small></span>
        <input type="date" id="enc-data">
      </label>
      <label class="campo">
        <span class="campo-rotulo">Quantidade <small>(opcional)</small></span>
        <input type="number" id="enc-quantidade" min="1" inputmode="numeric" placeholder="Ex.: 50">
      </label>
      <label class="campo">
        <span class="campo-rotulo">Detalhes <small>(opcional)</small></span>
        <textarea id="enc-detalhes" rows="3" maxlength="300" placeholder="Conte a ocasião, o horário e o que você imagina..."></textarea>
      </label>
      <button type="button" class="btn btn-whats btn-bloco" data-acao="consultar-encomenda">${icone("whatsapp")} Consultar no WhatsApp</button>
    </form>
    <div class="nota-card">${icone("coracao")}<p>As encomendas são combinadas direto com a casa, pelo WhatsApp ${CASA.whatsappExibicao}.</p></div>`;
  }

  function consultarEncomenda() {
    const data = $("#enc-data") ? $("#enc-data").value : "";
    const quantidade = $("#enc-quantidade") ? $("#enc-quantidade").value : "";
    const detalhes = $("#enc-detalhes") ? $("#enc-detalhes").value.trim() : "";
    const linhas = [];
    if (data) linhas.push(`Data: ${formatarData(data)}`);
    if (quantidade) linhas.push(`Quantidade: ${quantidade}`);
    if (detalhes) linhas.push(`Detalhes: ${detalhes}`);
    let mensagem = "Olá! Gostaria de consultar sobre mini salgados sob encomenda na CreMarie Caffè e Gastronomia.";
    if (linhas.length) mensagem += `\n${linhas.join("\n")}`;
    abrirWhatsApp(mensagem);
  }

  /* ---------------- contato ---------------- */
  function vistaContato() {
    const hoje = agoraNaCasa().dia;
    const ordem = [1, 2, 3, 4, 5, 6, 0];
    return `
    <header class="topo-pagina">
      <p class="olho">Contato</p>
      <h1>Venha nos visitar</h1>
      <p class="topo-sub">${esc(CASA.endereco)} · ${esc(CASA.complemento)}</p>
    </header>

    <div class="sobre-card contato-sobre">
      <p class="olho">Sobre a casa</p>
      <h2>CreMarie Caffè e Gastronomia</h2>
      <p>${esc(CASA.bio)} Cafés especiais, sorvetes cremosos, almoços de fim de semana, porções e lanches, em Dourado/SP.</p>
      <div class="avaliacao">
        ${estrelas()}
        <strong>${CASA.avaliacao}</strong>
        <span>(${CASA.avaliacoes} avaliações)</span>
      </div>
    </div>

    <section class="secao-bloco">
      <h2 class="bloco-titulo">${icone("relogio")} Horário</h2>
      <ul class="lista-horarios">
        ${ordem
          .map(
            (d) => `<li class="${d === hoje ? "hoje" : ""}">
              <span>${HORARIOS[d].rotulo}${d === hoje ? "<em>Hoje</em>" : ""}</span>
              <strong>${Horario.faixa(HORARIOS[d])}</strong>
            </li>`
          )
          .join("")}
      </ul>
      <p class="mini">Horário de Brasília.</p>
    </section>

    <section class="secao-bloco">
      <h2 class="bloco-titulo">${icone("mapa")} Endereço</h2>
      <p class="endereco-completo">${esc(CASA.endereco)}<br>${esc(CASA.complemento)}<br>${esc(CASA.referencia)}</p>
      <div class="duas-acoes">
        <a class="btn btn-contorno" href="${CASA.mapa}" target="_blank" rel="noopener">${icone("mapa")} Abrir no mapa</a>
        <a class="btn btn-contorno" href="tel:+${CASA.telefone}">${icone("telefone")} Ligar</a>
      </div>
    </section>

    <section class="secao-bloco">
      <h2 class="bloco-titulo">Fale com a gente</h2>
      <a class="contato-link" href="${linkWhatsApp("Olá! Vim pelo cardápio digital da CreMarie.")}" target="_blank" rel="noopener">
        ${icone("whatsapp")}<span class="contato-link-rotulo">WhatsApp</span><span class="contato-link-valor">${CASA.whatsappExibicao}</span>
      </a>
      <a class="contato-link" href="tel:+${CASA.telefone}">
        ${icone("telefone")}<span class="contato-link-rotulo">Telefone</span><span class="contato-link-valor">${CASA.telefoneExibicao}</span>
      </a>
      <a class="contato-link" href="${CASA.instagram}" target="_blank" rel="noopener">
        ${icone("instagram")}<span class="contato-link-rotulo">Instagram</span><span class="contato-link-valor">${CASA.instagramExibicao}</span>
      </a>
      <a class="contato-link" href="${CASA.facebook}" target="_blank" rel="noopener">
        ${icone("facebook")}<span class="contato-link-rotulo">Facebook</span><span class="contato-link-valor">cremarie.gastronomia</span>
      </a>
    </section>

    <footer class="rodape">
      <p>CreMarie Caffè e Gastronomia</p>
      <p>Dourado/SP · ${esc(CASA.assinatura)}</p>
    </footer>`;
  }

  /* ---------------- carrinho ---------------- */
  function itemCarrinhoHTML(item) {
    const opcoes = item.opcoes.map((opcao) => `${opcao.rotulo}: ${opcao.escolha}`).join(" · ");
    const adicionais = item.adicionais.length
      ? `<p class="cart-extra">Adicionais: ${item.adicionais.map((a) => esc(a.nome)).join(", ")}</p>`
      : "";
    return `<li class="cart-item">
      <div class="cart-item-topo">
        <div class="cart-item-arte">${item.foto ? `<img class="midia-foto" src="${esc(mini(item.foto))}" alt="">` : arte(item.arte, hashSimples(item.uid))}</div>
        <div class="cart-item-info">
          <h3>${item.qtd}x ${esc(item.nome)}</h3>
          ${opcoes ? `<p class="cart-opcoes">${esc(opcoes)}</p>` : ""}
          ${adicionais}
          <label class="cart-obs">
            <span class="sr-only">Observação do item</span>
            <textarea data-cart-note="${item.uid}" maxlength="140" rows="1" placeholder="Observação do item">${esc(item.obs)}</textarea>
          </label>
        </div>
        <button class="cart-remover" data-acao="cart-remover" data-uid="${item.uid}" aria-label="Remover ${esc(item.nome)}">${icone("lixeira")}</button>
      </div>
      <div class="cart-item-rodape">
        <div class="stepper stepper-pequeno">
          <button data-acao="cart-menos" data-uid="${item.uid}" aria-label="Diminuir quantidade" ${item.qtd <= 1 ? "disabled" : ""}>${icone("menos")}</button>
          <span>${item.qtd}</span>
          <button data-acao="cart-mais" data-uid="${item.uid}" aria-label="Aumentar quantidade">${icone("mais")}</button>
        </div>
        <strong>${moeda(item.unit * item.qtd)}</strong>
      </div>
    </li>`;
  }

  function vistaCarrinho() {
    if (!estado.carrinho.length) {
      return `<header class="topo-pagina">
        <p class="olho">Carrinho</p>
        <h1>Seu pedido</h1>
      </header>
      <div class="carrinho-vazio">
        <div class="vazio-icone">${icone("sacola")}</div>
        <h2>Seu carrinho está vazio</h2>
        <p>Que tal um café ou um milk shake para começar?</p>
        <a class="btn btn-primario" href="#/cardapio">Ver cardápio</a>
      </div>`;
    }
    const quantidade = quantidadeCarrinho();
    return `
    <header class="topo-pagina">
      <p class="olho">Carrinho</p>
      <h1>Seu pedido</h1>
      <p class="topo-sub">${quantidade} ${quantidade === 1 ? "item" : "itens"} · confira antes de continuar.</p>
    </header>
    <ul class="carrinho-lista">${estado.carrinho.map(itemCarrinhoHTML).join("")}</ul>
    <div class="carrinho-acoes">
      ${
        estado.limparConfirmando
          ? `<div class="limpar-confirma">
              <span>Esvaziar o carrinho?</span>
              <button class="btn-mini" data-acao="limpar-confirmar">Sim, esvaziar</button>
              <button class="btn-mini ghost" data-acao="limpar-cancelar">Cancelar</button>
            </div>`
          : `<button class="link-perigo" data-acao="limpar-carrinho">${icone("lixeira")} Esvaziar carrinho</button>`
      }
    </div>
    <div class="resumo-caixa">
      <div class="resumo-linha"><span>Subtotal</span><strong>${moeda(subtotalCarrinho())}</strong></div>
      <p class="resumo-mini">Taxa de entrega, se houver, é combinada no atendimento.</p>
      <button class="btn btn-primario btn-bloco" data-acao="continuar">Continuar ${icone("seta")}</button>
    </div>`;
  }

  function cabeNoEstoque(produto, extra) {
    if (produto.estoque == null) return true;
    const noCarrinho = estado.carrinho.reduce((s, i) => s + (i.produtoId === produto.id ? i.qtd : 0), 0);
    if (noCarrinho + extra <= produto.estoque) return true;
    mostrarToast(produto.estoque > 0 ? `Só temos ${produto.estoque} de ${produto.nome}.` : `${produto.nome} esgotou.`);
    return false;
  }

  /* acerta o carrinho com o cardápio e os preços atuais */
  function conferirCarrinho() {
    if (!Loja.online) return;
    const antes = JSON.stringify(estado.carrinho);
    estado.carrinho = estado.carrinho.filter((item) => {
      const produto = produtoPorId(item.produtoId);
      if (!produto || produto.preco == null) return false;
      let unit = produto.preco;
      for (const grupo of produto.grupos || []) {
        const escolha = item.opcoes.find((o) => o.rotulo === grupo.rotulo);
        const opcao = escolha && grupo.opcoes.find((o) => o.nome === escolha.escolha);
        if (!opcao && (escolha || grupo.obrigatorio)) return false;
        unit += opcao ? Number(opcao.preco) || 0 : 0;
      }
      item.adicionais.forEach((a) => { unit += a.preco; });
      item.unit = unit;
      item.nome = produto.nome;
      return true;
    });
    if (JSON.stringify(estado.carrinho) !== antes) {
      salvarCarrinho();
      mostrarToast("O cardápio mudou: confira seu carrinho.");
    }
  }

  async function atualizarLoja() {
    try { await Loja.carregar(); } catch (erro) { return; }
    conferirCarrinho();
    aquecerImagens();
    const foco = document.activeElement;
    if (estado.ficha || estado.rota === "dono" || (foco && foco.matches("input, textarea"))) return;
    render();
  }

  function alterarQtdCarrinho(uidItem, delta) {
    const item = estado.carrinho.find((i) => i.uid === uidItem);
    if (!item) return;
    const nova = item.qtd + delta;
    if (nova < 1 || nova > 50) return;
    const produtoItem = produtoPorId(item.produtoId);
    if (delta > 0 && produtoItem && !cabeNoEstoque(produtoItem, delta)) return;
    item.qtd = nova;
    salvarCarrinho();
    render();
  }

  function removerDoCarrinho(uidItem) {
    estado.carrinho = estado.carrinho.filter((i) => i.uid !== uidItem);
    salvarCarrinho();
    render();
  }

  /* ---------------- finalizar pedido ---------------- */
  function mensagemErro(campo) {
    return estado.erros[campo] ? `<span class="msg-erro">${esc(estado.erros[campo])}</span>` : "";
  }
  function classeErro(campo) {
    return estado.erros[campo] ? "invalido" : "";
  }

  function vistaFinalizar() {
    if (!estado.carrinho.length) {
      return `<header class="topo-pagina"><p class="olho">Finalizar</p><h1>Seu pedido</h1></header>
      <div class="carrinho-vazio">
        <div class="vazio-arte">${arte("vazio", 2)}</div>
        <h2>Seu carrinho está vazio</h2>
        <p>Escolha algo no cardápio para continuar.</p>
        <a class="btn btn-primario" href="#/cardapio">Ver cardápio</a>
      </div>`;
    }

    const status = statusCasa();
    const modo = estado.modo;
    const cliente = estado.cliente;
    const subtotal = subtotalCarrinho();
    const opcaoPagamento = (id, rotulo, ic) =>
      `<button type="button" class="pagamento ${estado.pagamento === id ? "ativo" : ""}" data-acao="pagamento" data-pag="${id}" aria-pressed="${estado.pagamento === id}">
        ${icone(ic)}<span>${rotulo}</span>
      </button>`;

    return `
    <header class="topo-pagina topo-voltar">
      <button class="btn-voltar" data-acao="voltar-carrinho" aria-label="Voltar ao carrinho">${icone("voltar")}</button>
      <div>
        <p class="olho">Finalizar</p>
        <h1>Seu pedido</h1>
      </div>
    </header>

    ${
      !status.aberto
        ? `<div class="aviso-fechado">${icone("relogio")}<p><strong>A casa está fechada agora.</strong> Seu pedido será respondido quando abrirmos${status.manual ? "" : ` (${esc(status.texto.replace(/^Fechado — /, ""))})`}.</p></div>`
        : ""
    }

    <form class="checkout" id="form-checkout" novalidate>
      <section class="bloco">
        <h2 class="bloco-titulo">1. Como você quer receber?</h2>
        <div class="segmento" role="group" aria-label="Forma de recebimento">
          <button type="button" class="segmento-item ${modo === "retirada" ? "ativo" : ""}" data-acao="modo" data-modo="retirada">${icone("balcao")} Retirada no balcão</button>
          <button type="button" class="segmento-item ${modo === "entrega" ? "ativo" : ""}" data-acao="modo" data-modo="entrega">${icone("entrega")} Entrega</button>
        </div>
        ${
          modo === "entrega"
            ? `<div class="campos">
                <div class="campos-linha">
                  <label class="campo">
                    <span class="campo-rotulo">Rua</span>
                    <input class="${classeErro("endereco")}" data-campo="endereco" value="${esc(cliente.endereco)}" placeholder="Nome da rua" autocomplete="address-line1">
                    ${mensagemErro("endereco")}
                  </label>
                  <label class="campo campo-numero">
                    <span class="campo-rotulo">Número</span>
                    <input class="${classeErro("numero")}" data-campo="numero" value="${esc(cliente.numero || "")}" placeholder="Nº" inputmode="numeric" maxlength="10">
                    ${mensagemErro("numero")}
                  </label>
                </div>
                <label class="campo">
                  <span class="campo-rotulo">Bairro</span>
                  <input class="${classeErro("bairro")}" data-campo="bairro" value="${esc(cliente.bairro)}" placeholder="Bairro">
                  ${mensagemErro("bairro")}
                </label>
                <label class="campo">
                  <span class="campo-rotulo">Referência <small>(opcional)</small></span>
                  <input data-campo="referencia" value="${esc(cliente.referencia)}" placeholder="Ex.: próximo à Prefeitura">
                </label>
                <p class="aviso-mini">${icone("entrega")} Taxa de entrega a combinar.</p>
              </div>`
            : `<p class="aviso-mini">${icone("mapa")} ${esc(CASA.endereco)} — ${esc(CASA.complemento)}, ${esc(CASA.referencia)}.</p>`
        }
      </section>

      <section class="bloco">
        <h2 class="bloco-titulo">2. Seus dados</h2>
        <label class="campo">
          <span class="campo-rotulo">Nome</span>
          <input class="${classeErro("nome")}" data-campo="nome" value="${esc(cliente.nome)}" placeholder="Seu nome" autocomplete="name">
          ${mensagemErro("nome")}
        </label>
        <label class="campo">
          <span class="campo-rotulo">Telefone</span>
          <input class="${classeErro("telefone")}" data-campo="telefone" value="${esc(cliente.telefone)}" placeholder="(16) 99999-9999" inputmode="tel" autocomplete="tel">
          ${mensagemErro("telefone")}
        </label>
      </section>

      <section class="bloco">
        <h2 class="bloco-titulo">3. Pagamento</h2>
        <div class="pagamentos">
          ${opcaoPagamento("pix", "Pix", "pix")}
          ${opcaoPagamento("cartao", "Cartão na entrega", "cartao")}
          ${opcaoPagamento("dinheiro", "Dinheiro", "dinheiro")}
        </div>
        ${
          estado.pagamento === "dinheiro"
            ? `<label class="check-linha">
                <input type="checkbox" data-troco-toggle ${estado.trocoAtivo ? "checked" : ""}>
                <span>Preciso de troco</span>
              </label>
              ${
                estado.trocoAtivo
                  ? `<label class="campo campo-troco">
                      <span class="campo-rotulo">Troco para</span>
                      <span class="moeda-wrap"><span>R$</span><input id="troco" class="${classeErro("troco")}" inputmode="decimal" value="${esc(estado.troco)}" placeholder="100,00"></span>
                      ${mensagemErro("troco")}
                    </label>`
                  : ""
              }`
            : ""
        }
      </section>

      <section class="bloco">
        <h2 class="bloco-titulo">4. Observações <small>(opcional)</small></h2>
        <textarea class="textarea-bloco" id="checkout-obs" maxlength="300" rows="3" placeholder="Alguma observação sobre o pedido...">${esc(estado.observacoes)}</textarea>
      </section>

      <section class="bloco resumo-pedido">
        <h2 class="bloco-titulo">Resumo</h2>
        <ul class="resumo-itens">
          ${estado.carrinho.map((item) => `<li><span>${item.qtd}x ${esc(item.nome)}</span><strong>${moeda(item.unit * item.qtd)}</strong></li>`).join("")}
        </ul>
        <div class="resumo-linha"><span>Subtotal</span><strong>${moeda(subtotal)}</strong></div>
        <div class="resumo-linha suave">
          <span>${modo === "entrega" ? "Taxa de entrega" : "Retirada no balcão"}</span>
          <span>${modo === "entrega" ? "a combinar" : "sem taxa"}</span>
        </div>
        <div class="resumo-linha total"><span>Total</span><strong>${moeda(subtotal)}</strong></div>
      </section>

      ${estado.erros.geral ? `<p class="erro-geral">${esc(estado.erros.geral)}</p>` : ""}

      <button type="button" class="btn btn-whats btn-bloco btn-enviar" data-acao="enviar-pedido">${icone("whatsapp")} Enviar pedido pelo WhatsApp</button>
      <p class="mini centro">O pedido será enviado para ${CASA.whatsappExibicao}.</p>
      <p class="mini centro legal-aceite">Ao enviar, você concorda com os <a href="#/termos">Termos de Uso</a> e a <a href="#/privacidade">Política de Privacidade</a>. Usamos seus dados só para preparar e entregar o pedido.</p>
    </form>`;
  }

  function montarMensagemPedido() {
    const linhas = [];
    linhas.push("*Novo pedido — CreMarie Caffè e Gastronomia*");
    linhas.push(`*Cliente:* ${estado.cliente.nome.trim()} / *Telefone:* ${estado.cliente.telefone.trim()}`);
    linhas.push("*Itens do pedido*");
    estado.carrinho.forEach((item, indice) => {
      linhas.push(`${indice + 1}. ${item.qtd}x ${item.nome} — ${moeda(item.unit * item.qtd)}`);
      item.opcoes.forEach((opcao) => linhas.push(`   • ${opcao.rotulo}: ${opcao.escolha}`));
      if (item.adicionais.length) {
        linhas.push(`   • Adicionais: ${item.adicionais.map((a) => `${a.nome} (+${moeda(a.preco)})`).join(", ")}`);
      }
      linhas.push(`   • Valor unitário: ${moeda(item.unit)}`);
      if (item.obs) linhas.push(`   • Obs.: ${item.obs}`);
    });
    const subtotal = subtotalCarrinho();
    linhas.push(`*Subtotal:* ${moeda(subtotal)}`);
    if (estado.modo === "entrega") linhas.push("*Taxa de entrega:* a combinar");
    linhas.push(`*Total:* ${moeda(subtotal)}`);
    if (estado.modo === "entrega") {
      linhas.push("*Entrega*");
      linhas.push(`Endereço: ${estado.cliente.endereco.trim()}, ${(estado.cliente.numero || "").trim()}`);
      linhas.push(`Bairro: ${estado.cliente.bairro.trim()}`);
      if (estado.cliente.referencia.trim()) linhas.push(`Referência: ${estado.cliente.referencia.trim()}`);
    } else {
      linhas.push("*Retirada no balcão*");
    }
    let pagamento = { pix: "Pix", cartao: "Cartão na entrega", dinheiro: "Dinheiro" }[estado.pagamento] || "Pix";
    if (estado.pagamento === "dinheiro" && estado.trocoAtivo) {
      pagamento += ` — troco para ${moeda(valorEmReais(estado.troco))}`;
    }
    linhas.push(`*Pagamento:* ${pagamento}`);
    if (estado.pagamento === "pix" && CASA.pix) linhas.push(`*Chave Pix da casa:* ${CASA.pixExibicao || CASA.pix}${CASA.pixNome ? ` (${CASA.pixNome})` : ""}`);
    if (estado.observacoes.trim()) linhas.push(`*Observações:* ${estado.observacoes.trim()}`);
    if (estado.pagamento === "pix" && CASA.pix) {
      linhas.push("", "━━━━━━━━━━━━━━━", "⚠️ *PAGAMENTO PIX PENDENTE* ⚠️", "⚠️ *COMPROVANTE PENDENTE* ⚠️", "━━━━━━━━━━━━━━━", "_Só preparar depois que o comprovante chegar nesta conversa._");
    }
    return linhas.join("\n");
  }

  let enviando = false;
  async function enviarPedido() {
    if (enviando) return;
    const erros = {};
    const nome = estado.cliente.nome.trim();
    const telefoneDigitos = estado.cliente.telefone.replace(/\D/g, "");
    const subtotal = subtotalCarrinho();

    if (Loja.modo === "fechado") erros.geral = "A loja está fechada no momento. Tente mais tarde.";
    if (!estado.carrinho.length) erros.geral = "Seu carrinho está vazio.";
    if (nome.length < 2) erros.nome = "Informe seu nome.";
    if (telefoneDigitos.length < 10) erros.telefone = "Informe um telefone válido com DDD.";
    if (estado.modo === "entrega") {
      if (!estado.cliente.endereco.trim()) erros.endereco = "Informe a rua da entrega.";
      if (!(estado.cliente.numero || "").trim()) erros.numero = "Informe o número (ou s/n).";
      if (!estado.cliente.bairro.trim()) erros.bairro = "Informe o bairro.";
    }
    if (estado.pagamento === "dinheiro" && estado.trocoAtivo) {
      const troco = valorEmReais(estado.troco);
      if (!troco) erros.troco = "Informe o valor do troco.";
      else if (troco <= subtotal) erros.troco = `O troco precisa ser maior que o total (${moeda(subtotal)}).`;
    }

    estado.erros = erros;
    if (Object.keys(erros).length) {
      render();
      const alvo = $(".msg-erro, .erro-geral");
      if (alvo) alvo.scrollIntoView({ behavior: "smooth", block: "center" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    let mensagem = montarMensagemPedido();
    let janela = null;
    let numeroPedido = null;
    /* Pix com chave cadastrada: o pedido vai na hora, marcado como pagamento pendente */
    const pixNoApp = estado.pagamento === "pix" && !!CASA.pix;
    if (Loja.online) {
      enviando = true;
      janela = window.open("", "_blank"); // aberta no toque para o celular não bloquear
      const botao = $("[data-acao='enviar-pedido']");
      if (botao) { botao.disabled = true; botao.textContent = "Enviando..."; }
      let problema = "";
      try {
        const c = estado.cliente;
        const feito = await Loja.criarPedido({
          cliente: nome,
          telefone: telefoneDigitos,
          modo: estado.modo,
          endereco: estado.modo === "entrega" ? [`${c.endereco.trim()}, ${(c.numero || "").trim()}`, c.bairro, c.referencia].map((x) => x.trim()).filter(Boolean).join(" — ") : "",
          pagamento: { pix: "Pix", cartao: "Cartão na entrega", dinheiro: "Dinheiro" }[estado.pagamento] + (estado.pagamento === "dinheiro" && estado.trocoAtivo ? ` (troco para ${moeda(valorEmReais(estado.troco))})` : ""),
          observacoes: estado.observacoes.trim(),
          total: subtotal,
          itens: estado.carrinho.map(({ produtoId, qtd, opcoes, adicionais, obs }) => ({ produtoId, qtd, opcoes, adicionais, obs }))
        }, Conta.logado ? await Conta.token().catch(() => undefined) : undefined);
        mensagem = mensagem.replace("*Novo pedido", `*Novo pedido #${feito.numero}`);
        numeroPedido = feito.numero;
      } catch (erro) {
        const m = erro.message || "";
        if (m.startsWith("ESGOTADO:")) problema = `${m.slice(9)} não tem essa quantidade em estoque.`;
        else if (m === "PRECO" || m === "INDISPONIVEL") problema = "O cardápio mudou. Confira seu carrinho e envie de novo.";
        else if (m === "LOJA_FECHADA") problema = "A loja está fechada no momento. Tente mais tarde.";
        else if (m === "MUITOS") problema = "Muitos pedidos seguidos. Espere alguns minutos.";
        /* banco fora do ar: o pedido segue só pelo WhatsApp */
      }
      enviando = false;
      if (problema) {
        if (janela) janela.close();
        await Loja.carregar().catch(() => {});
        conferirCarrinho();
        estado.erros = { geral: problema };
        render();
        const alvo = $(".erro-geral");
        if (alvo) alvo.scrollIntoView({ block: "center" });
        else mostrarToast(problema);
        return;
      }
    }
    const url = linkWhatsApp(mensagem);
    const c0 = estado.cliente;
    estado.confirmacao = {
      total: subtotal, nome, modo: estado.modo, url, quando: Date.now(),
      numero: numeroPedido, pagamento: estado.pagamento, telefone: c0.telefone.trim(),
      itens: estado.carrinho.map((i) => `${i.qtd}x ${i.nome}`),
      endereco: estado.modo === "entrega" ? [`${c0.endereco.trim()}, ${(c0.numero || "").trim()}`, c0.bairro.trim()].filter(Boolean).join(" — ") : "",
      pixCopiado: false, pixNoApp, mensagem
    };
    guardarConfirmacao();
    estado.carrinho = [];
    salvarCarrinho();
    estado.observacoes = "";
    estado.troco = "";
    estado.trocoAtivo = false;
    estado.erros = {};
    if (janela) { janela.opener = null; janela.location.href = url; }
    else window.open(url, "_blank", "noopener");
    ir("confirmacao");
    Loja.carregar().catch(() => {});
    if (Conta.logado) contaEstado.pedidos = null;
  }

  const K_CONFIRMACAO = "cremarie.confirmacao.v1";
  function guardarConfirmacao() { try { localStorage.setItem(K_CONFIRMACAO, JSON.stringify(estado.confirmacao)); } catch (e) {} }
  /* volta a mostrar o último pedido (até 12 h) se o app recarregar enquanto o cliente paga no banco */
  try {
    const salva = JSON.parse(localStorage.getItem(K_CONFIRMACAO) || "null");
    if (salva && Date.now() - (salva.quando || 0) < 12 * 3600e3) estado.confirmacao = salva;
  } catch (e) {}
  /* Pix pendente: aviso em todas as telas até o comprovante ser enviado */
  const pixPendente = () => {
    const c = estado.confirmacao;
    return !!(c && c.pixNoApp && !c.comprovanteEnviado && !c.dispensado && (!c.statusAtual || c.statusAtual === "recebido") && Date.now() - (c.quando || 0) < 12 * 3600e3);
  };
  function lembretePix() {
    if (!pixPendente() || ["confirmacao", "dono"].includes(estado.rota)) return "";
    const c = estado.confirmacao;
    return `<div class="lembrete-pix" role="status">
      <a href="#/confirmacao"><span class="lembrete-pix-ic">${icone("relogio")}</span><span><strong>Pedido${c.numero ? ` #${c.numero}` : ""} pendente</strong><small>Pague o Pix e envie o comprovante para confirmar</small></span><span class="lembrete-pix-seta">${icone("seta")}</span></a>
      <button type="button" data-acao="pix-dispensar" aria-label="Dispensar aviso">×</button>
    </div>`;
  }
  /* ao reabrir o app (o iPhone reabre na tela inicial), volta direto para o pedido pendente */
  if (pixPendente() && rotaDoHash() === "inicio") history.replaceState(null, "", "#/confirmacao");

  /* ---------- Acompanhar o pedido e avisos no celular ---------- */
  const ehIphone = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const appInstalado = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const pushDisponivel = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!CASA.vapidPublica;
  const pedidoAtivo = (c) => !!(c && c.numero && Date.now() - (c.quando || 0) < 24 * 3600e3 && !["entregue", "cancelado"].includes(c.statusAtual));
  const AVISO_STATUS = {
    preparo: (c) => (c.pagamento === "pix" ? "Pagamento confirmado! Seu pedido está sendo preparado." : "Seu pedido começou a ser preparado!"),
    caminho: () => "Seu pedido saiu para entrega!",
    entregue: (c) => (c.modo === "entrega" ? "Pedido entregue. Bom apetite!" : "Pedido retirado. Obrigado!"),
    cancelado: () => "Seu pedido foi cancelado. Fale com a CreMarie no WhatsApp."
  };
  async function conferirPedido() {
    const c = estado.confirmacao;
    if (!pedidoAtivo(c) || document.hidden) return;
    try {
      const r = await Loja.acompanharPedido(c.numero, c.telefone);
      if (!r || !r.status || r.status === c.statusAtual) return;
      const mudou = !!c.statusAtual || r.status !== "recebido";
      c.statusAtual = r.status; guardarConfirmacao();
      if (mudou && AVISO_STATUS[r.status]) mostrarToast(AVISO_STATUS[r.status](c));
      if (!estado.ficha && !(document.activeElement && document.activeElement.matches("input, textarea"))) render();
    } catch (e) { /* sem internet: tenta de novo depois */ }
  }
  setInterval(conferirPedido, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) conferirPedido(); });
  async function ativarAvisos() {
    const c = estado.confirmacao;
    if (!c || !c.numero) return;
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") { mostrarToast("Tudo bem! Você ainda vê o andamento aqui no app."); c.avisos = "negado"; guardarConfirmacao(); render(); return; }
      const reg = await navigator.serviceWorker.ready;
      const chave = Uint8Array.from(atob(CASA.vapidPublica.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (CASA.vapidPublica.length % 4)) % 4)), (x) => x.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave }));
      const ok = await Loja.salvarInscricao(c.numero, c.telefone, sub.toJSON());
      if (ok === false) throw new Error("pedido");
      c.avisos = "ativo"; guardarConfirmacao(); render();
      mostrarToast("Pronto! Você vai receber os avisos do pedido no celular.");
    } catch (e) {
      mostrarToast("Não deu para ativar os avisos agora. Você ainda vê o andamento aqui no app.");
    }
  }
  function acompanhamento(c) {
    if (!c || !c.numero) return "";
    const st = c.statusAtual || "recebido";
    if (st === "cancelado") return `<section class="acomp acomp-cancelado"><h2>Pedido #${c.numero} cancelado</h2><p>Se tiver alguma dúvida, fale com a CreMarie pelo WhatsApp.</p></section>`;
    const passos = c.modo === "entrega"
      ? [["recebido", "Pedido recebido", "relogio"], ["preparo", "Em preparo", "estrela"], ["caminho", "Saiu para entrega", "entrega"], ["entregue", "Entregue", "check"]]
      : [["recebido", "Pedido recebido", "relogio"], ["preparo", "Em preparo", "estrela"], ["entregue", "Retirado", "balcao"]];
    const ordem = ["recebido", "preparo", "caminho", "entregue"];
    const atual = ordem.indexOf(st);
    let avisos = "";
    if (pedidoAtivo(c) && pushDisponivel()) {
      if (c.avisos === "ativo") avisos = `<p class="acomp-avisos ok">${icone("sino")} Avisos ativados: você recebe uma notificação a cada passo.</p>`;
      else if (ehIphone && !appInstalado()) avisos = `<p class="acomp-avisos">${icone("sino")} No iPhone, os avisos no celular funcionam com o app instalado na tela inicial. Aqui você acompanha tudo em tempo real.</p>`;
      else if (c.avisos !== "negado" && Notification.permission !== "denied") avisos = `<button class="btn btn-contorno btn-bloco acomp-botao" data-acao="ativar-avisos">${icone("sino")} Avisar no meu celular</button>`;
    }
    return `<section class="acomp" aria-label="Andamento do pedido">
      <div class="acomp-topo"><h2>Pedido #${c.numero}</h2>${pedidoAtivo(c) ? `<span class="acomp-vivo">ao vivo</span>` : ""}</div>
      <ol class="acomp-passos">${passos.map(([k, rot, ic]) => {
        const i = ordem.indexOf(k);
        const cls = i < atual || st === "entregue" ? "feito" : i === atual ? "atual" : "";
        return `<li class="${cls}"><span class="acomp-ic">${icone(cls === "feito" ? "check" : ic)}</span><span>${rot}</span></li>`;
      }).join("")}</ol>
      ${avisos}
    </section>`;
  }

  /* ---------- Ver a foto do perfil inteira (segurar, igual WhatsApp) ---------- */
  let visor = null, segurando = null, engolirClique = false;
  function abrirVisor(url, titulo) {
    if (visor) return;
    visor = document.createElement("div");
    visor.className = "visor-foto";
    visor.setAttribute("role", "dialog");
    visor.setAttribute("aria-label", titulo);
    visor.innerHTML = `<div class="visor-topo"><button type="button" data-visor-fechar aria-label="Fechar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><strong>${esc(titulo)}</strong></div><div class="visor-corpo"><img src="${esc(url)}" alt="${esc(titulo)}"></div>`;
    document.body.appendChild(visor);
    requestAnimationFrame(() => visor && visor.classList.add("on"));
    try { history.pushState({ visor: 1 }, "", location.href); } catch (e) { /* ok */ }
    visor.querySelector("[data-visor-fechar]").focus();
  }
  function fecharVisor(doHistorico) {
    if (!visor) return;
    const v = visor; visor = null;
    v.classList.remove("on");
    setTimeout(() => v.remove(), 230);
    if (!doHistorico && history.state && history.state.visor) history.back();
  }
  document.addEventListener("pointerdown", (ev) => {
    engolirClique = false;
    const alvo = ev.target.closest("[data-ver-foto]");
    if (!alvo) return;
    const x = ev.clientX, y = ev.clientY;
    segurando = { x, y, t: setTimeout(() => {
      segurando = null; engolirClique = true;
      try { if (navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate && navigator.vibrate(12); } catch (e) { /* ok */ }
      abrirVisor(alvo.dataset.verFoto, "Sua foto de perfil");
    }, 420) };
  });
  const soltar = () => { if (segurando) { clearTimeout(segurando.t); segurando = null; } };
  document.addEventListener("pointerup", soltar);
  document.addEventListener("pointercancel", soltar);
  document.addEventListener("pointermove", (ev) => { if (segurando && Math.hypot(ev.clientX - segurando.x, ev.clientY - segurando.y) > 10) soltar(); });
  document.addEventListener("contextmenu", (ev) => { if (ev.target.closest("[data-ver-foto]")) ev.preventDefault(); });
  /* o toque que abriu a foto não pode virar "trocar foto" */
  document.addEventListener("click", (ev) => {
    if (engolirClique) { engolirClique = false; ev.preventDefault(); ev.stopPropagation(); return; }
    if (visor && ev.target.closest(".visor-foto")) { ev.preventDefault(); ev.stopPropagation(); if (ev.target.closest("[data-visor-fechar]") || !ev.target.closest(".visor-corpo img")) fecharVisor(false); }
  }, true);
  addEventListener("popstate", () => fecharVisor(true));
  addEventListener("keydown", (ev) => { if (ev.key === "Escape" && visor) fecharVisor(false); });

  /* ---------- Entrada animada: some sozinha; um toque pula ---------- */
  (function () {
    const intro = document.getElementById("intro");
    if (!intro) return;
    if (!document.documentElement.classList.contains("com-intro")) { intro.remove(); return; }
    const tirar = () => { if (intro.isConnected) intro.remove(); };
    intro.addEventListener("click", () => { intro.classList.add("sai"); setTimeout(tirar, 320); });
    setTimeout(tirar, 2400);
  })();

  function mensagemComprovante(c) {
    const l = ["✅ *COMPROVANTE DO PIX*"];
    if (c.numero) l.push(`*Pedido #${c.numero}*`);
    l.push(`*Cliente:* ${c.nome}${c.telefone ? ` / *Telefone:* ${c.telefone}` : ""}`);
    if (c.itens && c.itens.length) l.push(`*Itens:* ${c.itens.join(", ")}`);
    l.push(c.modo === "entrega" ? `*Valor dos itens:* ${moeda(c.total)} (+ taxa de entrega)` : `*Valor:* ${moeda(c.total)}`);
    l.push(c.modo === "entrega" ? `*Entrega:* ${c.endereco}` : "*Retirada no balcão*");
    l.push("", "*Pix pago. Comprovante em anexo.*");
    return l.join("\n");
  }
  const jaConfirmado = (c) => !!(c && c.statusAtual && c.statusAtual !== "recebido");
  function caixaPix(c) {
    if (c.pagamento !== "pix" || !CASA.pix || jaConfirmado(c)) return "";
    return `<section class="pix-caixa" aria-label="Pagamento por Pix">
      <p class="pix-status ${c.comprovanteEnviado ? "ok" : ""}">${c.comprovanteEnviado ? "Comprovante enviado · aguarde a confirmação" : "Pagamento pendente · comprovante pendente"}</p>
      <div class="pix-topo"><span class="pix-marca" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2.5l4.2 4.2-2.6 2.6a2.3 2.3 0 0 0-3.2 0L7.8 6.7zM2.5 12l4.2-4.2 2.6 2.6a2.3 2.3 0 0 0 0 3.2l-2.6 2.6zm9.5 9.5l-4.2-4.2 2.6-2.6a2.3 2.3 0 0 0 3.2 0l2.6 2.6zm9.5-9.5l-4.2 4.2-2.6-2.6a2.3 2.3 0 0 0 0-3.2l2.6-2.6z" fill="currentColor"/></svg></span>
        <div><h2>Pague com Pix</h2><p>${c.modo === "entrega" ? `Itens: <strong>${moeda(c.total)}</strong> + taxa de entrega. Confirme o total no WhatsApp antes de pagar.` : `Valor: <strong>${moeda(c.total)}</strong>`}</p></div></div>
      <div class="pix-passo"><span class="pix-num">1</span><div class="pix-chave">
        <small>Chave Pix${CASA.pixNome ? ` · ${esc(CASA.pixNome)}` : ""}</small>
        <strong>${esc(CASA.pixExibicao || CASA.pix)}</strong>
        <button class="btn ${c.pixCopiado ? "btn-secundario" : "btn-primario"} btn-bloco" data-acao="copiar-pix">${c.pixCopiado ? `${icone("check")} Chave copiada` : "Copiar chave Pix"}</button>
      </div></div>
      ${c.pixCopiado ? `<div class="pix-passo pix-passo-2"><span class="pix-num">2</span><div>
        <p class="pix-dica">Pagou no app do seu banco? Envie o comprovante no WhatsApp da CreMarie. O número do pedido e seus dados já vão escritos: é só anexar o print pelo clipe e enviar.</p>
        <a class="btn btn-whats btn-bloco" href="${linkWhatsApp(mensagemComprovante(c))}" target="_blank" rel="noopener" data-acao="comprovante-enviado">${icone("whatsapp")} ${c.comprovanteEnviado ? "Enviar o comprovante de novo" : "Já paguei, enviar comprovante"}</a>
      </div></div>` : `<p class="pix-dica">Copie a chave, pague no app do seu banco e volte aqui para enviar o comprovante.</p>`}
    </section>`;
  }
  async function copiarPix() {
    let ok = false;
    try { await navigator.clipboard.writeText(CASA.pix); ok = true; } catch (e) {
      const campo = document.createElement("textarea");
      campo.value = CASA.pix; campo.setAttribute("readonly", ""); campo.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(campo); campo.select();
      try { ok = document.execCommand("copy"); } catch (e2) {}
      campo.remove();
    }
    mostrarToast(ok ? "Chave Pix copiada. Agora é só pagar no app do banco." : `Não deu para copiar. Chave: ${CASA.pix}`);
    if (estado.confirmacao) { estado.confirmacao.pixCopiado = true; guardarConfirmacao(); }
    render();
  }

  function vistaConfirmacao() {
    const confirmacao = jaConfirmado(estado.confirmacao) ? Object.assign({}, estado.confirmacao, { pixNoApp: false }) : estado.confirmacao;
    if (!confirmacao) {
      return `<header class="topo-pagina"><p class="olho">Pedido</p><h1>Nenhum pedido recente</h1></header>
      <div class="carrinho-vazio">
        <div class="vazio-arte">${arte("vazio", 2)}</div>
        <h2>Nada por aqui ainda</h2>
        <p>Quando você enviar um pedido, o resumo aparece nesta tela.</p>
        <a class="btn btn-primario" href="#/cardapio">Ver cardápio</a>
      </div>`;
    }
    return `<div class="confirmacao">
      <div class="confirmacao-icone ${confirmacao.pixNoApp && !confirmacao.comprovanteEnviado ? "pendente" : ""}">${icone(confirmacao.pixNoApp && !confirmacao.comprovanteEnviado ? "relogio" : "check")}</div>
      <p class="olho">Pedido enviado</p>
      <h1>${confirmacao.pixNoApp ? (confirmacao.comprovanteEnviado ? "Comprovante enviado!" : "Pedido pendente") : `Obrigado, ${esc(primeiroNome(confirmacao.nome))}!`}</h1>
      ${confirmacao.pixNoApp
        ? `<p>${confirmacao.comprovanteEnviado
            ? `Obrigado, ${esc(primeiroNome(confirmacao.nome))}! A CreMarie confere o Pix e confirma seu pedido${confirmacao.numero ? ` #${confirmacao.numero}` : ""} no WhatsApp.`
            : `Seu pedido${confirmacao.numero ? ` #${confirmacao.numero}` : ""} foi enviado ao WhatsApp da CreMarie. <strong>Para confirmar, pague o Pix e envie o comprovante no WhatsApp.</strong>`}</p>`
        : `<p>Seu pedido de <strong>${moeda(confirmacao.total)}</strong> foi aberto no WhatsApp da CreMarie. ${confirmacao.modo === "entrega" ? "A taxa de entrega será combinada no atendimento." : "A retirada é no balcão."}</p>`}
      ${caixaPix(confirmacao)}
      ${acompanhamento(confirmacao)}
      <div class="confirmacao-acoes">
        <a class="btn btn-primario" href="#/cardapio">Voltar ao cardápio</a>
        <a class="btn btn-contorno" href="${confirmacao.url}" target="_blank" rel="noopener">${icone("whatsapp")} ${confirmacao.pixNoApp ? "Ver o pedido no WhatsApp" : "Abrir o WhatsApp"}</a>
      </div>
      <p class="mini">Se a janela do WhatsApp não abriu, use o botão acima.</p>
      ${Conta.logado ? `<p class="mini nota-conquista">Quando este pedido for entregue, ele conta para as suas conquistas.</p>` : `<a class="convite-conquistas" href="#/conta"><span class="convite-selos">${Conquistas.selo(Conquistas.NIVEIS[0])}</span><span><strong>Ganhe selos a cada pedido</strong><small>Crie sua conta: cada pedido entregue conta para as suas conquistas, até os 100.</small></span></a>`}
    </div>`;
  }

  /* ---------------- ficha do item ---------------- */
  function calcularUnitario(produto, ficha) {
    let valor = produto.preco || 0;
    (produto.grupos || []).forEach((grupo) => {
      const indice = ficha.selecoes[grupo.id];
      if (indice == null) return;
      const opcao = grupo.opcoes[indice];
      if (opcao) valor += Number(opcao.preco) || 0;
    });
    ficha.adicionais.forEach((id) => {
      const adicional = ADICIONAIS.find((a) => a.id === id);
      if (adicional) valor += adicional.preco;
    });
    return valor;
  }

  function abrirFicha(id) {
    const produto = produtoPorId(id);
    if (!produto) return;
    estado.ficha = { produtoId: id, qtd: 1, selecoes: {}, adicionais: [], obs: "" };
    renderFicha(true);
    trocarPorFotoGrande();
    document.body.classList.add("sem-rolagem");
    try {
      history.pushState({ ficha: true }, "");
    } catch (erro) {
      /* sem histórico disponível: o botão fechar continua funcionando */
    }
    setTimeout(() => {
      const fechar = $(".ficha-fechar");
      if (fechar) fechar.focus({ preventScroll: true });
    }, 90);
  }

  function fecharFicha(usarHistorico = true) {
    if (!estado.ficha) return;
    estado.ficha = null;
    const raiz = $("#sheet-root");
    if (raiz) raiz.innerHTML = "";
    document.body.classList.remove("sem-rolagem");
    if (usarHistorico && history.state && history.state.ficha) history.back();
  }

  function renderFicha(animar = false) {
    const raiz = $("#sheet-root");
    const ficha = estado.ficha;
    if (!raiz) return;
    if (!ficha) {
      raiz.innerHTML = "";
      return;
    }
    const produto = produtoPorId(ficha.produtoId);
    if (!produto) {
      raiz.innerHTML = "";
      return;
    }
    const consultar = produto.preco == null;
    const categoria = categoriaDoProduto(produto);
    const grupos = (produto.grupos || [])
      .map(
        (grupo) => `<div class="ficha-grupo" data-grupo="${grupo.id}">
          <div class="ficha-grupo-topo">
            <h3>${esc(grupo.titulo)}</h3>
            <span class="ficha-obrig">${grupo.obrigatorio ? "Escolha 1" : "Opcional"}</span>
          </div>
          <div class="ficha-opcoes">
            ${grupo.opcoes
              .map(
                (opcao, indice) => `<label class="opcao ${ficha.selecoes[grupo.id] === indice ? "marcada" : ""}">
                  <input type="radio" name="grupo-${grupo.id}" value="${indice}" data-grupo-opt="${grupo.id}" ${ficha.selecoes[grupo.id] === indice ? "checked" : ""}>
                  <span class="opcao-marca" aria-hidden="true"></span>
                  <span class="opcao-nome">${esc(opcao.nome)}</span>
                  ${opcao.preco ? `<span class="opcao-preco">+ ${moeda(opcao.preco)}</span>` : ""}
                </label>`
              )
              .join("")}
          </div>
        </div>`
      )
      .join("");

    const adicionais = produto.adicionais
      ? `<div class="ficha-grupo">
          <div class="ficha-grupo-topo">
            <h3>Adicionais</h3>
            <span class="ficha-obrig">Opcional</span>
          </div>
          <div class="ficha-opcoes">
            ${ADICIONAIS.map(
              (adicional) => `<label class="opcao ${ficha.adicionais.includes(adicional.id) ? "marcada" : ""}">
                <input type="checkbox" value="${adicional.id}" data-adicional ${ficha.adicionais.includes(adicional.id) ? "checked" : ""}>
                <span class="opcao-marca quadrada" aria-hidden="true"></span>
                <span class="opcao-nome">${esc(adicional.nome)}</span>
                <span class="opcao-preco">+ ${moeda(adicional.preco)}</span>
              </label>`
            ).join("")}
          </div>
        </div>`
      : "";

    const unitario = calcularUnitario(produto, ficha);

    raiz.innerHTML = `<div class="ficha-backdrop" data-acao="fechar-item"></div>
    <section class="ficha ${animar ? "animar" : ""}" role="dialog" aria-modal="true" aria-labelledby="ficha-titulo">
      <div class="ficha-arte ${produto.foto ? "com-foto" : "sem-foto"}">
        ${produto.foto ? `<img class="ficha-fundo" src="${esc(mini(produto.foto))}" alt="" aria-hidden="true">` : ""}
        ${produto.foto ? `<img class="midia-foto" src="${esc(mini(produto.foto))}" data-foto-grande="${esc(produto.foto)}" alt="">` : `<img class="ficha-logo" src="assets/logo-faixa.webp" alt="">`}
        <button class="ficha-fechar" data-acao="fechar-item" aria-label="Fechar">${icone("fechar")}</button>
        <span class="ficha-cat">${esc(categoria.nome)}</span>
      </div>
      <div class="ficha-corpo">
        <h2 class="ficha-titulo" id="ficha-titulo">${esc(produto.nome)}</h2>
        <p class="ficha-desc">${esc(produto.detalhes || produto.desc)}</p>
        <p class="ficha-preco ${consultar ? "consultar" : ""}" id="ficha-preco">${consultar ? esc(produto.nota || "Consultar") : moeda(unitario)}</p>
        ${seloEstoque(produto)}
        ${grupos}
        ${adicionais}
        <label class="campo ficha-obs">
          <span class="campo-rotulo">Observação <small>(opcional)</small></span>
          <textarea maxlength="140" data-ficha-obs placeholder="Ex.: sem canudo, sem açúcar...">${esc(ficha.obs)}</textarea>
          <span class="contador" id="contador-obs">${ficha.obs.length}/140</span>
        </label>
      </div>
      <footer class="ficha-rodape">
        ${
          Loja.esgotado(produto)
            ? `<button class="btn btn-contorno btn-bloco" disabled>Esgotado</button>`
            : consultar
            ? `<button class="btn btn-whats btn-bloco" data-acao="consultar-ficha">${icone("whatsapp")} Consultar no WhatsApp</button>`
            : `<div class="stepper">
                <button data-acao="ficha-menos" aria-label="Diminuir quantidade" ${ficha.qtd <= 1 ? "disabled" : ""}>${icone("menos")}</button>
                <span id="ficha-qtd">${ficha.qtd}</span>
                <button data-acao="ficha-mais" aria-label="Aumentar quantidade">${icone("mais")}</button>
              </div>
              <button class="btn btn-primario ficha-add" data-acao="adicionar-carrinho"><span>Adicionar</span> <span id="ficha-total">${moeda(unitario * ficha.qtd)}</span></button>`
        }
      </footer>
    </section>`;
  }

  function atualizarTotalFicha() {
    const ficha = estado.ficha;
    if (!ficha) return;
    const produto = produtoPorId(ficha.produtoId);
    if (!produto) return;
    const unitario = calcularUnitario(produto, ficha);
    const total = $("#ficha-total");
    if (total) total.textContent = moeda(unitario * ficha.qtd);
    const preco = $("#ficha-preco");
    if (preco && produto.preco != null) preco.textContent = moeda(unitario);
  }

  function atualizarQtdFicha() {
    const ficha = estado.ficha;
    if (!ficha) return;
    const qtd = $("#ficha-qtd");
    if (qtd) qtd.textContent = ficha.qtd;
    const menos = $("[data-acao='ficha-menos']");
    if (menos) menos.disabled = ficha.qtd <= 1;
    atualizarTotalFicha();
  }

  function adicionarFichaAoCarrinho() {
    const ficha = estado.ficha;
    if (!ficha) return;
    const produto = produtoPorId(ficha.produtoId);
    if (!produto) return;
    if (produto.preco == null) {
      consultarFicha();
      return;
    }
    if (!cabeNoEstoque(produto, ficha.qtd)) return;
    const faltando = (produto.grupos || []).filter(
      (grupo) => grupo.obrigatorio && ficha.selecoes[grupo.id] == null
    );
    if (faltando.length) {
      faltando.forEach((grupo) => {
        const el = $(`[data-grupo="${grupo.id}"]`);
        if (el) el.classList.add("grupo-erro");
      });
      mostrarToast("Escolha as opções obrigatórias.");
      const primeiro = $(`[data-grupo="${faltando[0].id}"]`);
      if (primeiro) primeiro.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const opcoes = [];
    (produto.grupos || []).forEach((grupo) => {
      const indice = ficha.selecoes[grupo.id];
      if (indice == null) return;
      opcoes.push({ rotulo: grupo.rotulo, escolha: grupo.opcoes[indice].nome });
    });
    const adicionais = ficha.adicionais.map((id) => {
      const adicional = ADICIONAIS.find((a) => a.id === id);
      return { nome: adicional.nome, preco: adicional.preco };
    });

    estado.carrinho.push({
      uid: uid(),
      produtoId: produto.id,
      nome: produto.nome,
      cat: produto.cat,
      arte: produto.arte || categoriaDoProduto(produto).arte,
      foto: produto.foto || null,
      qtd: ficha.qtd,
      unit: calcularUnitario(produto, ficha),
      opcoes,
      adicionais,
      obs: ficha.obs.trim()
    });
    salvarCarrinho();
    fecharFicha(true);
    renderNav();
    renderBarraCarrinho();
    mostrarToast("Adicionado ao carrinho.");
  }

  function consultarFicha() {
    const ficha = estado.ficha;
    if (!ficha) return;
    const produto = produtoPorId(ficha.produtoId);
    if (!produto) return;
    const escolhas = (produto.grupos || [])
      .map((grupo) => {
        const indice = ficha.selecoes[grupo.id];
        return indice != null ? `${grupo.rotulo}: ${grupo.opcoes[indice].nome}` : null;
      })
      .filter(Boolean);
    const detalhe = escolhas.length ? ` (${escolhas.join(" · ")})` : "";
    const mensagem =
      produto.preco == null
        ? `Olá! Gostaria de consultar o valor de ${produto.nome}${detalhe} na CreMarie Caffè e Gastronomia.`
        : `Olá! Gostaria de fazer um pedido de ${produto.nome}${detalhe} na CreMarie Caffè e Gastronomia.`;
    abrirWhatsApp(mensagem);
  }

  /* ---------------- eventos ---------------- */
  document.addEventListener("click", (evento) => {
    const alvo = evento.target.closest("[data-acao]");
    if (!alvo) return;
    const acao = alvo.dataset.acao;
    switch (acao) {
      case "abrir-item":
        abrirFicha(alvo.dataset.id);
        break;
      case "fechar-item":
        fecharFicha(true);
        break;
      case "ficha-menos":
        if (estado.ficha && estado.ficha.qtd > 1) {
          estado.ficha.qtd -= 1;
          atualizarQtdFicha();
        }
        break;
      case "ficha-mais":
        if (estado.ficha) {
          estado.ficha.qtd += 1;
          atualizarQtdFicha();
        }
        break;
      case "adicionar-carrinho":
        adicionarFichaAoCarrinho();
        break;
      case "consultar-ficha":
        consultarFicha();
        break;
      case "filtrar-categoria":
        estado.filtroCategoria = alvo.dataset.valor;
        atualizarLista();
        break;
      case "filtrar-preco":
        estado.filtroPreco = alvo.dataset.valor;
        atualizarLista();
        break;
      case "limpar-busca": {
        estado.busca = "";
        const campo = $("#busca-cardapio");
        if (campo) campo.value = "";
        atualizarLista();
        break;
      }
      case "limpar-filtros":
        estado.busca = "";
        estado.filtroCategoria = "todas";
        estado.filtroPreco = "todos";
        render();
        break;
      case "conta-modo":
        contaEstado.modo = alvo.dataset.modo; contaEstado.erro = ""; render();
        break;
      case "conta-editar": contaEstado.editando = true; contaEstado.erro = ""; render(); break;
      case "conta-editar-fechar": contaEstado.editando = false; contaEstado.erro = ""; contaEstado.rascunho = null; render(); break;
      case "conta-escolher":
        contaEstado.escolhendo = !contaEstado.escolhendo; render();
        break;
      case "conta-icone":
        Conta.salvarPerfil({ avatar: `icone:${alvo.dataset.icone}` })
          .then(() => { contaEstado.escolhendo = false; render(); mostrarToast("Ícone atualizado."); })
          .catch((e) => mostrarToast(e.message));
        break;
      case "ativar-avisos":
        ativarAvisos();
        break;
      case "copiar-pix":
        copiarPix();
        break;
      case "pix-dispensar":
        if (estado.confirmacao) { estado.confirmacao.dispensado = true; guardarConfirmacao(); render(); }
        break;
      case "comprovante-enviado":
        if (estado.confirmacao) { estado.confirmacao.comprovanteEnviado = true; guardarConfirmacao(); setTimeout(render, 600); }
        break;
      case "conta-sair":
        Conta.sair(); contaEstado.pedidos = null; contaEstado.escolhendo = false; contaEstado.modo = "entrar";
        render(); mostrarToast("Você saiu da conta.");
        break;
      case "conta-excluir": contaEstado.excluir = true; render(); break;
      case "conta-excluir-nao": contaEstado.excluir = false; render(); break;
      case "conta-excluir-sim":
        Conta.excluir()
          .then(() => { contaEstado.excluir = false; contaEstado.pedidos = null; render(); mostrarToast("Sua conta foi excluída."); })
          .catch((e) => mostrarToast(e.message));
        break;
      case "aceitar-aviso": {
        try { localStorage.setItem(K_AVISO, "1"); } catch (e) { /* sem armazenamento */ }
        const av = $("#aviso-privacidade"); if (av) av.remove();
        document.body.classList.remove("com-aviso");
        break;
      }
      case "apagar-dados-locais":
        [CHAVES.carrinho, CHAVES.cliente, CHAVES.modo, "cremarie.aparelho", "cremarie.visita-dia", "cremarie.instalacao"].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* ok */ } });
        estado.carrinho = [];
        estado.cliente = { nome: "", telefone: "", endereco: "", numero: "", bairro: "", referencia: "" };
        render();
        mostrarToast("Pronto: carrinho e dados de entrega apagados deste aparelho.");
        break;
      case "ir-ancora": {
        evento.preventDefault();
        const el = document.getElementById(alvo.dataset.alvo);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      }
      case "ver-categoria":
        evento.preventDefault();
        estado.filtroCategoria = "todas";
        estado.filtroPreco = "todos";
        estado.busca = "";
        estado.irPara = (secaoDe(alvo.dataset.cat) || SECOES[0]).id;
        if (estado.rota === "cardapio") { irParaSecao(estado.irPara); estado.irPara = null; } else ir("cardapio");
        break;
      case "ir-secao":
        irParaSecao(alvo.dataset.secao);
        break;
      case "focar-busca":
        evento.preventDefault();
        estado.focarBusca = true;
        ir("cardapio");
        break;
      case "cart-mais":
        alterarQtdCarrinho(alvo.dataset.uid, 1);
        break;
      case "cart-menos":
        alterarQtdCarrinho(alvo.dataset.uid, -1);
        break;
      case "cart-remover":
        removerDoCarrinho(alvo.dataset.uid);
        break;
      case "limpar-carrinho":
        estado.limparConfirmando = true;
        render();
        break;
      case "limpar-confirmar":
        estado.carrinho = [];
        estado.limparConfirmando = false;
        salvarCarrinho();
        render();
        mostrarToast("Carrinho esvaziado.");
        break;
      case "limpar-cancelar":
        estado.limparConfirmando = false;
        render();
        break;
      case "continuar":
        if (estado.carrinho.length) ir("finalizar");
        break;
      case "voltar-carrinho":
        ir("carrinho");
        break;
      case "modo":
        estado.modo = alvo.dataset.modo === "entrega" ? "entrega" : "retirada";
        salvarStorage(CHAVES.modo, estado.modo);
        render();
        break;
      case "pagamento":
        estado.pagamento = alvo.dataset.pag;
        render();
        break;
      case "enviar-pedido":
        enviarPedido();
        break;
      case "consultar-encomenda":
        consultarEncomenda();
        break;
      default:
        break;
    }
  });

  document.addEventListener("input", (evento) => {
    const el = evento.target;
    if (el.id === "busca-cardapio") {
      estado.busca = el.value;
      atualizarLista();
      return;
    }
    if (el.dataset.cartNote) {
      const item = estado.carrinho.find((i) => i.uid === el.dataset.cartNote);
      if (item) {
        item.obs = el.value.slice(0, 140);
        salvarCarrinho();
      }
      return;
    }
    if (el.dataset.campo) {
      const campo = el.dataset.campo;
      if (campo === "telefone") {
        el.value = mascaraTelefone(el.value);
        estado.cliente.telefone = el.value;
      } else {
        estado.cliente[campo] = el.value;
      }
      salvarCliente();
      if (estado.erros[campo]) {
        delete estado.erros[campo];
        el.classList.remove("invalido");
        const aviso = el.closest(".campo") ? el.closest(".campo").querySelector(".msg-erro") : null;
        if (aviso) aviso.remove();
      }
      return;
    }
    if (el.id === "troco") {
      el.value = mascaraValor(el.value);
      estado.troco = el.value;
      if (estado.erros.troco) {
        delete estado.erros.troco;
        el.classList.remove("invalido");
        const aviso = el.closest(".campo") ? el.closest(".campo").querySelector(".msg-erro") : null;
        if (aviso) aviso.remove();
      }
      return;
    }
    if (el.id === "checkout-obs") {
      estado.observacoes = el.value.slice(0, 300);
      return;
    }
    if (el.matches("[data-ficha-obs]") && estado.ficha) {
      estado.ficha.obs = el.value.slice(0, 140);
      const contador = $("#contador-obs");
      if (contador) contador.textContent = `${estado.ficha.obs.length}/140`;
    }
  });

  /* formulários da conta */
  document.addEventListener("submit", (evento) => {
    const form = evento.target.closest("[data-form]");
    if (!form) return;
    evento.preventDefault();
    contaEnviar(form.dataset.form === "conta" ? "conta" : "dados");
  });
  /* foto da galeria para o perfil */
  document.addEventListener("change", async (evento) => {
    if (evento.target.id !== "conta-arquivo") return;
    const arquivo = evento.target.files && evento.target.files[0];
    if (!arquivo) return;
    try {
      mostrarToast("Enviando sua foto...");
      await Conta.enviarFoto(await Conta.prepararFoto(arquivo));
      contaEstado.escolhendo = false;
      render();
      mostrarToast("Foto atualizada.");
    } catch (e) { mostrarToast(e.message); }
  });
  /* Item aberto: mostra na hora a miniatura (já está na memória) e troca pela
     foto grande assim que ela chega. Ao encostar o dedo no item, a foto grande
     já começa a baixar, antes mesmo de a ficha abrir. */
  const fotosGrandes = new Map();
  function baixarFotoGrande(url) {
    if (!url || fotosGrandes.has(url)) return fotosGrandes.get(url);
    const im = new Image();
    im.src = url;
    const pronta = (im.decode ? im.decode() : Promise.resolve()).then(() => url).catch(() => url);
    fotosGrandes.set(url, pronta);
    return pronta;
  }
  function trocarPorFotoGrande() {
    const img = document.querySelector(".ficha img[data-foto-grande]");
    if (!img) return;
    const url = img.dataset.fotoGrande;
    if (url === img.getAttribute("src")) return;
    baixarFotoGrande(url).then((u) => { if (img.isConnected) img.src = u; });
  }
  document.addEventListener("pointerdown", (evento) => {
    const card = evento.target.closest && evento.target.closest('[data-acao="abrir-item"]');
    if (!card) return;
    const p = produtoPorId(card.dataset.id);
    if (p && p.foto) baixarFotoGrande(p.foto);
  }, { passive: true });

  /* opção opcional (ex.: gelo e limão): tocar de novo desmarca */
  document.addEventListener("click", (evento) => {
    const el = evento.target;
    if (!el.matches || !el.matches("input[data-grupo-opt]") || !estado.ficha) return;
    const gid = el.dataset.grupoOpt;
    const produto = produtoPorId(estado.ficha.produtoId || estado.ficha.id);
    const grupo = produto && (produto.grupos || []).find((g) => g.id === gid);
    if (!grupo || grupo.obrigatorio || estado.ficha.selecoes[gid] !== Number(el.value)) return;
    el.checked = false;
    delete estado.ficha.selecoes[gid];
    const rotulo = el.closest(".opcao");
    if (rotulo) rotulo.classList.remove("marcada");
    atualizarTotalFicha();
  });
  document.addEventListener("change", (evento) => {
    const el = evento.target;
    if (el.matches("[data-grupo-opt]") && estado.ficha) {
      estado.ficha.selecoes[el.dataset.grupoOpt] = Number(el.value);
      $$(`input[name="${el.name}"]`).forEach((input) => {
        const rotulo = input.closest(".opcao");
        if (rotulo) rotulo.classList.toggle("marcada", input.checked);
      });
      const grupo = el.closest(".ficha-grupo");
      if (grupo) grupo.classList.remove("grupo-erro");
      atualizarTotalFicha();
      return;
    }
    if (el.matches("[data-adicional]") && estado.ficha) {
      const id = el.value;
      const lista = estado.ficha.adicionais;
      const posicao = lista.indexOf(id);
      if (el.checked && posicao < 0) lista.push(id);
      if (!el.checked && posicao >= 0) lista.splice(posicao, 1);
      const rotulo = el.closest(".opcao");
      if (rotulo) rotulo.classList.toggle("marcada", el.checked);
      atualizarTotalFicha();
      return;
    }
    if (el.matches("[data-troco-toggle]")) {
      estado.trocoAtivo = el.checked;
      if (!el.checked) estado.troco = "";
      render();
    }
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && estado.ficha) {
      fecharFicha(true);
      return;
    }
    if (
      (evento.key === "Enter" || evento.key === " ") &&
      evento.target.matches(".item-card[data-id]")
    ) {
      evento.preventDefault();
      abrirFicha(evento.target.dataset.id);
    }
  });

  window.addEventListener("popstate", () => {
    if (estado.ficha) fecharFicha(false);
  });

  if (Conta.logado) { preencherComConta(); aoAbrirConta(); }
  (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(aquecerImagens);

  window.addEventListener("hashchange", () => {
    fecharFicha(false);
    render();
    window.scrollTo(0, 0);
  });

  window.CreMarie = {
    esc, moeda, normalizar, valorEmReais, icone, render,
    toast: mostrarToast,
    rota: rotaDoHash,
    linkTel: (t) => { const n = String(t).replace(/\D/g, ""); return `<a href="https://wa.me/${n.length > 11 ? n : "55" + n}" target="_blank" rel="noopener">${esc(mascaraTelefone(n))}</a>`; }
  };

  /* ---------------- início ---------------- */
  render();
  atualizarLoja();
  setTimeout(contarVisita, 2500);
  let ultimaChecagem = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    atualizarLoja();
    if (Conta.logado && Date.now() - ultimaChecagem > 60000) { ultimaChecagem = Date.now(); aoAbrirConta(); }
  });

  if ("serviceWorker" in navigator) {
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    if (location.protocol === "https:" || local) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {
          /* sem service worker o app continua funcionando normalmente */
        });
      });
    }
  }
})();
