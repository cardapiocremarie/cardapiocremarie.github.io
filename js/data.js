/* =========================================================
   CreMarie Caffè e Gastronomia
   Dados da casa e cardápio.
   Para atualizar o cardápio, edite apenas este arquivo.
   ========================================================= */

const CASA = {
  nome: "CreMarie Caffè e Gastronomia",
  assinatura: "Caffè e Gastronomia • Delivery",
  bio: "Essência inesquecível. Sabores que falam por nós.",
  endereco: "Rua Santos Dumont, 401",
  complemento: "Centro, Dourado/SP · CEP 13590-009",
  referencia: "na lateral da Prefeitura",
  whatsapp: "5516997540121",
  whatsappExibicao: "(16) 99754-0121",
  /* Pix: preencha a chave e o nome de quem recebe. Vazio = a caixa do Pix não aparece. */
  /* chave pública das notificações do pedido (a privada fica só no Supabase) */
  vapidPublica: "BBysjmNmJ0nsJzfgVFgVUGpr36xsj0zZyb49j4A84qa7yPBzjynD1s345Nmpr3eKRRpC-gDGZtPl4MJrkXyx0LI",
  pix: "68972536000102",
  pixExibicao: "68.972.536/0001-02 (CNPJ)",
  pixNome: "Selen Sabrina Maria Ranu Santiago",
  telefone: "5516996437793",
  telefoneExibicao: "(16) 99643-7793",
  /* Dados do responsável pelos dados pessoais (LGPD). Preencha o CNPJ e a razão
     social quando a casa enviar; vazio = não aparece na política. */
  razaoSocial: "68.972.536 SELEN SABRINA MARIA RANU SANTIAGO",
  cnpj: "68.972.536/0001-02",
  emailPrivacidade: "selencremarie5@gmail.com",
  politicaAtualizada: "15/12/2026",
  instagram: "https://www.instagram.com/cremariecaffeegastronomia",
  instagramExibicao: "@cremariecaffeegastronomia",
  facebook: "https://www.facebook.com/cremarie.gastronomia",
  avaliacao: "5,0",
  avaliacoes: 11,
  fotoCapa: "assets/capa.jpg",
  /* foto grande da home (foto real da casa) */
  fotoHero: "assets/fotos/hero-cremarie.webp",
  fotoHeroAlt: "Copos de milk shake coloridos no balcão da CreMarie",
  fotoSorvete: "assets/fotos/casquinha.webp",
  /* fotos da vitrine de doces na tela inicial */
  fotosVitrine: ["assets/fotos/bolo-de-uva.webp", "assets/fotos/brigadeiro-gourmet.webp", "assets/fotos/banoffe.webp", "assets/fotos/pao-de-mel.webp"],
  fuso: "America/Sao_Paulo",
  mapa: "https://www.google.com/maps/search/?api=1&query=Rua+Santos+Dumont%2C+401%2C+Centro%2C+Dourado%2C+SP%2C+13590-009"
};

/* 0 = domingo ... 6 = sábado. Horário padrão: o dono muda no painel (fica salvo no banco). */
const HORARIOS = {
  0: { abre: "08:00", fecha: "22:00", fechado: false, rotulo: "Domingo" },
  1: { abre: "14:00", fecha: "22:00", fechado: false, rotulo: "Segunda-feira" },
  2: { abre: "14:00", fecha: "22:00", fechado: false, rotulo: "Terça-feira" },
  3: { abre: "14:00", fecha: "22:00", fechado: false, rotulo: "Quarta-feira" },
  4: { abre: "14:00", fecha: "22:00", fechado: false, rotulo: "Quinta-feira" },
  5: { abre: "14:00", fecha: "22:00", fechado: false, rotulo: "Sexta-feira" },
  6: { abre: "08:00", fecha: "22:00", fechado: false, rotulo: "Sábado" }
};

/* Ajudantes de horário: "14:30" -> 870 minutos; "14:30" -> "14h30"; "08:00" -> "8h" */
const Horario = {
  valida: (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s),
  min: (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + (m || 0); },
  txt: (s) => { const [h, m] = String(s).split(":").map(Number); return `${h}h${m ? String(m).padStart(2, "0") : ""}`; },
  faixa: (d) => (d.fechado ? "Fechado" : `${Horario.txt(d.abre)} às ${Horario.txt(d.fecha)}`),
  /* aplica o horário salvo no banco por cima do padrão, ignorando o que vier inválido */
  aplicar(salvo) {
    if (!salvo || typeof salvo !== "object") return;
    for (let i = 0; i < 7; i++) {
      const x = salvo[i] || salvo[String(i)];
      if (!x) continue;
      if (Horario.valida(x.abre) && Horario.valida(x.fecha)) Object.assign(HORARIOS[i], { abre: x.abre, fecha: x.fecha });
      HORARIOS[i].fechado = !!x.fechado;
    }
  },
  /* o que vai pro banco */
  paraBanco: (h) => { const o = {}; for (let i = 0; i < 7; i++) o[i] = { abre: h[i].abre, fecha: h[i].fecha, fechado: !!h[i].fechado }; return o; }
};

