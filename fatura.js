// Leitura e cálculo da fatura. Sem tela aqui: só regras, sempre em centavos.
export const centavos = t => Math.round(parseFloat(t.replace(/[^\d,]/g, '').replace(',', '.')) * 100);
export const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

// Cobranças que costumam se repetir todo mês. "Aluguel" de filme é compra única.
const ASSINATURA = /PRIME(BR| CANAIS|$)|AMAZON MUSIC|NETFLIX|SPOTIFY|DISNEY|HBO|GLOBOPLAY|YOUTUBE|DEEZER|PARAMOUNT|APPLE\.COM|GOOGLE ?(ONE|STORAGE)|MICROSOFT|ICLOUD|CANVA|OPENAI|CLAUDE|ANTHROPIC|SEGURO SUPERPROTEGIDO|SMARTFIT|TOTALPASS|GYMPASS|WELLHUB/;
export const pareceAssinatura = nome => ASSINATURA.test(semAcento(nome));

// paginas: [[{x, y, t}]] — textos com a posição na página do PDF
export function lerFatura(paginas) {
  const tudo = paginas.map(p => p.map(i => i.t).join(' ')).join(' ');
  if (!/bradesco/i.test(tudo) || !/Total da fatura/i.test(tudo)) throw Error('formato');

  const capa = paginas[0];
  const abaixo = (rotulo, re) => {
    const r = capa.find(i => rotulo.test(i.t.trim()));
    return r && capa.filter(i => re.test(i.t.trim()) && r.y > i.y && r.y - i.y < 30 && Math.abs(i.x - r.x) < 30)
      .sort((a, b) => b.y - a.y)[0]?.t.trim();
  };
  const venc = abaixo(/^Vencimento$/i, /^\d\d\/\d\d\/\d{4}$/);
  const total = abaixo(/^Total da fatura$/i, /^R\$\s*[\d.]+,\d\d$/);
  if (!venc || !total) throw Error('formato');

  const itens = [];
  let ultimo = null, futuras = null;
  for (const pag of paginas) {
    // junta os textos que estão na mesma linha
    const linhas = [];
    for (const i of [...pag].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const l = linhas.find(l => Math.abs(l.y - i.y) < 2.5);
      l ? l.p.push(i) : linhas.push({ y: i.y, p: [i] });
    }
    ultimo = null;
    for (const l of linhas) {
      l.p.sort((a, b) => a.x - b.x);
      const toda = l.p.map(i => i.t).join(' ');
      const f = toda.match(/Total para as próximas faturas\s+R\$\s*([\d.]+,\d\d)/i);
      if (f) futuras = centavos(f[1]);

      const esq = l.p.filter(i => i.x < 350);            // à direita ficam taxas e limites
      if (!esq.length) continue;
      const val = esq.map(i => i.t).join(' ').match(/([\d.]+,\d\d)\s*(-)?\s*$/);
      const temValor = val && esq.some(i => i.x > 300 && /\d,\d\d/.test(i.t));
      const data = esq[0].x < 60 && /^\d\d\/\d\d$/.test(esq[0].t.trim()) ? esq[0].t.trim() : '';
      const texto = esq.filter(i => i.x < 200 && !(data && i === esq[0])).map(i => i.t.trim()).join(' ').replace(/\s+/g, ' ');

      if (!temValor) {
        // continuação: a parcela às vezes quebra para a linha de baixo ("01/1" + "2", ou "05/12" sozinha)
        const s = esq.map(i => i.t.trim()).join('');
        if (ultimo && ultimo.y - l.y < 11) {
          if (/^\d$/.test(s) && /\d\d\/\d$/.test(ultimo.texto)) ultimo.texto += s;
          else if (/^\d\d\/\d\d$/.test(s) && !/\d\d\/\d\d$/.test(ultimo.texto)) ultimo.texto += ' ' + s;
        }
        continue;
      }
      if (/^Total |PAGTO|PAGAMENTO/i.test(texto)) { ultimo = null; continue; }
      const encargo = /^(Encargos|IOF|Juros|Multa)/i.test(texto);
      if (!data && !encargo) { ultimo = null; continue; }
      const cid = esq.filter(i => i.x >= 200 && i.x < 300).map(i => i.t.trim()).join(' ');
      ultimo = { data: data || ultimo?.data || '', texto, cidade: cid, valor: centavos(val[1]) * (val[2] ? -1 : 1), y: l.y };
      itens.push(ultimo);
    }
  }
  const lista = itens.map(({ data, texto, cidade, valor }) => {
    const m = texto.match(/^(.*?)\s*(\d\d)\/(\d\d)$/);
    const p = m && +m[2] >= 1 && +m[2] <= +m[3] && +m[3] > 1;
    return { data, nome: (p ? m[1] : texto).replace(/[\s-]+$/, ''), cidade, valor, n: p ? +m[2] : 0, de: p ? +m[3] : 0 };
  });
  const [d, me, a] = venc.split('/');
  return { venc: `${a}-${me}-${d}`, total: centavos(total), futuras, itens: lista };
}

