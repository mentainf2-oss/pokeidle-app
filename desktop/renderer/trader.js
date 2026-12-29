// PokeIdle App — a página do nosso app dentro do layout do Idleterino.
// As contas no topo (troca com um clique), a conta escolhida com os números do dia, e 8 grupos de telas.
// Os números vêm do app que roda dentro de cada conta (lido a cada 30 s pelo pkapp-main.js).
let pkEstado = null;
let pkTab = (() => { try { return localStorage.getItem('pkTab') || 'hoje'; } catch { return 'hoje'; } })();
let pkFarm = null, pkFarmConta = null, pkFarmCarregando = false;
let pkFarmTent = 0;
// ícones de traço (mesmo estilo da barra lateral)
const PK_ICO = {
  hoje: '<path d="M4 14a8 8 0 0 1 16 0"/><path d="M12 14l4.2-4.2"/><path d="M3 18h18"/>',
  parecer: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h4"/>',
  decisoes: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  mercado: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>',
  compras: '<path d="M3 4h2l2.4 11h10.4l2.2-8H6.3"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  casasA: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  lucro: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  bossA: '<path d="M4 8l4.2 4L12 5.5 15.8 12 20 8l-2 10H6z"/><path d="M6 21h12"/>',
  patrimonio: '<path d="M4 7h16v12H4z"/><path d="M9 7V5h6v2"/><path d="M4 12h16"/>',
  bossTodas: '<path d="M4 8l4.2 4L12 5.5 15.8 12 20 8l-2 10H6z"/><path d="M4 21h4M10 21h4M16 21h4"/>',
  analise: '<path d="M4 20h16"/><path d="M7 17v-6"/><path d="M12 17V6"/><path d="M17 17v-9"/>',
  claude: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
  farm: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  controle: '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
  compra: '<path d="M3 4h2l2.4 11h10.4l2.2-8H6.3"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  venda: '<path d="M12 3v18"/><path d="M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.7 5 3.2 5 1.3 5 3.3-2.2 3-5 3-5-1.1-5-3"/>',
  'preço': '<path d="M3 12l9-9h8v8l-9 9z"/><circle cx="16" cy="8" r="1.5"/>',
  casa: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  boss: '<path d="M4 8l4.2 4L12 5.5 15.8 12 20 8l-2 10H6z"/><path d="M6 21h12"/>',
  'negociação': '<path d="M4 5h16v10H9l-5 4z"/>',
  pulou: '<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>',
  hunt: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  pedido: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  'evolução': '<path d="M12 20V9"/><path d="M7 13l5-5 5 5"/><path d="M5 4h14"/>',
  claude: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
  auditoria: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  aprendizado: '<path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4z"/><path d="M20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"/>',
  ajuste: '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
  erro: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  base: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
};
function pkIco(k) { const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'pk-ico'); svg.innerHTML = PK_ICO[k] || ''; return svg; }
function pkBotao(ico, rot, cls, onclick) { const b = el('button', cls); b.append(pkIco(ico), el('span', null, rot)); b.onclick = onclick; return b; }
let pkRel = null, pkRelCarregando = false, pkDec = null, pkDecEm = 0, pkDecCat = '', pkDecConta = '';
const pkFmt = (n) => (n == null || !isFinite(n) ? '—' : Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.abs(n) >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));
const pkG = (n) => (n == null || !isFinite(n) ? '—' : `${Math.round(n).toLocaleString('pt-BR')} 🔮`);
const pkSG = (n) => (n == null || !isFinite(n) ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('pt-BR')} 🔮`);
const pkCls = (n) => (n > 0 ? 'ok' : n < 0 ? 'bad' : '');
const pkDia = (d) => { const [a, m, dd] = String(d).split('-'); const sem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${d}T12:00:00-03:00`).getDay()]; return `${sem}, ${dd}/${m}`; };
const pkHora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const pkNomePapel = { tudo: 'Tudo', boss: 'Boss', casas: 'Casas', mercado: 'Mercado' };
const pkDicaPapel = { tudo: 'todos os módulos', boss: 'boss e tokens', casas: 'casas + sniper de pokémon', mercado: 'sniper de pokémon e itens' };
const pkMods = [['compras', 'Lista de compras'], ['sniperPk', 'Sniper de pokémon'], ['sniperIt', 'Sniper de itens'], ['casas', 'Casas'], ['boss', 'Boss'], ['hunt', 'Hunt automática'], ['claude', 'Claude']];
const pkCats = { compra: 'Compra', venda: 'Venda', 'preço': 'Preço', casa: 'Casa', boss: 'Boss', 'negociação': 'Negociação', pulou: 'Não comprou', hunt: 'Hunt', 'evolução': 'Evolução', pedido: 'Pedido', claude: 'Claude', auditoria: 'Auditoria', aprendizado: 'Aprendizado', ajuste: 'Ajuste', erro: 'Erro' };
window.idle.on('poke:pkapp:estado', (s) => { pkEstado = s; if (page === 'trader' && pkTab === 'hoje' && !document.querySelector('#page-trader select:focus, #page-trader input:focus')) renderTrader(); });

function pkKpi(rot, val, sub, cls) {
  const b = el('div', 'stat'); b.append(el('span', null, rot), el('b', cls || null, val)); if (sub) b.append(el('small', 'muted', sub)); return b;
}
function pkLinha(...cels) { const tr = el('tr'); for (const c of cels) { const td = el('td'); if (c instanceof Node) td.append(c); else td.textContent = c == null ? '—' : String(c); tr.append(td); } return tr; }
function pkTabela(cab, linhas) { const t = el('table', 'pk-tab'); const h = el('tr'); for (const c of cab) h.append(el('th', null, c)); t.append(h); for (const l of linhas) t.append(l); return t; }
function pkPill(txt, cls) { return el('span', 'pk-pill' + (cls ? ' ' + cls : ''), txt); }
function pkNome(c) { return (c.r && c.r.nick) || c.nome; }
function pkSwitch(on, rot, onchange, dica) {
  const l = el('label', 'pk-sw' + (on ? ' on' : '')); const i = el('input'); i.type = 'checkbox'; i.checked = !!on; i.onchange = () => onchange(i.checked);
  l.append(i, el('i'), el('span', null, rot)); if (dica) l.title = dica; return l;
}

const pkPedidos = {};
let pkConta = (() => { try { return localStorage.getItem('pkConta') || null; } catch { return null; } })();
/* 🧭 7.11 (o jogador, 25/12: "vá analisando todo o painel vendo o que está sendo utilizado, e melhore a interface, pense num todo para deixar bonito"):
 * eram 14 abas soltas (Boss e Boss 4 contas, Mercado, Compras e Lucro separados, Claude desligado com aba própria). Agora 8 grupos com o que cada um
 * junta; embaixo de cada grupo, as telas dele. [grupo, nome, ícone, [[tela, nome]]] — "e:" = tela da conta (espelho). */
const PK_GRUPOS = [
  ['hoje', 'Resumo', 'hoje', [['hoje', 'Resumo']]],
  ['loja', 'Loja', 'mercado', [['mercado', 'Estoque e vendas'], ['e:opPk', 'Lucro com pokémon'], ['e:opIt', 'Lucro com itens']]],
  ['casasA', 'Casas', 'casasA', [['paraVender', 'Para vender'], ['e:casas', 'Esta conta']]],
  ['boss', 'Boss', 'bossA', [['e:boss', 'Esta conta'], ['bossTodas', 'As 4 contas'], ['e:bossVendas', 'Vendas dos drops'], ['e:bossMerc', 'Preços do mercado']]],
  ['farm', 'Farm', 'farm', [['farm', 'Pokémon e hunts'], ['e:prey', 'Prey']]],
  ['analise', 'Análise', 'analise', [['e:analise', 'Mercado'], ['especies', 'Espécies'], ['e:estudo', 'Estudo'], ['e:avaliar', 'Avaliar um pokémon'], ['e:investir', 'Investir'], ['fontes', 'Lucro por hora'], ['patrimonio', 'Patrimônio']]],
  ['historico', 'Histórico', 'decisoes', [['decisoes', 'Decisões'], ['parecer', 'Parecer do dia'], ['e:inicio', 'Registro completo']]],
  ['controle', 'Ajustes', 'controle', [['controle', 'Conta e app'], ['e:config', 'Ajustes finos']]],
];
const pkGrupoDe = (t) => PK_GRUPOS.find(([g, , , S]) => g === t || S.some(([k]) => k === t || k === `e:${t}`));
const pkSubs = (() => { try { return JSON.parse(localStorage.getItem('pkSubs') || '{}'); } catch { return {}; } })();
function pkGuardar() { try { localStorage.setItem('pkTab', pkTab); localStorage.setItem('pkSubs', JSON.stringify(pkSubs)); } catch {} }
// aceita o nome do grupo ou de uma tela dele (os atalhos antigos continuam valendo)
function pkIr(k) {
  const g = pkGrupoDe(k) || PK_GRUPOS[0]; pkTab = g[0]; const t = g[3].find(([x]) => x === k || x === `e:${k}`); if (t) pkSubs[g[0]] = t[0]; pkGuardar();
  const tela = pkTelaAtual(); if (tela === 'parecer') pkRel = null; if (tela === 'decisoes') pkDec = null; if (tela === 'mercado') pkLivro = null; if (tela === 'farm') pkFarm = null; renderTrader(true);
}
const pkTelaAtual = () => { const g = pkGrupoDe(pkTab) || PK_GRUPOS[0]; return g[3].some(([k]) => k === pkSubs[g[0]]) ? pkSubs[g[0]] : g[3][0][0]; };
let pkPedirAberto = false;
// o que a conta está fazendo agora, numa frase curta
function pkFazendo(r) {
  if (!r) return 'carregando…'; if (!r.ligado && !r.observador) return 'app parado';
  if (r.torre) return r.torre.andar ? `Torre · andar ${r.torre.andar}${r.torre.alvo ? ` de ${r.torre.alvo}` : ''}` : 'indo para a Torre';
  if (r.emBoss || r.bossAuto) return r.bossNome ? `no boss · ${r.bossNome}` : 'no boss'; return r.hunt ? `caçando · ${r.hunt}` : 'caçando';
}

