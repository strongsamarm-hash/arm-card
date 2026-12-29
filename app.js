import { lerFatura, resumir, destino, chave } from './fatura.js';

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
const lista = () => Object.keys(dados.faturas).sort().reverse();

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
  if (!dados.faturas[atual]) atual = lista()[0] || '';
  fat = dados.faturas[atual];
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

  meses(); filtros(); itens();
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
      : `<button data-marca="${esc(chave(i))}" data-v="${d !== 'talvez'}">${d === 'talvez' ? 'Não é assinatura' : 'Marcar como assinatura'}</button>`;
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

// ---------- ações ----------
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
