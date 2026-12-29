import { lerFatura, resumir, destino, chave, comparar, distancia } from './fatura.js';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mais = (venc, k) => { const [a, m] = venc.split('-').map(Number), t = a * 12 + m - 1 + k; return { a: Math.floor(t / 12), m: t % 12 }; };
const nomeMes = (venc, k) => MES[mais(venc, k).m];
const curto = (venc, k) => { const d = mais(venc, k); return `${MES[d.m].slice(0, 3)}/${String(d.a).slice(2)}`; };
const cap = t => t[0].toUpperCase() + t.slice(1);
const dataBr = v => v.split('-').reverse().join('/');
const COR = { sai: 'var(--sai)', volta: 'var(--volta)', talvez: 'var(--talvez)' };

// ---------- dados (chave própria: outros apps dividem o mesmo endereço) ----------
const CH = 'arm-card:v1', CH_ANTIGA = 'canhoto:v1';
let dados = { faturas: {}, marcas: {} }, atual = '', guardou = true;
try { const d = JSON.parse(localStorage.getItem(CH) || localStorage.getItem(CH_ANTIGA)); if (valido(d)) dados = d; } catch {}
if (window.CANHOTO_INICIAL && !Object.keys(dados.faturas).length) dados.faturas[window.CANHOTO_INICIAL.venc] = window.CANHOTO_INICIAL;
const salvar = () => { try { localStorage.setItem(CH, JSON.stringify(dados)); guardou = true; } catch { guardou = false; } };
let ex = null;                                   // exemplo inventado: só na tela, nunca é gravado
const fontes = () => ex || dados.faturas;
const lista = () => Object.keys(fontes()).sort().reverse();

function valido(d) {
  const int = Number.isSafeInteger;
  return !!d && typeof d === 'object' && !!d.faturas && typeof d.faturas === 'object' && !!d.marcas && typeof d.marcas === 'object' &&
    Object.values(d.marcas).every(v => typeof v === 'boolean') &&
    Object.entries(d.faturas).every(([k, f]) => /^\d{4}-\d\d-\d\d$/.test(k) && f?.venc === k && int(f.total) && Array.isArray(f.itens) &&
      f.itens.every(i => typeof i.nome === 'string' && typeof i.data === 'string' && int(i.valor) && int(i.n) && int(i.de) && i.n >= 0 && i.de >= i.n && i.de < 100));
}

// ---------- tela ----------
const ui = { aba: 'volta', busca: '', ordem: 'valor' };
let res = null, fat = null;