export const chave = i => semAcento(i.nome);

// sai = não vem na próxima · volta = parcela que continua · talvez = assinatura provável
export function destino(i, marcas = {}) {
  if (i.de) return i.n < i.de ? 'volta' : 'sai';
  const m = marcas[chave(i)];
  return (m === undefined ? pareceAssinatura(i.nome) : m) ? 'talvez' : 'sai';
}

export function resumir(f, marcas = {}) {
  const r = { sai: 0, volta: 0, talvez: 0 };
  for (const i of f.itens) r[destino(i, marcas)] += i.valor;
  const soma = r.sai + r.volta + r.talvez;
  const restante = f.itens.reduce((s, i) => s + i.valor * (i.de ? i.de - i.n : 0), 0);
  const max = Math.max(0, ...f.itens.map(i => i.de - i.n));
  const meses = [];
  for (let k = 1; k <= max; k++) {
    const ativos = f.itens.filter(i => i.de && i.de - i.n >= k);
    meses.push({ k, valor: ativos.reduce((s, i) => s + i.valor, 0), fim: ativos.filter(i => i.de - i.n === k) });
  }
  return { ...r, soma, confere: soma === f.total, restante, meses };
}

// ---------- previsto x real ----------
const ordemMes = v => { const [a, m] = v.split('-').map(Number); return a * 12 + m; };
export const distancia = (antes, depois) => ordemMes(depois.venc) - ordemMes(antes.venc);
const COBRANCA = /ENCARGO|JUROS|MULTA|\bIOF\b|ANUIDADE|TARIFA|SEGURO|SAQUE/;

