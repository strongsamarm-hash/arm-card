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