function mostrar() {
  if (!fontes()[atual]) atual = lista()[0] || '';
  fat = fontes()[atual];
  $('faixa').hidden = !ex; $('selo').hidden = !!ex; $('sdados').hidden = !!ex;
  $('vazio').hidden = !!fat; $('cheio').hidden = $('corpo').hidden = !fat;
  $('qual').hidden = lista().length < 2;
  if (!fat) return;
  $('qual').innerHTML = lista().map(v => `<option value="${v}">${cap(curto(v, 0))}</option>`).join('');
  $('qual').value = atual;

  res = resumir(fat, dados.marcas);
  const prox = nomeMes(fat.venc, 1), de = d => fat.itens.filter(i => destino(i, dados.marcas) === d);
  const sai = de('sai'), volta = de('volta'), talvez = de('talvez');
  const top = (l, n) => [...l].sort((a, b) => b.valor - a.valor).slice(0, n)
    .map(i => `<li><span>${esc(i.nome)}${i.de ? ` ${i.n}/${i.de}` : ''}</span><span>${brl(i.valor)}</span></li>`).join('');
  $('titulo').textContent = `${cap(prox)} já começa com ${brl(res.volta + res.talvez)}`;
  $('sub').textContent = `A fatura atual é de ${brl(fat.total)}, com vencimento em ${dataBr(fat.venc)}. Compras novas entram por cima desse valor.`;
  $('hs').textContent = `Não vem em ${prox}`; $('hv').textContent = `Vem em ${prox}`;
  $('vs').textContent = brl(res.sai); $('vv').textContent = brl(res.volta); $('vt').textContent = brl(res.talvez);
  const pct = v => Math.round(v / res.soma * 100) + '% da fatura';
  const ult = sai.filter(i => i.de);
  $('ps').textContent = `${pct(res.sai)}: ${brl(ult.reduce((s, i) => s + i.valor, 0))} de parcelas que terminaram e ${brl(sai.filter(i => !i.de).reduce((s, i) => s + i.valor, 0))} de compras à vista.`;
  $('pv').textContent = `${pct(res.volta)}, em ${volta.length} ${volta.length === 1 ? 'parcela que continua' : 'parcelas que continuam'}.`;
  $('pt').textContent = talvez.length ? `${talvez.length} ${talvez.length === 1 ? 'cobrança mensal' : 'cobranças mensais'}. É uma estimativa: confira na lista.` : 'Nenhuma marcada nesta fatura.';
  $('ls').innerHTML = top(sai, 7); $('lv').innerHTML = top(volta, 3);

  const banco = fat.futuras != null, bateF = banco && res.restante === fat.futuras;
  const ok = res.confere && (!banco || bateF);
  $('selo').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="${ok ? 'M7 12.5l3.5 3.5L17 9' : 'M12 7v6M12 16.5v.1'}"/></svg><span>${
    res.confere ? `<b>Conferido com o PDF.</b> Os ${fat.itens.length} lançamentos somam o total da fatura` : `<b>Atenção: a soma não fecha.</b> Os lançamentos lidos dão ${brl(res.soma)} e a fatura diz ${brl(fat.total)}. Confira antes de usar estes números`}${
    bateF ? ` e as parcelas a vencer dão os mesmos ${brl(fat.futuras)} informados pelo banco.` : banco ? `. As parcelas a vencer dão ${brl(res.restante)}; o banco informa ${brl(fat.futuras)}.` : '.'}</span>`;

  $('blinha').hidden = !res.meses.length;
  if (res.meses.length) $('tlinha').textContent = `Linha do tempo: zera em ${curto(fat.venc, res.meses.length)}`;
  comparacao(); meses(); filtros(); itens();
}

function comparacao() {
  const el = $('scomp');
  const ant = lista().map(v => fontes()[v]).find(f => f.venc < fat.venc);
  const k = ant ? distancia(ant, fat) : 0, mes = nomeMes(fat.venc, 0);
  if (!ant || k > 6) {
    const prox = nomeMes(fat.venc, 1);
    el.innerHTML = `<h2>Previsto e real</h2><div class="espera" style="margin-top:16px"><p>Quando você abrir a fatura de ${prox}, o app mostra aqui o que veio como previsto, o que foi compra nova e o que apareceu sem aviso. A previsão já está guardada: <b>${brl(res.volta + res.talvez)}</b>.</p><button id="verex">Ver como vai ficar</button></div>`;
    $('verex').onclick = exemplo;
    return;
  }
  const c = comparar(ant, fat, dados.marcas), S = c.soma, dif = c.real - c.previsto;
  const segs = l => { const max = Math.max(c.previsto, S.vieram + S.assinaturas + S.novas + S.inesperado, 1); return l.filter(x => x[1] > 0).map(([cor, v]) => `<i style="width:${v / max * 100}%;background:${cor}"></i>`).join(''); };
  const prevP = c.previsto - ant.itens.filter(i => destino(i, dados.marcas) === 'talvez').reduce((s, i) => s + i.valor, 0);
  const linha = (i, extra) => `<li><span>${esc(i.nome)}${i.de ? ` ${i.n}/${i.de}` : ''}${extra ? `<small>${extra}</small>` : ''}</span><span class="num">${brl(i.valor)}</span></li>`;
  const grupo = (cor, sinal, nome, det, itens, valor, extra = () => '', aberto) => itens.length ? `<details class="g${aberto ? ' alerta' : ''}"${aberto ? ' open' : ''} style="--c:${cor}"><summary><span class="q" aria-hidden="true">${sinal}</span><span><b>${nome}</b><small>${det}</small></span><span class="num">${valor}</span></summary><ul>${[...itens].sort((a, b) => b.valor - a.valor).map(i => linha(i, extra(i))).join('')}</ul></details>` : '';
  const pl = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;
  const adiante = c.novas.filter(i => i.de > i.n);
  el.innerHTML = `<h2>${cap(mes)} veio ${dif === 0 ? 'igual ao previsto' : `${brl(Math.abs(dif))} ${dif > 0 ? 'acima' : 'abaixo'} do previsto`}</h2>
  <p>${S.novas ? `As compras novas somam ${brl(S.novas)}.` : 'Não houve compra nova.'} ${c.inesperado.length ? `${pl(c.inesperado.length, 'cobrança merece', 'cobranças merecem')} conferência.` : 'Nenhuma cobrança fora do esperado.'}${k > 1 ? ` A comparação usa a fatura de ${nomeMes(ant.venc, 0)}, porque as do meio não foram abertas.` : ''}</p>
  <div class="dois"><div>
  <div class="barra"><span>Previsto</span><span>${segs([[COR.volta, prevP], [COR.talvez, c.previsto - prevP]])}</span><span class="num">${brl(c.previsto)}</span></div>
  <div class="barra"><span>Veio</span><span>${segs([[COR.volta, S.vieram], [COR.talvez, S.assinaturas], ['var(--nova)', S.novas], ['var(--ink)', S.inesperado]])}</span><span class="num">${brl(c.real)}</span></div></div><div>
  ${grupo('var(--ink)', '!', 'Confira estas', 'não estavam previstas', c.inesperado, brl(S.inesperado), i => i.motivo, true)}
  ${grupo('var(--nova)', '+', 'Compras novas', pl(c.novas.length, 'lançamento', 'lançamentos') + (adiante.length ? `, ${adiante.length} com parcelas pela frente` : ''), c.novas, brl(S.novas))}
  ${grupo(COR.volta, '=', 'Parcelas previstas', pl(c.vieram.length, 'veio', 'vieram'), c.vieram, brl(S.vieram))}
  ${grupo(COR.talvez, '=', 'Assinaturas previstas', pl(c.assinaturas.length, 'veio', 'vieram'), c.assinaturas, brl(S.assinaturas))}
  ${grupo('var(--talvez)', '~', 'Mudaram de valor', 'já contadas acima', c.mudou, pl(c.mudou.length, 'item', 'itens'), i => `Antes ${brl(i.antes)}`)}
  ${grupo('var(--sai)', '−', 'Previsto que não veio', 'terminou antes, foi cancelado ou atrasou', c.faltou, brl(S.faltou))}
  ${grupo('var(--sai)', '−', 'Estornos e créditos', 'abateram a fatura', c.creditos, brl(S.creditos))}</div></div>`;
}

// Fatura seguinte inventada a partir da atual, para ver a comparação antes da hora
function exemplo() {
  const d = mais(fat.venc, 1), venc = `${d.a}-${String(d.m + 1).padStart(2, '0')}-${fat.venc.slice(8)}`;
  const mm = String(mais(fat.venc, 0).m + 1).padStart(2, '0');
  const seguem = fat.itens.filter(i => i.de > i.n).map(i => ({ ...i, n: i.n + 1 }));
  if (seguem.length > 2) seguem.splice(1, 1);
  const mensais = fat.itens.filter(i => destino(i, dados.marcas) === 'talvez').map((i, x) => x ? i : { ...i, valor: i.valor + 300 });
  const n = (dia, nome, valor, p = 0, de = 0) => ({ data: `${dia}/${mm}`, nome: nome + ' (EXEMPLO)', cidade: '', valor, n: p, de });
  const itens = [...seguem, ...mensais, n('03', 'SUPERMERCADO', 41280), n('05', 'POSTO', 18000), n('08', 'RESTAURANTE', 13650), n('09', 'FARMACIA', 7435), n('12', 'LOJA DE MOVEIS', 23990, 1, 6), n('14', 'LANCHONETE', 4200), n('14', 'LANCHONETE', 4200), n('15', 'SEGURO NOVO', 2990), n('16', 'ESTORNO LOJA', -5990)];
  ex = { [fat.venc]: fat, [venc]: { venc, total: itens.reduce((s, i) => s + i.valor, 0), futuras: null, itens } };
  atual = venc; $('fmes').textContent = nomeMes(venc, 0); mostrar(); scrollTo({ top: 0 });
  $('scomp').scrollIntoView();
}

function meses() {
  const M = res.meses;
  $('pm').textContent = M.length
    ? `Faltam ${brl(res.restante)} em parcelas já compradas. A última termina em ${nomeMes(fat.venc, M.length)} de ${mais(fat.venc, M.length).a}. Toque no mês para ver o que acaba nele.`
    : 'Nenhuma parcela passa para as próximas faturas.';
  const max = M[0]?.valor || 1;
  $('meses').innerHTML = M.map(m => {
    const w = m.valor / max * 100, n = m.fim.length, t = n ? `${n} ${n === 1 ? 'acaba' : 'acabam'}` : '';
    const lin = `<span class="m">${cap(curto(fat.venc, m.k))}</span><span class="tr"><i style="width:${w}%"></i>${t ? `<small${w < 42 ? ` class="fora" style="left:calc(${w}% + 8px)"` : ''}>${t}</small>` : ''}</span><span class="num">${brl(m.valor)}</span>`;
    return n ? `<details class="mes"><summary>${lin}</summary><ul>${m.fim.map(i => `<li><span>${esc(i.nome)}</span><span class="num">${brl(i.valor)}</span></li>`).join('')}</ul></details>`
      : `<div class="mes"><div class="linha">${lin}</div></div>`;
  }).join('');
}

function filtros() {
  const n = d => fat.itens.filter(i => destino(i, dados.marcas) === d).length;
  $('fil').innerHTML = [['volta', 'Vem'], ['sai', 'Não vem'], ['talvez', 'Assinaturas'], ['', 'Tudo']]
    .map(([k, t]) => `<button data-aba="${k}" class="${k ? '' : 'tudo'}" style="--c:${COR[k] || 'none'}" aria-pressed="${ui.aba === k}">${t} ${k ? n(k) : fat.itens.length}</button>`).join('');
}

function itens() {
  const q = chave({ nome: ui.busca.trim() });
  const l = fat.itens.filter(i => (!ui.aba || destino(i, dados.marcas) === ui.aba) && (!q || chave(i).includes(q)));
  if (ui.ordem === 'valor') l.sort((a, b) => b.valor - a.valor);
  if (ui.ordem === 'fim') l.sort((a, b) => (a.de - a.n) - (b.de - b.n) || b.valor - a.valor);
  $('soma').textContent = l.length ? `${l.length} ${l.length === 1 ? 'lançamento' : 'lançamentos'}, ${brl(l.reduce((s, i) => s + i.valor, 0))}` : 'Nada encontrado com esse filtro.';
  $('lista').innerHTML = l.map(i => {
    const d = destino(i, dados.marcas), falta = i.de - i.n;
    const det = [i.data, i.cidade].filter(Boolean).map(esc).join(', ');
    const parc = i.de ? `<div class="pc" aria-hidden="true">${Array.from({ length: i.de }, (_, k) => `<i${k < i.n ? ' class="p"' : ''}></i>`).join('')}</div><div class="d">Parcela ${i.n} de ${i.de}. ${falta ? `${falta === 1 ? 'Falta 1' : `Faltam ${falta}`}, acaba em ${nomeMes(fat.venc, falta)}` : 'Terminou nesta fatura'}</div>`
      : ex ? '' : `<button data-marca="${esc(chave(i))}" data-v="${d !== 'talvez'}">${d === 'talvez' ? 'Não é assinatura' : 'Marcar como assinatura'}</button>`;
    return `<li class="it" style="--c:${COR[d]}"><div><b>${esc(i.nome)}</b><div class="d">${det}</div>${parc}</div><span class="num">${brl(i.valor)}</span></li>`;
  }).join('');
}

let relogio;
function avisar(texto, botao, acao) {
  const a = $('aviso'), b = a.querySelector('button');
  a.querySelector('span').textContent = texto; a.hidden = false;
  b.hidden = !botao; b.textContent = botao || ''; b.onclick = () => { a.hidden = true; acao?.(); };
  clearTimeout(relogio); if (acao !== atualizar) relogio = setTimeout(() => { a.hidden = true; }, botao ? 9000 : 6000);
}
const perguntar = d => new Promise(r => { d.returnValue = ''; d.showModal(); d.addEventListener('close', () => r(d.returnValue === 'ok'), { once: true }); });

// ---------- PDF ----------
let pdfjs;
async function abrirPdf(arq) {
  if (!arq) return;
  avisar('Lendo a fatura…');
  try {
    if (!pdfjs) { pdfjs = await import('./lib/pdf.js'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.js', import.meta.url).href; }
    const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arq.arrayBuffer()), isEvalSupported: false });
    tarefa.onPassword = async (enviar, motivo) => {
      $('msenha').textContent = motivo === 2 ? 'Senha incorreta. Tente de novo.' : 'Digite a senha da fatura. Ela é usada só para abrir o arquivo e não fica guardada.';
      $('senha').value = '';
      const ok = await perguntar($('dsenha')), s = $('senha').value; $('senha').value = '';
      ok ? enviar(s) : enviar(Error('cancelado'));
    };
    const doc = await tarefa.promise, pags = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const t = await (await doc.getPage(p)).getTextContent();
      pags.push(t.items.filter(i => i.str?.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], t: i.str })));
    }
    await tarefa.destroy();
    const f = lerFatura(pags);
    if (!f.itens.length) throw Error('formato');
    ex = null;
    const antes = dados.faturas[f.venc];
    dados.faturas[f.venc] = f; atual = f.venc; salvar(); mostrar(); scrollTo({ top: 0 });
    avisar(!guardou ? 'Fatura lida, mas este navegador não deixou guardar. Ela some ao fechar.' : `Fatura de ${nomeMes(f.venc, 0)} ${antes ? 'atualizada' : 'adicionada'}.`);
  } catch (e) {
    if (/cancelado/.test(e.message)) return avisar('PDF não aberto.');
    avisar(e.message === 'formato' ? 'Não reconheci uma fatura Bradesco neste PDF.' : 'Não consegui abrir este PDF. Baixe a fatura de novo e tente outra vez.');
    if (e.message !== 'formato') console.warn(e);
  }
}

// ---------- cópia ----------
async function exportar() {
  const nome = `arm-card-copia-${new Date().toLocaleDateString('sv')}.json`, blob = new Blob([JSON.stringify(dados)], { type: 'application/json' });
  try {
    if (window.claude?.use) {
      const d = await window.claude.use('downloads');
      if (!d) return avisar('Este aplicativo não permite salvar arquivos aqui.');
      await d.save({ filename: nome, data: blob });
    } else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: nome });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    avisar('Cópia pronta.');
  } catch { avisar('A cópia não foi salva.'); }
}
async function importar(arq) {
  if (!arq) return;
  let d; try { d = JSON.parse(await arq.text()); } catch {}
  if (!valido(d)) return avisar('Este arquivo não é uma cópia do Arm Card.');
  $('mimp').textContent = `A cópia tem ${Object.keys(d.faturas).length} fatura(s). Ela substitui as ${lista().length} que estão neste aparelho.`;
  if (!await perguntar($('dimp'))) return;
  const antes = dados; dados = { faturas: d.faturas, marcas: d.marcas }; salvar(); mostrar();
  avisar('Cópia restaurada.', 'Desfazer', () => { dados = antes; salvar(); mostrar(); });
}

// ---------- linha do tempo do saldo ----------
const calmo = matchMedia('(prefers-reduced-motion:reduce)');
let passos = [], passo = 0, toca = 0, quadro = 0, valorTela = 0;
function abrirLinha() {
  let falta = res.restante;
  passos = [{ k: 0, falta, paga: 0, fim: [] }, ...res.meses.map(m => ({ k: m.k, falta: falta -= m.valor, paga: m.valor, fim: m.fim }))];
  const ult = passos.length - 1;
  $('lnota').textContent = 'Só parcelas já compradas. Compras novas e assinaturas ficam de fora.';
  $('lcol').innerHTML = passos.map((p, i) => { const h = p.falta / res.restante * 100, d = mais(fat.venc, p.k); return `<button data-p="${i}" aria-label="${MES[d.m]} de ${d.a}: falta ${brl(p.falta)}"><span><i class="p" style="height:${100 - h}%"></i><i class="r" style="height:${h}%"></i></span><em>${passos.length > 13 ? MES[d.m][0].toUpperCase() : MES[d.m].slice(0, 3)}</em></button>`; }).join('');
  let ano = 0;
  $('llis').innerHTML = passos.map((p, i) => {
    const d = mais(fat.venc, p.k), virou = d.a !== ano; ano = d.a;
    const nomes = p.fim.slice(0, 3).map(f => esc(f.nome)).join(', '), resto = p.fim.length - 3;
    return `${virou ? `<li class="ano">${d.a}</li>` : ''}<li data-p="${i}"${i === ult ? ' class="fimli"' : ''}><div><b>${cap(MES[d.m])}</b><span class="num">${brl(p.falta)}</span></div><p>${i ? `Paga ${brl(p.paga)}.` : 'Saldo depois de pagar a fatura atual.'}${p.fim.length ? ` ${p.fim.length === 1 ? 'Acaba 1 parcela' : `Acabam ${p.fim.length} parcelas`}: ${nomes}${resto > 0 ? ` e mais ${resto}` : ''}.` : ''}</p>${i === ult ? '<span class="zero">Tudo quitado</span>' : ''}</li>`;
  }).join('');
  valorTela = res.restante; $('dlinha').showModal(); $('dlinha').scrollTop = 0; irPara(0);
  tocar();
}
function irPara(i) {
  passo = i; const p = passos[i], d = mais(fat.venc, p.k), ult = passos.length - 1;
  $('ldet').textContent = !i ? `Hoje, depois da fatura de ${MES[d.m]}.` : i === ult ? `Em ${MES[d.m]} de ${d.a} você paga a última: ${brl(p.paga)}. Tudo quitado.` : `Depois de ${MES[d.m]} de ${d.a}, que leva ${brl(p.paga)}.${p.fim.length ? ` ${p.fim.length === 1 ? 'Acaba 1 parcela' : `Acabam ${p.fim.length} parcelas`}.` : ''}`;
  $('lcol').querySelectorAll('button').forEach((b, x) => { b.classList.toggle('ja', x <= i); b.setAttribute('aria-current', x === i); });
  const col = $('lcol'), b = col.children[i]; col.scrollLeft = b.offsetLeft - col.offsetLeft - col.clientWidth / 2;
  $('llis').querySelectorAll('[data-p]').forEach(l => l.classList.toggle('atual', +l.dataset.p === i));
  cancelAnimationFrame(quadro);
  const de = valorTela, t0 = performance.now(), dur = calmo.matches ? 0 : 250;
  const anda = t => { const f = dur ? Math.min(1, Math.max(0, (t - t0) / dur)) : 1; valorTela = Math.round(de + (p.falta - de) * f); $('lval').textContent = brl(valorTela); if (f < 1) quadro = requestAnimationFrame(anda); };
  anda(t0);
}
function parar() { clearInterval(toca); toca = 0; $('lplay').textContent = passo >= passos.length - 1 ? 'Ver de novo' : 'Continuar'; }
function tocar() {
  if (passo >= passos.length - 1) irPara(0);
  clearInterval(toca); $('lplay').textContent = 'Pausar';
  toca = setInterval(() => { irPara(passo + 1); if (passo >= passos.length - 1) parar(); }, Math.max(350, Math.min(900, 11000 / passos.length)));
  if (calmo.matches) parar();
}
$('blinha').onclick = abrirLinha;
$('lplay').onclick = () => toca ? parar() : tocar();
$('lfecha').onclick = () => $('dlinha').close();
$('dlinha').addEventListener('close', () => { clearInterval(toca); toca = 0; cancelAnimationFrame(quadro); });
$('lcol').onclick = e => { const b = e.target.closest('button'); if (b) { irPara(+b.dataset.p); parar(); } };

// ---------- temas ----------
const TEMAS = { recibo: 'Recibo', black: 'Black', cedula: 'Cédula', carbono: 'Carbono', maquininha: 'Maquininha' };
const raiz = document.documentElement;
function pintarTemas() {
  const t = raiz.dataset.tema || 'recibo', m = raiz.dataset.modo || '';
  $('temas').innerHTML = Object.entries(TEMAS).map(([k, n]) => `<button type="button" data-tema="${k}" aria-pressed="${k === t}"><i style="background:var(--sai)"></i><i style="background:var(--volta)"></i><i style="background:var(--talvez);height:9px"></i><em>${n}</em></button>`).join('');
  for (const b of $('modos').querySelectorAll('button')) { b.setAttribute('aria-pressed', b.dataset.modo === m); b.disabled = t === 'black'; b.style.opacity = t === 'black' ? .45 : ''; }
  $('mblack').hidden = t !== 'black';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = getComputedStyle(document.querySelector('.campo')).backgroundColor;
}
function mudarTema(tema, modo) {
  raiz.dataset.tema = tema; modo ? raiz.dataset.modo = modo : delete raiz.dataset.modo;
  try { localStorage.setItem('arm-card:tema', JSON.stringify({ tema, modo })); } catch {}
  pintarTemas();
}
$('btema').onclick = () => { pintarTemas(); $('dtema').showModal(); };
$('temas').onclick = e => { const b = e.target.closest('button'); if (b) { mudarTema(b.dataset.tema, raiz.dataset.modo || ''); $('temas').querySelector(`[data-tema=${b.dataset.tema}]`).focus(); } };
$('modos').onclick = e => { const b = e.target.closest('button'); if (b) mudarTema(raiz.dataset.tema || 'recibo', b.dataset.modo); };
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', pintarTemas);
pintarTemas();

// ---------- ações ----------
$('sair').onclick = () => { ex = null; atual = ''; mostrar(); };
$('pdf').onchange = e => { abrirPdf(e.target.files[0]); e.target.value = ''; };
$('imp').onchange = e => { importar(e.target.files[0]); e.target.value = ''; };
$('exp').onclick = exportar;
$('del').onclick = () => {
  const k = atual, f = fat; delete dados.faturas[k]; salvar(); mostrar();
  avisar('Fatura apagada.', 'Desfazer', () => { dados.faturas[k] = f; atual = k; salvar(); mostrar(); });
};
$('qual').onchange = e => { atual = e.target.value; mostrar(); };
$('busca').oninput = e => { ui.busca = e.target.value; itens(); guardarUi(); };
$('ordem').onchange = e => { ui.ordem = e.target.value; itens(); guardarUi(); };
$('fil').onclick = e => { const b = e.target.closest('button'); if (b) { ui.aba = b.dataset.aba; filtros(); itens(); guardarUi(); $('fil').querySelector(`[data-aba="${ui.aba}"]`).focus(); } };
$('lista').onclick = e => {
  const b = e.target.closest('[data-marca]'); if (!b) return;
  const k = b.dataset.marca, antes = dados.marcas[k], y = scrollY;
  dados.marcas[k] = b.dataset.v === 'true'; salvar(); mostrar(); scrollTo({ top: y });
  avisar(dados.marcas[k] ? 'Agora conta como assinatura.' : 'Saiu das assinaturas.', 'Desfazer', () => { antes === undefined ? delete dados.marcas[k] : dados.marcas[k] = antes; salvar(); mostrar(); });
};
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); abrirPdf(e.dataTransfer.files[0]); });
const guardarUi = () => window.claude?.hot?.snapshot?.(() => ({ ...ui, atual }));

function iniciar(d) {
  if (d?.ordem) { Object.assign(ui, { aba: d.aba, busca: d.busca, ordem: d.ordem }); atual = d.atual; $('busca').value = ui.busca; $('ordem').value = ui.ordem; }
  mostrar();
}
window.claude?.hot?.ready ? window.claude.hot.ready(iniciar) : iniciar();

// ---------- app instalado: sem internet, atualização e PDF recebido pelo "Compartilhar" ----------
let espera;
function atualizar() { espera?.postMessage('atualizar'); }
if (document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(r => {
    const novo = w => { espera = w; avisar('Nova versão disponível.', 'Atualizar', atualizar); };
    if (r.waiting && tinha) novo(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) novo(w); }); });
  }).catch(() => {});
  if (new URLSearchParams(location.search).has('recebido')) {
    history.replaceState(null, '', './');
    const c = await caches.open('arm-card-recebido'), r = await c.match('fatura.pdf');
    if (r) { await c.delete('fatura.pdf'); abrirPdf(await r.blob()); }
  }
}