// 🩺 7.28: a checagem automática das contas, logo abaixo dos cartões
let pkSaudeAberta = false;
function pkSaude(contas) {
  const C = contas.filter((x) => x.r && x.r.saude); if (!C.length) return null;
  const linhas = [], infos = []; for (const x of C) for (const i of x.r.saude.itens || []) (i.nivel === 'erro' ? linhas : infos).push({ x, i });
  for (const x of contas) if (x.r && !x.r.ligado && !x.r.observador) linhas.push({ x, i: { txt: 'O app está parado nesta conta' } });
  const b = el('section', 'pk-saude' + (linhas.length ? ' ruim' : '')); b.setAttribute('aria-label', 'Checagem das contas');
  const ha = (d) => { const m = Math.round((Date.now() - d) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 2880 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dias`; };
  const topo = el('div', 'pk-saude-t'); topo.append(el('i', 'pk-ponto ' + (linhas.length ? 'mal' : 'ok')), el('b', null, linhas.length ? `${linhas.length} ${linhas.length === 1 ? 'problema' : 'problemas'} agora` : `Tudo certo ${C.length > 1 ? `nas ${C.length} contas` : 'na conta'}`), el('small', null, `conferido ${ha(Math.min(...C.map((x) => x.r.saude.em)))}`));
  if (infos.length) { const bt = el('button', 'ghost', pkSaudeAberta ? 'Ocultar observações' : `${infos.length} ${infos.length === 1 ? 'observação' : 'observações'}`); bt.type = 'button'; bt.setAttribute('aria-expanded', String(pkSaudeAberta)); bt.onclick = () => { pkSaudeAberta = !pkSaudeAberta; renderTrader(); }; topo.append(bt); }
  b.append(topo);
  for (const { x, i } of [...linhas, ...(pkSaudeAberta ? infos : [])]) { const l = el('div', 'pk-saude-l'); l.append(el('b', null, pkNome(x)), el('span', null, i.txt), el('small', null, [i.desde ? ha(i.desde) : '', i.tentou ? 'corrigindo sozinho' : ''].filter(Boolean).join(' · '))); b.append(l); }
  return b;
}

// Uma página só, de uma conta por vez: as contas no topo; embaixo, a conta escolhida e as telas.
let pkVez = 0;
async function renderTrader(irTopo) {
  const root = $('#page-trader'), vez = ++pkVez;
  if (!pkEstado) pkEstado = await window.idle.invoke('poke:pkapp:estado').catch(() => null);
  if (vez !== pkVez) return;   // outra troca de tela passou na frente
  const rolador = root.closest('main') && getComputedStyle(root).overflowY === 'visible' ? root.closest('main') : root, rolagem = rolador.scrollTop;
  root.replaceChildren();
  root.classList.add('pk-pagina');
  const s = pkEstado;
  if (!s || !s.contas.length) { root.append(el('h1', null, 'Painel'), emptyBox('PokeIdle App', 'Adicione uma conta do PokeIdle na aba PokeIdle. O app entra sozinho em cada conta.')); return; }
  if (!pkConta || !s.contas.some((c) => c.id === pkConta)) pkConta = s.contas[0].id;
  const c = s.contas.find((x) => x.id === pkConta), r = c.r;
  pkFarmConta = c.id;

  // ---- as contas: um cartão para cada, clicável ----
  const comR = s.contas.filter((x) => x.r && x.r.hoje), totalHoje = comR.reduce((t, x) => t + (x.r.hoje.lucroG || 0), 0);
  const topo = el('div', 'pk-topo'); topo.append(el('h1', null, 'Painel'));
  if (comR.length > 1) { const t = el('p', 'pk-topo-t'); t.append(`Hoje nas ${comR.length} contas `, el('b', pkCls(totalHoje), pkSG(totalHoje))); topo.append(t); }
  root.append(topo);
  const contas = el('div', 'pk-contas-g');
  for (const x of s.contas) {
    const xr = x.r, b = el('button', 'pk-ct' + (x.id === c.id ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(x.id === c.id));
    const l1 = el('span', 'pk-ct-n'); l1.append(el('i', 'pk-ponto ' + (!xr || !xr.ligado ? 'off' : xr.simulacao ? 'sim' : 'ok')), el('b', null, pkNome(x))); if (xr && xr.nivel) l1.append(el('small', null, `Nv ${Number(xr.nivel).toLocaleString('pt-BR')}`));
    b.append(l1, pkValor('strong', xr && xr.hoje ? pkCls(xr.hoje.lucroG) : '', xr && xr.hoje ? pkSG(xr.hoje.lucroG) : '—'), el('span', 'pk-ct-f', pkFazendo(xr)));
    b.onclick = () => { pkConta = x.id; try { localStorage.setItem('pkConta', x.id); } catch {} pkFarm = null; pkRel = null; renderTrader(); };
    contas.append(b);
  }
  root.append(contas);
  { const f = pkSaude(s.contas); if (f) root.append(f); }

  if (!r) { root.append(emptyBox(pkNome(c), 'O app está entrando nesta conta. Se demorar, abra a conta na aba PokeIdle para ela logar.')); return; }
  const ctl = async (acao, valor, msg) => { pkEstado = await window.idle.invoke('poke:pkapp:controle', c.id, acao, valor); if (msg) toast(msg); renderTrader(); };

  // ---- a conta escolhida: números do dia e controles num cartão só ----
  const h = r.hoje || {}, cab = el('div', 'card pk-heroi');
  const nums = el('div', 'pk-nums'), num = (rot, val, sub, cls) => { const b = el('div', 'pk-num'); b.append(el('span', null, rot), pkValor('b', cls, val), el('small', null, sub || '')); return b; };
  nums.append(
    num('Gemas', pkG(r.gemas), `gastou ${pkG(r.gemasHoje)} hoje`), num('Coins', pkFmt(r.coins), `gastou ${pkFmt(r.gastoHoje)} hoje`),
    num('Boss hoje', r.boss ? pkSG(r.boss.lucro) : '—', r.boss ? `${r.boss.lutas} lutas · ${r.tokens ?? '—'} tokens` : `${r.tokens ?? '—'} tokens`, r.boss ? pkCls(r.boss.lucro) : ''),
    num('Revendas hoje', String(h.revendas || 0), h.prejuizos ? `${h.prejuizos} com prejuízo` : 'nenhuma com prejuízo', ''),
  );
  const bts = el('div', 'pk-acoes');
  if (r.observador) bts.append(el('span', 'tip', '👁️ Só observando: o app não manda nada ao jogo')); else bts.append(pkSwitch(r.ligado, r.ligado ? 'App ligado' : 'App parado', () => ctl('ligar', !r.ligado, `${pkNome(c)}: ${!r.ligado ? 'ligado' : 'parado'}`)));
  const modo = pkSwitch(!r.simulacao, r.simulacao ? 'Simulação (não gasta)' : 'Modo real', () => {
    if (r.simulacao && !confirm(`Modo real em ${pkNome(c)}: o app passa a comprar e vender de verdade, com os limites de Coins e Gemas da conta. Continuar?`)) { renderTrader(); return; }
    ctl('simulacao', !r.simulacao, `${pkNome(c)}: ${r.simulacao ? 'modo real' : 'simulação'}`);
  }, 'Modo real compra e vende de verdade; em simulação nada é gasto.'); if (!r.simulacao) modo.classList.add('real');
  bts.append(modo, el('span', 'pk-esp-flex'), pkBotao('negociação', 'Pedir algo', 'ghost pk-bt' + (pkPedirAberto ? ' on' : ''), () => { pkPedirAberto = !pkPedirAberto; renderTrader(); }), pkBotao('hunt', 'Abrir no jogo', 'ghost pk-bt', async () => { await window.idle.invoke('poke:select', c.id).catch(() => {}); go('poke'); }));
  cab.append(nums, bts);

  // ---- 💬 pedido rápido: uma decisão sua, em português, vira regra com prazo ----
  if (!pkPedidos[c.id]) pkPedidos[c.id] = await window.idle.invoke('poke:pkapp:pedidos', c.id).catch(() => []);
  if (vez !== pkVez) return;
  if (pkPedirAberto) {
    const form = el('form', 'pk-chat-f'), inp = el('input'); inp.type = 'text'; inp.maxLength = 300; inp.placeholder = 'Ex.: "enquanto este boost de XP estiver ativo deixe na hunt, depois volte para o boss"'; inp.setAttribute('aria-label', 'Pedido para esta conta');
    const env = el('button', 'primary', 'Enviar'); env.type = 'submit'; const resp = el('div', 'pk-chat-r'); form.append(inp, env);
    form.onsubmit = async (e) => {
      e.preventDefault(); const t = inp.value.trim(); if (!t) return;
      env.disabled = true; resp.className = 'pk-chat-r'; resp.textContent = 'Entendendo o pedido…';
      const x = await window.idle.invoke('poke:pkapp:pedido', c.id, t).catch((er) => ({ ok: false, erro: String(er) }));
      env.disabled = false;
      if (x && x.ok) { inp.value = ''; pkPedidos[c.id] = null; resp.className = 'pk-chat-r ok'; resp.textContent = x.resposta; setTimeout(() => renderTrader(), 1200); }
      else { resp.className = 'pk-chat-r bad'; resp.textContent = (x && x.erro) || 'Não entendi. Tente dizer o que fazer e até quando.'; }
    };
    cab.append(form, resp); setTimeout(() => inp.focus(), 0);
  }
  for (const p of (Array.isArray(pkPedidos[c.id]) ? pkPedidos[c.id] : []).filter((x) => x.estado === 'ativa')) {
    const l = el('div', 'pk-chat-l'), quando = p.cond && p.cond.tipo === 'ate' ? `até ${pkHora(p.cond.ate)}` : 'sem prazo';
    l.append(el('span', 'pk-pill ok', 'pedido ativo'), el('span', null, p.resposta || p.texto), el('small', 'muted', quando));
    if (p.depois) l.append(button('Encerrar e fazer o depois', 'ghost', async () => { pkPedidos[c.id] = await window.idle.invoke('poke:pkapp:cancelarPedido', c.id, p.id, true); renderTrader(); }));
    l.append(button('Cancelar', 'ghost', async () => { pkPedidos[c.id] = await window.idle.invoke('poke:pkapp:cancelarPedido', c.id, p.id, false); renderTrader(); }));
    cab.append(l);
  }
  root.append(cab);

  // ---- grupos e telas ----
  const grupo = pkGrupoDe(pkTab) || PK_GRUPOS[0], tela = pkTelaAtual();
  const nav = el('nav', 'pk-nav-g'); nav.setAttribute('aria-label', 'Telas do painel');
  for (const [k, rot, ico] of PK_GRUPOS) { const b = pkBotao(ico, rot, k === grupo[0] ? 'on' : '', () => { pkTab = k; pkGuardar(); renderTrader(true); }); if (k === grupo[0]) b.setAttribute('aria-current', 'page'); nav.append(b); }
  root.append(nav);
  if (grupo[3].length > 1) { const sub = el('div', 'pk-subs'); for (const [k, rot] of grupo[3]) { const b = el('button', k === tela ? 'on' : null, rot); b.type = 'button'; b.onclick = () => pkIr(k.replace(/^e:/, '')); sub.append(b); } root.append(sub); }
  const corpo = el('div', 'pk-tela'); root.append(corpo);
  if (irTopo) rolador.scrollTop = Math.min(rolagem, nav.offsetTop - 8); else rolador.scrollTop = rolagem;
  if (tela === 'hoje') pkHoje(corpo, s, c);
  else if (tela === 'parecer') await pkParecer(corpo, s, c);
  else if (tela === 'decisoes') await pkDecisoes(corpo, s, c);
  else if (tela === 'mercado') await pkMercado(corpo, s, c);
  else if (tela === 'paraVender') await pkParaVender(corpo);
  else if (tela === 'bossTodas') await pkBossTodas(corpo);
  else if (tela === 'patrimonio') await pkPatrimonio(corpo);
  else if (tela === 'fontes') await pkFontes(corpo);
  else if (tela === 'especies') await pkEstudoEsp(corpo, c);
  else if (tela === 'farm') await pkFarmTela(corpo, s);
  else if (tela === 'controle') await pkControle(corpo, s, c);
  else await pkEspelho(corpo, c, tela.slice(2));
  if (vez !== pkVez) return;
  if (tela === 'e:boss') {   // 6.96: a leitura do histórico inteiro foi para o fim, recolhida
    const d = el('details', 'card pk-det'); d.open = !!pkRelAberto; d.append(el('summary', null, 'Desde o começo da conta (lê todo o histórico do jogo)')); corpo.append(d);
    const abrir = () => { if (d.open && !d.dataset.lido) { d.dataset.lido = '1'; pkRelBoss(d, c); } }; d.addEventListener('toggle', () => { pkRelAberto = d.open; abrir(); }); abrir();
  }
  if (!irTopo) rolador.scrollTop = rolagem;
}

// ---------- Resumo: o que precisa de você, casas, vitrine e o que o app acabou de fazer ----------
function pkHoje(root, s, c) {
  const r = c.r, h = r.hoje || {}, cs = r.casasDet || [];
  const grade = el('div', 'pk-grade'), esq = el('div', 'pk-col'), dir = el('div', 'pk-col'); grade.append(esq, dir); root.append(grade);
  const titulo = (t, extra) => { const d = el('div', 'pk-tit'); d.append(el('h2', null, t)); if (extra) d.append(extra); return d; };
  const alertas = [...(r.auditoria || [])]; for (const x of cs) if (!x.nome) alertas.push(`Casa ${x.id} vazia: o app procura um pokémon para ela.`);
  if (alertas.length) { const a = el('div', 'card pk-atencao'); a.append(titulo('Precisa de atenção')); for (const x of alertas.slice(0, 6)) a.append(el('p', null, x)); esq.append(a); }
  // meta de nível
  if (r.meta && r.nivel && r.nivel < r.meta) { const m = el('div', 'card'); m.append(titulo('Meta de nível', el('span', 'muted', `Nv ${Number(r.nivel).toLocaleString('pt-BR')} de ${Number(r.meta).toLocaleString('pt-BR')}`)), pkBarra(Math.pow(r.nivel / r.meta, 3))); m.append(el('small', 'muted', `${(Math.pow(r.nivel / r.meta, 3) * 100).toFixed(1).replace('.', ',')}% do XP total${r.metaDias ? ` · cerca de ${r.metaDias} dias no ritmo de agora` : ''}`)); esq.append(m); }
  // casas
  const k = el('div', 'card'); k.append(titulo('Casas', button('Ver', 'ghost', () => pkIr('casasA'))));
  const lista = el('div', 'pk-casas');
  for (const x of cs) {
    const l = el('div', 'pk-casa' + (x.nome ? '' : ' vazia')), t = el('div', 'pk-casa-t'); t.append(el('b', null, x.nome ? `${x.shiny ? '✨ ' : ''}${x.nome}` : 'Vazia'), el('small', null, x.nome ? (x.bot && x.alvo ? `Nv ${pkN(x.nv)} → ${pkN(x.alvo)}` : `Nv ${pkN(x.nv)}`) : `casa ${x.id}`));
    l.append(t); if (x.nome) { if (x.bot && x.alvo) l.append(pkBarra(Math.min(1, Math.pow((x.nv || 1) / x.alvo, 3)))); l.append(el('small', 'muted', `${x.bot ? 'para vender' : 'seu, fica'}${x.pct ? ` · ${x.pct}% do XP` : ''}`)); } lista.append(l);
  }
  if (r.xpShare && r.xpShare.length) for (const x of r.xpShare) { const l = el('div', 'pk-casa'), t = el('div', 'pk-casa-t'); t.append(el('b', null, x.nome), el('small', null, x.alvo ? `Nv ${pkN(x.nv)} → ${pkN(x.alvo)}` : `Nv ${pkN(x.nv)}`)); l.append(t); if (x.alvo) l.append(pkBarra(Math.min(1, Math.pow(x.nv / x.alvo, 3)))); l.append(el('small', 'muted', 'XP Share · 5% do XP')); lista.append(l); }
  if (!cs.length) lista.append(el('p', 'muted', 'Esta conta não tem casa em uso.')); k.append(lista); esq.append(k);
  // vitrine
  const v = el('div', 'card'); v.append(titulo('Vitrine', el('span', 'muted', `${r.vitrine.usadas} de 10`)));
  const pts = el('div', 'pk-vagas'); for (let i = 0; i < 10; i++) pts.append(el('i', i < r.vitrine.usadas ? 'on' : null)); v.append(pts);
  const L = el('div', 'pk-linhas'), lin = (rot, val, cls) => { const d = el('div', 'pk-lin'); d.append(el('span', null, rot), el('b', cls || null, val)); return d; };
  L.append(lin('Esperando vaga', r.vitrine.fila ? String(r.vitrine.fila) : 'ninguém', r.vitrine.fila >= 8 ? 'bad' : ''), lin('Esperando casa', r.vitrine.filaCasa ? String(r.vitrine.filaCasa) : 'ninguém'), lin('Parados há mais de 48 h', String(h.parados || 0), h.parados ? 'bad' : ''), lin('Vendas e compras hoje', `${h.vendas || 0} e ${h.compras || 0}`)); v.append(L); esq.append(v);
  // o que aconteceu
  const a = el('div', 'card'); a.append(titulo('O que o app fez', button('Ver tudo', 'ghost', () => pkIr('decisoes'))));
  const imp = (r.decisoes || []).filter((d) => ['venda', 'compra', 'preço', 'boss', 'casa', 'erro', 'hunt', 'aprendizado', 'evolução'].includes(d.cat)), vistos = new Map();
  for (const d of imp) { const kk = d.cat + String(d.msg).replace(/\d[\d.,]*/g, '#').slice(0, 60); if (vistos.has(kk)) vistos.get(kk).n++; else vistos.set(kk, { d, n: 1 }); }   // repetidas viram uma linha só
  const feed = el('div', 'pk-feed'); for (const { d, n } of [...vistos.values()].slice(0, 14)) { const row = el('div', 'pk-feed-l'), t = el('span', 'pk-cat'); t.dataset.cat = d.cat; t.append(pkIco(d.cat)); const m = el('span', d.cat === 'erro' ? 'bad' : null, pkSemEmoji(d.msg)); if (n > 1) m.append(' ', el('small', 'pk-pill', `${n}×`)); row.append(el('small', 'muted', pkHora(d.em)), t, m); feed.append(row); }
  if (!vistos.size) a.append(el('p', 'muted', 'Nada ainda. As compras, vendas e trocas aparecem aqui.')); a.append(feed); dir.append(a);
  if (r.parecer) { const p = r.parecer, card = el('div', 'card'); card.append(titulo(`Parecer de ${pkDia(p.dia)}`, el('b', pkCls(p.lucroG), pkSG(p.lucroG)))); for (const l of (p.linhas || []).slice(0, 3)) card.append(el('p', 'pk-par-l', l)); card.append(button('Ler completo', 'ghost', () => pkIr('parecer'))); dir.append(card); }
  if (s.total.base && s.total.base.lider) root.append(el('p', 'tip pk-base', `${Number(s.total.base.vendas).toLocaleString('pt-BR')} vendas guardadas no banco de preços, coletadas por ${s.total.base.lider} e repassadas às outras contas.`));
}
// número com a gema menor ao lado
function pkValor(tag, cls, v) { const e = el(tag, cls || null), t = String(v), g = t.endsWith(' 🔮'); e.append(g ? t.slice(0, -3) : t); if (g) e.append(el('i', 'pk-gema', '🔮')); return e; }
const pkN = (n) => (n == null ? '?' : Number(n).toLocaleString('pt-BR'));
const pkSemEmoji = (t) => String(t).replace(/^(?:[\p{Extended_Pictographic}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}]+\s*)+/u, '');
function pkBarra(p) { const b = el('div', 'pk-prog'), i = el('i'); i.style.width = `${Math.round(Math.max(0.02, Math.min(1, p || 0)) * 100)}%`; b.append(i); return b; }

// ---------- Parecer: o fechamento de cada dia desta conta e o que o app aprendeu ----------
async function pkParecer(root, s, c) {
  if (pkRel && Date.now() - (pkRel.em || 0) > 5 * 60_000) pkRel = null;
  if (!pkRel && !pkRelCarregando) { pkRelCarregando = true; pkRel = await window.idle.invoke('poke:pkapp:relatorios').catch(() => []); pkRel.em = Date.now(); pkRelCarregando = false; }
  const x = (Array.isArray(pkRel) ? pkRel : []).find((y) => y.id === c.id);
  root.append(el('p', 'sub pk-intro', 'Perto da meia-noite (Brasília) a conta fecha o dia. Com o parecer, o app ajusta os próprios limites dentro de faixas seguras — nunca afrouxa além do que você configurou.'));
  if (!x) { root.append(emptyBox('Parecer', 'Carregando…')); return; }
  if (x.hoje) { const card = el('div', 'card'); const hh = el('div', 'pcard-head'); hh.append(el('b', null, 'Hoje até agora'), el('span', 'state ' + pkCls(x.hoje.lucroG), pkSG(x.hoje.lucroG))); card.append(hh); for (const l of x.hoje.linhas || []) card.append(el('p', 'pk-par-l', l)); root.append(card); }
  for (const rel of x.relatorios || []) {
    const card = el('div', 'card');
    const hh = el('div', 'pcard-head'); hh.append(el('b', null, `${pkDia(rel.dia)}${rel.atrasado ? ' (fechado depois)' : ''}`), el('span', 'state ' + pkCls(rel.lucroG), `${pkSG(rel.lucroG)}${rel.simulacao ? ' · simulação' : ''}`)); card.append(hh);
    for (const l of rel.linhas || []) card.append(el('p', 'pk-par-l', l));
    if (rel.ajustesAnteriores && rel.ajustesAnteriores.length) card.append(el('small', 'muted', `Vindo de ontem: ${rel.ajustesAnteriores.map((a) => `${a.rot} ${a.de} → ${a.para}`).join('; ')}`));
    root.append(card);
  }
  if (!(x.relatorios || []).length) root.append(emptyBox('Parecer', 'O primeiro parecer sai quando o app fechar o dia, perto da meia-noite.'));
  const ap = (x.aprendizado && x.aprendizado.hist) || [], ev = (x.aprendizado && x.aprendizado.itensEvitar) || [];
  if (ap.length || ev.length) {
    const card = el('div', 'card'); card.append(el('h2', 'section first', 'O que o app aprendeu'));
    if (ap.length) card.append(pkTabela(['Quando', 'Mudança', 'Por quê'], ap.map((a) => pkLinha(new Date(a.em).toLocaleDateString('pt-BR'), `${a.rot}: ${a.de} → ${a.para}`, a.porque))));
    if (ev.length) card.append(el('p', 'tip', `Itens fora do flip por prejuízo: ${ev.map((y) => `${y.nome} (até ${new Date(y.ate).toLocaleDateString('pt-BR')})`).join(' · ')}`));
    root.append(card);
  }
}

// ---------- Decisões desta conta, com filtro por tipo ----------
async function pkDecisoes(root, s, c) {
  if (!pkDec || Date.now() - pkDecEm > 60_000) { pkDec = await window.idle.invoke('poke:pkapp:decisoes', null).catch(() => []); pkDecEm = Date.now(); }
  const L = (pkDec || []).filter((d) => d.conta === pkNome(c));
  const card = el('div', 'card');
  const filtros = el('div', 'pk-chips');
  const cont = {}; for (const d of L) cont[d.cat] = (cont[d.cat] || 0) + 1;
  const chip = (k, rot, n) => { const b = pkBotao(k || 'decisoes', `${rot}${n != null ? ` · ${n}` : ''}`, 'pk-chip' + (pkDecCat === k ? ' on' : ''), () => { pkDecCat = k; renderTrader(); }); b.dataset.cat = k; return b; };
  filtros.append(chip('', 'Todas', L.length));
  for (const [k, rot] of Object.entries(pkCats)) if (cont[k]) filtros.append(chip(k, rot, cont[k]));
  const top = el('div', 'pk-barra'); top.append(filtros, button('Atualizar', 'ghost', () => { pkDec = null; renderTrader(); }));
  card.append(top);
  const F = L.filter((d) => !pkDecCat || d.cat === pkDecCat).slice(0, 250);
  card.append(F.length ? pkTabela(['Quando', 'Tipo', 'Decisão e motivo'], F.map((d) => {
    const msg = el('span', d.cat === 'erro' ? 'bad' : null, d.msg + (d.sim ? '  (simulação)' : ''));
    const tipo = el('span', 'pk-cat'); tipo.dataset.cat = d.cat; tipo.append(pkIco(d.cat), el('span', null, pkCats[d.cat] || d.cat));
    return pkLinha(`${new Date(d.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${pkHora(d.em)}`, tipo, msg);
  })) : el('p', 'tip', 'Nada nesse filtro ainda. O catálogo guarda 4 dias de decisões.'));
  root.append(card);
}

// ---------- 📗 Mercado: livro de compras e vendas de pokémon desta conta ----------
let pkLivro = null, pkLivroEm = 0, pkLivroFiltro = 'vendidos';
const pkM = (v, moeda) => (v == null || !isFinite(v) ? '—' : moeda === 'orb' ? pkG(v) : pkFmt(v));
const pkQuando = (ms) => ms ? `${new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${pkHora(ms)}` : '—';
const pkDur = (ms) => { const h = ms / 3600_000; return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${h.toFixed(h < 10 ? 1 : 0)} h` : `${Math.round(h / 24)} d`; };
async function pkMercado(root, s, c) {
  if (!pkLivro || Date.now() - pkLivroEm > 60_000) { pkLivro = await window.idle.invoke('poke:pkapp:livro', null).catch(() => []); pkLivroEm = Date.now(); }
  const L = (pkLivro || []).filter((x) => (x.contaId === c.id || x.conta === pkNome(c)) && !x.fora);   // 6.63: "fora" = tirado das contas a pedido do jogador
  const vendidos = L.filter((x) => x.venda), abertos = L.filter((x) => !x.venda), prej = vendidos.filter((x) => x.lucro != null && x.lucro < 0);
  const soma = (arr, moeda, f) => arr.filter((x) => (x.venda ? x.venda.moeda : x.moeda) === moeda).reduce((t, x) => t + (f(x) || 0), 0);
  const kp = el('div', 'pk-kpis');
  const kpi = (rot, val, sub, cls) => { const b = el('div', 'pk-kpi'); b.append(el('span', null, rot), el('b', cls || null, val)); if (sub) b.append(el('small', null, sub)); return b; };
  const lG = soma(vendidos, 'orb', (x) => x.lucro), lC = soma(vendidos, 'gold', (x) => x.lucro);
  kp.append(
    kpi('Comprados', String(L.length), `${abertos.length} em estoque · ${vendidos.length} vendidos`),
    kpi('Lucro em Gemas', pkSG(lG), `${vendidos.filter((x) => x.venda.moeda === 'orb').length} vendas em Gemas`, pkCls(lG)),
    kpi('Lucro em Coins', `${lC > 0 ? '+' : lC < 0 ? '−' : ''}${pkFmt(Math.abs(lC))}`, `${vendidos.filter((x) => x.venda.moeda === 'gold').length} vendas em Coins`, pkCls(lC)),
    kpi('Vendas com prejuízo', String(prej.length), prej.length ? 'veja no filtro Prejuízo' : 'nenhuma — a trava do livro segura o preço', prej.length ? 'bad' : 'ok'),
  );
  root.append(kp);
  const origem = { sniper: 'sniper (revenda)', casa: 'comprado para a casa', 'histórico': 'histórico do jogo', app: 'app' };
  const nomeDe = (x) => { const n = el('span'); n.append(el('b', null, `${x.shiny ? '✨ ' : ''}${x.nome}`), el('small', 'muted', `  ${origem[x.origem] || x.origem || ''}`)); return n; };
  const quandoV = (v, moeda, ms) => { const sp = el('span'); sp.append(el('b', null, pkM(v, moeda)), el('small', 'muted', `  ${pkQuando(ms)}`)); return sp; };
  // ---- esperando venda ----
  const c1 = el('div', 'card');
  const t1 = el('div', 'pk-barra'); t1.append(el('h2', 'section first', `Esperando venda · ${abertos.length}`));
  const bts = el('div', 'actions'); bts.style.gap = '8px';
  bts.append(button('Buscar preço de compra no histórico do jogo', 'ghost', async (ev) => { const bt = ev.currentTarget; bt.disabled = true; bt.textContent = 'Lendo o histórico…'; const n = await window.idle.invoke('poke:pkapp:livroColecao', c.id).catch(() => null); toast(n == null ? 'Não consegui ler agora.' : n ? `${n} pokémon ganharam o preço de compra.` : 'Nenhum pokémon novo achado no histórico.'); pkLivro = null; renderTrader(); }),
    button('Atualizar', 'ghost', () => { pkLivro = null; renderTrader(); }));
  t1.append(bts); c1.append(t1);
  c1.append(abertos.length ? pkTabela(['Pokémon', 'Comprado por', 'Nv na compra', 'Onde está', 'Desde a compra'], abertos.slice(0, 400).map((x) => pkLinha(nomeDe(x), quandoV(x.custo, x.moeda, x.em), x.nv ?? '—', x.onde ? pkPill(x.onde, x.onde === 'vitrine' ? 'ok' : x.onde === 'casa' ? 'info' : '') : '—', pkDur(Date.now() - x.em))))
    : el('p', 'tip', 'Nenhum pokémon comprado esperando venda.'));
  root.append(c1);
  // ---- vendidos ----
  const c2 = el('div', 'card');
  const chips = el('div', 'pk-chips');
  const chip = (k, rot, n) => pkBotao(k === 'vendidos' ? 'venda' : 'pulou', `${rot} · ${n}`, 'pk-chip' + ((pkLivroFiltro === 'prejuizo') === (k === 'prejuizo') ? ' on' : ''), () => { pkLivroFiltro = k; renderTrader(); });
  chips.append(chip('vendidos', 'Todos', vendidos.length), chip('prejuizo', 'Com prejuízo', prej.length));
  const t2 = el('div', 'pk-barra'); t2.append(el('h2', 'section first', `Vendidos · ${vendidos.length}`), chips); c2.append(t2);
  const F = (pkLivroFiltro === 'prejuizo' ? prej : vendidos).slice().sort((a, z) => z.venda.em - a.venda.em).slice(0, 400);
  c2.append(F.length ? pkTabela(['Pokémon', 'Compra', 'Nv compra', 'Venda', 'Nv venda', 'Recebido', 'Lucro', 'Tempo'], F.map((x) => {
    const v = x.venda;
    const lucro = x.lucro != null ? el('b', pkCls(x.lucro), `${x.lucro > 0 ? '+' : x.lucro < 0 ? '−' : ''}${pkM(Math.abs(x.lucro), v.moeda)}${x.moeda !== v.moeda ? ' *' : ''}`) : '—';
    return pkLinha(nomeDe(x), quandoV(x.custo, x.moeda, x.em), x.nv ?? '—', v.bruto == null ? el('span', 'muted', `conferindo no histórico… ${pkQuando(v.em)}`) : quandoV(v.bruto, v.moeda, v.em), v.nv ?? '—', v.recebe == null ? '—' : pkM(v.recebe, v.moeda) + (v.conf ? ' ✓' : ' ·'), lucro, pkDur(v.em - x.em));
  })) : el('p', 'tip', 'Nada vendido ainda.'));
  c2.append(el('p', 'tip', 'Recebido já sem a comissão de 15%. O preço da venda é conferido com o histórico do jogo (✓ = conferido, · = ainda não). * = comprado numa moeda e vendido na outra (lucro pelo câmbio do dia). Guardado na conta e num arquivo do PC (pkapp-livro); nenhum pokémon anotado é anunciado abaixo do custo + comissão.'));
  root.append(c2);
}

// ---------- Estudo de espécies: melhores spots de revenda e onde upar vale a pena ----------
async function pkEstudoEsp(root, c) {
  const r = await window.idle.invoke('poke:pkapp:estudoEsp', c.id).catch(() => null);
  const card = el('div', 'card');
  card.append(el('h2', 'section first', `Estudo de espécies${r ? ` · ${r.total} estudadas` : ''}`));
  if (!r || !r.itens.length) { card.append(el('p', 'tip', 'O app estuda 30 espécies a cada 10 min pelo banco de vendas (14 dias). Volte daqui a pouco.')); root.append(card); return; }
  const M_ = (v, m) => (m === 'orb' ? pkG(v) : pkFmt(v)), nome = (x) => `${x.shiny ? '✨ ' : ''}${x.nome}`, moe = (x) => (x.moeda === 'orb' ? 'Gemas' : 'Coins');
  const spots = r.itens.filter((x) => x.n >= 5 && x.margem > 0).sort((a, z) => z.spot - a.spot).slice(0, 15);
  card.append(el('h3', 'section', 'Melhores spots de revenda (no nível mais vendido: comprar no 1º quartil, vender na mediana, × vendas por dia)'));
  card.append(spots.length ? pkTabela(['Pokémon', 'Moeda', 'Vendas/dia', 'Compra boa (1º quartil)', 'Vende (mediana)', 'Sobra por venda', 'Nível vale?'], spots.map((x) => pkLinha(el('b', null, nome(x)), moe(x), x.porDia, M_(x.compraBoa ?? x.p25, x.moeda), M_(x.vendeMed ?? x.p50, x.moeda), el('b', 'ok', M_(x.margem, x.moeda)), x.efeitoNivel == null ? '—' : `×${x.efeitoNivel}`))) : el('p', 'tip', 'Ainda sem espécies com dados suficientes.'));
  const upar = r.itens.filter((x) => x.efeitoNivel != null && x.n >= 8).sort((a, z) => z.efeitoNivel - a.efeitoNivel);
  card.append(el('h3', 'section', 'Upar vale a pena? (preço mediano Nv ≥ 500 ÷ Nv < 200)'));
  card.append(upar.length ? pkTabela(['Pokémon', 'Moeda', 'Vendas/dia', 'Efeito do nível', 'Leitura'], [...upar.slice(0, 10), ...upar.slice(-5).reverse()].filter((x, i, A) => A.indexOf(x) === i).map((x) => pkLinha(el('b', null, nome(x)), moe(x), x.porDia, el('b', x.efeitoNivel >= 1.5 ? 'ok' : x.efeitoNivel < 1.2 ? 'bad' : null, `×${x.efeitoNivel}`), x.efeitoNivel >= 1.5 ? 'upar compensa' : x.efeitoNivel < 1.2 ? 'o mercado não paga pelo nível' : 'pouco')))
    : el('p', 'tip', 'Ainda sem espécies com vendas em nível baixo e alto suficientes.'));
  card.append(el('p', 'tip', 'Aprendizado em uso: o sniper não compra espécie que ficou parada sem nenhuma venda em 14 dias, nem nível alto de espécie em que o nível não vale (acima da mediana). Cada anúncio parado há 24 h+ ganha um diagnóstico em Decisões : caro para a nota, espécie sem saída, ou gira pouco.'));
  root.append(card);
}

// ---------- 👑 Boss pelo histórico completo (tokens comprados, preço médio, drops vendidos, lucro) ----------
let pkRelTimer = null, pkRelAberto = false;
// Boss em todas as contas (pedido do jogador): o ganho real de cada uma e o total, pelo livro do boss de cada conta
// 6.96 (25/12: "deixe as informações mais claras"): lucro = drops do dia (preço de agora, sem comissão) − custo dos tokens usados. As vendas de
// dias sem luta anotada (custo perdido na formatação) ficam fora — antes entravam como lucro puro (+165 mil 🔮).
async function pkBossTodas(root) {
  const card = el('div', 'card'); root.append(card);
  card.append(el('h2', 'section first', 'Boss nas 4 contas'));
  const box = el('div'); card.append(box); box.append(el('div', 'muted', 'lendo as contas…'));
  const lista = await window.idle.invoke('poke:pkapp:bossTodas').catch(() => null);
  box.textContent = '';
  if (!Array.isArray(lista) || !lista.length) { box.append(el('div', 'muted', 'Nenhuma conta respondeu (abra as contas no PokeIdle).')); return; }
  const n = (v) => Math.round(v || 0).toLocaleString('pt-BR'), g = (v) => `${n(v)} 🔮`, sgT = (v) => `${v >= 0 ? '+' : '−'}${n(Math.abs(v || 0))} 🔮`, sg = (v) => el('b', v >= 0 ? 'pk-bom' : 'pk-ruim', sgT(v)), dec = (v) => Number(v).toFixed(2).replace('.', ',');
  const boas = lista.filter((x) => x.r && x.r.conta), soma = (k) => boas.reduce((t, x) => ({ lutas: t.lutas + x.r.conta[k].lutas, lucro: t.lucro + x.r.conta[k].lucro }), { lutas: 0, lucro: 0 });
  const tokens = boas.reduce((t, x) => t + Number(x.r.tokensAgora ?? x.r.tokens?.qtd ?? 0), 0), drops = boas.reduce((t, x) => t + (x.r.estoqueDrops || 0), 0);
  const kp = el('div', 'pk-kpis');
  const kpi = (rot, val, sub, cls) => { const b = el('div', 'pk-kpi'); b.append(el('span', null, rot), el('b', cls || null, val), el('small', null, sub)); return b; };
  for (const [k, rot] of [['hoje', 'Lucro hoje'], ['ontem', 'Lucro ontem'], ['d7', 'Lucro em 7 dias']]) { const x = soma(k); kp.append(kpi(rot, x.lutas ? sgT(x.lucro) : '—', x.lutas ? `${n(x.lutas)} lutas · ${dec(x.lucro / x.lutas)} 🔮 cada` : 'nenhuma luta', x.lutas ? (x.lucro >= 0 ? 'ok' : 'bad') : null)); }
  kp.append(kpi('Para usar e vender', `${n(tokens)} tokens`, `+ ~${g(drops)} em drops à venda ou na mochila`));
  box.append(kp);
  box.append(el('h3', 'section', 'Cada conta'));
  const tab = el('table', 'pk-tab'); const cab = el('tr'); for (const t of ['Conta', 'O que está fazendo', 'Lutas hoje', 'Lucro hoje', 'Lucro em 7 dias', 'Tokens', 'Drops para vender']) cab.append(el('th', null, t)); tab.append(cab);
  for (const x of lista) {
    const tr = el('tr'), r = x.r || {};
    if (!r.conta) { tr.append(el('td', null, x.nome || '?'), el('td', 'muted', r.erro || (r.nick ? 'atualizando o app desta conta…' : 'sem resposta'))); tab.append(tr); continue; }
    const cel = (v, tem) => { const td = el('td'); td.append(tem ? sg(v) : el('span', 'muted', '—')); return td; }, sit = el('td'); sit.append(el('span', r.situacao?.cls === 'bom' ? 'pk-bom' : r.situacao?.cls === 'ruim' ? 'pk-ruim' : 'muted', r.situacao?.t || '—'));
    if (r.tokenPausaAte > Date.now()) sit.append(el('div', 'pk-ruim', `Compra de token pausada: ${r.tokenPausaMotivo}`));
    tr.append(el('td', null, r.nick || x.nome), sit, el('td', null, n(r.conta.hoje.lutas)), cel(r.conta.hoje.lucro, r.conta.hoje.lutas), cel(r.conta.d7.lucro, r.conta.d7.lutas), el('td', null, `${n(r.tokensAgora ?? r.tokens?.qtd)}${r.tokens?.medio != null ? ` (a ${dec(r.tokens.medio)} 🔮)` : ''}`), el('td', null, r.dropsQtd ? `${n(r.dropsQtd.anun)} à venda · ${n(r.dropsQtd.inv)} na mochila (~${g(r.estoqueDrops)})` : '—'));
    tab.append(tr);
  }
  box.append(tab);
  const dias = {}; for (const x of boas) for (const d of x.r.dias || []) if (d.lutas > 0) { const o = (dias[d.dia] ||= { lutas: 0, custo: 0, valor: 0 }); o.lutas += d.lutas; o.custo += d.custo || 0; o.valor += d.dropsValor || 0; }
  const ks = Object.keys(dias).sort().reverse().slice(0, 14);
  box.append(el('h3', 'section', 'Por dia, somando as contas'));
  if (ks.length) {
    const t2 = el('table', 'pk-tab'), c2 = el('tr'); for (const t of ['Dia', 'Lutas', 'Tokens custaram', 'Drops valem', 'Lucro', 'Por luta']) c2.append(el('th', null, t)); t2.append(c2);
    for (const k of ks) { const o = dias[k], tr = el('tr'), tg = el('td'); tg.append(sg(o.valor - o.custo)); tr.append(el('td', null, `${k.slice(8, 10)}/${k.slice(5, 7)}`), el('td', null, n(o.lutas)), el('td', null, g(o.custo)), el('td', null, g(o.valor)), tg, el('td', null, `${dec((o.valor - o.custo) / o.lutas)} 🔮`)); t2.append(tr); }
    box.append(t2);
  } else box.append(el('div', 'muted', 'Nenhuma luta anotada ainda.'));
  const semCusto = boas.reduce((t, x) => t + (x.r.conta.semCusto || 0), 0);
  box.append(el('p', 'tip', `Lucro = o que os drops renderam de verdade (os que faltam vender, pelo preço de agora), sem a comissão − o que os tokens usados custaram de verdade.${semCusto > 0 ? ` Fora da conta: ${g(semCusto)} de vendas em dias sem luta anotada — o custo daqueles tokens se perdeu, então não dá para dizer quanto foi lucro.` : ''}`));
}

/* 🏠 7.48 Para vender (o jogador, 28/12: "faça uma aba de análise das casas, que vá analisando o preço de cada coisa para eu colocar vender"):
 * o que está nas casas das contas, por quanto anunciar e se vale esperar subir. Só mostra: quem anuncia é a pessoa. */
async function pkParaVender(root) {
  const card = el('div', 'card'); root.append(card); card.append(el('h2', 'section first', 'O que vender nas 4 contas'));
  const box = el('div'); card.append(box); box.append(el('div', 'muted', 'calculando os preços…'));
  const lista = await window.idle.invoke('poke:pkapp:paraVender').catch(() => null); box.textContent = '';
  const boas = (Array.isArray(lista) ? lista : []).filter((x) => x.r && !x.r.erro && Array.isArray(x.r.casas));
  if (!boas.length) { box.append(el('div', 'muted', 'Nenhuma conta respondeu (abra as contas no PokeIdle).')); return; }
  if (boas.some((x) => !x.r.pronto)) box.append(el('p', 'tip', 'As vendas do mercado ainda estão carregando: os preços aparecem em alguns minutos.'));
  const nv = (v) => `Nv ${Math.round(v || 0).toLocaleString('pt-BR')}`, g = (v) => `${Math.round(v).toLocaleString('pt-BR')} 🔮`, nota = (v) => (v == null ? '' : ` · nota ${Number(v).toFixed(2).replace('.', ',')}`), hs = (h) => (h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} dias`);
  const preco = (p) => { const d = el('span'); if (!p || !(p.coins || p.gemas)) { d.append(el('span', 'muted', 'poucas vendas')); return d; } const L = []; if (p.coins) L.push(['gold', `${pkFmt(p.coins)} Coins`]); if (p.gemas) L.push(['orb', g(p.gemas)]); L.sort((a) => (a[0] === p.melhor ? -1 : 1)); L.forEach(([k, t], i) => d.append(i ? ' ou ' : '', el(i ? 'span' : 'b', i ? 'muted' : null, t))); const nV = p.melhor === 'orb' ? p.nG : p.nC; if (nV) d.append(el('div', 'muted', `${nV} vendas parecidas`)); return d; };
  const cop = (p) => { const v = p.melhor === 'orb' ? p.gemas : p.coins || p.gemas; const b = button('Copiar preço', 'ghost', () => { navigator.clipboard.writeText(String(v)).then(() => toast(`Copiado: ${Number(v).toLocaleString('pt-BR')} ${p.melhor === 'orb' || !p.coins ? 'Gemas' : 'Coins'}`), () => toast('Não consegui copiar.')); }); return b; };
  const tabela = (cab, linhas) => { const t = el('table', 'pk-tab'), c = el('tr'); for (const x of cab) c.append(el('th', null, x)); t.append(c); for (const l of linhas) { const tr = el('tr'); for (const x of l) { const td = el('td'); td.append(x == null ? '—' : x); tr.append(td); } t.append(tr); } return t; };
  const nomeP = (x) => { const d = el('span'); d.append(el('b', null, `${x.shiny ? '✨ ' : ''}${x.nome}`), el('div', 'muted', `${nv(x.nv)}${nota(x.nota)}${x.seu ? ' · seu' : ''}`)); return d; };
  const casas = boas.flatMap((x) => x.r.casas.map((c) => ({ conta: x.r.nick || x.nome, ...c }))), vender = casas.filter((c) => c.plano?.acao === 'vender').sort((a, z) => (z.agora?.liq || 0) - (a.agora?.liq || 0)), espera = casas.filter((c) => c.plano?.acao === 'esperar').sort((a, z) => (a.plano.horas || 0) - (z.plano.horas || 0)), treino = casas.filter((c) => c.acao === 'treino'), resto = casas.filter((c) => c.acao !== 'treino' && !['vender', 'esperar'].includes(c.plano?.acao));
  const kp = el('div', 'pk-kpis'), kpi = (rot, val, sub, cls) => { const b = el('div', 'pk-kpi'); b.append(el('span', null, rot), el('b', cls || null, val), el('small', null, sub)); return b; }, soma = (L, f) => L.reduce((t, x) => t + (f(x) || 0), 0), vaz = soma(boas, (x) => x.r.vazias);
  kp.append(kpi('Vender agora', String(vender.length), vender.length ? `~${pkFmt(soma(vender, (c) => c.agora.liq))} Coins líquidos` : 'nada pronto', vender.length ? 'ok' : null), kpi('Vale esperar', String(espera.length), espera.length ? `o próximo em ~${hs(espera[0].plano.horas || 0)}` : 'nenhum subindo'), kpi('Casas vazias', String(vaz), vaz ? 'veja abaixo quem colocar' : 'todas ocupadas', vaz ? 'bad' : null)); box.append(kp);
  const evo = (c) => (c.fim && c.nv >= c.nvEvo ? el('div', 'pk-bom', `evolua para ${c.fim} antes`) : '');
  box.append(el('h3', 'section', 'Vender agora'));
  box.append(vender.length ? tabela(['Conta', 'Casa', 'Pokémon', 'Anuncie por', 'Você recebe', ''], vender.map((c) => { const p = nomeP(c); p.append(evo(c)); return [c.conta, `#${c.casa}`, p, preco(c.agora), `~${pkFmt(c.agora.liq)} Coins`, cop(c.agora)]; })) : el('div', 'muted', 'Nenhum pokémon das casas rende mais vendido já.'));
  box.append(el('h3', 'section', 'Vale esperar subir'));
  box.append(espera.length ? tabela(['Conta', 'Casa', 'Pokémon', 'Vale agora', 'Espere até', 'Anuncie então por', 'Falta'], espera.map((c) => [c.conta, `#${c.casa}`, nomeP(c), preco(c.agora), `${nv(c.plano.nv)}${c.fim ? ` (${c.fim})` : ''}`, preco(c.plano), hs(c.plano.horas || 0)])) : el('div', 'muted', 'Nenhum.'));
  if (treino.length) { box.append(el('h3', 'section', 'Seus shinies treinando (só referência)')); box.append(tabela(['Conta', 'Casa', 'Pokémon', 'Vale hoje'], treino.map((c) => [c.conta, `#${c.casa}`, nomeP(c), preco(c.agora)]))); }
  if (resto.length) { box.append(el('h3', 'section', 'Sem preço para sugerir')); box.append(tabela(['Conta', 'Casa', 'Pokémon', 'Por quê'], resto.map((c) => [c.conta, `#${c.casa}`, nomeP(c), c.acao === 'notaBaixa' ? 'nota abaixo de 3,5 mesmo evoluído: o mercado não aceita' : 'poucas vendas parecidas nos últimos 14 dias']))); }
  const prox = boas.flatMap((x) => (x.r.proximos || []).slice(0, 5).map((p) => ({ conta: x.r.nick || x.nome, ...p })));
  if (prox.length) { box.append(el('h3', 'section', 'Quem colocar nas casas')); box.append(tabela(['Conta', 'Pokémon', 'Vira', 'Venda no', 'Por', 'Tempo de casa'], prox.map((p) => [p.conta, nomeP(p), p.fim || '—', nv(p.L), p.moeda === 'orb' ? g(p.preco) : `${pkFmt(p.preco)} Coins`, hs(p.horas)]))); }
  const naC = boas.flatMap((x) => (x.r.naConta || []).map((p) => ({ conta: x.r.nick || x.nome, ...p }))).sort((a, z) => z.liq - a.liq).slice(0, 20);
  if (naC.length) { box.append(el('h3', 'section', 'Fora das casas e já vendável (Nv 300+)')); box.append(tabela(['Conta', 'Pokémon', 'Anuncie por', ''], naC.map((p) => [p.conta, nomeP(p), preco(p), cop(p)]))); }
  const an = boas.flatMap((x) => (x.r.anuncios || []).map((p) => ({ conta: x.r.nick || x.nome, ...p }))).filter((p) => p.pct != null && (p.pct >= 15 || p.pct <= -15)).sort((a, z) => z.pct - a.pct);
  if (an.length) { box.append(el('h3', 'section', 'Anúncios fora do preço')); box.append(tabela(['Conta', 'Pokémon', 'Está por', 'Preço das vendas', 'Diferença'], an.map((p) => { const f = (v) => (p.moeda === 'orb' ? g(v) : `${pkFmt(v)} Coins`); return [p.conta, nomeP(p), f(p.preco), f(p.ref), el('b', p.pct > 0 ? 'pk-ruim' : 'pk-bom', `${p.pct > 0 ? '+' : ''}${p.pct}%`)]; }))); }
  box.append(el('p', 'tip', 'Preços pelas vendas reais parecidas (espécie, nível, nota e IV) dos últimos 14 dias. "Vale esperar" quando subir rende pelo menos 10% a mais em até 7 dias. "Seu" = pokémon que você marcou ou comprou. O app só mostra: quem anuncia é você.'));
}

// ⏱️ Lucro por hora de cada fonte, nas 4 contas (7.30)
async function pkFontes(root) {
  const card = el('div', 'card'); root.append(card);
  card.append(el('h2', 'section first', 'Lucro por hora de cada fonte — últimos 7 dias'));
  const box = el('div'); card.append(box); box.append(el('div', 'muted', 'lendo as contas…'));
  const lista = await window.idle.invoke('poke:pkapp:lucroFontes', 7).catch(() => null); box.textContent = '';
  const boas = (Array.isArray(lista) ? lista : []).filter((x) => x.r && !x.r.erro && x.r.total);
  if (!boas.length) { box.append(el('div', 'muted', 'Nenhuma conta respondeu (abra as contas no PokeIdle).')); return; }
  const h1 = (v) => (v == null || !isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 })} 🔮`);
  const F = [['boss', 'Boss (hora dentro do boss)', 'lutas'], ['casa', 'Casas', 'vendas'], ['sniper', 'Sniper de pokémon', 'vendas'], ['itens', 'Itens', 'vendas'], ['outros', 'Outras revendas', 'vendas']];
  const cel = (x, un) => { const d = el('div'); if (!x || !x.n) { d.append(el('span', 'muted', '—')); return d; } d.append(el('b', pkCls(x.g) === 'bad' ? 'pk-ruim' : 'pk-bom', `${h1(x.porH)}/h`), el('div', 'muted', `${h1(x.dia)} por dia · ${x.n.toLocaleString('pt-BR')} ${un}`)); return d; };
  const linhas = F.filter(([k]) => boas.some((x) => x.r[k]?.n)).map(([k, rot, un]) => pkLinha(rot, ...boas.map((x) => cel(x.r[k], un)), h1(boas.reduce((t, x) => t + (x.r[k]?.dia || 0), 0))));
  const tot = pkLinha(el('b', null, 'Tudo, por hora do dia'), ...boas.map((x) => { const d = el('div'); d.append(el('b', x.r.total.g < 0 ? 'pk-ruim' : 'pk-bom', `${h1(x.r.total.porH)}/h`), el('div', 'muted', `${h1(x.r.total.dia)} por dia`)); return d; }), h1(boas.reduce((t, x) => t + (x.r.total.dia || 0), 0)));
  const rola = el('div'); rola.style.overflowX = 'auto'; rola.append(pkTabela(['Fonte', ...boas.map((x) => x.r.nick || x.nome), 'As contas, por dia'], [...linhas, tot])); box.append(rola);
  const cs = boas.filter((x) => x.r.casa?.porCasa != null && x.r.casa.n).map((x) => `${x.r.nick || x.nome} ${h1(x.r.casa.porCasa)}/h`);
  if (cs.length) box.append(el('p', 'tip', `Cada casa rende: ${cs.join(' · ')}.`));
  const curtas = boas.filter((x) => x.r.horas < 150).map((x) => `${x.r.nick || x.nome} (${Math.round(x.r.horas)} h)`);
  box.append(el('p', 'tip', `Tudo sem a comissão e com as Coins pelo câmbio de hoje. Casas, sniper e itens: só o que já vendeu. Boss: o que os drops valem hoje menos o que os tokens custaram. O boss tira a conta da hunt, por isso a hora dele conta só o tempo lutando; casas, sniper e itens correm junto com a hunt. O XP ganho na hunt não entra.${curtas.length ? ` Histórico curto: ${curtas.join(', ')}.` : ''}`));
}

// 💼 Patrimônio de todas as contas (6.39): quanto daria em Gemas vendendo tudo, já sem a comissão
async function pkPatrimonio(root) {
  const card = el('div', 'card'); root.append(card);
  card.append(el('h2', 'section first', 'Patrimônio — quanto daria em Gemas vendendo tudo'));
  const box = el('div'); card.append(box); box.append(el('div', 'muted', 'somando as contas…'));
  const lista = await window.idle.invoke('poke:pkapp:patrimonio').catch(() => null);
  box.textContent = '';
  if (!Array.isArray(lista) || !lista.length) { box.append(el('div', 'muted', 'Nenhuma conta respondeu (abra as contas no PokeIdle).')); return; }
  const g = (v) => `${Math.round(v || 0).toLocaleString('pt-BR')} 🔮`, c = (v) => v >= 1e9 ? (v / 1e9).toFixed(2).replace('.', ',') + 'B' : (v / 1e6).toFixed(1).replace('.', ',') + 'M';
  const tab = el('table', 'pk-tab'); const cab = el('tr'); for (const t of ['Conta', 'Gemas', 'Coins (em Gemas)', 'Pokémon', 'Itens', 'Casas', 'Total']) cab.append(el('th', null, t)); tab.append(cab);
  const tot = { gemas: 0, coinsG: 0, pk: 0, it: 0, casas: 0, total: 0, coins: 0 };
  for (const x of lista) {
    const r = x.r || {}, tr = el('tr');
    if (r.erro || r.total == null) { tr.append(el('td', null, x.nome || '?'), el('td', 'muted', r.erro || 'sem resposta')); tab.append(tr); continue; }
    tot.gemas += r.gemas; tot.coinsG += r.coinsG; tot.coins += r.coins; tot.pk += r.pk.g; tot.it += r.itens.g; tot.casas += r.casas.g; tot.total += r.total;
    tr.append(el('td', null, r.nick || x.nome), el('td', null, g(r.gemas)), el('td', null, `${g(r.coinsG)} (${c(r.coins)})`), el('td', null, `${g(r.pk.g)} · ${r.pk.n} pokémon${r.pk.fora ? ` (${r.pk.fora} o mercado não aceita)` : ''}${r.pk.semPreco ? ` (${r.pk.semPreco} sem preço)` : ''}`), el('td', null, g(r.itens.g)), el('td', null, `${g(r.casas.g)} · ${r.casas.lista.length} casa(s)`), el('th', null, g(r.total)));
    tab.append(tr);
  }
  const trT = el('tr', 'pk-total'); trT.append(el('th', null, 'Total'), el('th', null, g(tot.gemas)), el('th', null, `${g(tot.coinsG)} (${c(tot.coins)})`), el('th', null, g(tot.pk)), el('th', null, g(tot.it)), el('th', null, g(tot.casas)), el('th', null, g(tot.total)));
  tab.append(trT); box.append(tab);
  // os mais valiosos
  const pks = lista.flatMap((x) => (x.r?.pk?.lista || []).map((p) => ({ ...p, conta: x.r?.nick || x.nome }))).sort((a, z) => z.g - a.g).slice(0, 15);
  const its = lista.flatMap((x) => (x.r?.itens?.lista || []).map((p) => ({ ...p, conta: x.r?.nick || x.nome }))).sort((a, z) => z.g - a.g).slice(0, 15);
  const cs = lista.flatMap((x) => (x.r?.casas?.lista || []).map((p) => ({ ...p, conta: x.r?.nick || x.nome })));
  card.append(el('h2', 'section', 'Pokémon mais valiosos'));
  const t1 = el('table', 'pk-tab'); const h1 = el('tr'); for (const t of ['Pokémon', 'Conta', 'Onde', 'Vale (líquido)', 'Preço por']) h1.append(el('th', null, t)); t1.append(h1);
  for (const p of pks) { const r = el('tr'); r.append(el('td', null, `${p.shiny ? '✨ ' : ''}${p.nome} Nv ${Number(p.nv || 0).toLocaleString('pt-BR')}${p.nota != null ? ` · nota ${Number(p.nota).toFixed(2).replace('.', ',')}` : ''}`), el('td', null, p.conta), el('td', null, p.onde), el('td', null, g(p.g)), el('td', 'muted', `${p.como || 'sem preço'}${p.aoe || p.z ? ` · inclui ${[p.aoe ? `AoE ${g(p.aoe)}` : '', p.z ? `Z-Move ${g(p.z)}` : ''].filter(Boolean).join(' e ')}` : ''}`)); t1.append(r); }
  card.append(t1);
  card.append(el('h2', 'section', 'Itens mais valiosos'));
  const t2 = el('table', 'pk-tab'); const h2 = el('tr'); for (const t of ['Item', 'Conta', 'Qtd', 'Preço unitário', 'Vale (líquido)']) h2.append(el('th', null, t)); t2.append(h2);
  for (const p of its) { const r = el('tr'); r.append(el('td', null, p.nome), el('td', null, p.conta), el('td', null, Number(p.q).toLocaleString('pt-BR') + (p.vale != null && p.vale < p.q ? ` (contei ${Number(p.vale).toLocaleString('pt-BR')})` : '')), el('td', null, `${Number(p.u || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} 🔮`), el('td', null, g(p.g))); t2.append(r); }
  card.append(t2);
  const fora = {}; for (const x of lista) for (const f of x.r?.itens?.fora || []) { const k = `${f.nome}|${f.motivo}`; (fora[k] ||= { ...f, q: 0 }).q += f.q; }
  const F = Object.values(fora).sort((a, z) => a.motivo.localeCompare(z.motivo) || z.q - a.q);
  if (F.length) {
    const d = el('details'); d.append(el('summary', 'muted', `Fora da conta: ${F.length} itens que não dá para vender`));
    const t = el('table', 'pk-tab'); const h = el('tr'); for (const x of ['Item', 'Quantidade', 'Por quê']) h.append(el('th', null, x)); t.append(h);
    for (const f of F) { const r = el('tr'); r.append(el('td', null, f.nome), el('td', null, Number(f.q).toLocaleString('pt-BR')), el('td', 'muted', f.motivo)); t.append(r); }
    d.append(t); card.append(d);
  }
  card.append(el('h2', 'section', 'Casas'));
  const cont = {}; for (const x of cs) { const k = `${x.conta}|${x.rar}`; (cont[k] ||= { conta: x.conta, rar: x.rar, n: 0, g: 0 }); cont[k].n++; cont[k].g += x.g; }
  const t3 = el('table', 'pk-tab'); const h3 = el('tr'); for (const t of ['Conta', 'Raridade', 'Quantas', 'Vale (líquido)']) h3.append(el('th', null, t)); t3.append(h3);
  for (const o of Object.values(cont)) { const r = el('tr'); r.append(el('td', null, o.conta), el('td', null, o.rar), el('td', null, String(o.n)), el('td', null, g(o.g))); t3.append(r); }
  card.append(t3);
  const PC = lista.find((x) => x.r?.casas?.precos)?.r.casas.precos || {}, nC = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', mitica: 'Mítica', lendaria: 'Lendária' };
  card.append(el('div', 'muted', `Tudo já sem a comissão. Cada pokémon vale o que pagar mais entre Coins e Gemas, pela nota, IV, potência e nível dele, com as vendas mais recentes, mais o AoE e o Z-Move que ele tem (10 fragmentos cada); na vitrine, no máximo o preço anunciado. Itens pela média de 7 dias, ajustada pelo menor anúncio, e só até a quantidade que o mercado compra em 7 dias. Casas hoje: ${Object.entries(PC).filter(([, v]) => v > 0).map(([k, v]) => `${nC[k] || k} ${g(v)}`).join(', ') || 'sem preço'}. É uma estimativa: vender tudo de uma vez derrubaria os preços.`));
}

async function pkRelBoss(root, c) {
  const card = el('div', 'card');
  const topo = el('div', 'pk-barra'); topo.append(el('h2', 'section first', 'Boss pelo histórico completo da conta'));
  const corpo = el('div');
  const bt = button('Calcular agora (lê todo o histórico)', 'ghost', async () => { await window.idle.invoke('poke:pkapp:relBoss', c.id, true).catch(() => null); setTimeout(atualizar, 1500); });
  topo.append(bt); card.append(topo, corpo); root.append(card);
  const G = (v) => (v == null ? '—' : pkG(v)), C = (v) => (v == null ? '—' : pkFmt(v));
  async function atualizar() {
    const x = await window.idle.invoke('poke:pkapp:relBoss', c.id, false).catch(() => null);
    if (!document.body.contains(corpo)) { clearInterval(pkRelTimer); return; }
    corpo.replaceChildren();
    if (x && x.rodando) { const p = x.rodando; corpo.append(el('p', 'tip', `Lendo o histórico de ${p.fase === 'compras' ? 'compras' : 'vendas'}… página ${p.pagina || 0} (${p.linhas || 0} linhas${p.ate ? `, até ${pkQuando(p.ate)}` : ''}). Pode levar alguns minutos: o app respeita o limite de pedidos do jogo.`)); bt.disabled = true; return; }
    bt.disabled = false;
    const r = x && x.ultimo;
    if (!r) { corpo.append(el('p', 'tip', 'Ainda não calculado. Clique em "Calcular agora": o app lê todas as páginas do seu histórico de compras e vendas.')); return; }
    const t = r.tokens, D = r.desdeComeco;
    if (D) {
      const kd = el('div', 'pk-kpis');
      const kpi0 = (rot, val, sub, cls) => { const b = el('div', 'pk-kpi'); b.append(el('span', null, rot), el('b', cls || null, val)); if (sub) b.append(el('small', null, sub)); return b; };
      kd.append(
        kpi0('Desde o começo: lutas', pkFmt(D.lutas), `${pkFmt(D.vitorias)} vitórias · 1 token por luta`),
        kpi0('Drops (preço de agora)', G(D.valorDrops), D.drops.map((d) => `${d.qtd} ${d.nome}`).join(' · ')),
        kpi0('Tokens usados', G(D.custoTokens), `${pkFmt(D.lutas)} × ${D.precoToken} 🔮 (preço médio)`),
        kpi0('Lucro do boss desde o começo (estimativa)', `${D.lucro >= 0 ? '+' : '−'}${pkG(Math.abs(D.lucro))}`, D.porToken != null ? `${D.porToken} 🔮 por token` : '', pkCls(D.lucro)),
      );
      corpo.append(el('h3', 'section', 'Desde o começo (contador do app: cada luta e cada drop)'), kd, el('h3', 'section', `Pelo histórico do jogo${r.historicoCurto ? ' — o jogo só guarda os registros mais recentes' : ''}`));
    }
    const kp = el('div', 'pk-kpis');
    const kpi = (rot, val, sub, cls) => { const b = el('div', 'pk-kpi'); b.append(el('span', null, rot), el('b', cls || null, val)); if (sub) b.append(el('small', null, sub)); return b; };
    kp.append(
      kpi('Tokens comprados', pkFmt(t.total), `${pkFmt(t.compradosGemas)} em Gemas · ${pkFmt(t.compradosCoins)} em Coins`),
      kpi('Preço médio do token', `${t.medioEmGemas} 🔮`, `${t.medioGemas != null ? t.medioGemas + ' 🔮 (Gemas)' : ''}${t.medioCoins != null ? ' · ' + C(t.medioCoins) + ' (Coins)' : ''}`),
      kpi('Drops renderam', G(r.recebidoGemas + r.estoqueGemas), `${G(r.recebidoGemas)} vendidos + ${G(r.estoqueGemas)} em estoque`),
      r.tokensIncompletos ? kpi('Lucro do boss', '—', `O histórico do jogo mostra só ${pkFmt(r.tokensIncompletos.noHistorico)} tokens comprados para ${pkFmt(r.tokensIncompletos.lutas)} lutas — sem o custo dos outros tokens o lucro sairia muito acima do real. O ganho real (custo de cada token) está em Boss (todas).`) : kpi('Lucro do boss', `${r.lucroGemas >= 0 ? '+' : '−'}${pkG(Math.abs(r.lucroGemas))}`, `${r.lucroPorToken != null ? r.lucroPorToken + ' 🔮 por token · ' : ''}${pkFmt(t.usados)} tokens usados (${G(r.custoTokensUsadosGemas)})${r.custoDropsCompradosGemas ? ` · − ${G(r.custoDropsCompradosGemas)} de drops comprados para revenda` : ''}`, pkCls(r.lucroGemas)),
    );
    corpo.append(kp);
    corpo.append(pkTabela(['Drop', 'Vendidos', 'Recebido em Gemas', 'Recebido em Coins', 'Em estoque', 'Vale (preço de agora)'], r.drops.sort((a, z) => (z.orb.liquido + z.gold.liquido / (r.cambio || 1e9)) - (a.orb.liquido + a.gold.liquido / (r.cambio || 1e9))).map((d) =>
      pkLinha(el('b', null, d.nome), pkFmt(d.qtd), d.orb.liquido ? G(d.orb.liquido) : '—', d.gold.liquido ? C(d.gold.liquido) : '—', pkFmt(d.estoque || 0), d.estoqueValor ? G(d.estoqueValor) : '—'))));
    corpo.append(el('p', 'tip', `Histórico do jogo desde ${pkQuando(r.desde)}${r.historicoCurto ? ' (é o que o jogo guarda)' : ''} · calculado ${pkQuando(r.em)}. Recebido já sem a comissão de 15%; Coins convertidos pelo câmbio de ${r.cambio ? pkFmt(Math.round(r.cambio)) : '?'} por Gema. Tokens usados = comprados − revendidos − ${pkFmt(t.noInventario)} no inventário; o custo deles vai pelo preço médio. Drops que você tirou antes do primeiro token comprado também entram.`));
  }
  await atualizar();
  // 🧊 6.58: só com a página do Painel na tela — antes seguia pedindo à conta a cada 4 s com o jogo aberto
  clearInterval(pkRelTimer); pkRelTimer = setInterval(() => { if (page === 'trader' && !document.hidden) atualizar(); }, 4000);
}

// ---------- 🪞 Abas do painel antigo (Compras, Casas, Lucro, Boss, Análise, Claude, e Config/Início em Ajustes) ----------
// O painel antigo saiu do jogo: cada aba aqui mostra a mesma tela dele, lida da conta, e cada clique ou campo mudado volta para a
// conta e vale de verdade. Confirmações (ex.: sair da simulação, ativar Gemas) aparecem aqui antes de valer.
let pkEspCss = null, pkEspTimer = null;
function pkEspLimpo(html) {   // o HTML vem da nossa conta, mas nada de script nem atributos on*
  const d = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  d.querySelectorAll('script,iframe,object,embed,link,meta').forEach((x) => x.remove());
  d.querySelectorAll('*').forEach((x) => { for (const a of [...x.attributes]) if (/^on/i.test(a.name) || (/^(href|src|xlink:href)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) x.removeAttribute(a.name); });
  return d.body.firstChild;
}
function pkConfirmar(msg) {
  return new Promise((ok) => {
    const fundo = el('div', 'pk-modal'); const cx = el('div', 'card');
    cx.append(el('p', null, msg)); const bts = el('div', 'actions');
    bts.append(button('Cancelar', 'ghost', () => { fundo.remove(); ok(false); }), button('Confirmar', null, () => { fundo.remove(); ok(true); }));
    cx.append(bts); fundo.append(cx); document.body.append(fundo);
  });
}
// arruma a tela que veio da conta: títulos sem emoji e, onde há resultado para ver, os campos de ajuste vão para o fim, recolhidos
function pkArrumar(div, sub) {
  div.querySelectorAll('h4').forEach((h) => { const n = h.firstChild; if (n && n.nodeType === 3) n.textContent = pkSemEmoji(n.textContent); });
  div.querySelectorAll('.kv').forEach((kv) => { const F = [...kv.children]; if (F.length % 2 || F.some((x, i) => (x.tagName === 'SPAN') !== (i % 2 === 0))) return; for (let i = 0; i < F.length; i += 2) { const q = document.createElement('div'); q.className = 'pk-dado'; kv.insertBefore(q, F[i]); q.append(F[i], F[i + 1]); } kv.classList.add('pk-dados'); });   // rótulo e valor juntos, em blocos
  if (!['casas', 'sniperPk', 'sniperIt', 'prey', 'boss'].includes(sub)) return div;
  const forms = [...div.querySelectorAll('.form')].map((f) => f.closest('.cart') || f).filter((x, i, L) => L.indexOf(x) === i && !x.closest('details') && !x.querySelector('details'));
  if (!forms.length) return div;
  const d = document.createElement('details'); d.id = `pk-aj-${sub}`; d.className = 'pk-aj'; const m = document.createElement('summary'); m.textContent = 'Ajustes desta tela'; d.append(m); (div.querySelector('.pk-sec') || div).append(d); for (const f of forms) d.append(f); return div;
}
async function pkEspelho(root, c, sub) {
  if (!pkEspCss) { const css = await window.idle.invoke('poke:pkapp:espelhoCss', c.id).catch(() => null); if (css) { pkEspCss = el('style'); pkEspCss.textContent = String(css).replace(/#pka\{[^}]*\}/, '').replace(/#pka/g, '.pk-esp') + '\n.pk-esp{--bg:#0d0f17;--sf:#10121b;--sf2:#161926;--sf3:#1e2232;--bd:rgba(255,255,255,.08);--tx:#eef0f7;--mu:#8a90a6;--ac:#a970ff;--vd:#7fe3b0;--vm:#ff9494;--am:#ffcf66;--az:#9cc9ff;color:var(--tx)}'; document.head.append(pkEspCss); } }
  const corpo = el('div', 'pk-esp'); corpo.append(el('p', 'tip', 'Lendo a conta…')); root.append(corpo);
  const pintarEsp = (r) => {
    if (!r || r.html == null) { corpo.replaceChildren(el('p', 'tip', 'A conta ainda não carregou o app. Abra o jogo dela um instante.')); return; }
    const abertos = new Set([...corpo.querySelectorAll('details[id][open]')].map((x) => x.id));   // a tela se refaz a cada 5 s: mantém aberto o que você abriu
    corpo.replaceChildren(pkArrumar(pkEspLimpo(r.html), sub));
    corpo.querySelectorAll('details[id]').forEach((x) => { x.open = abertos.has(x.id); });
    for (const m of r.avisos || []) toast(m);
  };
  const evento = async (pkx, tipo, valor, confirmado) => {
    let r = await window.idle.invoke('poke:pkapp:espelhoEvento', c.id, sub, pkx, tipo, valor, confirmado).catch(() => null);
    if (r && r.confirmar && !confirmado) { if (await pkConfirmar(r.confirmar)) r = await window.idle.invoke('poke:pkapp:espelhoEvento', c.id, sub, pkx, tipo, valor, true).catch(() => null); }
    if (r && r.aba && r.aba !== sub && pkGrupoDe(r.aba)) { pkIr(r.aba); return; }
    pintarEsp(r);
  };
  corpo.addEventListener('click', (ev) => {
    const alvo = ev.target.closest('[data-pkx]'); if (!alvo || !corpo.contains(alvo)) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(alvo.tagName) && !/^(checkbox|radio|button|submit)$/.test(alvo.type)) return;
    if (/^(checkbox|radio)$/.test(alvo.type)) return;     // vai pelo change
    ev.preventDefault(); evento(alvo.dataset.pkx, 'clique');
  });
  corpo.addEventListener('change', (ev) => {
    const alvo = ev.target.closest('[data-pkx]'); if (!alvo) return;
    evento(alvo.dataset.pkx, 'valor', /^(checkbox|radio)$/.test(alvo.type) ? alvo.checked : alvo.value);
  });
  corpo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('input[data-pkx]')) { ev.target.blur(); } });
  pintarEsp(await window.idle.invoke('poke:pkapp:espelho', c.id, sub).catch(() => null));
  // atualiza sozinho a cada 5 s enquanto ninguém está digitando
  clearInterval(pkEspTimer);
  pkEspTimer = setInterval(async () => {
    if (!document.body.contains(corpo)) { clearInterval(pkEspTimer); return; }
    // 🧊 6.58: o Painel some quando você vai para o jogo, mas continuava redesenhando a aba da conta a cada 5 s (no Mercado do boss, um
    // cálculo de 100 mil vendas) — o jogo travava. Agora só atualiza com o Painel na tela.
    if (page !== 'trader' || document.hidden) return;
    if (corpo.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const r = await window.idle.invoke('poke:pkapp:espelho', c.id, sub).catch(() => null); if (r && document.body.contains(corpo)) pintarEsp(r);
  }, 5000);
}

// ---------- Ajustes desta conta (módulos, papel, copiar) e do app ----------
async function pkControle(root, s, c) {
  const r = c.r;
  const ctl = async (acao, valor, msg) => { pkEstado = await window.idle.invoke('poke:pkapp:controle', c.id, acao, valor); if (msg) toast(msg); renderTrader(); };
  const card = el('div', 'card');
  card.append(el('h2', 'section first', `O que a ${pkNome(c)} faz`));
  const mods = el('div', 'pk-mods');
  for (const [k, rot] of pkMods) mods.append(pkSwitch(r.mod && r.mod[k], rot, (on) => ctl('mod', { k, on }, `${rot}: ${on ? 'ligado' : 'desligado'}`)));
  card.append(mods);
  const sel = el('select'); for (const p of s.papeis) { const o = el('option', null, `${pkNomePapel[p]} — ${pkDicaPapel[p]}`); o.value = p; sel.append(o); }
  sel.value = c.papel || 'tudo';
  sel.onchange = async () => { pkEstado = await window.idle.invoke('poke:pkapp:papel', c.id, sel.value); toast(`Papel: ${pkNomePapel[sel.value]}`); renderTrader(); };
  const lin = el('div', 'actions'); lin.append(el('span', 'muted', 'Papel da conta'), sel); card.append(lin);
  const sug = s.sugestao.papeis[c.id];
  if (sug && sug !== c.papel) { const t = el('p', 'tip'); t.append(`Sugerido: ${pkNomePapel[sug]} — ${s.sugestao.porque[c.id] || ''} `); const b = button('Usar', 'ghost', async () => { pkEstado = await window.idle.invoke('poke:pkapp:papel', c.id, sug); renderTrader(); }); t.append(b); card.append(t); }
  const outras = s.contas.filter((o) => o.id !== c.id && o.r);
  if (outras.length) {
    const so = el('select'); for (const o of outras) { const op = el('option', null, pkNome(o)); op.value = o.id; so.append(op); }
    const cp = el('div', 'actions');
    cp.append(el('span', 'muted', 'Copiar ajustes de'), so, button('Copiar', 'ghost', async () => {
      const de = s.contas.find((o) => o.id === so.value);
      if (!confirm(`Copiar os ajustes de ${pkNome(de)} para ${pkNome(c)}? Casas, papel e boss continuam os desta conta, e ela fica em simulação até você ligar o modo real.`)) return;
      const rr = await window.idle.invoke('poke:pkapp:copiarAjustes', so.value, c.id);
      toast(rr && rr.ok ? `Ajustes copiados (em simulação)` : `Não copiou: ${(rr && rr.erro) || 'erro'}`);
      pkEstado = await window.idle.invoke('poke:pkapp:estado'); renderTrader();
    }));
    card.append(cp);
  }
  root.append(card);

  const app = el('div', 'card');
  app.append(el('h2', 'section first', 'App (todas as contas)'));
  const op = el('div', 'pk-mods');
  op.append(
    pkSwitch(s.avisos, 'Avisos de vendas, drops raros e parecer do dia', async (on) => { pkEstado = await window.idle.invoke('poke:pkapp:avisos', on); renderTrader(); }, 'PC, celular (ntfy) e Discord — canais em Ajustes → Avisos.'),
  );
  app.append(op);
  const pt = el('input'); pt.type = 'text'; pt.inputMode = 'decimal'; pt.style.width = '90px'; pt.value = s.precoTokenMeu ? String(s.precoTokenMeu).replace('.', ',') : ''; pt.placeholder = 'auto';
  pt.onchange = async () => { pkEstado = await window.idle.invoke('poke:pkapp:precoToken', Number(pt.value.replace(',', '.')) || 0); toast(pkEstado.precoTokenMeu ? `Alerta do token: abaixo de ${String(pkEstado.precoTokenMeu + 0.5).replace('.', ',')} ou acima de ${String(pkEstado.precoTokenMeu + 2).replace('.', ',')}` : 'Alerta do token pelo preço das suas compras'); renderTrader(); };
  const lt = el('div', 'actions'); lt.append(el('span', null, 'Compro Boss Token a'), pt, el('span', 'muted', `🔮 ${s.precoTokenMeu ? '— apague para usar o preço das suas compras' : s.precoTokenLido ? `— usando ${String(s.precoTokenLido).replace('.', ',')}, das suas compras` : '— ainda não vi compra sua'}`)); app.append(lt);
  app.append(el('p', 'sub', 'O alerta avisa quando o token rende menos que esse preço + 0,5 (parar) ou mais que ele + 2 (aumentar).'));
  app.append(el('p', 'sub', 'Atualização automática: confere a cada 15 min e instala quando o PC fica 2 min sem uso; depois de reiniciar, cada conta volta ligada como estava.'));
  const det = el('details', 'pk-det'); det.append(el('summary', null, 'Avançado: token do GitHub e o que o app já viu no jogo'));
  const inp = el('input'); inp.type = 'password'; inp.placeholder = s.temToken ? 'token salvo — cole outro para trocar' : 'github_pat_… (só se o repositório for privado)'; inp.style.width = '360px';
  const act = el('div', 'actions'); act.append(inp, button('Salvar token', 'ghost', async () => { pkEstado = await window.idle.invoke('poke:pkapp:token', inp.value); inp.value = ''; toast('Token salvo.'); renderTrader(); }));
  det.append(act);
  const ex = await window.idle.invoke('poke:pkapp:explorador').catch(() => []);
  const saida = new Map(); for (const x of (Array.isArray(ex) ? ex : [])) for (const y of x.saida || []) { const z = saida.get(y.t); if (!z || y.ult > z.ult) saida.set(y.t, { ...y, n: (z ? z.n : 0) + y.n }); }
  const LL = [...saida.values()].sort((a2, z) => z.ult - a2.ult).slice(0, 40);
  if (LL.length) det.append(pkTabela(['Ação do jogo', 'Vezes', 'Última', 'Exemplo'], LL.map((y) => pkLinha(y.t, String(y.n), new Date(y.ult).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), el('code', 'pk-ex', y.ex || '')))));
  app.append(det);
  app.append(el('p', 'tip', 'Baseado no Idleterino, de VinniiSaantos (licença MIT).'));
  root.append(app);
}

// ---------- Farm: os melhores pokémon para as hunts de cada conta (tipos + Z-Move, AoE, ×4) ----------
const pkTipoPt = (t) => (typeof TIPO_PT !== 'undefined' && TIPO_PT[t]) || t;
function pkTipo(t) { if (typeof tipoChip === 'function') return tipoChip(t); return el('span', 'tchip', t); }
function pkMult(m) { const e = el('b', 'pk-mult ' + (m >= 4.5 ? 'x4' : m >= 2.2 ? 'x2' : m >= 1 ? 'x1' : 'x0'), `×${(m >= 4.5 ? 4 : m >= 2.2 ? 2 : m >= 1 ? 1 : 0.5).toString().replace('.', ',')}`); e.title = `na hunt ×${m.toFixed(1).replace('.', ',')}`; return e; }
async function pkFarmTela(root, s) {
  const contas = s.contas.filter((c) => c.r);
  if (!contas.length) { root.append(emptyBox('Farm', 'Nenhuma conta logada.')); return; }
  if (!pkFarmConta || !contas.some((c) => c.id === pkFarmConta)) pkFarmConta = contas[0].id;
  const barra = el('div', 'pk-barra'); barra.append(el('span', 'muted', 'Pokémon, hunts e investimentos desta conta'), button('Atualizar', 'ghost', () => { pkFarm = null; renderTrader(); }));
  root.append(barra);
  if (!pkFarm && !pkFarmCarregando) { pkFarmCarregando = true; pkFarm = await window.idle.invoke('poke:pve', pkFarmConta, 'farm', null).catch(() => null); pkFarmCarregando = false; }
  const F = pkFarm;
  if (F && F.pronto) pkFarmTent = 0;
  else if (!pkFarmCarregando && (pkFarmTent = (pkFarmTent || 0) + 1) <= 10) setTimeout(() => { if (!pkFarm || !pkFarm.pronto) { pkFarm = null; if (root.isConnected) renderTrader(); } }, 8000);   // 7.18: conta ainda carregando: tenta de novo sozinho
  if (!F || !F.pronto) { root.append(emptyBox('Farm', 'A conta ainda não carregou as hunts e a tabela de tipos. Abra o jogo dela um instante e clique em Atualizar.')); return; }
  const nomeConta = pkNome(contas.find((c) => c.id === pkFarmConta));
  // resumo em uma linha
  const em4 = F.meus.filter((m) => m.x4 >= Math.ceil(F.hunts.length / 2));
  const resumo = el('div', 'card pk-farm-top');
  resumo.append(el('span', 'pk-rot', `${nomeConta} · treinador Nv ${Number(F.L).toLocaleString('pt-BR')} · ${F.hunts.length} hunts do topo`),
    el('p', null, em4.length ? `${em4.length === 1 ? '1 pokémon seu dá' : em4.length + ' pokémon seus dão'} ×4 em metade ou mais dessas hunts. O melhor agora: ${F.meus[0].nome} (Nv ${F.meus[0].level}).`
      : 'Nenhum pokémon seu dá ×4 em metade dessas hunts. Veja abaixo o Z-Move que resolve e as espécies que valem comprar.'));
  root.append(resumo);
  // seus pokémon
  const c1 = el('div', 'card'); c1.append(el('h2', 'section first', 'Seus pokémon para estas hunts'));
  c1.append(pkTabela(['Pokémon', 'Tipos + Z', '×4 em', 'Média', 'Z-Move'], F.meus.map((m) => {
    const nome = el('div', 'pk-pk'); nome.append(el('b', null, m.nome), el('small', 'muted', ` Nv ${m.level}`));
    const tags = el('div', 'pk-tags');
    if (m.emCampo) tags.append(pkPill('em campo', 'ok')); if (m.shiny) tags.append(pkPill('shiny', 'real')); if (m.mega) tags.append(pkPill('mega', 'sim')); if (m.aoe) tags.append(pkPill('AoE', 'ok'));
    nome.append(tags);
    const tp = el('div', 'pk-tags'); for (const t of m.tipos) tp.append(pkTipo(t)); if (m.z) { tp.append(el('small', 'muted', ' Z ')); tp.append(pkTipo(m.z)); } else tp.append(el('small', 'muted', ' sem Z'));
    const x4 = el('span', m.x4 >= Math.ceil(F.hunts.length / 2) ? 'ok' : m.x4 ? '' : 'bad', `${m.x4}/${F.hunts.length}`);
    const zm = el('div', 'pk-tags');
    if (m.zMelhor) { zm.append(el('small', 'muted', m.z ? 'trocar para ' : 'fazer um de '), pkTipo(m.zMelhor.t), el('small', 'muted', ` (×4 em ${m.zMelhor.x4}/${F.hunts.length})`)); }
    else zm.append(el('small', 'muted', m.z ? 'o atual já é o melhor' : '—'));
    return pkLinha(nome, tp, x4, pkMult(m.media), zm);
  })));
  c1.append(el('p', 'tip', 'Só entram os que podem ir a campo: até o nível do treinador + 5 e pelo menos metade dele. ×4 = efetividade 4× no tipo do selvagem (×5,5 na hunt). Z-Move: sempre de um dos tipos do próprio pokémon (poder 2800, área 3×3, a cada 60 s) — não muda a cobertura, aumenta o dano e pega a onda; sai com 10 peças de boss. A ordem pesa o ataque, o AoE e o Z.'));
  root.append(c1);
  // por hunt
  const c2 = el('div', 'card'); c2.append(el('h2', 'section first', 'Hunt por hunt'));
  c2.append(pkTabela(['Hunt', 'Selvagens', 'Seu melhor', 'Tipos que dão ×4'], F.hunts.map((h) => {
    const nm = el('div'); nm.append(el('b', null, h.nome), el('small', 'muted', ` Nv ${Number(h.nivel).toLocaleString('pt-BR')} · ${h.regiao}`));
    const mb = el('div', 'pk-tags'); if (h.melhor) mb.append(el('span', null, `${h.melhor.nome} Nv ${h.melhor.level} `), pkMult(h.melhor.m)); else mb.append(el('small', 'muted', '—'));
    const tx = el('div', 'pk-tags'); for (const t of h.x4) tx.append(pkTipo(t)); if (!h.x4.length) tx.append(el('small', 'muted', 'nenhum tipo dá ×4 em todos'));
    return pkLinha(nm, h.especies.join(', '), mb, tx);
  })));
  root.append(c2);
  // investimentos que aceleram o farm desta conta (casas, 5ª casa, craft, sacrifício), pelo retorno em dias
  const cc = s.contas.find((c) => c.id === pkFarmConta), inv = (cc && cc.r && cc.r.investir) || [];
  if (inv.length) {
    const c4 = el('div', 'card'); c4.append(el('h2', 'section first', 'Investimentos que aceleram esta conta'));
    c4.append(pkTabela(['O quê', 'Custo', 'Ganho por hora', 'Se paga em'], inv.map((l) => {
      const o = el('div'); o.append(el('b', null, l.acao)); if (l.nota || l.moeda) o.append(el('small', 'muted', ` ${[l.nota, l.moeda].filter(Boolean).join(' · ')}`));
      const pb = el('span', l.payback != null && l.payback <= 7 ? 'ok' : '', l.payback != null ? `${String(l.payback).replace('.', ',')} dias` : '—');
      return pkLinha(o, pkFmt(l.custo), `+${pkFmt(l.ganhoH)}`, pb);
    })));
    c4.append(el('p', 'tip', 'Ganho medido pelo lucro das casas (XP Share) no ritmo atual da conta. Verde = se paga em até 7 dias. O app não compra isso sozinho: a decisão é sua.'));
    root.append(c4);
  }
  // bicicleta: quanto cada raridade renderia na melhor hunt desta conta
  const bk = await window.idle.invoke('poke:pve', pkFarmConta, 'bike', null).catch(() => null);
  if (bk && bk.pronto && bk.linhas && bk.linhas.length) {
    const nomeR = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', mitica: 'Mítica', lendaria: 'Lendária' };
    const atual = bk.linhas.find((l) => l.rar === bk.atual) || bk.linhas[0];
    const c5 = el('div', 'card'); c5.append(el('h2', 'section first', 'Bicicleta'));
    c5.append(pkTabela(['Bicicleta', 'Melhor hunt', 'Abates/h', 'XP/h', 'Ganho'], bk.linhas.map((l) => {
      const g = atual && atual.xpH ? l.xpH / atual.xpH - 1 : 0;
      const nm = el('span', l.rar === bk.atual ? 'ok' : null, `${l.rar ? nomeR[l.rar] || l.rar : 'Sem bicicleta'}${l.rar === bk.atual ? ' (a sua)' : ''}`);
      return pkLinha(nm, l.hunt || '—', Number(l.kph || 0).toLocaleString('pt-BR'), pkFmt(l.xpH), el('span', g > 0.005 ? 'ok' : g < -0.005 ? 'bad' : 'muted', g ? `${g > 0 ? '+' : ''}${Math.round(g * 100)}%` : '—'));
    })));
    c5.append(el('p', 'tip', 'A bicicleta só encurta a caminhada entre selvagens (o mesmo cálculo do Melhor hunt, com o seu pokémon em campo). Os fragmentos caem só no Outland; 5 de uma raridade viram 1 da seguinte até Rara. Compare o ganho com o preço no Mercado → Bicicletas.'));
    root.append(c5);
  }
  // comprar
  if (F.comprar && F.comprar.length) {
    const c3 = el('div', 'card'); c3.append(el('h2', 'section first', 'Espécies que valem comprar para estas hunts'));
    c3.append(pkTabela(['Espécie', 'Tipos · Z de', '×4 em', 'Status base'], F.comprar.map((x) => {
      const nm = el('div', 'pk-pk'); nm.append(el('b', null, x.nome)); if (x.mega) nm.append(pkPill('mega', 'sim'));
      const tp = el('div', 'pk-tags'); for (const t of x.tipos) tp.append(pkTipo(t)); tp.append(el('small', 'muted', ' Z ')); tp.append(pkTipo(x.z));
      return pkLinha(nm, tp, `${x.x4}/${F.hunts.length}`, String(x.bst));
    })));
    const act = el('div', 'actions'); act.append(button('Procurar no Market (aba PvE → Comprar para farm)', 'ghost', () => go('pve')));
    c3.append(el('p', 'tip', 'Na faixa de nível da conta, com AoE de preferência. Shiny e Mega rendem mais status no mesmo nível.'), act);
    root.append(c3);
  }
}