const CATEGORIAS = [
  /* ordem do cardápio: refeições e lanches, depois doces, depois bebidas */
  { id: "almoco", nome: "Almoço", arte: "almoco", foto: "assets/fotos/cat-almoco.webp" },
  { id: "burguer", nome: "Lanches no pão de hambúrguer", arte: "lanche", foto: "assets/fotos/cat-lanches.webp" },
  { id: "gourmet", nome: "Lanches gourmet", arte: "lanche", foto: "assets/fotos/cat-lanches.webp" },
  { id: "frances", nome: "Lanches no pão francês", arte: "lanche", foto: "assets/fotos/cat-lanches.webp" },
  { id: "porcoes", nome: "Porções", arte: "almoco", foto: "assets/fotos/cat-almoco.webp" },
  { id: "lanches", nome: "Lanches quentes e combos", arte: "lanche" , foto: "assets/fotos/cat-lanches.webp" },
  { id: "bolos", nome: "Bolos, Pães e Omeletes", arte: "bolos" , foto: "assets/fotos/cat-bolos.webp" },
  { id: "doces", nome: "Vitrine de Doces", arte: "bolos", foto: "assets/fotos/cat-doces.webp" },
  { id: "sorvetes", nome: "Sorvetes", arte: "sorvete" , foto: "assets/fotos/cat-sorvetes.webp" },
  { id: "cafe", nome: "Café", arte: "cafe" , foto: "assets/fotos/cat-cafe.webp" },
  { id: "cappuccino", nome: "Cappuccino", arte: "cappuccino" , foto: "assets/fotos/cat-cappuccino.webp" },
  { id: "chocolates", nome: "Chocolates", arte: "chocolate" , foto: "assets/fotos/cat-chocolates.webp" },
  { id: "frappuccino", nome: "Frappuccino", arte: "frappuccino" , foto: "assets/fotos/cat-frappuccino.webp" },
  { id: "milkshake", nome: "Milk Shake", arte: "milkshake" , foto: "assets/fotos/cat-milkshake.webp" },
  { id: "vitaminas", nome: "Vitaminas, Sodas, Chás e Sucos", arte: "suco" , foto: "assets/fotos/cat-vitaminas.webp" },
  { id: "bebidas", nome: "Refrigerantes, Águas e Cervejas", arte: "bebida", foto: "assets/fotos/cat-bebidas.webp" },
  { id: "drinks", nome: "Drinks (venda proibida para menores de 18 anos)", arte: "bebida", foto: "assets/fotos/cat-bebidas.webp" }
];

/* O cliente vê só 3 seções. As categorias acima continuam existindo por dentro
   (painel do dono, vitrine) e aparecem como subtítulos dentro de cada seção. */
const SECOES = [
  { id: "refeicoes", nome: "Refeições", desc: "Almoço, lanches, porções, pães e omeletes", foto: "assets/fotos/cat-almoco.webp", cats: ["almoco", "burguer", "gourmet", "frances", "lanches", "porcoes", "bolos"] },
  { id: "doces", nome: "Doces", desc: "Vitrine de doces e sorvetes", foto: "assets/fotos/cat-doces.webp", cats: ["doces", "sorvetes"] },
  { id: "bebidas", nome: "Bebidas", desc: "Cafés, chocolates, milk shakes, sucos e geladas", foto: "assets/fotos/cat-cappuccino.webp", cats: ["cafe", "cappuccino", "chocolates", "frappuccino", "milkshake", "vitaminas", "bebidas", "drinks"] }
];

const ADICIONAIS = [
  { id: "hamburguer", nome: "Adicional de Hambúrguer", preco: 10 },
  { id: "bacon", nome: "Bacon", preco: 5 },
  { id: "mucarela", nome: "Muçarela", preco: 4 },
  { id: "ovo", nome: "Ovo", preco: 3 },
  { id: "catupiry", nome: "Catupiry", preco: 6 },
  { id: "cheddar", nome: "Cheddar", preco: 5 }
];

const PROTEINAS_ALMOCO = [
  { nome: "Frango Parmegiana" },
  { nome: "Contra Filé Grelhado" },
  { nome: "Isca de Tilápia Empanada" }
];