// Confere a fatura nova com o que a anterior já anunciava. Todo lançamento cai em um só grupo.
export function comparar(antes, depois, marcas = {}) {
  const k = distancia(antes, depois);
  const livres = new Set(depois.itens);
  const r = { k, previsto: 0, vieram: [], assinaturas: [], faltou: [], mudou: [], novas: [], inesperado: [], creditos: [] };
  const achar = (i, serve) => [...livres].filter(serve)
    .sort((a, b) => (b.data === i.data) - (a.data === i.data) || Math.abs(a.valor - i.valor) - Math.abs(b.valor - i.valor))[0];

  const parcelas = antes.itens.filter(i => i.de && i.de - i.n >= k);
  const mensais = antes.itens.filter(i => destino(i, marcas) === 'talvez');
  const resolver = (i, j, grupo) => {
    r.previsto += i.valor;
    if (!j) return void r.faltou.push(i);
    livres.delete(j); grupo.push(j);
    if (Math.abs(j.valor - i.valor) > 5) r.mudou.push({ ...j, antes: i.valor });   // até 5 centavos é arredondamento
  };
  // primeiro as que batem em tudo, para não trocar parcelas da mesma loja
  const casa = i => j => j.de === i.de && j.n === i.n + k;
  const pares = new Map();
  for (const exata of [true, false]) for (const i of parcelas) {
    if (pares.has(i)) continue;
    const j = achar(i, j => casa(i)(j) && ![...pares.values()].includes(j) && (exata
      ? chave(j) === chave(i) && j.data === i.data && Math.abs(j.valor - i.valor) <= 5
      : chave(j) === chave(i) || (j.data === i.data && Math.abs(j.valor - i.valor) <= 5)));
    if (j) pares.set(i, j);
  }
  for (const i of parcelas) resolver(i, pares.get(i), r.vieram);
  for (const i of mensais) resolver(i, achar(i, j => !j.de && chave(j) === chave(i)), r.assinaturas);

  const vistos = new Set();
  for (const j of livres) {
    const id = [j.data, chave(j), j.valor, j.n, j.de].join('|'), nome = chave(j);
    if (j.valor < 0) r.creditos.push(j);
    else if (COBRANCA.test(nome)) r.inesperado.push({ ...j, motivo: 'Cobrança do banco que não estava prevista' });
    else if (j.de && j.n > k) r.inesperado.push({ ...j, motivo: `Já chegou na parcela ${j.n} sem ter aparecido antes` });
    else if (vistos.has(id)) r.inesperado.push({ ...j, motivo: 'Igual a outra do mesmo dia: pode ser cobrança em dobro' });
    else r.novas.push(j);
    vistos.add(id);
  }
  const s = l => l.reduce((t, i) => t + i.valor, 0);
  r.soma = Object.fromEntries(['vieram', 'assinaturas', 'faltou', 'novas', 'inesperado', 'creditos'].map(g => [g, s(r[g])]));
  r.real = s(depois.itens);
  return r;
}

// ---------- categorias ----------
// A ordem importa: a primeira regra que combina vence. O que não combina fica sem categoria, sem chute.
const REGRAS = [
  ['banco', /PARC\.? ?FATURA|ENCARGO|JUROS|MULTA|\bIOF\b|ANUIDADE|TARIFA|SEGURO SUPERPROTEGIDO|SAQUE/],
  ['lazer', /PRIME(BR|\b)|AMAZON MUSIC|NETFLIX|SPOTIFY|DISNEY|\bHBO\b|GLOBOPLAY|YOUTUBE|DEEZER|PARAMOUNT|CINEMA|CINEPOLIS|KINOPLEX|TEATRO|INGRESSO|SYMPLA|STEAM|PLAYSTATION|XBOX|LIVRARIA|HOTEL|POUSADA|AIRBNB|BOOKING|LATAM|\bGOL\b|AZUL LINHAS|\bPARQUE\b/],
  ['compras', /GRANADO|PERFUM|MAHOGANY|AVATIM|BOTICARIO|NATURA|SEPHORA|COSMETIC|HAVAN|RENNER|RIACHUELO|\bC ?& ?A\b|MARISA|ZARA|HERING|CENTAURO|NETSHOES|DAISO|AMERICANAS|MAGAZINE|MAGALU|CASAS BAHIA|SHOPEE|SHEIN|TIKTOK|MERCADO ?LIVRE|ALIEXPRESS|AMAZON|PRESENTES|MODAS?\b|CALCADOS|BOUTIQUE|\bSTORE\b|CANTINHO DOCE|\bSHOPPING\b|SAMSUNG|\bAPPLE\b/],
  ['saude', /FARMA|DROGA|PAGUE MENOS|HOSPITAL|CLINICA|LABORATORIO|ODONTO|DENTAL|DENTISTA|MEDIC|OTICA|PSICO|FISIO|\bUNIMED\b|\bHAPVIDA\b|SMARTFIT|ACADEMIA|WELLHUB|GYMPASS|TOTALPASS/],
  ['carro', /\bPOSTO\b|COMBUSTIV|SHELL|IPIRANGA|PETROBRAS|ESTACIONAMENTO|\bINDIGO\b|ESTAPAR|\bPARK(ING)?\b|\bUBER\b(?!.*EATS)|\b99 ?(APP|POP|TAXI)|AUTOMOV|AUTO ?PECAS|OFICINA|PNEU|SEM PARAR|CONECTCAR|VELOE|DETRAN/],
  ['mercado', /SUPERMERC|MERCADINHO|HIPERMERC|MATEUS|ATACAD|ASSAI|CARREFOUR|PAO DE ACUCAR|HORTIFRUTI|EMPORIO|ACOUGUE|FRUTARIA|MERCEARIA|MERCANTIL/],
  ['comida', /RESTAUR|PADARIA|PANIFICADORA|\bPAES\b|PIZZA|CHURRASC|GRILL|\bCAFE\b|CAFETERIA|LANCH|BURGU|HAMBURG|SUSHI|BONSAI|SORVET|GELAT|ACAI|BOLOS?\b|CONFEIT|CACAU|CHOCOLAT|\bCOCO\b|EXPRESSOCOCO|BODEGA|\bBAR\b|BOTECO|CHOPP|IFOOD|RAPPI|99 ?FOOD|MC ?DONALD|SUBWAY|BOBS|GIRAFFAS|HABIB|OUTBACK|COCO BAMBU|\bPAMPAS\b|DOLCI|CASA ?DI ?AMICI|DESFRUT/],
  ['casa', /POTIGUAR|HOME ?CENTER|LEROY|TELHANORTE|CONSTRU|MATERIAIS|MOVEIS|\bZOO\b|\bPET|VETERIN|COBASI|TINTAS|ELETRICA|ENERGIA|EQUATORIAL|CAEMA|INTERNET|\b(CLARO|VIVO|TIM)\b/],
];
export const CATEGORIAS = ['comida', 'mercado', 'compras', 'saude', 'lazer', 'casa', 'carro', 'banco'];
export function categoria(i, cats = {}) {
  const k = chave(i);
  return cats[k] || REGRAS.find(([, re]) => re.test(k))?.[0] || 'outros';
}

