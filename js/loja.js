/* Conexão com o banco (Supabase). A chave abaixo é pública: quem protege os dados
   são as regras do banco (supabase/schema.sql). */
const Loja = (() => {
  const URL_BASE = "https://ofyteaukssyyvlyouwsq.supabase.co";
  const CHAVE = "sb_publishable_E0PZgGGSvYMMlUE9fSyIkg_fsKXcmCT";
  const K_SESSAO = "cremarie.sessao.v1";
  const K_CATALOGO = "cremarie.catalogo.v1";
  const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const gravar = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } };
  const PADRAO = PRODUTOS.slice();
  let sessao = ler(K_SESSAO);
  let modo = "auto";
  let online = false; // o banco já tem cardápio

  async function pedir(caminho, { metodo = "GET", corpo, token, extra = {}, bruto } = {}) {
    const headers = Object.assign({ apikey: CHAVE }, extra);
    if (token) headers.Authorization = `Bearer ${token}`;
    if (corpo !== undefined && !bruto) headers["Content-Type"] = "application/json";
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), bruto ? 40000 : 12000);
    try {
      const r = await fetch(URL_BASE + caminho, { method: metodo, headers, cache: "no-store", signal: controle.signal, body: corpo === undefined ? undefined : bruto ? corpo : JSON.stringify(corpo) });
      const texto = await r.text();
      let dados = null;
      try { dados = texto ? JSON.parse(texto) : null; } catch (e) { /* resposta não JSON */ }
      if (!r.ok) {
        const erro = new Error((dados && (dados.message || dados.msg || dados.error_description)) || `Erro ${r.status}`);
        erro.status = r.status;
        erro.codigo = dados && (dados.code || dados.error_code);
        throw erro;
      }
      return dados;
    } finally { clearTimeout(prazo); }
  }

  /* ---- sessão do proprietário ---- */
  function guardar(s) {
    sessao = s && { access: s.access_token, refresh: s.refresh_token, email: s.user.email, vence: Date.now() + (s.expires_in - 60) * 1000 };
    gravar(K_SESSAO, sessao);
  }
  let renovando = null;
  async function token() {
    if (!sessao) throw Object.assign(new Error("Entre novamente."), { status: 401 });
    if (Date.now() > sessao.vence) {
      renovando = renovando || pedir("/auth/v1/token?grant_type=refresh_token", { metodo: "POST", corpo: { refresh_token: sessao.refresh } })
        .then(guardar)
        .catch((e) => { if (e.status >= 400 && e.status < 500) guardar(null); throw e; })
        .finally(() => { renovando = null; });
      await renovando;
    }
    return sessao.access;
  }
  const privado = async (caminho, op = {}) => pedir(caminho, Object.assign({}, op, { token: await token() }));
  const rpc = (nome, corpo) => privado(`/rest/v1/rpc/${nome}`, { metodo: "POST", corpo });
  async function entrar(email, password) {
    guardar(await pedir("/auth/v1/token?grant_type=password", { metodo: "POST", corpo: { email, password } }));
    if (!(await rpc("sou_dono", {}))) { guardar(null); throw new Error("Esta conta não é do proprietário."); }
  }
  function sair() {
    const t = sessao && sessao.access;
    guardar(null);
    if (t) pedir("/auth/v1/logout?scope=local", { metodo: "POST", token: t }).catch(() => {});
  }
  async function trocarSenha(atual, nova) {
    await entrar(sessao.email, atual);
    await privado("/auth/v1/user", { metodo: "PUT", corpo: { password: nova, current_password: atual } });
  }

  /* ---- cardápio ---- */
  /* Sem foto enviada pelo dono, usa a foto padrão do item (fotos do Instagram da casa). */
  const fotoPadrao = (id) => { const d = PADRAO.find((x) => x.id === id); return d ? d.foto || null : null; };
  const doBanco = (p) => Object.assign({}, p, { preco: p.preco == null ? null : Number(p.preco), desc: p.descricao, grupos: p.grupos || [], foto: p.foto === "" ? null : (p.foto || fotoPadrao(p.id)) });
  function paraBanco(p, ordem) {
    return { id: p.id, cat: p.cat, nome: p.nome, preco: p.preco == null ? null : p.preco, descricao: p.desc || "", detalhes: p.detalhes || null, nota: p.nota || null, foto: p.foto || null, grupos: p.grupos || [], adicionais: !!p.adicionais, ordem };
  }
  function aplicar(lista, loja) {
    online = lista.length > 0;
    modo = (loja && loja.modo) || "auto";
    if (loja && loja.horarios) Horario.aplicar(loja.horarios);
    if (online) PRODUTOS.splice(0, PRODUTOS.length, ...lista.filter((p) => p.ativo !== false).map(doBanco));
    else PRODUTOS.splice(0, PRODUTOS.length, ...PADRAO);
  }
  async function carregar() {
    const [lista, loja] = await Promise.all([pedir("/rest/v1/produtos?select=*&ativo=eq.true&order=ordem,nome"), pedir("/rest/v1/loja?select=*")]);
    aplicar(lista, loja[0]);
    gravar(K_CATALOGO, { lista, loja: loja[0] });
  }
  const salvo = ler(K_CATALOGO);
  if (salvo && Array.isArray(salvo.lista)) { aplicar(salvo.lista, salvo.loja); modo = "auto"; }

  return {
    carregar, entrar, sair, trocarSenha, privado, rpc, paraBanco, PADRAO, pedir, URL_BASE,
    get logado() { return !!sessao; },
    get email() { return sessao ? sessao.email : ""; },
    get modo() { return modo; },
    set modo(v) { modo = v; },
    get online() { return online; },
    esgotado: (p) => !!p && p.estoque != null && p.estoque <= 0,
    /* contagem anônima: só o tipo e um código aleatório do aparelho */
    acompanharPedido: (numero, telefone) => pedir("/rest/v1/rpc/acompanhar_pedido", { metodo: "POST", corpo: { p_numero: numero, p_telefone: telefone } }),
    salvarInscricao: (numero, telefone, sub) => pedir("/rest/v1/rpc/salvar_inscricao", { metodo: "POST", corpo: { p_numero: numero, p_telefone: telefone, p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth } }),
    registrarVisita: (tipo, aparelho) => pedir("/rest/v1/rpc/registrar_visita", { metodo: "POST", corpo: { p_tipo: tipo, p_aparelho: aparelho } }),
    criarPedido: (p, tokenCliente) => pedir("/rest/v1/rpc/criar_pedido", { metodo: "POST", corpo: { p }, token: tokenCliente }),
    async enviarFoto(blob, nome) {
      await pedir(`/storage/v1/object/fotos/${nome}`, { metodo: "POST", corpo: blob, bruto: true, token: await token(), extra: { "Content-Type": "image/jpeg" } });
      return `${URL_BASE}/storage/v1/object/public/fotos/${nome}`;
    }
  };
})();