const PRODUTOS = [
  /* ---------------- ALMOÇO ---------------- */
  {
    id: "almoco-especial",
    foto: "assets/fotos/almoco-especial.webp",
    cat: "almoco",
    nome: "Almoço Especial",
    preco: 32,
    desc: "De sexta a domingo, com batata frita, maionese e vinagrete.",
    detalhes: "Almoço Especial de sexta a domingo. Escolha a massa e a proteína; acompanha batata frita, maionese e vinagrete.",
    grupos: [
      {
        id: "massa",
        titulo: "Escolha a massa",
        rotulo: "Massa",
        obrigatorio: true,
        opcoes: [
          { nome: "Risoto de Parmesão" },
          { nome: "Macarrão Tagliarini ao Molho Vermelho" },
          { nome: "Nhoque ao Molho Vermelho" }
        ]
      },
      {
        id: "proteina",
        titulo: "Escolha a proteína",
        rotulo: "Proteína",
        obrigatorio: true,
        opcoes: PROTEINAS_ALMOCO
      }
    ]
  },
  {
    id: "especial-tradicional",
    cat: "almoco",
    nome: "Especial Tradicional",
    preco: 32,
    desc: "Arroz, feijão, maionese, batata frita e vinagrete.",
    detalhes: "Arroz ou arroz com bacon, feijão, maionese, batata frita e vinagrete. Escolha a proteína.",
    grupos: [
      {
        id: "arroz",
        titulo: "Escolha o arroz",
        rotulo: "Arroz",
        obrigatorio: true,
        opcoes: [{ nome: "Arroz" }, { nome: "Arroz com Bacon" }]
      },
      {
        id: "proteina",
        titulo: "Escolha a proteína",
        rotulo: "Proteína",
        obrigatorio: true,
        opcoes: PROTEINAS_ALMOCO
      }
    ]
  },

  /* ---------------- CAFÉ ---------------- */
  {
    id: "cafe-coado",
    foto: "assets/fotos/cafe-coado.webp",
    cat: "cafe",
    nome: "Café Coado",
    preco: 10,
    desc: "Café coado, servido quente."
  },
  {
    id: "expresso",
    foto: "assets/fotos/expresso.webp",
    cat: "cafe",
    nome: "Expresso",
    preco: 5,
    desc: "Café expresso curto."
  },
  {
    id: "expresso-duplo",
    foto: "assets/fotos/expresso-duplo.webp",
    cat: "cafe",
    nome: "Expresso Duplo",
    preco: 8,
    desc: "Dose dupla de expresso."
  },
  {
    id: "cafe-mocha",
    foto: "assets/fotos/cafe-mocha.webp",
    cat: "cafe",
    nome: "Café Mocha",
    preco: 14,
    desc: "Expresso com chocolate e leite."
  },
  {
    id: "machiato",
    foto: "assets/fotos/machiato.webp",
    cat: "cafe",
    nome: "Machiato",
    preco: 8,
    desc: "Expresso com leite cremoso."
  },
  {
    id: "expresso-nutella",
    foto: "assets/fotos/expresso-nutella.webp",
    cat: "cafe",
    nome: "Expresso Nutella",
    preco: 8,
    desc: "Expresso com Nutella."
  },
  {
    id: "expresso-doce-de-leite",
    foto: "assets/fotos/expresso-doce-de-leite.webp",
    cat: "cafe",
    nome: "Expresso Doce de Leite",
    preco: 8,
    desc: "Expresso com doce de leite."
  },
  {
    id: "expresso-pingado",
    foto: "assets/fotos/expresso-pingado.webp",
    cat: "cafe",
    nome: "Expresso Pingado",
    preco: 7,
    desc: "Expresso com leite."
  },
  {
    id: "cafe-chantilly",
    foto: "assets/fotos/cafe-chantilly.webp",
    cat: "cafe",
    nome: "Café com Chantilly",
    preco: 14,
    desc: "Café com chantilly."
  },
  {
    id: "cafe-afogato",
    foto: "assets/fotos/cafe-afogato.webp",
    cat: "cafe",
    nome: "Café Afogato",
    nota: "Consulte o valor",
    desc: "Café com sorvete de creme."
  },

  /* ---------------- CAPPUCCINO ---------------- */
  {
    id: "cappuccino",
    foto: "assets/fotos/cappuccino.webp",
    cat: "cappuccino",
    nome: "Cappuccino",
    preco: 14,
    desc: "Cremoso, com o sabor que você escolher.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [
          { nome: "Tradicional" },
          { nome: "Canela" },
          { nome: "Chocolate" },
          { nome: "Nutella" },
          { nome: "Doce de Leite" },
          { nome: "Zero Açúcar" }
        ]
      }
    ]
  },
  {
    id: "cappuccino-ice",
    foto: "assets/fotos/cappuccino-ice.webp",
    cat: "cappuccino",
    nome: "Cappuccino Ice",
    preco: 15,
    desc: "Gelado e cremoso, com o sabor que você escolher.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [
          { nome: "Tradicional" },
          { nome: "Doce de Leite", preco: 3 },
          { nome: "Nutella", preco: 3 }
        ]
      }
    ]
  },

  /* ---------------- CHOCOLATES ---------------- */
  {
    id: "chocolate-quente",
    foto: "assets/fotos/chocolate-quente.webp",
    cat: "chocolates",
    nome: "Chocolate Quente",
    preco: 12,
    desc: "Chocolate quente e cremoso."
  },
  {
    id: "chocolate-quente-chantilly",
    foto: "assets/fotos/chocolate-quente-chantilly.webp",
    cat: "chocolates",
    nome: "Chocolate Quente com Chantilly",
    preco: 14,
    desc: "Chocolate quente com chantilly."
  },
  {
    id: "chocolate-gelado",
    foto: "assets/fotos/chocolate-gelado.webp",
    cat: "chocolates",
    nome: "Chocolate Gelado",
    preco: 12,
    desc: "Chocolate gelado e cremoso."
  },
  {
    id: "chocolate-gelado-chantilly",
    foto: "assets/fotos/chocolate-gelado-chantilly.webp",
    cat: "chocolates",
    nome: "Chocolate Gelado com Chantilly",
    preco: 14,
    desc: "Chocolate gelado com chantilly."
  },
  {
    id: "chocolate-cremoso",
    foto: "assets/fotos/chocolate-cremoso.webp",
    cat: "chocolates",
    nome: "Chocolate Cremoso",
    preco: 14,
    desc: "Chocolate cremoso."
  },
  {
    id: "chocolate-cremoso-chantilly",
    foto: "assets/fotos/chocolate-cremoso-chantilly.webp",
    cat: "chocolates",
    nome: "Chocolate Cremoso com Chantilly",
    preco: 14,
    desc: "Chocolate cremoso com chantilly."
  },

  /* ---------------- VITAMINAS, SODAS, CHÁS E SUCOS ---------------- */
  {
    id: "vitamina",
    foto: "assets/fotos/vitamina.webp",
    cat: "vitaminas",
    nome: "Vitamina",
    preco: 12,
    desc: "Banana, leite em pó e mel."
  },
  {
    id: "soda-italiana",
    foto: "assets/fotos/soda-italiana.webp",
    cat: "vitaminas",
    nome: "Soda Italiana",
    preco: 14,
    desc: "Refrescante, com o sabor que você escolher.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [
          { nome: "Pêssego" },
          { nome: "Maçã Verde" },
          { nome: "Morango" },
          { nome: "Limão" },
          { nome: "Tangerina" }
        ]
      }
    ]
  },
  {
    id: "cha-pessego",
    foto: "assets/fotos/cha-pessego.webp",
    cat: "vitaminas",
    nome: "Chá de Pêssego",
    preco: 14,
    desc: "Chá de pêssego."
  },
  {
    id: "cha-chai",
    foto: "assets/fotos/cha-chai.webp",
    cat: "vitaminas",
    nome: "Chá Chai",
    preco: 14,
    desc: "Chá chai."
  },
  {
    id: "suco-natural",
    foto: "assets/fotos/suco-natural.webp",
    cat: "vitaminas",
    nome: "Suco Natural",
    nota: "Consultar",
    desc: "Escolha o sabor do seu suco.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [
          { nome: "Laranja" },
          { nome: "Limão" },
          { nome: "Maracujá" },
          { nome: "Morango" },
          { nome: "Abacaxi com Hortelã" }
        ]
      }
    ]
  },

  /* ---------------- MILK SHAKE ---------------- */
  {
    id: "milk-shake",
    foto: "assets/fotos/milk-shake.webp",
    cat: "milkshake",
    nome: "Milk Shake",
    preco: 12,
    desc: "Cremoso, em 300 ml ou 500 ml. Escolha o sabor.",
    grupos: [
      {
        id: "tamanho",
        titulo: "Escolha o tamanho",
        rotulo: "Tamanho",
        obrigatorio: true,
        opcoes: [
          { nome: "300 ml" },
          { nome: "500 ml", preco: 3 }
        ]
      },
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [
          { nome: "Doce de Leite" },
          { nome: "Banana" },
          { nome: "Morango" },
          { nome: "Pistache" },
          { nome: "Ovomaltine" },
          { nome: "Blue Ice" },
          { nome: "Oreo" },
          { nome: "Chocolate" },
          { nome: "Maracujá" },
          { nome: "Lacca" },
          { nome: "Nutella" },
          { nome: "Limão" },
          { nome: "Leite Ninho" }
        ]
      }
    ]
  },

  /* ---------------- FRAPPUCCINO ---------------- */
  {
    id: "frappuccino",
    foto: "assets/fotos/frappuccino.webp",
    cat: "frappuccino",
    nome: "Frappuccino",
    preco: 18,
    desc: "Gelado e cremoso. Escolha o sabor.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [
          { nome: "Morango" },
          { nome: "Chocolate" },
          { nome: "Ovomaltine" },
          { nome: "Paçoca" },
          { nome: "Nutella" },
          { nome: "Ninho com Nutella" },
          { nome: "Leite Ninho" }
        ]
      }
    ]
  },

  /* ---------------- BEBIDAS ---------------- */
  {
    id: "refrigerante-lata",
    foto: "assets/fotos/refrigerante-lata.webp",
    cat: "bebidas",
    nome: "Refrigerante Lata",
    preco: 7,
    desc: "Lata gelada.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "refrigerante-600",
    foto: "assets/fotos/refrigerante-600.webp",
    cat: "bebidas",
    nome: "Refrigerante 600 ml",
    preco: 9,
    desc: "Garrafa de 600 ml.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "agua-com-gas",
    foto: "assets/fotos/agua-com-gas.webp",
    cat: "bebidas",
    nome: "Água com Gás",
    preco: 5,
    desc: "Garrafa de água com gás.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "agua-sem-gas",
    foto: "assets/fotos/agua-sem-gas.webp",
    cat: "bebidas",
    nome: "Água sem Gás",
    preco: 4,
    desc: "Garrafa de água sem gás."
  },
  {
    id: "cervejas",
    foto: "assets/fotos/cervejas.webp",
    cat: "bebidas",
    nome: "Cervejas",
    nota: "Ver à disposição",
    desc: "Stella Artois, Michelob Ultra, Amstel Ultra, Heineken, Budweiser, Brahma, Skol, Antarctica, Original, Eisenbahn e Estrella Galicia, em lata ou long neck, conforme disponibilidade."
  },

  /* ---------------- SORVETES ---------------- */
  {
    id: "casquinha",
    foto: "assets/fotos/casquinha.webp",
    cat: "sorvetes",
    nome: "Casquinha",
    preco: 5,
    desc: "Sorvete cremoso na casquinha."
  },
  {
    id: "casquinha-recheada",
    foto: "assets/fotos/casquinha-recheada.webp",
    cat: "sorvetes",
    nome: "Casquinha Recheada",
    preco: 10,
    desc: "Casquinha recheada, com o recheio que você escolher.",
    grupos: [
      {
        id: "recheio",
        titulo: "Escolha o recheio",
        rotulo: "Recheio",
        obrigatorio: true,
        opcoes: [{ nome: "Nutella" }, { nome: "Doce de Leite" }]
      }
    ]
  },
  {
    id: "cascao",
    foto: "assets/fotos/cascao.webp",
    cat: "sorvetes",
    nome: "Cascão",
    preco: 8,
    desc: "Sorvete cremoso no cascão.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [{ nome: "Chocolate" }, { nome: "Mista" }, { nome: "Baunilha" }]
      }
    ]
  },
  {
    id: "mega-creme",
    foto: "assets/fotos/mega-creme.webp",
    cat: "sorvetes",
    nome: "Mega Creme",
    preco: 10,
    desc: "Sorvete cremoso, com o sabor que você escolher.",
    grupos: [
      {
        id: "sabor",
        titulo: "Escolha o sabor",
        rotulo: "Sabor",
        obrigatorio: true,
        opcoes: [{ nome: "Bis" }, { nome: "M&M" }, { nome: "Polpa de Morango" }]
      }
    ]
  },

  /* ---------------- BOLOS, PÃES E OMELETES ---------------- */
  {
    id: "bolo-simples",
    foto: "assets/fotos/bolo-simples.webp",
    cat: "bolos",
    nome: "Bolo Simples",
    preco: 6,
    desc: "Fatia de bolo."
  },
  {
    id: "pao-chapa-manteiga",
    foto: "assets/fotos/pao-chapa-manteiga.webp",
    cat: "bolos",
    nome: "Pão na Chapa com Manteiga",
    preco: 5,
    desc: "Pão na chapa com manteiga."
  },
  {
    id: "pao-chapa-requeijao",
    foto: "assets/fotos/pao-chapa-requeijao.webp",
    cat: "bolos",
    nome: "Pão na Chapa com Requeijão",
    preco: 14,
    desc: "Pão na chapa com requeijão."
  },
  {
    id: "pao-de-queijo",
    foto: "assets/fotos/pao-de-queijo.webp",
    cat: "bolos",
    nome: "Pão de Queijo",
    preco: 5,
    desc: "Pão de queijo."
  },
  {
    id: "pao-de-queijo-requeijao",
    foto: "assets/fotos/pao-de-queijo-requeijao.webp",
    cat: "bolos",
    nome: "Pão de Queijo com Requeijão",
    preco: 12,
    desc: "Pão de queijo com requeijão."
  },
  {
    id: "pao-de-queijo-nutella",
    foto: "assets/fotos/pao-de-queijo-nutella.webp",
    cat: "bolos",
    nome: "Pão de Queijo com Nutella",
    preco: 12,
    desc: "Pão de queijo com Nutella."
  },
  {
    id: "omelete-queijo",
    cat: "bolos",
    nome: "Omelete com Queijo",
    preco: 10,
    desc: "Acompanha salada."
  },
  {
    id: "omelete-queijo-requeijao",
    cat: "bolos",
    nome: "Omelete com Queijo e Requeijão",
    preco: 15,
    desc: "Acompanha salada."
  },
  {
    id: "banoffe",
    foto: "assets/fotos/banoffe.webp",
    cat: "doces",
    nome: "Banoffe",
    nota: "Consulte o valor",
    desc: "Banana, doce de leite e creme, com cacau por cima."
  },
  {
    id: "bolo-de-uva",
    foto: "assets/fotos/bolo-de-uva.webp",
    cat: "doces",
    nome: "Bolo de Uva",
    nota: "Consulte o valor",
    desc: "Bolo de chocolate com creme e uvas verdes."
  },
  {
    id: "bolo-dois-amores",
    foto: "assets/fotos/bolo-dois-amores.webp",
    cat: "doces",
    nome: "Bolo Dois Amores",
    nota: "Consulte o valor",
    desc: "Chocolate e doce de leite."
  },
  {
    id: "brigadeiro-gourmet",
    foto: "assets/fotos/brigadeiro-gourmet.webp",
    cat: "doces",
    nome: "Brigadeiro Gourmet",
    nota: "Consulte o valor",
    desc: "Brigadeiro gourmet."
  },
  {
    id: "pao-de-mel",
    foto: "assets/fotos/pao-de-mel.webp",
    cat: "doces",
    nome: "Pão de Mel de Chocolate",
    nota: "Consulte o valor",
    desc: "Pão de mel coberto com chocolate."
  },
  {
    id: "pao-de-torresmo",
    foto: "assets/fotos/pao-de-torresmo.webp",
    cat: "bolos",
    nome: "Pão de Torresmo",
    nota: "Consulte o valor",
    desc: "Pão de torresmo."
  },

  /* ---------------- LANCHES E COMBOS ---------------- */
  {
    id: "combo-especial",
    foto: "assets/fotos/combo-especial.webp",
    cat: "lanches",
    nome: "Combo Especial",
    preco: 50,
    desc: "1 X-Bacon + 1 X-Salada. Acompanha batata.",
    detalhes: "Combo com 1 X-Bacon e 1 X-Salada. Todos os lanches acompanham batata.",
    adicionais: true
  },
  {
    id: "x-bacon-cheddar",
    foto: "assets/fotos/x-bacon-cheddar.webp",
    cat: "gourmet",
    nome: "Gourmet Bacon Cheddar",
    preco: 35,
    desc: "Pão de brioche, blend 150 g, molho especial, tomate, alface, queijo prato, cheddar e bacon. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "torta-frango-catupiry",
    foto: "assets/fotos/torta-frango-catupiry.webp",
    cat: "lanches",
    nome: "Torta de Frango com Catupiry",
    nota: "Consulte o valor",
    desc: "Fatia de torta de frango com catupiry."
  },
  {
    id: "misto-quente",
    foto: "assets/fotos/misto-quente.webp",
    cat: "lanches",
    nome: "Misto Quente",
    preco: 14,
    desc: "Acompanha batata.",
    adicionais: true
  },
  {
    id: "queijo-quente",
    cat: "lanches",
    nome: "Queijo Quente",
    preco: 12,
    desc: "Acompanha batata.",
    adicionais: true
  },
  {
    id: "misto-quente-ovo",
    cat: "lanches",
    nome: "Misto Quente com Ovo",
    preco: 18,
    desc: "Acompanha batata.",
    adicionais: true
  },
  {
    id: "salgados-lanches-frios",
    cat: "lanches",
    nome: "Salgados Assados e Lanches Frios",
    nota: "Consulte o valor",
    desc: "Consulte as opções do dia. Acompanha batata."
  },

  /* ---------------- CARDÁPIO COMPLETO DA CASA (dez/2026) ---------------- */
  {
    id: "x-burguer",
    cat: "burguer",
    nome: "X-Burguer",
    preco: 25,
    desc: "Hambúrguer, queijo e presunto. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-salada",
    cat: "burguer",
    nome: "X-Salada",
    preco: 28,
    desc: "Hambúrguer, milho, alface, tomate, queijo e cebola. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-bacon",
    cat: "burguer",
    nome: "X-Bacon",
    preco: 30,
    desc: "Hambúrguer, bacon, tomate, alface e queijo. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-doritos",
    foto: "assets/fotos/x-doritos.webp",
    cat: "burguer",
    nome: "X-Doritos",
    preco: 32,
    desc: "Hambúrguer, Doritos, bacon, tomate, alface e queijo. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-tudo",
    cat: "burguer",
    nome: "X-Tudo",
    preco: 38,
    desc: "Hambúrguer, queijo, presunto, alface, azeitona, tomate, milho, catupiry, ovo, bacon, batata palha e cebola. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-americano",
    cat: "burguer",
    nome: "X-Americano",
    preco: 30,
    desc: "Hambúrguer, presunto, queijo, milho, ovo, alface e tomate. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-calabresa",
    cat: "burguer",
    nome: "X-Calabresa",
    preco: 30,
    desc: "Hambúrguer, alface, calabresa, tomate, cebola e queijo. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "big-tentacao",
    cat: "burguer",
    nome: "Big Tentação",
    preco: 44,
    desc: "2 hambúrgueres, alface, tomate, anel de cebola, bacon, calabresa, cheddar, ovo e queijo. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "gourmet-frango-crocante",
    cat: "gourmet",
    nome: "Gourmet Frango Crocante",
    preco: 35,
    desc: "Pão de brioche, frango empanado, alface, tomate e catupiry. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "gourmet-onion-rings",
    cat: "gourmet",
    nome: "Gourmet Cheese Bacon Onion Rings",
    preco: 35,
    desc: "Pão de brioche, blend 150 g, queijo cheddar, bacon e onion rings. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-salada-gourmet",
    cat: "gourmet",
    nome: "X-Salada Gourmet",
    preco: 35,
    desc: "Pão de brioche, blend 150 g, queijo, alface, tomate, cebola e milho. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-gourmet-cremarie",
    cat: "gourmet",
    nome: "X-Gourmet CreMarie",
    preco: 40,
    desc: "Pão de brioche, blend 150 g, queijo, alface, tomate, cebola caramelizada e bacon. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-frango-catupiry",
    cat: "frances",
    nome: "X-Frango Catupiry",
    preco: 30,
    desc: "Frango, catupiry, batata palha e tomate. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "hot-dog",
    cat: "frances",
    nome: "Hot Dog",
    preco: 28,
    desc: "2 salsichas, batata palha, milho, queijo e alface. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-contra",
    cat: "frances",
    nome: "X-Contra",
    preco: 34,
    desc: "Contrafilé, queijo, tomate, cebola e alface. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-contra-especial",
    cat: "frances",
    nome: "X-Contra Especial (com bacon)",
    preco: 38,
    desc: "Contrafilé, bacon, queijo, tomate, cebola e alface. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-picanha",
    cat: "frances",
    nome: "X-Picanha",
    preco: 40,
    desc: "Picanha, alface, tomate e queijo. Acompanha batata frita.",
    adicionais: true
  },
  {
    id: "x-mortadela",
    foto: "assets/fotos/x-mortadela.webp",
    cat: "lanches",
    nome: "X-Mortadela",
    preco: 18,
    desc: "Mortadela e queijo no pão francês.",
    adicionais: true
  },
  {
    id: "tilapia",
    foto: "assets/fotos/tilapia.webp",
    cat: "porcoes",
    nome: "Tilápia",
    preco: 60,
    desc: "Acompanha limão e molho da casa."
  },
  {
    id: "picanha-especial",
    foto: "assets/fotos/picanha-especial.webp",
    cat: "porcoes",
    nome: "Picanha Especial",
    preco: 90,
    desc: "Picanha, queijo coalho, batata frita, fatias de pão e molhos especiais da casa."
  },
  {
    id: "calabresa-acebolada",
    foto: "assets/fotos/calabresa-acebolada.webp",
    cat: "porcoes",
    nome: "Calabresa Acebolada",
    preco: 40,
    desc: "Acompanha pão e molhos da casa."
  },
  {
    id: "mini-salgadinhos",
    foto: "assets/fotos/mini-salgadinhos.webp",
    cat: "porcoes",
    nome: "Mini Salgadinhos (20 unidades)",
    preco: 25,
    desc: "Escolha 3 tipos.",
    grupos: [
      {
        id: "tipo1",
        titulo: "Escolha o 1º tipo",
        rotulo: "1º tipo",
        obrigatorio: true,
        opcoes: [
          {
            nome: "Bolinha de queijo"
          },
          {
            nome: "Coxinha de frango"
          },
          {
            nome: "Coxinha de carne"
          },
          {
            nome: "Milho com requeijão"
          }
        ]
      },
      {
        id: "tipo2",
        titulo: "Escolha o 2º tipo",
        rotulo: "2º tipo",
        obrigatorio: true,
        opcoes: [
          {
            nome: "Bolinha de queijo"
          },
          {
            nome: "Coxinha de frango"
          },
          {
            nome: "Coxinha de carne"
          },
          {
            nome: "Milho com requeijão"
          }
        ]
      },
      {
        id: "tipo3",
        titulo: "Escolha o 3º tipo",
        rotulo: "3º tipo",
        obrigatorio: true,
        opcoes: [
          {
            nome: "Bolinha de queijo"
          },
          {
            nome: "Coxinha de frango"
          },
          {
            nome: "Coxinha de carne"
          },
          {
            nome: "Milho com requeijão"
          }
        ]
      }
    ]
  },
  {
    id: "mini-hamburguinhos",
    cat: "porcoes",
    nome: "Mini Hamburguinhos (8 unidades)",
    preco: 60,
    desc: "Deliciosos mini hambúrgueres, acompanhados dos nossos molhos especiais."
  },
  {
    id: "batata-simples",
    foto: "assets/fotos/batata-simples.webp",
    cat: "porcoes",
    nome: "Batata Simples",
    preco: 20,
    desc: "Porção de batata frita."
  },
  {
    id: "batata-queijo-bacon",
    foto: "assets/fotos/batata-queijo-bacon.webp",
    cat: "porcoes",
    nome: "Batata com Queijo e Bacon",
    preco: 35,
    desc: "Batata frita com queijo e bacon."
  },
  {
    id: "batata-cheddar-bacon",
    foto: "assets/fotos/batata-cheddar-bacon.webp",
    cat: "porcoes",
    nome: "Batata com Cheddar e Bacon",
    preco: 35,
    desc: "Batata frita com cheddar e bacon."
  },
  {
    id: "batata-catupiry-bacon",
    foto: "assets/fotos/batata-catupiry-bacon.webp",
    cat: "porcoes",
    nome: "Batata com Catupiry e Bacon",
    preco: 35,
    desc: "Batata frita com catupiry e bacon."
  },
  {
    id: "porcao-torresmo",
    foto: "assets/fotos/porcao-torresmo.webp",
    cat: "porcoes",
    nome: "Porção de Torresmo",
    preco: 40,
    desc: "Torresmo crocante."
  },
  {
    id: "porcao-mista",
    foto: "assets/fotos/porcao-mista.webp",
    cat: "porcoes",
    nome: "Porção Mista",
    preco: 100,
    desc: "Calabresa, frango, contrafilé e fritas."
  },
  {
    id: "tabua-de-frios",
    foto: "assets/fotos/tabua-de-frios.webp",
    cat: "porcoes",
    nome: "Tábua de Frios",
    preco: 60,
    desc: "Queijo, presunto, salame, azeitonas e tomate."
  },
  {
    id: "aneis-de-cebola",
    foto: "assets/fotos/aneis-de-cebola.webp",
    cat: "porcoes",
    nome: "Anéis de Cebola",
    preco: 25,
    desc: "Porção de anéis de cebola empanados."
  },
  {
    id: "caipirinha-limao",
    foto: "assets/fotos/caipirinha-limao.webp",
    cat: "drinks",
    nome: "Caipirinha de Limão",
    preco: 18,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "caipirinha-maracuja",
    foto: "assets/fotos/caipirinha-maracuja.webp",
    cat: "drinks",
    nome: "Caipirinha de Maracujá",
    preco: 18,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "caipirinha-morango",
    foto: "assets/fotos/caipirinha-morango.webp",
    cat: "drinks",
    nome: "Caipirinha de Morango",
    preco: 18,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "caipirinha-picole",
    foto: "assets/fotos/caipirinha-picole.webp",
    cat: "drinks",
    nome: "Caipirinha de Picolé",
    preco: 25,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "margarita",
    foto: "assets/fotos/margarita.webp",
    cat: "drinks",
    nome: "Margarita",
    preco: 20,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "negroni",
    foto: "assets/fotos/negroni.webp",
    cat: "drinks",
    nome: "Negroni",
    preco: 22,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "gin-tonica",
    foto: "assets/fotos/gin-tonica.webp",
    cat: "drinks",
    nome: "Gin Tônica",
    preco: 25,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "pina-colada",
    foto: "assets/fotos/pina-colada.webp",
    cat: "drinks",
    nome: "Piña Colada",
    preco: 20,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  },
  {
    id: "batida-de-vinho",
    foto: "assets/fotos/batida-de-vinho.webp",
    cat: "drinks",
    nome: "Batida de Vinho",
    preco: 20,
    desc: "Bebida alcoólica. Venda proibida para menores de 18 anos.",
    grupos: [
      {
        id: "extra",
        titulo: "Quer gelo e limão?",
        rotulo: "Extra",
        obrigatorio: false,
        opcoes: [
          { nome: "Gelo e limão", preco: 1 }
        ]
      }
    ]
  }
];