// Total por categoria e, dentro dela, por loja; do maior para o menor.
export function porCategoria(f, cats = {}) {
  const m = new Map();
  for (const i of f.itens) {
    const c = categoria(i, cats), k = chave(i);
    if (!m.has(c)) m.set(c, { id: c, valor: 0, lojas: new Map() });
    const g = m.get(c); g.valor += i.valor;
    const l = g.lojas.get(k) || { chave: k, nome: i.nome, valor: 0, vezes: 0, datas: [] };
    l.valor += i.valor; l.vezes++; l.datas.push(i.data); g.lojas.set(k, l);
  }
  return [...m.values()].map(g => ({ ...g, lojas: [...g.lojas.values()].sort((a, b) => b.valor - a.valor) }))
    .sort((a, b) => (a.id === 'outros') - (b.id === 'outros') || b.valor - a.valor);
}

// Mapa de blocos: a área de cada bloco é proporcional ao valor. Devolve posições em %.
export function mapa(vals, W, H) {
  const tot = vals.reduce((a, b) => a + b, 0), out = [];
  let x = 0, y = 0, w = W, h = H, i = 0;
  const area = vals.map(v => v / tot * W * H);
  while (i < area.length) {
    const lado = Math.min(w, h); let n = 1, s = area[i];
    const pior = (l, s) => Math.max(...l.map(a => Math.max(lado * lado * a / (s * s), s * s / (lado * lado * a))));
    while (i + n < area.length && pior(area.slice(i, i + n + 1), s + area[i + n]) <= pior(area.slice(i, i + n), s)) s += area[i + n++];
    const esp = s / lado; let p = 0;
    for (let j = i; j < i + n; j++) {
      const c = area[j] / esp;
      out.push(w >= h ? { x, y: y + p, w: esp, h: c } : { x: x + p, y, w: c, h: esp }); p += c;
    }
    if (w >= h) { x += esp; w -= esp; } else { y += esp; h -= esp; }
    i += n;
  }
  return out;
}
