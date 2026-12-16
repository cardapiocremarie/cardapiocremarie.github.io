/* Conta do cliente: cadastro, login, perfil (nome, contato, endereço e foto ou
   ícone), "Meus pedidos" e exclusão da conta. A sessão do cliente fica separada
   da sessão do dono. Quem protege os dados são as regras do banco
   (supabase/contas.sql): cada conta só lê e altera o que é dela. */
const Conta = (() => {
  const K_SESSAO = "cremarie.conta.v1";
  const K_PERFIL = "cremarie.conta-perfil.v1";
  const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const gravar = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } };
  let sessao = ler(K_SESSAO);
  let perfil = sessao ? ler(K_PERFIL) : null;

  function guardar(s) {
    sessao = s && s.access_token ? { access: s.access_token, refresh: s.refresh_token, id: s.user.id, email: s.user.email, vence: Date.now() + (s.expires_in - 60) * 1000 } : null;
    gravar(K_SESSAO, sessao);
    if (!sessao) { perfil = null; gravar(K_PERFIL, null); }
  }
  let renovando = null;
  async function token() {
    if (!sessao) throw Object.assign(new Error("Entre na sua conta."), { status: 401 });
    if (Date.now() > sessao.vence) {
      renovando = renovando || Loja.pedir("/auth/v1/token?grant_type=refresh_token", { metodo: "POST", corpo: { refresh_token: sessao.refresh } })
        .then(guardar)
        .catch((e) => { if (e.status >= 400 && e.status < 500) guardar(null); throw e; })
        .finally(() => { renovando = null; });
      await renovando;
    }
    return sessao.access;
  }
  const privado = async (caminho, op = {}) => Loja.pedir(caminho, Object.assign({}, op, { token: await token() }));

  /* mensagens do servidor em português claro */
  function traduzir(e) {
    const m = String((e && e.message) || "");
    if (/already registered|already exists/i.test(m)) return "Já existe uma conta com esse e-mail. Toque em Entrar.";
    if (/invalid login|invalid credentials/i.test(m)) return "E-mail ou senha incorretos.";
    if (/password.*(6|characters|short|weak)/i.test(m)) return "A senha precisa ter pelo menos 6 caracteres.";
    if (/email.*invalid|invalid.*email|unable to validate email/i.test(m)) return "Confira o e-mail digitado.";
    if (/rate|too many|security purposes/i.test(m)) return "Muitas tentativas. Espere um minuto e tente de novo.";
    if (/signups not allowed|signup.*disabled/i.test(m)) return "O cadastro está desligado no momento.";
    if (e && e.name === "AbortError") return "A conexão demorou. Tente de novo.";
    return m || "Não deu certo. Tente de novo.";
  }
  const comErroClaro = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { throw new Error(traduzir(e)); } };

  async function carregarPerfil() {
    const lista = await privado(`/rest/v1/clientes?select=*&user_id=eq.${sessao.id}`);
    perfil = lista && lista[0] ? lista[0] : await salvarPerfil({});
    gravar(K_PERFIL, perfil);
    return perfil;
  }
  async function salvarPerfil(campos) {
    const corpo = Object.assign({ user_id: sessao.id }, campos, { atualizado_em: new Date().toISOString() });
    const r = await privado("/rest/v1/clientes?on_conflict=user_id", {
      metodo: "POST", corpo, extra: { Prefer: "resolution=merge-duplicates,return=representation" }
    });
    perfil = r && r[0] ? r[0] : Object.assign({}, perfil, campos);
    gravar(K_PERFIL, perfil);
    return perfil;
  }
  async function cadastrar(nome, email, senha) {
    const r = await Loja.pedir("/auth/v1/signup", { metodo: "POST", corpo: { email, password: senha, data: { nome } } });
    if (!r || !r.access_token) throw new Error("Conta criada. Agora entre com seu e-mail e senha.");
    guardar(r);
    await salvarPerfil({ nome: nome.slice(0, 80) });
  }
  async function entrar(email, senha) {
    guardar(await Loja.pedir("/auth/v1/token?grant_type=password", { metodo: "POST", corpo: { email, password: senha } }));
    await carregarPerfil();
  }
  function sair() {
    const t = sessao && sessao.access;
    guardar(null);
    if (t) Loja.pedir("/auth/v1/logout?scope=local", { metodo: "POST", token: t }).catch(() => {});
  }
  /* foto: um arquivo por conta (avatar.jpg), trocado no lugar; o ?v= evita a foto antiga em cache */
  async function enviarFoto(blob) {
    const caminho = `${sessao.id}/avatar.jpg`;
    await privado(`/storage/v1/object/avatares/${caminho}`, { metodo: "POST", corpo: blob, bruto: true, extra: { "Content-Type": "image/jpeg", "x-upsert": "true" } });
    return salvarPerfil({ avatar: `${Loja.URL_BASE}/storage/v1/object/public/avatares/${caminho}?v=${Date.now()}` });
  }
  /* quantos pedidos da conta já foram entregues: base das conquistas */
  const contarPedidos = async () => ((await privado(`/rest/v1/pedidos?select=numero&user_id=eq.${sessao.id}&status=eq.entregue&limit=1000`)) || []).length;
  const meusPedidos = () => privado(`/rest/v1/pedidos?select=numero,criado_em,itens,total,status,modo&user_id=eq.${sessao.id}&order=criado_em.desc&limit=20`);
  async function excluir() {
    await privado(`/storage/v1/object/avatares/${sessao.id}/avatar.jpg`, { metodo: "DELETE" }).catch(() => {});
    await privado("/rest/v1/rpc/excluir_minha_conta", { metodo: "POST", corpo: {} });
    guardar(null);
  }

  /* reduz a foto escolhida para 720x720 (recorte no centro), em JPEG: nítida ao abrir a foto inteira */
  async function prepararFoto(arquivo) {
    if (!arquivo || !/^image\//.test(arquivo.type)) throw new Error("Escolha um arquivo de imagem.");
    if (arquivo.size > 15 * 1024 * 1024) throw new Error("Essa foto é muito grande. Escolha outra.");
    const img = await createImageBitmap(arquivo);
    const lado = Math.min(img.width, img.height);
    const tela = document.createElement("canvas");
    const tam = Math.min(720, lado);
    tela.width = tela.height = tam;
    tela.getContext("2d").drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, tam, tam);
    return new Promise((ok, falha) => tela.toBlob((b) => (b ? ok(b) : falha(new Error("Não foi possível ler a foto."))), "image/jpeg", 0.84));
  }

  return {
    get logado() { return !!sessao; },
    get email() { return sessao ? sessao.email : ""; },
    get id() { return sessao ? sessao.id : ""; },
    get perfil() { return perfil; },
    token,
    cadastrar: comErroClaro(cadastrar),
    entrar: comErroClaro(entrar),
    sair,
    carregarPerfil: comErroClaro(carregarPerfil),
    salvarPerfil: comErroClaro(salvarPerfil),
    enviarFoto: comErroClaro(enviarFoto),
    meusPedidos: comErroClaro(meusPedidos),
    contarPedidos: comErroClaro(contarPedidos),
    excluir: comErroClaro(excluir),
    prepararFoto
  };
})();