/* Correções do cardápio para quem já tem os itens salvos no banco.
   Cada uma só é aplicada se o item ainda estiver com o valor antigo,
   então nunca desfaz uma mudança feita pelo dono na Área do Proprietário. */
const CORRECOES = [
  { id: "machiato", campo: "preco", de: 9, para: 8 },
  { id: "milk-shake", campo: "preco", de: 13, para: 12 },
  { id: "almoco-especial", campo: "foto", de: null },
  /* doces passaram para a categoria Vitrine de Doces */
  { id: "banoffe", campo: "cat", de: "bolos" },
  { id: "bolo-de-uva", campo: "cat", de: "bolos" },
  { id: "bolo-dois-amores", campo: "cat", de: "bolos" },
  { id: "brigadeiro-gourmet", campo: "cat", de: "bolos" },
  { id: "pao-de-mel", campo: "cat", de: "bolos" },
  /* cardápio impresso da casa (dez/2026) */
  { id: "cervejas", campo: "desc", de: "Opções conforme disponibilidade." },
  { id: "x-bacon-cheddar", campo: "cat", de: "lanches" },
  { id: "x-bacon-cheddar", campo: "nome", de: "X-Bacon Cheddar" },
  { id: "x-bacon-cheddar", campo: "preco", de: null },
  { id: "x-bacon-cheddar", campo: "nota", de: "Consulte o valor" },
  { id: "x-bacon-cheddar", campo: "desc", de: "Hambúrguer, bacon, cheddar e salada. Acompanha batata." },
  { id: "x-bacon-cheddar", campo: "adicionais", de: false },
  { id: "pao-chapa-manteiga", campo: "preco", de: 8 },
  { id: "pao-chapa-requeijao", campo: "preco", de: 10 },
  { id: "pao-de-queijo", campo: "preco", de: 8 },
  { id: "pao-de-queijo-requeijao", campo: "preco", de: 10 },
  { id: "omelete-queijo", campo: "preco", de: 18 },
  { id: "omelete-queijo-requeijao", campo: "preco", de: 18 },
  { id: "misto-quente", campo: "preco", de: 15 },
  { id: "mini-hamburguinhos", campo: "preco", de: null },
  { id: "mini-hamburguinhos", campo: "nota", de: "Consulte o valor" },
  { id: "mini-hamburguinhos", campo: "nome", de: "Mini Hamburguinhos" },
  { id: "refrigerante-lata", campo: "grupos", de: [] },
  { id: "refrigerante-600", campo: "grupos", de: [] },
  { id: "agua-com-gas", campo: "grupos", de: [] },
  { id: "caipirinha-limao", campo: "grupos", de: [] },
  { id: "caipirinha-maracuja", campo: "grupos", de: [] },
  { id: "caipirinha-morango", campo: "grupos", de: [] },
  { id: "caipirinha-picole", campo: "grupos", de: [] },
  { id: "margarita", campo: "grupos", de: [] },
  { id: "negroni", campo: "grupos", de: [] },
  { id: "gin-tonica", campo: "grupos", de: [] },
  { id: "pina-colada", campo: "grupos", de: [] },
  { id: "batida-de-vinho", campo: "grupos", de: [] }
];

/* Itens em destaque na tela inicial */
const DESTAQUES = ["x-gourmet-cremarie", "milk-shake", "x-tudo", "cappuccino", "picanha-especial"];

/* Estoque: com esta quantidade ou menos, o item aparece como "acabando"
   para o cliente e entra no alerta da Área do Proprietário. */
const ESTOQUE_ALERTA = 5;