/* Ícones de perfil (desenhos próprios). Cores: azul-petróleo, turquesa da logo e azul. */
const AVATARES = {
  xicara: { nome: "Xícara", fundo: "#2bb8c2", tinta: "#00191b", svg: '<path d="M14 22h22v8a11 11 0 0 1-22 0z"/><path d="M36 24h3a4 4 0 0 1 0 8h-3" fill="none" stroke="currentColor" stroke-width="3"/><path d="M19 13c0-3 3-3 3-6M26 13c0-3 3-3 3-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><rect x="11" y="40" width="28" height="3" rx="1.5"/>' },
  sorvete: { nome: "Sorvete", fundo: "#3f8fe6", tinta: "#fff", svg: '<circle cx="25" cy="17" r="9"/><path d="M16 21h18l-9 22z" opacity=".75"/>' },
  cupcake: { nome: "Cupcake", fundo: "#123e70", tinta: "#9cc5ec", svg: '<path d="M14 26h22l-3 16H17z" opacity=".8"/><path d="M12 26a13 9 0 0 1 26 0z"/><circle cx="25" cy="13" r="3"/>' },
  croissant: { nome: "Croissant", fundo: "#1f2229", tinta: "#2bb8c2", svg: '<path d="M6 32C10 14 40 14 44 32c-5 2-9-2-12-2-2 4-12 4-14 0-3 0-7 4-12 2z"/><path d="M19 19l3 11M25 17v13M31 19l-3 11" fill="none" stroke="#1f2229" stroke-width="2.2" stroke-linecap="round"/>' },
  milkshake: { nome: "Milk shake", fundo: "#2bb8c2", tinta: "#00191b", svg: '<path d="M16 18h18l-3 25H19z"/><path d="M14 14h22v4H14z"/><path d="M28 14l4-9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>' },
  donut: { nome: "Donut", fundo: "#3f8fe6", tinta: "#fff", svg: '<circle cx="25" cy="25" r="15"/><circle cx="25" cy="25" r="5" fill="#3f8fe6"/>' },
  coracao: { nome: "Coração", fundo: "#123e70", tinta: "#2bb8c2", svg: '<path d="M25 41S10 31 10 20a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 11-15 21-15 21z"/>' },
  estrela: { nome: "Estrela", fundo: "#1f2229", tinta: "#3f8fe6", svg: '<path d="M25 8l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z"/>' }
};
