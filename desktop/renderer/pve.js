// Idleterino — aba PvE: a hunt de agora, as próximas hunts e "evoluir para qual?".
// Tudo vem do próprio jogo (hunts, tipos, tabela de dano, evoluções e megas) pela conta escolhida.
// Só leitura: o app mostra e sugere; quem evolui e troca de hunt é a pessoa, no jogo.
let pveAcc = (() => { try { return localStorage.getItem('pveAcc') || null; } catch { return null; } })();
let pveTab = (() => { try { return localStorage.getItem('pveTab') || 'agora'; } catch { return 'agora'; } })();
let pveEvoSel = null;   // speciesId escolhido no "evoluir para qual?"
let pveEvoInd = null;   // { pkId } (pokémon da conta) ou { texto } (ficha colada): os IVs do indivíduo
let pveFichaTxt = '';
let pveBuscaTxt = '';
const pveCache = new Map(); // `${acc}|${o}|${arg}` -> { at, v }

async function pveGet(o, arg, maxIdadeMs = 60000) {
  const k = `${pveAcc}|${o}|${arg == null ? '' : typeof arg === 'object' ? JSON.stringify(arg) : arg}`;
  const c = pveCache.get(k);
  if (c && Date.now() - c.at < maxIdadeMs) return c.v;
  const v = await call('poke:pve', pveAcc, o, arg);
  pveCache.set(k, { at: Date.now(), v });
  return v;
}
// Resistência com 2 casas (×0,25 quando os dois tipos do selvagem resistem; o jogo passou a mostrar assim em 04/12/2026).
const xTxt = (x) => { const n = Number(x || 0); return `×${(n >= 10 ? n.toFixed(0) : n < 1 ? String(Math.round(n * 100) / 100) : n.toFixed(1)).replace('.', ',')}`; };
const diaAviso = (tipo, seu) => {
  if (!tipo) return null;
  const d = el('div', 'pve-dia');
  d.append(el('b', null, '📅 Dia Sazonal: '), tipoChip(tipo), el('span', null, seu
    ? ' — o seu pokémon em campo é desse tipo: bate o dobro e apanha ¼ hoje nas hunts.'
    : ' — hoje os pokémon desse tipo (os seus e os selvagens) batem o dobro e apanham ¼ nas hunts. Hunt de selvagem desse tipo fica mais difícil.'));
  return d;
};
const xCls = (x) => (x >= 5 ? 'x55' : x >= 2.4 ? 'x25' : x >= 1 ? 'x1' : 'x0');

async function renderPve() {
  const root = $('#page-pve');
  const accs = (S.poke && S.poke.accounts || []).filter((a) => a.isPoke);
  if (!accs.length) { root.replaceChildren(emptyBox('PvE', 'Adicione uma conta do PokeIdle para ver as hunts e as evoluções.')); return; }
  if (!pveAcc || !accs.some((a) => a.id === pveAcc)) pveAcc = S.poke.mainId || accs[0].id;
  root.replaceChildren();
  const head = el('header', 'page-head');
  const t = el('div');
  t.append(el('h1', null, 'PvE'), el('p', 'sub', 'Hunt de agora, próximas hunts e qual evolução vale mais, com as regras e os números do próprio jogo.'));
  const act = el('div', 'actions'); act.style.margin = '0';
  const sel = el('select');
  for (const a of accs) { const i = a.info || {}; const o = el('option', null, `${a.id === S.poke.mainId ? '★ ' : ''}${i.logged && i.nick && i.nick !== '—' ? i.nick : a.name}`); o.value = a.id; sel.append(o); }
  sel.value = pveAcc;
  sel.onchange = () => { pveAcc = sel.value; pveEvoSel = null; pveEvoInd = null; try { localStorage.setItem('pveAcc', pveAcc); } catch {} renderPve(); };
  act.append(sel);
  head.append(t, act);
  const tabs = el('div', 'pvp-tabs');
  const radarNovo = pveRadar && pveRadar.historico && pveRadar.historico[0] && pveRadar.historico[0].id !== pveRadar.visto;
  for (const [k, l] of [['agora', '🎯 Hunt agora'], ['prey', '🧿 Prey e Bestiário'], ['torre', '🗼 Torre Eterna'], ['topxp', '📈 Top XP e previsão'],['proximas', '🗺️ Próximas hunts'], ['outland', '🏝️ Outland × Shiny × Upar'], ['tier', '🏆 Tier list'], ['evo', '🧬 Evoluir para qual?'], ['casas', '🏠 Casas'], ['shiny', '✨ Procurar shiny'], ['boss', '🧮 Calculadora Boss'], ['mercado', '🛒 Comprar para farmar'], ['radar', `🆕 Atualizações do jogo${radarNovo ? ' •' : ''}`]]) {
    tabs.append(button(l, pveTab === k ? 'on' : '', () => { pveTab = k; try { localStorage.setItem('pveTab', k); } catch {} renderPve(); }));
  }
  root.append(head, tabs);
  if (radarNovo && pveTab !== 'radar') {
    const h0 = pveRadar.historico[0];
    const aviso = el('div', 'tip ok');
    aviso.append(el('b', null, `🆕 O PokeIdle atualizou${h0.versao ? ` (v${h0.versao})` : ''}: `), el('span', null, `${h0.titulo}. ${h0.mudancas && h0.mudancas.length ? `${h0.mudancas.length} número(s) do jogo mudaram e o app já usa os novos.` : 'O app já leu a novidade.'} `),
      button('Ver o que mudou', 'mini', () => { pveTab = 'radar'; try { localStorage.setItem('pveTab', 'radar'); } catch {} renderPve(); }));
    root.append(aviso);
  }
  const corpo = el('div', 'pve-corpo');
  root.append(corpo);
  if (pveTab === 'agora') pveAgora(corpo, accs.find((a) => a.id === pveAcc));
  else if (pveTab === 'outland') pveOutlandTela(corpo);
  else if (pveTab === 'radar') pveRadarTela(corpo);
  else if (pveTab === 'tier') renderTierList(corpo, 'pve');
  else if (pveTab === 'proximas') await pveProximas(corpo);
  else if (pveTab === 'mercado') pveMercado(corpo, accs.find((a) => a.id === pveAcc));
  else if (pveTab === 'casas') await pveCasas(corpo);
  else if (pveTab === 'shiny') pveShiny(corpo);
  else if (pveTab === 'boss') await pveBossTela(corpo);
  else if (pveTab === 'prey') await pvePreyTela(corpo);
  else if (pveTab === 'torre') pveTorreTela(corpo);
  else if (pveTab === 'topxp') await pveTopXp(corpo);
  else await pveEvo(corpo);
}

// ---------- 🆕 Atualizações do jogo (radar) ----------
// A conta principal lê a versão do jogo, o texto do "!" e os números que o app usa a cada 30 min. Mudou: o app mostra
// o que mudou e onde (as contas do app já leem os números do próprio jogo e passam a usar os novos sozinhas).
let pveRadar = null;
(async () => { try { pveRadar = await call('poke:radar:get'); } catch {} })();
if (window.idle && window.idle.on) window.idle.on('poke:radar', (r) => { pveRadar = r; if (typeof page !== 'undefined' && page === 'pve') renderPve(); });
function pveRadarTela(box) {
  const r = pveRadar;
  const c = el('div', 'card');
  c.append(el('div', 'ext-sec', '🆕 Atualizações do jogo'));
  c.append(el('div', 'sub up-lead', 'O app lê sozinho as Novidades do jogo (o "!" no canto de baixo) e os números que ele usa nas contas: velocidade das bikes, escada e drops da Outland, chance de shiny, taxas do Market, casas, bosses e mais. Quando o jogo atualiza, aparece aqui o que mudou e em que parte do app. As contas (sugestão de hunt, Outland, shiny, Trader, Calculadora Boss) já leem os números do próprio jogo, então passam a usar os novos na hora, sem precisar de versão nova do app.'));
  const acoes = el('div', 'actions');
  acoes.append(button('🔄 Conferir agora', null, async () => { toast('Conferindo a versão do jogo…'); pveRadar = await call('poke:radar:agora').catch(() => pveRadar); renderPve(); }));
  c.append(acoes);
  if (r && r.versao) c.append(el('p', 'small', `Versão do jogo agora: ${r.versao}${r.build && r.build !== r.versao ? ` (build ${r.build})` : ''} · conferido ${r.em ? new Date(r.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}.`));
  box.append(c);
  const hist = (r && r.historico) || [];
  if (!hist.length) { box.append(emptyBox('Ainda sem leitura', 'Com a conta principal aberta e logada, o app lê a versão do jogo em até 2 minutos (ou clique em "Conferir agora").')); return; }
  for (const h of hist.slice(0, 10)) {
    const d = el('div', 'card');
    d.append(el('div', 'ext-sec', `${h.titulo}${h.versao ? ` · v${h.versao}` : ''}${h.data ? ` · ${h.data.split('-').reverse().join('/')}` : ''}`));
    if (h.primeira) d.append(el('div', 'sub', 'Primeira leitura: esta é a novidade que estava no jogo quando o radar começou. Daqui para frente, cada mudança aparece comparada com a anterior.'));
    if (h.mudancas && h.mudancas.length) {
      d.append(el('div', 'tr-rot', `📊 O que mudou nos números (${h.mudancas.length}) — o app já usa os novos:`));
      const l = el('div', 'cand-list');
      for (const m of h.mudancas) {
        const row = el('div', 'cand');
        const n = el('div', 'pu-n');
        n.append(el('b', null, m.nome), el('span', 'sub', `Afeta: ${m.area}`));
        const v = el('div', 'price');
        v.append(el('b', null, m.tipo === 'novo' ? `novo: ${m.depois}` : m.tipo === 'saiu' ? `saiu (era ${m.antes})` : `${m.antes} → ${m.depois}`));
        row.append(n, v); l.append(row);
      }
      d.append(l);
    } else if (!h.primeira) d.append(el('div', 'sub', 'Nenhum dos números que o app usa mudou nesta versão.'));
    if (h.modulos && h.modulos.length) d.append(el('div', 'tip warn', `🧩 O jogo também mexeu em regras usadas por: ${[...new Set(h.modulos.map((x) => x.area))].join(', ')}. As contas do app que leem essas regras do jogo já usam a nova; se algo parecer estranho nessas partes, avise.`));
    if (h.textos && h.textos.length) {
      const det = el('details');
      det.append(el('summary', null, '📜 Texto da novidade (do "!" do jogo)'));
      for (const t of h.textos) if (t.t && !/^(Ok|Fita|N\dS?)$/.test(t.k)) det.append(el('p', 'small', t.t));
      d.append(det);
    }
    box.append(d);
  }
  if (r && r.historico && r.historico[0] && r.historico[0].id !== r.visto) call('poke:radar:visto').then((x) => { pveRadar = x; }).catch(() => {});
}

// ---------- 🏝️ Outland × Shiny × Upar: o que rende mais por hora (estatística, quem decide é você) ----------
let pveOutRes = null, pveOutRodando = false;
function pveOutlandTela(box) {
  const c = el('div', 'card');
  c.append(el('div', 'ext-sec', '🏝️ Continuar na Outland, caçar shiny ou upar? Em números'));
  c.append(el('div', 'sub up-lead', 'Com o pokémon que está em campo agora, o app calcula quanto cada caminho rende por hora: na Outland (os drops raros × o multiplicador do seu degrau × o preço de agora no Market, já sem a taxa, mais as coins da hunt), na melhor hunt para upar (XP/h) e caçando shiny (chance de achar). É estatística: o jogo sorteia, e a escolha é sua — tem quem prefira o shiny do pokémon que gosta, tem quem queira gemas.'));
  const go = button(pveOutRodando ? 'Calculando… (lendo os preços do Market)' : '📊 Calcular agora', 'primary', async () => {
    pveOutRodando = true; renderPve();
    const r = await call('poke:pve', pveAcc, 'outland', {}).catch(() => null);
    pveOutRodando = false;
    pveOutRes = r && !r.erro && r.pronto !== false ? { ...r, acc: pveAcc } : null;
    if (!r || r.erro || r.pronto === false) toast(`⚠ ${(r && r.erro) || 'A conta precisa estar aberta e logada.'}`);
    if (page === 'pve' && pveTab === 'outland') renderPve();
  });
  go.disabled = pveOutRodando;
  c.append(go);
  box.append(c);
  const r = pveOutRes;
  if (!r || r.acc !== pveAcc) { box.append(emptyBox('Outland × Shiny × Upar', 'Deixe em campo o pokémon com que você farma e clique em "Calcular agora".')); return; }
  if (r.semPokemon) { box.append(emptyBox('Sem pokémon em campo', 'Coloque um pokémon em campo no jogo e calcule de novo.')); return; }
  const g = (v) => (v == null ? '—' : `${shinyMoedaTxt(v, 'gold')} coins`);
  const o = (v) => (v == null ? '—' : shinyMoedaTxt(v, 'orb'));
  const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  const deg = r.escolhida || r.maxLib;
  const res = el('div', 'card');
  res.append(el('div', 'sub up-lead', `${r.pokemon} em campo · Treinador Nv ${fmt(r.L)} · ${r.bike ? `bike ${r.bike} (+${Math.round(r.vel * 100)}% na caminhada)` : 'a pé'} · Outlands liberadas: ${r.liberadas} de ${r.escada.length}.`));
  if (!r.huntOut) res.append(el('div', 'tip warn', r.L < 150 ? 'A Outland libera no Nv 150 de treinador.' : 'O app não achou a hunt da Outland para este pokémon (ele não consegue caçar lá agora).'));
  // 🧭 A RESPOSTA: "fico na Outland ou vou upar para chegar numa Outland melhor?" — simulado em 7 e 30 dias.
  if (r.plano) {
    const v = el('div', 'card');
    v.style.border = '1px solid var(--accent, #7c5cff)';
    v.append(el('div', 'ext-sec', '🧭 A resposta: ficar na Outland ou upar?'));
    const frase = (p, quando) => {
      const m = p.melhor, f = p.ficar;
      if (!m) return '';
      if (m.k === 'ficar') return `${quando}: o que mais rende é FICAR na Outland ${f.tier} — ${g(m.coins)}. Upar agora não compensa nesse prazo (o próximo degrau demora para chegar ou rende pouco a mais).`;
      return `${quando}: o que mais rende é ${m.txt.charAt(0).toLowerCase() + m.txt.slice(1)} — ${g(m.coins)}${f && p.ganhoPct != null ? `, ${p.ganhoPct >= 0 ? '+' : ''}${p.ganhoPct}% do que ficar onde está (${g(f.coins)})` : ''}.`;
    };
    v.append(el('div', 'tip ok', `📅 ${frase(r.plano.semana, 'Nos próximos 7 dias')}`));
    v.append(el('div', 'tip ok', `🗓️ ${frase(r.plano.mes, 'Nos próximos 30 dias')}`));
    const mx = r.plano.semana.maisXp;
    if (mx) v.append(el('div', 'tip', `⬆️ Se o seu objetivo é LEVEL: ${mx.txt.charAt(0).toLowerCase() + mx.txt.slice(1)} leva você ao Nv ${fmt(mx.nv)} em 7 dias (ficando na Outland: Nv ${fmt(r.plano.semana.ficar ? r.plano.semana.ficar.nv : r.L)}). Level alto libera os degraus de cima da Outland e hunts melhores.`));
    v.append(el('div', 'tip', `✨ Se o seu objetivo é SHINY: na Outland o app não conta shiny. Upando ou caçando nas hunts do Mapa, cada abate é um arremesso com chance de shiny${r.shiny ? ` — o mais fácil para o seu ${r.pokemon} agora é ${r.shiny.melhor.nome} (1 a cada ~${shinyHoras(r.shiny.melhor.umEmH)})` : ''}.`));
    const tab = el('details');
    tab.append(el('summary', null, 'Ver todos os planos comparados (7 dias)'));
    for (const op of r.plano.semana.opcoes) tab.append(el('p', 'small', `${op === r.plano.semana.melhor ? '🏆 ' : ''}${op.txt}: ${g(op.coins)}${op.gemas ? ` ou ${o(op.gemas)} vendendo os drops em gemas` : ''} · Nv ${fmt(op.nv)} no fim`));
    v.append(tab);
    v.append(el('p', 'small', 'Conta: os abates/h e o XP/h do seu pokémon em campo agora, os drops × o multiplicador de cada Outland × o preço de agora no Market (sem a taxa), e as coins das hunts. Trocar de pokémon, bônus ou preço muda a resposta — calcule de novo.'));
    res.append(v);
  }
  // Os 3 caminhos lado a lado.
  const grade = el('div', 'tr-faixas');
  const cartao = (tit, linhas) => { const d = el('div', 'tip ok'); d.append(el('b', null, tit)); for (const x of linhas) if (x) d.append(el('div', 'small', x)); grade.append(d); };
  if (r.huntOut && deg) {
    const coinsTot = (deg.goldDropsH || 0) + (r.huntOut.goldH || 0);
    cartao(`🏝️ Outland ${deg.numero} (×${String(deg.mult).replace('.', ',')})`, [
      `~${fmt(r.huntOut.kph)} abates/h`,
      `Drops vendidos: ${g(deg.goldDropsH)}/h ou ${o(deg.orbDropsH)}/h`,
      `Coins da hunt: ${g(r.huntOut.goldH)}/h → total ${g(coinsTot)}/h`,
      `XP: ${fmt(r.xp.out)}/h → Nv ${fmt(r.xp.nvOut7d)} em 7 dias`,
    ]);
  }
  if (r.huntXp) cartao(`⬆️ Upar: ${r.huntXp.nome} (Nv ${fmt(r.huntXp.nivel)})`, [
    `~${fmt(r.huntXp.kph)} abates/h`, `XP: ${fmt(r.xp.up)}/h → Nv ${fmt(r.xp.nvUp7d)} em 7 dias`, `Coins da hunt: ${g(r.huntXp.goldH)}/h`, 'Sem drops raros da Outland',
  ]);
  if (r.shiny) cartao(`✨ Caçar shiny: ${r.shiny.melhor.nome}`, [
    `Hunt ${r.shiny.melhor.hunt.nome} · ${fmt(r.shiny.melhor.hunt.kph)} abates/h`,
    `1 shiny a cada ~${shinyHoras(r.shiny.melhor.umEmH)} (${r.shiny.melhor.chance24}% em 24 h)`,
    `Chance: 1 em ${fmt(Math.round(1 / (r.shiny.chanceS * r.shiny.multS)))} arremessos com os bônus de agora`,
    'Valor: o preço do shiny no Market — veja em ✨ Procurar shiny',
  ]);
  res.append(grade);
  // Resumo estatístico.
  const pts = el('div', 'tr-faixas');
  pts.append(el('span', 'tr-rot', '📊 Resumo estatístico'));
  const dica = (t, cls = 'tip') => pts.append(el('div', cls, t));
  if (r.huntOut && deg && r.huntXp) {
    const coinsOut = (deg.goldDropsH || 0) + (r.huntOut.goldH || 0);
    const melhorOuro = r.huntOuro ? r.huntOuro.goldH : r.huntXp.goldH;
    const dc = pct(coinsOut, melhorOuro);
    dica(`💰 Coins por hora: a Outland ${deg.numero} (drops vendidos + coins da hunt) rende ${g(coinsOut)}/h contra ${g(melhorOuro)}/h na melhor hunt de coins${r.huntOuro ? ` (${r.huntOuro.nome})` : ''}${dc != null ? ` — ${dc >= 0 ? `+${dc}%` : `${dc}%`} na Outland` : ''}.`);
    const dx = pct(r.xp.out, r.xp.up);
    dica(`⬆️ XP por hora: a melhor hunt para upar dá ${fmt(r.xp.up)}/h contra ${fmt(r.xp.out)}/h na Outland${dx != null ? ` (${dx >= 0 ? `+${dx}%` : `${dx}%`} na Outland)` : ''}. Em 7 dias: Nv ${fmt(r.xp.nvUp7d)} upando contra Nv ${fmt(r.xp.nvOut7d)} na Outland.`);
    const top = [...deg.drops].filter((x) => x.gold != null || x.orb != null).sort((a, b) => (b.gold || 0) - (a.gold || 0))[0];
    if (top) dica(`🎁 O drop que mais pesa na Outland ${deg.numero}: ${top.nome} (1 em ${fmt(top.umEm)} abates, ~${String(Math.round(top.porDia * 10) / 10).replace('.', ',')} por dia, ${g(top.gold)}/h).`);
    if (r.escolhida && r.maxLib && r.maxLib.numero > r.escolhida.numero) dica(`⚠️ Você está na Outland ${r.escolhida.numero} (×${String(r.escolhida.mult).replace('.', ',')}), mas já libera a ${r.maxLib.numero} (×${String(r.maxLib.mult).replace('.', ',')}): mesmos selvagens e ${pct(r.maxLib.mult, r.escolhida.mult)}% mais drops. Suba no seletor da Outland, no Mapa.`, 'tip warn');
    if (r.proxima) dica(`🔜 Próximo degrau: Outland ${r.proxima.numero} no Nv ${fmt(r.proxima.nivel)} (×${String(r.proxima.mult).replace('.', ',')}, +${pct(r.proxima.mult, deg.mult)}% de drops). Upando é o caminho para chegar nele.`);
  }
  if (r.semPrecos) dica('Feche o Market dentro do jogo para o app ler os preços dos drops (com ele aberto, a consulta apareceria na sua tela).', 'tip warn');
  dica('A Outland rende em ITENS: o valor só vira coins/gemas se você vender, e o preço cai se muita gente vender junto. Upar é o que libera os degraus de cima (mais drops) e hunts de mais XP. Shiny é sorte: a média aqui vale para muitas horas de caçada. O Loot Boost multiplica os drops por cima (não entra na conta).', 'sub');
  res.append(pts);
  // Tabela dos drops do degrau.
  if (deg && deg.drops) {
    res.append(el('div', 'ext-sec mk-sub', `Drops na Outland ${deg.numero} (×${String(deg.mult).replace('.', ',')}) com ~${fmt(r.huntOut.kph)} abates/h`));
    const l = el('div', 'cand-list');
    for (const x of deg.drops) {
      const row = el('div', 'cand');
      const n = el('div', 'pu-n');
      n.append(el('b', null, x.nome), el('span', 'sub', `1 em ${fmt(x.umEm)} abates · ~${String(Math.round(x.porDia * 100) / 100).replace('.', ',')} por dia · 1 a cada ~${shinyHoras(x.horasPorDrop)}`));
      const p = el('div', 'price');
      p.append(el('b', null, x.gold != null ? `${g(x.gold)}/h` : '—'), el('span', 'sub', x.orb != null ? `${o(x.orb)}/h` : 'sem preço em gemas'));
      row.append(n, p); l.append(row);
    }
    res.append(l);
  }
  res.append(el('p', 'small', `Calculado ${new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Escada, chances e preços vêm do jogo e do Market de agora; abates/h e XP/h são a estimativa da sugestão de hunt para o seu pokémon em campo.`));
  box.append(res);
}

// ---------- 🏠 Casas: em quanto tempo o pokémon da casa chega no nível que você quer ----------
const casasLer = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } };
const casasGravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const RAR_CASA = { comum: 'Comum', incomum: 'Incomum', rara: 'Rara', mitica: 'Mítica', lendaria: 'Lendária' };
function tempoCasa(ms) {
  if (ms == null) return 'mais de 1 ano';
  if (ms <= 0) return 'já chegou';
  const min = Math.round(ms / 60000);
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d >= 1) return `${d}d${h ? ` ${h}h` : ''}`;
  if (h >= 1) return `${h}h${m ? ` ${m}min` : ''}`;
  return `${Math.max(1, m)}min`;
}
const quandoCasa = (ms) => new Date(Date.now() + ms).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
async function pveCasas(box) {
  const kAlvos = `casasAlvos:${pveAcc}`;
  const alvos = casasLer(kAlvos, {});
  const opc = casasLer('casasOpc', { renovar: false, subir: true, horasDia: 24 });
  box.append(el('p', 'sub', 'Calculando as casas…'));
  const r = await call('poke:pve', pveAcc, 'casas', { alvos, ...opc });
  if (page !== 'pve' || pveTab !== 'casas') return;
  box.replaceChildren();
  if (!r || r.erro) { box.append(emptyBox('Não deu para calcular', (r && r.erro) || 'A conta precisa estar logada no jogo. Tente de novo em instantes.')); return; }
  if (!r.pronto) { box.append(emptyBox('Abra as suas casas uma vez', 'No jogo, toque no botão Casa (no Centro Pokémon) uma vez. Depois disso o app lê as suas casas sozinho.')); return; }
  if (!r.total) { box.append(emptyBox('Esta conta ainda não tem casa', 'A casa sai do Professor Carvalho, no Centro Pokémon, com os Fragmentos de Chave que caem na Outland. Quando tiver uma, ela aparece aqui sozinha.')); return; }
  if (!r.casas.length) { box.append(emptyBox('Nenhuma casa em uso', 'Só as casas EM USO (até 5) repartem XP. Ponha uma casa em uso no botão Casa do jogo.')); return; }

  // Buffs de agora e o XP do pokémon de batalha.
  const topo = el('div', 'card');
  topo.append(el('h3', null, '⚡ Buffs de XP de pokémon agora'));
  const pct = (m) => `+${String(Math.round((m - 1) * 1000) / 10).replace('.', ',')}%`;
  // Também os que só mexem no treinador: ele subindo libera hunt nova, e isso muda o XP da casa.
  const ativos = (r.partes || []).filter((x) => x.pk !== 1 || x.tr !== 1);
  if (!ativos.length) topo.append(el('p', 'sub', 'Nenhum buff de XP ligado agora.'));
  // "Vou renovar" buff por buff (só nos que dá para comprar ou resgatar de novo).
  const renovarDe = () => { if (!opc.renovar || typeof opc.renovar !== 'object') opc.renovar = opc.renovar === true ? Object.fromEntries(ativos.filter((y) => y.renovavel).map((y) => [y.id, true])) : {}; return opc.renovar; };
  for (const x of ativos) {
    const ln = el('div', 'casa-buff');
    const prazo = x.id === 'atrasados' ? `até o treinador chegar no Nv ${fmt(x.alvo)}` : x.permanente ? 'permanente' : `acaba em ${tempoCasa(x.ate - Date.now())}`;
    ln.append(el('b', null, x.nome), el('span', 'up', x.pk !== 1 ? pct(x.pk) : `${pct(x.tr)} só no treinador`), el('span', 'sub', prazo));
    if (!x.permanente && x.id !== 'atrasados') {
      if (x.renovavel) {
        const l = el('label', 'casa-chk'); const c = el('input'); c.type = 'checkbox'; c.checked = !!x.renovar;
        c.onchange = () => { const m = renovarDe(); if (c.checked) m[x.id] = true; else delete m[x.id]; casasGravar('casasOpc', opc); renderPve(); };
        l.title = 'Marcado: o app conta que você vai comprar ou resgatar de novo, e este buff não acaba. Desmarcado: vale só até acabar.';
        l.append(c, el('span', null, 'vou renovar')); ln.append(l);
      } else ln.append(el('span', 'sub', 'não dá para renovar'));
    }
    topo.append(ln);
  }
  if (ativos.length) topo.append(el('p', 'small', `Juntos: ×${String(Math.round(r.multPk * 100) / 100).replace('.', ',')} no XP dos pokémon (os buffs multiplicam um ao outro). A casa recebe o XP já com os buffs.`));
  if (r.huntAgora) {
    const linha = `Hunt agora: ${r.huntAgora.nome} (Nv ${fmt(r.huntAgora.nivel)}) · ~${fmt(r.kph)} abates/h · seu pokémon de batalha ganha ~${fmt(r.xpPkAgoraH || 0)} XP/h`;
    topo.append(el('p', 'sub', linha + (r.xpPkMedidoH ? ` (placar real da sessão: ${fmt(r.xpPkMedidoH)} XP/h)` : '')));
  }
  // Opções da estimativa.
  const ops = el('div', 'casa-ops');
  const chk = (rot, k, dica) => { const l = el('label', 'casa-chk'); const c = el('input'); c.type = 'checkbox'; c.checked = !!opc[k]; c.onchange = () => { opc[k] = c.checked; casasGravar('casasOpc', opc); renderPve(); }; l.title = dica; l.append(c, el('span', null, rot)); return l; };
  ops.append(chk('Subir de hunt quando liberar', 'subir', 'Ligado: quando o treinador liberar um nível de hunt maior, a conta passa a usar o XP dela.'));
  const hs = el('select'); hs.title = 'Quantas horas por dia a conta fica farmando';
  for (const h of [24, 20, 16, 12, 8, 4]) { const op = el('option', null, h === 24 ? 'farmando 24h por dia' : `farmando ${h}h por dia`); op.value = String(h); hs.append(op); }
  hs.value = String(opc.horasDia || 24);
  hs.onchange = () => { opc.horasDia = Number(hs.value) || 24; casasGravar('casasOpc', opc); renderPve(); };
  ops.append(hs);
  topo.append(ops);
  box.append(topo);

  if (r.semHunt) box.append(el('div', 'tip warn', 'Para estimar o tempo, a conta precisa estar caçando (o app usa o ritmo de abates da hunt de agora). Ponha a conta para caçar e volte aqui.'));
  if (!r.pokemons.length) box.append(emptyBox('Casas sem pokémon', 'Escolha um pokémon para o posto da casa no jogo (botão Casa › Escolher pokémon).'));

  const grade = el('div', 'casa-grade');
  for (const p of r.pokemons) {
    const c = el('div', `card casa-pk rar-${p.rar}`);
    const cab = el('div', 'casa-cab');
    cab.append(el('b', null, `${p.shiny ? '✨ ' : ''}${p.nome}`), el('span', 'sub', `Casa ${RAR_CASA[p.rar] || p.rar} · recebe ${Math.round(p.pct * 100)}%`));
    c.append(cab);
    if (p.batalha) { c.append(el('p', 'warn', `Nv ${fmt(p.level)} · é o seu pokémon de batalha: na casa ele não recebe nada.`)); grade.append(c); continue; }
    const linhaAlvo = el('div', 'casa-alvo');
    const inp = el('input'); inp.type = 'number'; inp.min = String(p.level + 1); inp.step = '100'; inp.value = String(p.alvo);
    const salvar = (v) => { const n = Math.floor(Number(v) || 0); if (n > p.level) alvos[p.id] = n; else delete alvos[p.id]; casasGravar(kAlvos, alvos); renderPve(); };
    inp.onchange = () => salvar(inp.value);
    linhaAlvo.append(el('span', null, `Nv ${fmt(p.level)} →`), inp);
    for (const [rot, v] of [['+100', p.level + 100], ['próx. 500', (Math.floor(p.level / 500) + 1) * 500], ['próx. 1000', (Math.floor(p.level / 1000) + 1) * 1000]]) linhaAlvo.append(button(rot, 'ghost', () => salvar(v)));
    c.append(linhaAlvo);
    if (p.semDados) c.append(el('p', 'sub', 'O jogo ainda não mandou o XP deste pokémon. Abra a ficha dele no jogo ou espere um pouco.'));
    else if (!r.semHunt) {
      const res = el('div', 'casa-res');
      res.append(el('b', 'casa-tempo', p.ms == null ? 'mais de 1 ano' : p.ms <= 0 ? 'já está nesse nível' : `≈ ${tempoCasa(p.ms)}`));
      if (p.ms > 0) res.append(el('span', 'sub', `chega ~ ${quandoCasa(p.ms)}`));
      res.append(el('span', 'sub', `faltam ${fmt(Math.round(p.falta))} XP · agora ele ganha ~${fmt(p.xpH)} XP/h`));
      c.append(res);
    }
    grade.append(c);
  }
  box.append(grade);
  if (r.eventos && r.eventos.length) {
    const ev = el('div', 'card');
    ev.append(el('h3', null, '🔮 O que muda no caminho (está dentro da conta)'));
    for (const e of r.eventos) ev.append(el('p', 'sub', `em ${tempoCasa(e.ms)}: ${e.tipo === 'hunt' ? `o treinador libera a hunt ${e.nome} (Nv ${fmt(e.nivel)}) e o XP sobe` : `acaba o ${e.nome}`}`));
    box.append(ev);
  }
  box.append(el('p', 'small', `Estimativa: vale se a conta continuar farmando assim (mesmo ritmo, ${r.horasDia}h por dia${r.subir ? ', subindo de hunt quando liberar' : ', na mesma hunt'}${r.renovando ? `, renovando ${r.renovando === 1 ? 'o buff marcado' : `os ${r.renovando} buffs marcados`} e os outros acabando no prazo` : ', com cada buff acabando no prazo dele'}). Muda quando você troca de hunt, de pokémon de batalha ou de buffs. Só as casas em uso contam; o Exp. Share segurado (5%) fica de fora.${r.guardadas ? ` Você tem ${r.guardadas} casa${r.guardadas > 1 ? 's' : ''} guardada${r.guardadas > 1 ? 's' : ''} (não repartem XP).` : ''}`));
}

// ---------- 🎯 Hunt agora (a Melhor hunt que o app já calcula, mais completa) ----------
function pveAgora(box, a) {
  const hr = a && a.info && a.info.huntRank;
  if (!hr || !hr.pronto) { box.append(emptyBox('Calculando…', 'A conta precisa estar logada e caçando. Em até 1 minuto aparece aqui.')); return; }
  if (hr.semPokemon) { box.append(emptyBox('Sem pokémon em campo', 'Ponha um pokémon em campo no jogo para o app calcular as hunts.')); return; }
  const top = el('div', 'card pve-top');
  const pk = el('div', 'pve-pk');
  pk.append(el('b', null, hr.pokemon), el('span', 'tipos'));
  for (const tp of hr.tipos || []) pk.lastChild.append(tipoChip(tp));
  const extras = [hr.aoe ? '💥 AoE' : null, hr.bike ? `🚲 bike ${hr.bike}` : null, hr.bonus > 1 ? `bônus de XP ×${String(Math.round(hr.bonus * 100) / 100).replace('.', ',')}` : null].filter(Boolean).join(' · ');
  if (extras) pk.append(el('span', 'sub', extras));
  top.append(el('h3', null, 'Pokémon em campo'), pk);
  const da = diaAviso(hr.tipoDia, hr.seuDoDia); if (da) top.append(da);
  const at = hr.atualEst;
  // O placar REAL da sessão (o mesmo do painel do jogo); a estimativa só serve para comparar hunts.
  const ss = a.info && a.info.sess;
  const porH = (v) => (ss && ss.ms > 0 ? Math.round((v * 3600000) / ss.ms) : 0);
  if (at) {
    const g = el('div', 'pve-atual');
    g.append(el('span', 'sub', 'Hunt atual'), el('b', null, `${at.nome} · Nv ${fmt(at.nivel)}`),
      el('span', `pve-x ${xCls(at.effH)}`, `dano ${xTxt(at.effH)}`));
    if (ss && ss.ms > 60000) g.append(el('span', null, `${fmt(porH(ss.xpTreinador))} XP/h`), el('span', 'gold', `${fmt(porH(ss.gold))} ouro/h`), el('span', 'sub', `(placar real da sessão, ${Math.round(ss.ms / 60000)} min)`));
    g.append(el('span', at.risco > 1.4 ? 'warn' : 'sub', at.risco > 1.4 ? '⚠ apanha bastante' : 'apanha pouco'));
    top.append(g);
  }
  const rel = (v, base) => { if (!base || !v) return { t: '—', c: 'sub' }; const p = Math.round((v / base - 1) * 100); return p === 0 ? { t: 'igual', c: 'sub' } : { t: `${p > 0 ? '+' : ''}${p}%`, c: p > 0 ? 'up' : 'down' }; };
  box.append(top);
  const tabela = (titulo, lista, campo) => {
    const c = el('div', 'card');
    c.append(el('h3', null, titulo));
    const tb = el('div', 'pve-tab');
    const hd = el('div', 'pve-row hd'); for (const h of ['Hunt', 'Nv', 'Dano', 'XP vs atual', 'Ouro vs atual', 'Risco']) hd.append(el('span', null, h)); tb.append(hd);
    for (const h of lista) {
      const r = el('div', `pve-row${hr.atual && h.slug === hr.atual ? ' atual' : ''}`);
      r.append(el('span', 'n', `${h.selvagemDoDia ? '💪 ' : ''}${h.nome}${hr.atual && h.slug === hr.atual ? ' (atual)' : ''}${h.medidoMin ? ' ✓' : ''}`), el('span', null, fmt(h.nivel)), el('span', `pve-x ${xCls(h.effH)}`, xTxt(h.effH)),
        (() => { const x = rel(h.xpH, at && at.xpH); return el('span', `${x.c}${campo === 'xp' ? ' b' : ''}`, x.t); })(), (() => { const x = rel(h.goldLiq, at && at.goldLiq); return el('span', `${x.c}${campo === 'ouro' ? ' b' : ''}`, x.t); })(), el('span', h.risco > 1.4 ? 'warn' : 'sub', h.risco > 1.4 ? 'alto' : h.risco > 1 ? 'médio' : 'baixo'));
      if (h.medidoMin) r.title = h.real ? `Placar real: ${h.medidoMin} min nesta hunt com este pokémon · ${fmt(h.xpH)} XP/h com o bônus de XP de agora${h.xpEst ? ` (a fórmula previa ${fmt(h.xpEst)})` : ''}` : `Medido de verdade: ${h.medidoMin} min nesta hunt com este pokémon`;
      tb.append(r);
    }
    c.append(tb);
    return c;
  };
  const grid = el('div', 'pvp-grid');
  grid.append(tabela('⚡ Mais XP por hora', hr.top || [], 'xp'), tabela('💰 Mais ouro por hora (já tirando poção)', hr.topOuro || [], 'ouro'));
  box.append(grid, el('p', 'small', 'A comparação usa as fórmulas do jogo (dano, vida dos selvagens, ritmo do mapa) com este pokémon em campo. ✓ = hunt medida de verdade (10+ min com ele): nela vale o XP que você ganhou lá, com o bônus de XP de agora, e não a fórmula. O 🧪 Laboratório do Início mede na prática.'));
}

// ---------- 🗺️ Próximas hunts ----------
async function pveProximas(box) {
  box.append(el('p', 'sub', 'Carregando as próximas hunts…'));
  const r = await pveGet('proximas');
  if (page !== 'pve' || pveTab !== 'proximas') return;
  box.replaceChildren();
  if (!r || r.erro || !r.pronto) { box.append(emptyBox('Ainda não deu', (r && r.erro) || 'A conta precisa estar logada no jogo. Tente de novo em instantes.')); return; }
  if (!r.grupos.length) { box.append(emptyBox('Você já liberou todas as hunts', 'Não há hunt acima do seu nível.')); return; }
  { const da = diaAviso(r.tipoDia, false); if (da) box.append(da); }
  box.append(el('p', 'sub', `Treinador no Nv ${fmt(r.L)}. Os próximos níveis de hunt que você libera, com o tipo de cada selvagem, quem toma ×2,5 ou ×5,5 e qual pokémon seu (até o seu nível +5) bate mais forte.`));
  for (const g of r.grupos) {
    const c = el('div', 'card');
    c.append(el('h3', null, `Nv ${fmt(g.nivel)} · ${g.hunts.length} hunt${g.hunts.length > 1 ? 's' : ''}${g.nivel - r.L > 0 ? ` · faltam ${fmt(g.nivel - r.L)} níveis` : ''}`));
    const lista = el('div', 'pve-lista');
    const mostra = (n) => {
      lista.replaceChildren();
      for (const h of g.hunts.slice(0, n)) {
        const row = el('div', 'pve-hunt');
        const nm = el('div', 'pve-hn'); nm.append(el('b', null, `${h.doDia ? '💪 ' : ''}${h.nome}`)); if (h.doDia) nm.title = 'Selvagem do tipo do Dia Sazonal: hoje ele bate o dobro e apanha ¼.'; const tps = el('span', 'tipos'); for (const tp of h.tipos) tps.append(tipoChip(tp)); nm.append(tps);
        const atk = el('div', 'pve-atk'); atk.append(el('span', 'sub', 'toma forte de'));
        for (const a of h.ataques) { const ch = tipoChip(a.t); ch.append(el('i', `pve-x ${xCls(a.x)}`, ` ${xTxt(a.x)}`)); atk.append(ch); }
        if (!h.ataques.length) atk.append(el('span', 'sub', 'nenhum tipo passa de ×2,5'));
        const meu = el('div', 'pve-meu');
        if (h.meu && h.meu.x >= 1) { meu.append(el('span', 'sub', 'seu melhor'), el('b', null, h.meu.nome), el('span', `pve-x ${xCls(h.meu.x)}`, xTxt(h.meu.x))); } else meu.append(el('span', 'warn', 'nenhum seu bate forte aqui'));
        row.append(nm, atk, meu);
        lista.append(row);
      }
      if (g.hunts.length > n) lista.append(button(`Ver as ${g.hunts.length} hunts`, 'ghost', () => mostra(g.hunts.length)));
    };
    mostra(10);
    c.append(lista);
    box.append(c);
  }
}

// ---------- 🧬 Evoluir para qual? ----------
async function pveEvo(box) {
  const lay = el('div', 'pve-evo');
  const esq = el('div', 'card pve-evo-esq');
  const dir = el('div', 'pve-evo-dir');
  lay.append(esq, dir);
  box.append(lay);
  esq.append(el('h3', null, 'Escolha o pokémon'));
  const q = el('input'); q.type = 'text'; q.placeholder = 'Buscar espécie (ex.: Eevee, Ralts, Kirlia)'; q.value = pveBuscaTxt;
  const res = el('div', 'pve-busca');
  let tm = null;
  q.oninput = () => { pveBuscaTxt = q.value; clearTimeout(tm); tm = setTimeout(async () => { const l = q.value.trim().length >= 2 ? await pveGet('buscar', q.value.trim(), 600000) : []; res.replaceChildren(); for (const s of l || []) { const b = button(s.nome, 'pve-op', () => { pveEvoSel = s.speciesId; pveEvoInd = null; renderPve(); }); res.append(b); } }, 250); };
  // Ficha colada: o "Copiar p/ ChatGPT" da ficha do pokémon no jogo (serve para um de outra conta ou do Market).
  const fx = el('textarea', 'pve-ficha'); fx.rows = 3; fx.placeholder = 'Ou cole aqui a ficha do pokémon (botão "Copiar p/ ChatGPT" da ficha no jogo) para usar os IVs dele'; fx.value = pveFichaTxt;
  fx.oninput = () => { pveFichaTxt = fx.value; };
  const fb = button('Analisar ficha colada', 'ghost', () => { if (pveFichaTxt.trim().length < 20) return toast('Cole a ficha inteira primeiro.'); pveEvoInd = { texto: pveFichaTxt }; pveEvoSel = 'ficha'; renderPve(); });
  esq.append(q, res, fx, fb, el('b', 'tipos-hd', 'Seus pokémon'));
  const meusBox = el('div', 'pve-meus');
  esq.append(meusBox);
  const meus = await pveGet('meus');
  if (page !== 'pve' || pveTab !== 'evo') return;
  for (const m of (Array.isArray(meus) ? meus : [])) {
    const b = button('', `pve-op${pveEvoSel === m.speciesId ? ' on' : ''}`, () => { pveEvoSel = m.speciesId; pveEvoInd = m.id != null ? { pkId: m.id } : null; renderPve(); });
    b.classList.add('comRet');
    b.append(retratoEl(m.speciesId, 30, null, m.nome), el('b', null, `${m.shiny ? '✨ ' : ''}${m.nome}`), el('span', 'sub', ` Nv ${fmt(m.level)}`));
    meusBox.append(b);
  }
  if (!Array.isArray(meus) || !meus.length) meusBox.append(el('p', 'sub', 'A lista aparece quando a conta estiver logada.'));
  if (!pveEvoSel) { dir.append(emptyBox('Evoluir para qual?', 'Escolha um pokémon seu (o app usa os IVs dele), cole a ficha de um pokémon ou busque uma espécie. O app mostra todos os caminhos (com o nível e a pedra), as Megas, e compara para farmar nas suas hunts e para o PvP.')); return; }
  dir.append(el('p', 'sub', 'Calculando…'));
  const pvp = await call('poke:pvp:get', pveAcc).catch(() => null);
  // As espécies dos times do top 100 (quantos times levam cada uma), para comparar cada forma contra o meta.
  const metaCont = {};
  for (const p of (pvp && pvp.meta && pvp.meta.perfis ? Object.values(pvp.meta.perfis) : [])) { const vs = new Set(); for (const k of p.time || []) if (k.speciesId != null && !vs.has(k.speciesId)) { vs.add(k.speciesId); metaCont[k.speciesId] = (metaCont[k.speciesId] || 0) + 1; } }
  const meta = Object.entries(metaCont).map(([id, n]) => ({ id: Number(id), n }));
  const r = await pveGet('evolucoes', { speciesId: pveEvoSel === 'ficha' ? null : pveEvoSel, ...(pveEvoInd || {}), meta });
  if (page !== 'pve' || pveTab !== 'evo') return;
  dir.replaceChildren();
  if (!r || r.erro) { dir.append(emptyBox('Não deu para calcular', (r && r.erro) || 'Tente de novo em instantes.')); return; }
  // Uso no PvP: quantos dos times do top 100 levam a espécie.
  // Pelo NOME: o jogo cria algumas Megas com mais de um número (a do clone de Hoenn), e o nome é o mesmo.
  const usoPvp = {};
  const info = (pvp && pvp.meta && pvp.meta.info) || {};
  const perfis = pvp && pvp.meta && pvp.meta.perfis ? Object.values(pvp.meta.perfis) : [];
  for (const p of perfis) {
    const vistos = new Set();
    for (const k of p.time || []) { const n = k.nome || (info[k.speciesId] || {}).nome; if (n && !vistos.has(n)) { vistos.add(n); usoPvp[n] = (usoPvp[n] || 0) + 1; } }
  }
  const todas = [];
  for (const o of r.opcoes) { todas.push({ ...o.final, caminho: o.passos }); for (const m of o.megas) todas.push({ ...m, caminho: o.passos, deMega: o.final.nome }); }
  const comInd = !!r.ind;
  for (const x of todas) { x.pvp = usoPvp[x.nome] || 0; x.farm = (x.sc || 0) * (comInd && x.ataqueReal ? x.ataqueReal : x.ataque); }
  const melhor = (f) => todas.reduce((b, x) => (!b || f(x) > f(b) ? x : b), null);
  // PvP: força (ataque × resistência; com IVs, os stats reais) × como ela se sai contra o meta, e um
  // bônus por já estar nos times do top (prova de que funciona lá).
  const forca = (x) => (comInd && x.ataqueReal ? Math.sqrt(x.ataqueReal * x.resist) : Math.sqrt(x.ataque * (x.bst / 6)));
  for (const x of todas) x.pvpSc = forca(x) * (1 + ((x.pvpVant || 0) - (x.pvpRisco || 0)) / 100) * (1 + 0.1 * Math.min(5, x.pvp));
  const mFarm = melhor((x) => x.farm), mPvp = perfis.length ? melhor((x) => x.pvpSc) : null;
  const mBst = comInd ? melhor((x) => x.resist || 0) : melhor((x) => x.bst);
  const mEnc = comInd ? melhor((x) => (x.encaixe == null ? -999 : x.encaixe)) : null;
  const STAT_N = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SP.ATK', spDef: 'SP.DEF', speed: 'SPD' };
  const cab = el('div', 'card');
  const ttp = el('span', 'tipos'); for (const tp of r.base.tipos) ttp.append(tipoChip(tp));
  cab.append(el('h3', null, `${r.base.nome}`), ttp);
  if (comInd) {
    const iv = r.ind.ivs || {};
    const ord = Object.keys(STAT_N).sort((a2, b2) => (iv[b2] || 0) - (iv[a2] || 0));
    const p = el('div', 'pve-ivs');
    p.append(el('b', null, r.ind.colada ? 'Ficha colada — IVs: ' : 'Este pokémon seu — IVs: '));
    for (const k of Object.keys(STAT_N)) p.append(el('span', `pve-iv${iv[k] >= 24 ? ' alto' : iv[k] <= 10 ? ' baixo' : ''}`, `${STAT_N[k]} ${iv[k] ?? '—'}`));
    cab.append(p, el('p', 'small', `Forte em ${STAT_N[ord[0]]} e ${STAT_N[ord[1]]}, fraco em ${STAT_N[ord[5]]}. Os IVs não mudam ao evoluir: abaixo, os stats de VERDADE deste pokémon em cada forma (no Nv ${fmt(r.ind.nivelUso)}, com a potência${r.ind.shiny ? ' e o shiny' : ''} dele).`));
  }
  if (!r.opcoes.length || (r.opcoes.length === 1 && !r.opcoes[0].passos.length && !r.opcoes[0].megas.length)) cab.append(el('p', 'sub', 'Esta espécie não evolui nem tem Mega.'));
  else {
    const v = el('div', 'pve-veredito');
    if (mFarm) v.append(el('span', 'pve-badge farm', `🌾 Para farmar: ${mFarm.nome}`));
    if (mPvp && mPvp.pvp) v.append(el('span', 'pve-badge pvp', `⚔ Para PvP: ${mPvp.nome} (${mPvp.pvp} do top 100)`));
    if (mEnc) v.append(el('span', 'pve-badge enc', `🎯 Combina com os IVs: ${mEnc.nome}`));
    if (mBst) v.append(el('span', 'pve-badge bst', comInd ? `🛡 Mais resistente: ${mBst.nome}` : `⭐ Mais forte: ${mBst.nome} (status ${fmt(mBst.bst)})`));
    // O porquê de cada frente, comparando com a 2ª melhor.
    const seg = (f, x0) => todas.filter((x) => x !== x0).reduce((b, x) => (!b || f(x) > f(b) ? x : b), null);
    const pct = (a2, b2) => (b2 > 0 ? Math.round((a2 / b2 - 1) * 100) : 0);
    const rec = el('div', 'pve-rec');
    if (mFarm) {
      const s2 = seg((x) => x.farm, mFarm);
      const atq = comInd && mFarm.ataqueReal ? `${mFarm.fisico ? 'ATK' : 'SP.ATK'} real ${fmt(mFarm.ataqueReal)} com os IVs dele` : `${mFarm.fisico ? 'ATK' : 'SP.ATK'} base ${fmt(mFarm.ataque)}`;
      const p = el('div', 'pve-rec-item farm');
      p.append(el('b', null, `🌾 Quer farmar mais no PvE → ${mFarm.nome}${mFarm.deMega ? ' (Mega)' : ''}`),
        el('span', null, `Tira ×5,5 em ${mFarm.x55} e ×2,5 em ${mFarm.x25} das ${fmt(r.huntsAlvo || 0)} hunts de ${(r.regioes || []).join(' e ') || 'suas regiões'}, com ${atq}.${s2 ? ` A 2ª opção (${s2.nome}) rende ~${Math.max(0, pct(mFarm.farm, s2.farm))}% menos.` : ''}`));
      rec.append(p);
    }
    if (mPvp) {
      const s2 = seg((x) => x.pvpSc, mPvp);
      const p = el('div', 'pve-rec-item pvp');
      const motivos = [`bate forte (×2) em ${mPvp.pvpVant ?? 0}% dos times do top 100`, `${mPvp.pvpRisco ?? 0}% dos times batem forte nela`,
        mPvp.pvp ? `${mPvp.pvp} dos top 100 já usam` : 'ninguém do top 100 usa ainda (aposta fora do meta)',
        comInd && mPvp.real ? `com os IVs dele: ${mPvp.fisico ? 'ATK' : 'SP.ATK'} ${fmt(mPvp.ataqueReal)} e resistência ${fmt(mPvp.resist)}` : `status ${fmt(mPvp.bst)}`];
      p.append(el('b', null, `⚔ Quer ir melhor no PvP → ${mPvp.nome}${mPvp.deMega ? ' (Mega)' : ''}`),
        el('span', null, `${motivos.join('; ')}.${s2 ? ` A 2ª opção é ${s2.nome} (bate forte em ${s2.pvpVant ?? 0}%, apanha forte de ${s2.pvpRisco ?? 0}%${s2.pvp ? `, ${s2.pvp} no top` : ''}).` : ''}`));
      rec.append(p);
    } else rec.append(el('div', 'pve-rec-item pvp', '⚔ Para a sugestão de PvP, abra a aba PvP uma vez (o app lê os times do top 100).'));
    if (mFarm && mPvp && mFarm === mPvp) rec.append(el('div', 'small', `${mFarm.nome} serve para as duas coisas: é a escolha mais segura.`));
    else if (mFarm && mPvp) rec.append(el('div', 'small', `Se este pokémon vai ficar em campo farmando, vá de ${mFarm.nome}. Se for para o time do PvP, ${mPvp.nome}.`));
    cab.append(rec);
    cab.append(v, el('p', 'small', `Farm = as ${fmt(r.huntsAlvo || 0)} hunts de ${(r.regioes || []).join(' e ') || 'suas regiões'} (a região em que você está e a próxima, com todos os selvagens de cada uma), pelo tipo e pelo ${comInd ? 'ataque REAL deste pokémon em cada forma' : 'melhor status de ataque da espécie'}.${comInd ? ' "Combina com os IVs" = a forma em que os IVs altos caem nos stats fortes dela.' : ''} PvP = quantos times do top 100 usam a espécie${perfis.length ? '' : ' (o meta do PvP ainda não foi lido: abra a aba PvP)'}.`));
  }
  dir.append(cab);
  for (const o of r.opcoes) {
    if (!o.passos.length && !o.megas.length) continue;
    const c = el('div', 'card pve-opcao');
    const cam = o.passos.map((p) => `${p.para} (Nv ${fmt(p.nivel)}${p.pedra ? ` · ${p.pedra}` : ''}${p.temArte ? '' : ' · sem arte ainda'})`).join(' → ');
    if (cam) c.append(el('p', 'pve-cam', `${r.base.nome} → ${cam}`));
    const linha = (x, mega) => {
      const d = el('div', `pve-final${mega ? ' mega' : ''}`);
      const n = el('div', 'pve-fn'); n.append(el('b', null, `${mega ? '💎 ' : ''}${x.nome}`)); const tps = el('span', 'tipos'); for (const tp of x.tipos) tps.append(tipoChip(tp)); n.append(tps);
      const badges = el('span', 'pve-bs');
      if (x === mFarm) badges.append(el('span', 'pve-badge farm', '🌾 farm'));
      if (mPvp && x === mPvp && x.pvp) badges.append(el('span', 'pve-badge pvp', '⚔ PvP'));
      if (x === mBst) badges.append(el('span', 'pve-badge bst', comInd ? '🛡 resistente' : '⭐ status'));
      if (mEnc && x === mEnc) badges.append(el('span', 'pve-badge enc', '🎯 IVs'));
      n.append(badges);
      const nums = el('div', 'pve-nums');
      if (comInd && x.real) nums.append(el('span', null, `${x.fisico ? 'ATK' : 'SP.ATK'} real ${fmt(x.ataqueReal)}`), el('span', null, `resistência ${fmt(x.resist)}`),
        el('span', x.encaixe >= 0 ? 'pve-enc mais' : 'pve-enc menos', `IVs ${x.encaixe >= 0 ? '+' : ''}${String(x.encaixe).replace('.', ',')}%`));
      else nums.append(el('span', null, `status ${fmt(x.bst)}`), el('span', null, `${x.fisico ? 'ATK' : 'SP.ATK'} ${fmt(x.ataque)}`));
      nums.append(
        el('span', 'pve-x x25', `${x.x25} hunts ×2,5`), el('span', 'pve-x x55', `${x.x55} hunts ×5,5`), el('span', x.pvp ? 'pvp' : 'sub', perfis.length ? `PvP: ${x.pvp ? `${x.pvp} do top 100` : 'fora do top'} · bate forte em ${x.pvpVant ?? 0}% · apanha forte de ${x.pvpRisco ?? 0}%` : 'PvP: —'));
      if (mega) nums.append(el('span', 'sub', `precisa da Mega Stone (${x.deMega || ''})`));
      d.classList.add('comRet');
      d.append(retratoEl(x.pokeId, 56, (x.tipos || [])[0], x.nome), n, nums);
      return d;
    };
    const finalAvaliado = todas.find((x) => x.pokeId === o.final.pokeId && !x.deMega);
    c.append(linha(finalAvaliado || o.final, false));
    for (const m of o.megas) c.append(linha(todas.find((x) => x.pokeId === m.pokeId && x.deMega) || m, true));
    dir.append(c);
  }
  dir.append(el('p', 'small', 'Nível e pedra de cada evolução vêm das regras do próprio jogo. Shiny pede a Shiny Stone do mesmo tipo. A nota do pokémon sobe sempre que ele evolui (regra do jogo).'));
}

// ---------- 🛒 Comprar no Market para farmar (com o seu orçamento) ----------
let pveBudget = (() => { try { return localStorage.getItem('pveBudget') || ''; } catch { return ''; } })();
let pveMoeda = 'orb';
let pveDias = (() => { try { return Number(localStorage.getItem('pveDias')) || 30; } catch { return 30; } })();
let pveBusca = null; // { carregando, valor, moeda, lista, erro, em, L, huntsAlvo, acc }
function pveMercado(box, a) {
  const i = (a && a.info) || {};
  const L = Number(String(i.level || '').replace(/\D+/g, '')) || 0;
  const c = el('div', 'card');
  c.append(el('div', 'ext-sec', 'Comprar no Market com o seu orçamento (para farmar)'));
  c.append(el('div', 'sub up-lead', `${L ? `Treinador Nv ${fmt(L)}: esta conta usa pokémon até Nv ${fmt(L + 5)}, e a sugestão só inclui o que ela pode usar. ` : ''}Diga quanto quer gastar e por quanto tempo vai ficar com ele. O app conta TODAS as hunts (com todos os selvagens de cada uma) da região em que você está e da próxima, mais as que você alcança nesse tempo, e procura agora as ofertas mais baratas dos pokémon que mais tiram ×2,5 e ×5,5 nelas e avalia cada pokémon à venda pelo ataque de verdade dele (nível, IV, qualidade, potência, shiny, TM e AoE). Os preços mudam o tempo todo: a busca é sempre na hora.`));
  const form = el('div', 'budget');
  const inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = '100'; inp.placeholder = 'Quanto quer gastar?'; inp.value = pveBudget;
  inp.oninput = () => { pveBudget = inp.value; try { localStorage.setItem('pveBudget', pveBudget); } catch {} };
  const msel = el('select'); for (const [v, l] of [['orb', 'em gemas 💎'], ['gold', 'em coins']]) { const o = el('option', null, l); o.value = v; msel.append(o); } msel.value = pveMoeda;
  msel.onchange = () => { pveMoeda = msel.value; };
  const dsel = el('select'); dsel.title = 'Por quanto tempo pretende ficar com o pokémon sem trocar';
  for (const [v, l] of [[7, 'vou usar por 1 semana'], [14, 'vou usar por 2 semanas'], [30, 'vou usar por 1 mês'], [90, 'vou usar por 3 meses'], [180, 'vou usar por 6 meses']]) { const o = el('option', null, l); o.value = String(v); dsel.append(o); }
  dsel.value = String(pveDias);
  dsel.onchange = () => { pveDias = Number(dsel.value) || 30; try { localStorage.setItem('pveDias', String(pveDias)); } catch {} };
  const go = button(pveBusca && pveBusca.carregando ? 'Procurando…' : 'Procurar no Market agora', 'primary', async () => {
    const valor = Number(pveBudget);
    if (!(valor > 0)) return toast('Digite quanto quer gastar.');
    pveBusca = { carregando: true, valor, moeda: pveMoeda, acc: pveAcc };
    renderPve();
    const r = await call('poke:pve', pveAcc, 'mercado', { moeda: pveMoeda, dias: pveDias, valor });
    pveBusca = { carregando: false, valor, moeda: pveMoeda, acc: pveAcc, lista: (r && r.lista) || [], em: r && r.em, L: r && r.L, huntsAlvo: r && r.huntsAlvo,
      Lh: r && r.Lh, dias: r && r.dias, regioes: (r && r.regioes) || [], xpH: r && r.xpH, pisoNv: r && r.pisoNv, tetoNv: r && r.tetoNv, semPiso: r && r.semPiso,
      erro: r && r.erro === 'mercado-aberto' ? 'Feche o Market dentro do jogo e tente de novo (com ele aberto, a consulta apareceria na sua tela).' : r && r.erro };
    if (page === 'pve' && pveTab === 'mercado') renderPve();
  });
  go.disabled = !!(pveBusca && pveBusca.carregando);
  form.append(inp, msel, dsel, go);
  c.append(form);
  box.append(c);
  if (!pveBusca || pveBusca.acc !== pveAcc) return;
  if (pveBusca.carregando) { c.append(el('div', 'mempty', 'Consultando o Market por esta conta (uma espécie a cada 2,5 s, uns 40 segundos). O jogo segue normal.')); return; }
  const { valor, moeda, lista, erro } = pveBusca;
  if (erro) c.append(el('div', 'tip warn', erro));
  const nm = moeda === 'gold' ? 'coins' : 'gemas';
  const Lc = pveBusca.L || L;
  const usa = (o) => !Lc || o.level <= Lc + 5;
  const noValor = (lista || []).filter((o) => o.moeda === moeda && o.preco > 0 && o.preco <= valor && !o.retido && usa(o) && o.farm > 0);
  // Melhor compra: os que mais rendem, um de cada espécie, que cabem juntos no valor (até 3).
  const ord = [...noValor].sort((x, y) => y.farm - x.farm || x.preco - y.preco);
  const pick = []; let gasto = 0;
  for (const o of ord) { if (pick.length >= 3) break; if (pick.some((p2) => p2.speciesId === o.speciesId)) continue; if (gasto + o.preco > valor) continue; pick.push(o); gasto += o.preco; }
  const fmtP = (o) => { const b = el('b', moeda === 'orb' ? 'orb' : ''); b.append(el('i', `cur ${moeda === 'orb' ? 'orb' : 'gold'}`), fmt(o.preco)); return b; };
  const linha = (o) => {
    const r = el('div', 'cand');
    const l = el('div', 'pu-n'); l.append(el('b', null, `${o.nome} · Nv ${fmt(o.level)}${o.shiny ? ' ✨' : ''}${Lc && usa(o) && o.level < Lc * 0.75 ? ' (nível bem abaixo do seu)' : ''}`), el('span', 'sub', `${o.x55} hunts ×5,5 · ${o.x25} hunts ×2,5 · ataque ${fmt(o.ataque)} · vendedor ${o.vendedor || '—'}`));
    if (!usa(o)) l.append(el('span', 'lvl-warn', `precisa de treinador Nv ${fmt(o.level - 5)}`));
    const tg = el('div', 'pm-tags'); for (const tt of o.tipos || []) tg.append(tipoChip(tt)); if (o.el && typeof zChip === 'function') tg.append(zChip(o.el)); if (o.aoe) tg.append(el('span', 'aoechip', 'AoE')); if (o.potencia) tg.append(el('span', 'pn-p', `P${o.potencia}`));
    const pr = el('div', 'price'); pr.append(fmtP(o), el('span', 'sub', o.qtd > 1 ? `${o.qtd} un.` : 'no Market agora'));
    const ver = button('Ver no Market', null, async () => { const r2 = await call('poke:anuncio:abrir', o.anuncio); if (r2 && r2.erro) toast(`⚠ ${r2.erro}`); else { toast('🏪 Abrindo o anúncio no Market…'); go2Poke(); } });
    r.append(l, tg, pr, ver);
    return r;
  };
  if (!lista || !lista.length) { c.append(el('div', 'mempty', `Nenhuma oferta em ${nm} até ${fmt(valor)} e no seu nível (até o Nv ${fmt(pveBusca.tetoNv || Lc + 5)}) para os pokémon que rendem nas suas hunts.`)); return; }
  c.append(el('div', 'sub up-lead', pick.length
    ? `Com ${fmt(valor)} ${nm}, a melhor compra para farmar agora (${new Date(pveBusca.em || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}): ${pick.length} pokémon por ${fmt(gasto)} ${nm}, sobram ${fmt(valor - gasto)}. Procurei só pokémon do Nv ${fmt(pveBusca.pisoNv || 1)} ao Nv ${fmt(pveBusca.tetoNv || Lc + 5)} (o máximo que esta conta usa é o nível dela + 5), até ${fmt(valor)} ${nm}, os de maior nível primeiro.${pveBusca.semPiso ? ` Em ${pveBusca.semPiso} espécie${pveBusca.semPiso > 1 ? 's' : ''} não havia nada nessa faixa e mostrei as de nível mais alto que existem.` : ''} Contei ${fmt(pveBusca.huntsAlvo || 0)} hunts de ${(pveBusca.regioes || []).join(' e ') || 'suas regiões'}${pveBusca.Lh && pveBusca.Lh > Lc ? ` — em ${pveBusca.dias} dias (~12 h de farm por dia, no seu ritmo de agora) você chega perto do Nv ${fmt(pveBusca.Lh)}` : ''}.`
    : `Com ${fmt(valor)} ${nm}, nada à venda agora no seu nível (até o Nv ${fmt((pveBusca.tetoNv || Lc + 5))}) rende nas suas hunts. Tente um valor maior ou outra moeda.`));
  const l1 = el('div', 'cand-list'); for (const o of pick) l1.append(linha(o)); c.append(l1);
  // Todas as ofertas que cabem no orçamento e que a conta pode usar, da que mais rende para a que menos rende.
  const resto = ord.filter((o) => !pick.includes(o));
  if (resto.length) { c.append(el('div', 'ext-sec mk-sub', `Todas as outras no seu orçamento e no seu nível (${fmt(resto.length)}), da que mais rende para a que menos rende`)); const l2 = el('div', 'cand-list'); for (const o of resto) l2.append(linha(o)); c.append(l2); }
  c.append(el('div', 'mempty', '"Ver no Market" abre o anúncio no jogo, nesta conta. Confira o nível e o vendedor antes de comprar. A compra é sempre sua.'));
}
function go2Poke() { if (typeof go === 'function') go('poke'); }

// ---------- 🧮 Calculadora Boss (ideia do 369; a dele era toda à mão) ----------
// Os bosses, o token de entrada e a chance de cada drop vêm do jogo; os preços são os de AGORA no Market (aba de
// itens: o menor anúncio, e a média vendida em 7 dias) e a taxa é a do jogo (coins 15%; gemas 13% até 500, 10% até
// 5.000, 7,5% acima). Você digita só o que conseguiu (e pode trocar qualquer preço).
let bossOpc = casasLer('bossOpc', { moeda: 'orb', boss: null, tokens: '', custo: '', tokPreco: '', qtds: {}, precos: {}, taxa: '' });
let pveBossRes = null;
const numBr = (v, casas = 2) => (v == null || !Number.isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
const lerNum = (s) => { const t = String(s ?? '').trim().replace(/\s/g, ''); if (!t) return null; const v = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(v) && v >= 0 ? v : NaN; };
function taxaPctDe(preco, moeda, r) {
  if (moeda !== 'orb') return r && r.taxa ? r.taxa.gold : 15;
  for (const f of (r && r.taxa && r.taxa.faixasOrb) || []) if (f.ate == null || preco <= f.ate) return f.pct;
  return 7.5;
}
async function pveBossTela(box) {
  const o = bossOpc;
  const grava = () => casasGravar('bossOpc', bossOpc);
  if (!pveBossRes || pveBossRes.acc !== pveAcc || pveBossRes.moeda !== o.moeda || Date.now() - (pveBossRes.lido || 0) > 2 * 60 * 1000) {
    box.append(el('p', 'sub', 'Lendo os bosses do jogo e os preços de agora no Market…'));
    const r = await call('poke:pve', pveAcc, 'boss', { moeda: o.moeda }).catch((e) => ({ erro: String(e && e.message || e) }));
    if (page !== 'pve' || pveTab !== 'boss') return;
    box.replaceChildren();
    if (!r || !r.pronto) {
      // Erro NÃO fica guardado: com a conta ainda carregando, a lista de bosses chega logo — tenta de novo sozinho.
      pveBossRes = null;
      const motivo = !r ? 'A conta do PokeIdle não respondeu (está aberta e logada?).'
        : r.erro ? `Erro ao calcular: ${r.erro}`
        : 'O jogo ainda não mandou a lista de bosses para o app (ela chega quando a conta entra no jogo). Se a conta já está aberta, clique em Recarregar nela.';
      const eb = emptyBox('Calculadora Boss', motivo);
      eb.append(button('Tentar de novo', 'primary', () => renderPve()));
      box.append(eb);
      setTimeout(() => { if (page === 'pve' && pveTab === 'boss' && !pveBossRes) renderPve(); }, 5000);
      return;
    }
    pveBossRes = { ...r, acc: pveAcc, lido: Date.now() };
  }
  const r = pveBossRes;
  const m = o.moeda;
  const un = m === 'orb' ? 'gemas' : 'coins';
  const v = (x, casas) => (m === 'orb' ? `${numBr(x, casas ?? 2)} gemas` : `${numBr(x, 0)} coins`);
  const bosses = r.bosses.slice().sort((a, b) => a.level - b.level);
  if (!o.boss || !bosses.some((b) => b.key === o.boss)) o.boss = (bosses.find((b) => b.liberado) || bosses[0]).key;
  const b = bosses.find((x) => x.key === o.boss);

  // ---- 1) A SUA SESSÃO ----
  const c = el('div', 'card');
  c.append(el('div', 'ext-sec', '🧮 Calculadora da sua sessão de boss'));
  c.append(el('div', 'sub up-lead', `Escolha o boss, digite quantos tokens usou e quantas peças caíram. Os preços já vêm do Market agora (${r.em ? new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'}) e a taxa é a do jogo — troque qualquer valor se quiser. Atualiza sozinho.`));
  const topo = el('div', 'budget');
  const sb = el('select');
  for (const x of bosses) { const op = el('option', null, `${x.nome} · Nv ${fmt(x.level)}${x.liberado ? '' : ' (seu nível ainda não libera)'}`); op.value = x.key; sb.append(op); }
  sb.value = o.boss; sb.onchange = () => { o.boss = sb.value; o.qtds = {}; o.precos = {}; o.tokPreco = ''; grava(); renderPve(); };
  const sm = el('select'); for (const [k, l] of [['orb', 'em gemas 💎'], ['gold', 'em coins']]) { const op = el('option', null, l); op.value = k; sm.append(op); }
  sm.value = m; sm.onchange = () => { o.moeda = sm.value; o.precos = {}; o.tokPreco = ''; grava(); renderPve(); };
  topo.append(sb, sm, button('↻ Atualizar preços', 'mini', async () => { pveBossRes = null; renderPve(); }));
  c.append(topo);
  const grade = el('div', 'tr-grade');
  const campo = (rot, dica, val, ph, fn) => {
    const w = el('label', 'tr-campo'); w.append(el('span', 'tr-rot', rot));
    const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = val ?? ''; i.placeholder = ph || '';
    i.oninput = () => { fn(i.value); grava(); conta(); };
    w.append(i); if (dica) w.append(el('span', 'tr-dica', dica)); return w;
  };
  const tok = b.token || {};
  grade.append(
    campo(`Preço do ${tok.nome || 'token'} (${un})`, tok.preco != null ? `Market agora: ${v(tok.preco)}${(r.itens[tok.itemId] || {}).media != null ? ` · média 7 dias ${v(r.itens[tok.itemId].media)}` : ''}${tok.qtd > 1 ? ` · ${tok.qtd} por luta` : ''}` : 'Sem preço no Market agora: digite o valor.', o.tokPreco, tok.preco != null ? String(tok.preco) : '', (x) => { o.tokPreco = x; }),
    campo('Quantidade de tokens usados', 'Cada luta gasta ' + (tok.qtd || 1) + ' token(s).', o.tokens, 'ex.: 476', (x) => { o.tokens = x; }),
    campo('…ou custo total já gasto (opcional)', 'Se preencher, vale este no lugar de preço × quantidade.', o.custo, '', (x) => { o.custo = x; }),
    campo('Taxa do market (%)', m === 'orb' ? 'Vazio = a do jogo pelo preço de cada item (13% até 500, 10% até 5.000, 7,5% acima).' : 'Vazio = a do jogo (15% em coins).', o.taxa, 'automática', (x) => { o.taxa = x; }));
  c.append(grade);
  // Os drops do boss: quantidade (você digita) e preço (vem do Market).
  const gd = el('div', 'tr-grade');
  for (const d of b.drops) {
    const it = r.itens[d.itemId] || {};
    gd.append(campo(`Quantidade de ${d.nome}`, `Chance por luta: ${numBr(d.chance * 100, d.chance < 0.001 ? 4 : 2)}% (1 a cada ~${fmt(d.lutasPorDrop || 0)} lutas)`, (o.qtds || {})[d.itemId], '0', (x) => { o.qtds = { ...(o.qtds || {}), [d.itemId]: x }; }),
      campo(`Preço de ${d.nome} (${un})`, it.preco != null ? `Market agora: ${it.agora != null ? v(it.agora) : 'sem anúncio'}${it.media != null ? ` · média 7 dias ${v(it.media)} (${fmt(it.vendidos7d)} vendidos)` : ''}` : 'Sem preço no Market: digite o valor.', (o.precos || {})[d.itemId], it.preco != null ? String(it.preco) : '', (x) => { o.precos = { ...(o.precos || {}), [d.itemId]: x }; }));
  }
  c.append(gd);
  const aviso = el('div', 'tip warn'); aviso.hidden = true;
  const res = el('div', 'tr-faixas');
  const linhas = {};
  for (const [k, t] of [['custo', 'Custo dos tokens'], ['bruto', 'Receita bruta'], ['taxa', 'Taxa do market'], ['liquido', 'Receita líquida'], ['porToken', 'Lucro por token'], ['eq', 'Preço mínimo para não ter prejuízo'], ['esperado', 'Pela chance do jogo, com esses tokens']]) {
    const lin = el('div', 'tr-linha'); lin.append(el('span', 'sub', t)); linhas[k] = el('b', null, '—'); lin.append(linhas[k]); res.append(lin);
  }
  const grande = el('div', 'boss-res');
  const lucroEl = el('b', null, '—'), roiEl = el('b', null, '—');
  const g1 = el('div'); g1.append(el('span', 'sub', 'LUCRO'), lucroEl);
  const g2 = el('div'); g2.append(el('span', 'sub', 'ROI'), roiEl);
  grande.append(g1, g2);
  c.append(aviso, res, grande);
  box.append(c);
  function conta() {
    const tp = lerNum(o.tokPreco) ?? tok.preco;
    const nt = lerNum(o.tokens), cm = lerNum(o.custo), tx = lerNum(o.taxa);
    const ruim = [tp, nt, cm, tx, ...b.drops.map((d) => lerNum((o.qtds || {})[d.itemId])), ...b.drops.map((d) => lerNum((o.precos || {})[d.itemId]))].some((x) => Number.isNaN(x)) || (tx != null && tx >= 100);
    aviso.hidden = !ruim; aviso.textContent = '⚠ Confira os números digitados (use 3, 3,5 ou 1.441,5).';
    if (ruim) return;
    const custo = cm != null && cm > 0 ? cm : (tp || 0) * (nt || 0);
    let bruto = 0, taxaV = 0;
    const porDrop = b.drops.map((d) => {
      const q = lerNum((o.qtds || {})[d.itemId]) || 0;
      const p = lerNum((o.precos || {})[d.itemId]) ?? (r.itens[d.itemId] || {}).preco ?? 0;
      const pct = tx != null ? tx : taxaPctDe(p, m, r);
      bruto += p * q; taxaV += p * q * pct / 100;
      return { d, q, p, pct };
    });
    const liquido = bruto - taxaV, lucro = liquido - custo;
    linhas.custo.textContent = v(custo);
    linhas.bruto.textContent = v(bruto);
    linhas.taxa.textContent = `− ${v(taxaV)}`;
    linhas.liquido.textContent = v(liquido);
    linhas.porToken.textContent = nt ? v(lucro / nt) : '—';
    // Preço mínimo de cada peça para empatar (as outras no preço que estão).
    const comQtd = porDrop.filter((x) => x.q > 0);
    linhas.eq.textContent = comQtd.length ? comQtd.map((x) => {
      const outros = porDrop.filter((y) => y !== x).reduce((s, y) => s + y.p * y.q * (1 - y.pct / 100), 0);
      const eq = (custo - outros) / (x.q * (1 - x.pct / 100));
      return `${x.d.nome}: ${eq <= 0 ? 'qualquer preço' : v(eq)}`;
    }).join(' · ') : '—';
    // O esperado pela chance do jogo: lutas = tokens ÷ tokens por luta; cada drop = chance × lutas.
    const lutas = nt ? nt / (tok.qtd || 1) : 0;
    linhas.esperado.textContent = lutas ? `${b.drops.map((d) => `~${numBr(d.chance * lutas * (d.qtd || 1), 1)} ${d.nome}`).join(' · ')} → lucro médio ${v(lutas * (b.evLuta || 0) - custo)}` : '—';
    const cor = lucro >= 0 ? 'ok' : 'bad';
    lucroEl.className = cor; roiEl.className = cor;
    lucroEl.textContent = `${lucro >= 0 ? '+' : '−'}${numBr(Math.abs(lucro), m === 'orb' ? 2 : 0)}`;
    roiEl.textContent = custo > 0 ? `${lucro >= 0 ? '+' : '−'}${numBr(Math.abs((lucro / custo) * 100), 1)}%` : '—';
  }
  conta();

  // ---- 2) QUAL BOSS COMPENSA ----
  const c2 = el('div', 'card');
  c2.append(el('div', 'ext-sec', '👹 Qual boss compensa hoje (média por luta, preços de agora; o prêmio troca às 18:00)'));
  c2.append(el('div', 'sub up-lead', `Por luta: o que cada drop rende em média (chance do jogo × preço de agora no Market, já sem a taxa) menos o custo do token. É a média de muitas lutas — numa sessão curta a sorte pesa muito. ${r.L ? `Seu treinador: Nv ${fmt(r.L)}.` : ''}`));
  const lista = el('div', 'cand-list');
  const ord = bosses.slice().sort((a, z) => (z.liberado - a.liberado) || ((z.lucroLuta ?? -Infinity) - (a.lucroLuta ?? -Infinity)));
  for (const x of ord) {
    const row = el('div', 'cand');
    const l = el('div', 'pu-n');
    l.append(el('b', null, `${x.nome} · Nv ${fmt(x.level)}${x.trio ? ` · ${x.trio}` : ''}${x.liberado ? '' : ` · libera no Nv ${fmt(x.minNivel)}`}`));
    l.append(el('span', 'sub', `Entrada: ${x.token ? `${x.token.qtd}× ${x.token.nome} (${x.token.preco != null ? v(x.token.preco) : 'sem preço'})` : '—'}`));
    l.append(el('span', 'sub', `Drops: ${x.drops.map((d) => `${d.nome} ${numBr(d.chance * 100, d.chance < 0.001 ? 4 : 2)}% × ${d.preco != null ? v(d.preco) : 'sem preço'}`).join(' · ')}`));
    l.append(el('span', 'sub', `Por luta: rende ~${v(x.evLuta, 4)} − token ${x.custoLuta != null ? v(x.custoLuta) : '—'}${x.faltaPreco ? ' · ⚠ algum item sem preço no Market agora' : ''}`));
    const pr = el('div', 'price');
    pr.append(el('b', x.lucroLuta != null && x.lucroLuta >= 0 ? 'ok' : 'bad', x.lucroLuta == null ? '—' : `${x.lucroLuta >= 0 ? '+' : '−'}${numBr(Math.abs(x.lucroLuta), m === 'orb' ? 3 : 0)}`), el('span', 'sub', x.roi != null ? `por luta · ROI ${x.roi >= 0 ? '+' : ''}${numBr(x.roi, 1)}%` : 'por luta'));
    const usar = button('Usar na calculadora', null, () => { o.boss = x.key; o.qtds = {}; o.precos = {}; o.tokPreco = ''; grava(); renderPve(); });
    row.append(l, pr, usar);
    lista.append(row);
  }
  c2.append(lista);
  c2.append(el('p', 'small', 'Preço de referência de cada item: o menor anúncio no Market agora; sem anúncio, a média vendida em 7 dias. A chance é a de cada luta, do próprio jogo.'));
  box.append(c2);
}

// ---------- ✨ Procurar shiny: quais shiny caçar com o pokémon em campo ----------
// Regras do jogo: o brilho é sorteado a CADA arremesso (1 em 24.000; o Lure dobra; Kick e Twitch +15% cada) e só vale
// se a bola fechar — e a bola fecha mais no 1º estágio da evolução. O app junta isso com os abates/h do seu pokémon
// em cada hunt, o preço dos shiny no Market (vendas de verdade) e o quanto a forma final serve no PvP e no PvE.
let pveShinyOpc = casasLer('shinyOpc', { horas: 24, moeda: 'gold', bola: null, lure: null, kick: null, twitch: null, captura: null, kickCap: null, twitchCap: null });
let pveShinyRes = null, pveShinyRodando = false, pveShinyVer = casasLer('shinyVer', 'raros');
const shinyMoedaTxt = (v, m) => {
  if (v == null) return '—';
  if (m === 'orb') return `💎 ${fmt(Math.round(v))}`;
  const a = Math.abs(v);
  return a >= 1e9 ? `${(v / 1e9).toFixed(2).replace('.', ',')} bi` : a >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} mi` : a >= 1e4 ? `${Math.round(v / 1e3)} mil` : fmt(Math.round(v));
};
const shinyHoras = (h) => (h == null ? '—' : h < 48 ? `${fmt(Math.round(h))} h` : h < 24 * 60 ? `${fmt(Math.round(h / 24))} dias` : `${fmt(Math.round(h / 24 / 30))} meses`);
function pveShiny(box) {
  const o = pveShinyOpc;
  const grava = () => casasGravar('shinyOpc', pveShinyOpc);
  const c = el('div', 'card');
  c.append(el('div', 'ext-sec', '✨ Procurar shiny — quais caçar com o seu pokémon em campo'));
  c.append(el('div', 'sub up-lead', 'No jogo o brilho é sorteado a CADA arremesso de bola (1 em 24.000), antes de saber se ela fecha: shiny que escapa vai embora. Por isso o que conta é quantos arremessos você faz em cada espécie (os abates/h do seu pokémon em campo, com "Lançar sem parar" ligado), os bônus de shiny e a chance da bola fechar — maior no 1º estágio da evolução (ex.: Charmander fecha mais que Charizard). O app cruza isso com o preço dos shiny no Market e com o quanto a forma final serve no PvP e no PvE.'));
  const form = el('div', 'budget');
  const sel = (pares, v, fn, titulo) => { const s = el('select'); if (titulo) s.title = titulo; for (const [k, l] of pares) { const op = el('option', null, l); op.value = String(k); s.append(op); } s.value = String(v); s.onchange = () => fn(s.value); return s; };
  form.append(
    sel([[6, 'vou caçar 6 h'], [12, 'vou caçar 12 h'], [24, 'vou caçar 24 h'], [48, 'vou caçar 2 dias'], [72, 'vou caçar 3 dias'], [168, 'vou caçar 1 semana']], o.horas, (v) => { o.horas = Number(v); grava(); }, 'Quantas horas vai ficar caçando'),
    sel([['gold', 'preço em coins'], ['orb', 'preço em gemas 💎']], o.moeda, (v) => { o.moeda = v; grava(); }),
  );
  const bolas = (pveShinyRes && pveShinyRes.bolas) || [{ id: 4, nome: 'Ultra Ball', rate: 4, tem: true }];
  form.append(sel([['', 'bola: a melhor que eu tenho'], ...bolas.map((b) => [b.id, `${b.nome} (×${b.rate})${b.tem ? '' : ' — não tenho'}`])], o.bola == null ? '' : o.bola, (v) => { o.bola = v || null; grava(); }, 'A bola que você vai usar'));
  c.append(form);
  // Bônus: o padrão é o que está ligado agora; marque o que vai ligar na hora de caçar (ex.: daqui a 2 dias).
  const bx = el('div', 'tr-chks');
  const r0 = pveShinyRes;
  const chk = (k, txt) => {
    const l = el('label', 'tr-chk'); const ck = el('input'); ck.type = 'checkbox';
    ck.checked = o[k] != null ? !!o[k] : !!(r0 && r0.bonus && r0.bonus[k]);
    ck.onchange = () => { o[k] = ck.checked; grava(); };
    l.append(ck, el('span', null, txt)); return l;
  };
  bx.append(el('span', 'tr-rot', 'Bônus que vão estar ligados (marque o que você vai ativar para caçar):'),
    chk('lure', '✨ Shiny Secret Lure (dobra o shiny)'), chk('kick', '🟩 Bônus Kick de shiny (+15%)'), chk('twitch', '🟪 Bônus Twitch de shiny (+15%)'),
    chk('captura', '🎯 Capture Boost (dobra a captura)'), chk('kickCap', '🟩 Bônus Kick de captura (+15%)'), chk('twitchCap', '🟪 Bônus Twitch de captura (+15%)'));
  const auto = button('↺ usar o que está ligado agora', 'mini', () => { for (const k of ['lure', 'kick', 'twitch', 'captura', 'kickCap', 'twitchCap']) o[k] = null; grava(); renderPve(); });
  bx.append(auto);
  c.append(bx);
  const go = button(pveShinyRodando ? 'Calculando… (lendo o preço dos shiny no Market, ~30 s)' : '✨ Sugerir os melhores shiny', 'primary', async () => {
    pveShinyRodando = true; renderPve();
    const pvp = await call('poke:pvp:get', pveAcc).catch(() => null);
    const cont = {};
    for (const p of (pvp && pvp.meta && pvp.meta.perfis ? Object.values(pvp.meta.perfis) : [])) { const vs = new Set(); for (const k of p.time || []) if (k.speciesId != null && !vs.has(k.speciesId)) { vs.add(k.speciesId); cont[k.speciesId] = (cont[k.speciesId] || 0) + 1; } }
    const meta = Object.entries(cont).map(([id, n]) => ({ id: Number(id), n }));
    // Força de cada espécie no duelo contra o top 100 (calculada na aba PvP, com as Megas).
    const forca = (pvp && pvp.meta && Array.isArray(pvp.meta.candidatos) ? pvp.meta.candidatos : []).filter((x) => x && x.speciesId != null).map((x) => ({ id: x.speciesId, win: x.win }));
    const arg = { horas: o.horas, moeda: o.moeda, bola: o.bola, meta, forca };
    for (const k of ['lure', 'kick', 'twitch', 'captura', 'kickCap', 'twitchCap']) if (o[k] != null) arg[k] = o[k];
    const r = await call('poke:pve', pveAcc, 'shiny', arg).catch(() => null);
    pveShinyRodando = false;
    pveShinyRes = r && !r.erro ? { ...r, acc: pveAcc, temMeta: meta.length > 0, temForca: forca.length > 0 } : null;
    if (!r || r.erro || r.pronto === false) toast(`⚠ ${(r && r.erro) || 'A conta precisa estar aberta e logada.'}`);
    if (page === 'pve' && pveTab === 'shiny') renderPve();
  });
  go.disabled = pveShinyRodando;
  c.append(go);
  box.append(c);
  const r = pveShinyRes;
  if (!r || r.acc !== pveAcc) { box.append(emptyBox('Procurar shiny', 'Coloque em campo o pokémon com que vai caçar (ex.: o seu Glaceon), marque os bônus que vai ligar e clique em "Sugerir". O app mostra os melhores shiny para vender, para o PvP, para o PvE e os mais fáceis de achar.')); return; }
  if (r.semPokemon) { box.append(emptyBox('Sem pokémon em campo', 'Coloque um pokémon em campo no jogo (o que vai caçar) e calcule de novo.')); return; }
  const m = r.moeda;
  const res = el('div', 'card');
  const umEm = Math.round(1 / (r.chanceS * r.multS));
  res.append(el('div', 'sub up-lead', `Com o seu ${r.pokemon} em campo, em ${fmt(r.lista.length)} espécies com shiny que ele consegue caçar. Shiny: 1 em ${fmt(umEm)} arremessos (×${String(r.multS).replace('.', ',')} pelos bônus) · captura ×${String(r.multC).replace('.', ',')} · bola ${r.bola.nome} (×${r.bola.rate}) · ${shinyHoras(r.horas)} caçando. Estimativa: o jogo sorteia, então pode vir antes ou depois.`));
  if (r.multS < 2) res.append(el('div', 'tip warn', '💡 Sem o Shiny Secret Lure a chance é a metade. Para uma caçada longa, vale ligar o Lure e os bônus de shiny da Kick e da Twitch juntos.'));
  if (r.lista.some((x) => x.precoErro === 'mercado-aberto')) res.append(el('div', 'tip warn', 'Feche o Market dentro do jogo para o app ler os preços (com ele aberto, a consulta apareceria na sua tela).'));
  // As listas por objetivo, cada uma com a sua conta (de todas as espécies que o seu pokémon caça).
  const L0 = r.L || 0;
  const soma = (x) => x.notaPvp + x.notaPve;
  const listas = {
    raros: r.lista.filter((x) => (x.raro === 'nenhum' || x.raro === 'poucos') && Math.max(x.notaPvp, x.notaPve) >= 45)
      .sort((a, b) => soma(b) - soma(a) || b.hunt.nivel - a.hunt.nivel),
    pvp: [...r.lista].sort((a, b) => b.notaPvp - a.notaPvp || b.porH - a.porH),
    pve: [...r.lista].sort((a, b) => b.notaPve - a.notaPve || b.porH - a.porH),
    vender: r.lista.filter((x) => x.valorH > 0).sort((a, b) => b.valorH - a.valorH),
    facil: [...r.lista].sort((a, b) => b.porH - a.porH),
  };
  // Pacote: o melhor de cada objetivo, SEM repetir espécie (se o 1º já foi escolhido em outro, vai o próximo).
  const usados = new Set();
  const prox = (arr) => { const x = arr.find((y) => !usados.has(y.pokeId)); if (x) usados.add(x.pokeId); return x; };
  const pac = el('div', 'tr-faixas');
  pac.append(el('span', 'tr-rot', `🎁 Pacote para ${shinyHoras(r.horas)} de caçada (um shiny diferente para cada objetivo)`));
  const linhaPac = (ico, txt, x, extra) => { if (!x) return; const d = el('div', 'tip ok'); d.textContent = `${ico} ${txt}: ${x.nome}${x.final ? ` → ${x.final.nome}` : ''}${x.mega ? ` (tem ${x.mega})` : ''} — hunt ${x.hunt.nome} (Nv ${fmt(x.hunt.nivel)}), ${Math.round(x.chance * 100)}% em ${shinyHoras(r.horas)}${extra ? ` · ${extra}` : ''}.`; pac.append(d); };
  const pRaro = prox(listas.raros), pPvp = prox(listas.pvp), pPve = prox(listas.pve), pVend = prox(listas.vender), pFac = prox(listas.facil);
  linhaPac('💎', 'Raro e bom', pRaro, pRaro ? `${pRaro.raro === 'nenhum' ? 'nenhum shiny vendido em 30 dias' : 'quase ninguém vende o shiny'}` : '');
  linhaPac('⚔️', 'Para o PvP', pPvp, pPvp && pPvp.pvp.win != null ? `vence ${pPvp.pvp.win}% dos duelos contra o top 100${pPvp.pvp.forma ? ` (como ${pPvp.pvp.forma})` : ''}` : '');
  linhaPac('🌿', 'Para o PvE', pPve, pPve ? `a forma final tira ×5,5 em ${pPve.pve.x55} das suas ${pPve.pve.huntsAlvo} próximas hunts` : '');
  linhaPac('💰', 'Para vender', pVend, pVend && pVend.preco ? `vale ~${shinyMoedaTxt(pVend.preco.v, m)} (${pVend.preco.n7} venda(s) em 7 dias)` : '');
  linhaPac('🎯', 'Mais fácil de achar', pFac, pFac ? `1 a cada ~${shinyHoras(pFac.umEmH)}` : '');
  if (!r.temForca) pac.append(el('span', 'sub', 'PvP: abra a aba PvP e clique em atualizar o meta do top 100 — com ele o app mede a força de verdade (duelo contra os times do top, com as Megas).'));
  res.append(pac);
  const abas = el('div', 'pvp-tabs');
  for (const [k, l] of [['raros', `💎 Raros e bons (${listas.raros.length})`], ['pvp', '⚔️ Para o PvP'], ['pve', '🌿 Para o PvE'], ['vender', '💰 Para vender'], ['facil', '🎯 Mais fáceis de achar']]) abas.append(button(l, pveShinyVer === k ? 'on' : '', () => { pveShinyVer = k; casasGravar('shinyVer', k); renderPve(); }));
  res.append(abas);
  const DICA = {
    raros: 'Shiny que quase ninguém tem (poucas ou nenhuma venda no Market em 30 dias) e que é bom no PvP ou no PvE — como o Mawile. As hunts mais perto do seu nível vêm primeiro no empate (menos gente caçando lá).',
    pvp: 'Pela força de verdade: quanto a melhor forma da linha (a evolução final ou a Mega) vence no duelo do jogo contra os times do top 100.',
    pve: 'Pela forma final: em quantas das suas próximas hunts ela tira ×5,5 e ×2,5, e o ataque base dela.',
    vender: 'Pelo valor esperado: preço do shiny no Market × chance de achar no seu tempo de caçada.',
    facil: 'Pela chance de achar: abates/h do seu pokémon na hunt × chance da bola fechar (1º estágio fecha mais).',
  };
  res.append(el('p', 'sub', DICA[pveShinyVer] || ''));
  const lista = listas[pveShinyVer] || listas.raros;
  const rarTxt = { nenhum: '💎 nenhum shiny vendido em 30 dias (raríssimo)', poucos: '💎 poucos vendidos em 30 dias (raro)', alguns: 'alguns vendidos em 30 dias', muitos: 'muitos vendidos em 30 dias (comum)' };
  const lc = el('div', 'cand-list');
  for (const x of lista.slice(0, 12)) {
    const row = el('div', 'cand');
    const l = el('div', 'pu-n');
    l.append(el('b', null, `✨ ${x.nome}${x.estagio ? ` · ${x.estagio}` : ''}${x.final ? ` → ${x.final.nome}` : ''}${x.mega ? ` · tem ${x.mega}` : ''}${x.temShiny ? ' · ✅ você já tem' : ''}`));
    l.append(el('span', 'sub', `Nota PvP ${x.notaPvp} · Nota PvE ${x.notaPve}${x.raro ? ` · ${rarTxt[x.raro]}` : ''}`));
    l.append(el('span', 'sub', `Hunt: ${x.hunt.nome} (Nv ${fmt(x.hunt.nivel)}${L0 && x.hunt.nivel >= L0 * 0.6 ? ', perto do seu nível' : ''}) · ~${fmt(x.hunt.kph)} abates/h${x.hunt.fatia < 100 ? ` (${x.hunt.fatia}% são ${x.nome})` : ''} · a bola fecha ${(x.fecha * 100).toFixed(1).replace('.', ',')}% · 1 shiny a cada ~${shinyHoras(x.umEmH)}`));
    if (x.pvp && x.pvp.win != null) l.append(el('span', 'sub', `PvP: vence ${x.pvp.win}% dos duelos contra o top 100${x.pvp.forma ? ` como ${x.pvp.forma}` : ''}${x.pvp.uso ? ` · ${x.pvp.uso} time(s) do top usam a linha` : ''}`));
    else if (x.pvp && x.pvp.vant != null) l.append(el('span', 'sub', `PvP${x.final ? ` (${x.final.nome})` : ''}: bate forte em ${x.pvp.vant}% do meta · apanha forte de ${x.pvp.risco}%${x.pvp.uso ? ` · ${x.pvp.uso} time(s) do top usam` : ''}`));
    if (x.pve) l.append(el('span', 'sub', `PvE${x.final ? ` (${x.final.nome})` : ''}: ×5,5 em ${x.pve.x55} e ×2,5 em ${x.pve.x25} das suas ${x.pve.huntsAlvo} próximas hunts · shiny dá ×3 nos status`));
    if (x.preco && x.preco.v) l.append(el('span', 'sub', `Market: ~${shinyMoedaTxt(x.preco.v, m)} o shiny${x.preco.nvBaixo ? ' de Nv baixo' : ''} (${x.preco.n} venda(s) em 30 dias, ${x.preco.n7} em 7)`));
    else if (x.preco) l.append(el('span', 'sub', 'Market: nenhum shiny dele vendido em 30 dias — preço livre, quem tiver dita o valor'));
    const tg = el('div', 'pm-tags'); for (const tt of (x.final ? x.final.tipos : x.tipos) || []) tg.append(tipoChip(tt));
    const pr = el('div', 'price'); pr.append(el('b', null, `${Math.round(x.chance * 100)}%`), el('span', 'sub', `em ${shinyHoras(r.horas)}`));
    row.append(l, tg, pr);
    lc.append(row);
  }
  if (!lista.length) lc.append(el('div', 'mempty', pveShinyVer === 'raros' ? 'Nenhum shiny raro e bom nas hunts que o seu pokémon faz agora (ou o Market estava aberto e o app não leu os preços).' : pveShinyVer === 'vender' ? 'Nenhum preço de shiny encontrado no Market para essas espécies agora.' : 'Nada para mostrar.'));
  res.append(lc);
  res.append(el('p', 'small', `Calculado ${new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} com ${fmt(r.lista.length)} espécies. Market e raridade: das 20 mais fortes no PvP/PvE e mais fáceis (${r.consultas} consulta(s) agora; o resto fica guardado 45 min). Notas de 0 a 100.`));
  box.append(res);
}

// ---------- 🧿 PREY E BESTIÁRIO (jogo 1.457, 20/11/2026) ----------
// Prey: qual dos 9 escolher para a hunt que mais rende para você (e quando vale roletar). Bestiário: o dano extra
// contra cada tipagem pelos seus abates e os degraus mais perto. Tudo só de leitura: quem escolhe e roleta é você, no jogo.
const PREY_NOME = { dano: '⚔️ Dano', defesa: '🛡️ Defensivo', captura: '🎯 Capture Boost', spawn: '🐾 Spawn' };
const PREY_UNID = { dano: '% de dano', defesa: '% do dano dele', captura: '% de captura', spawn: ' a mais por onda' };
let pvePreyCartela = 0;
async function pvePreyTela(box) {
  box.append(el('p', 'sub', 'Lendo o Prey e o Bestiário da conta…'));
  const [p, b] = await Promise.all([call('poke:pve', pveAcc, 'prey').catch(() => null), call('poke:pve', pveAcc, 'bestiario').catch(() => null)]);
  if (page !== 'pve' || pveTab !== 'prey') return;
  box.replaceChildren();
  const c = el('div', 'card');
  c.classList.add('py-raiz');
  if (!p || !p.pronto) c.append(el('p', 'sub', 'A conta do PokeIdle não respondeu: abra e entre no jogo.'));
  else if (!p.temPrey) c.append(el('p', 'sub', 'Ainda sem Prey hoje: abra a Mochila › Prey no jogo e dê a roletada grátis do dia. Depois volte aqui para ver qual dos 9 escolher.'));
  else {
    // Prey v3 (04/12/2026, referência: a ferramenta mostrada pelo Toddy): cabeçalho com ouro e virada, abas de cartela,
    // regiões com a recomendada, cartela 3×3 com nota (A+ a D) e, ao lado, o escolhido e o custo de roletar cada parte.
    const curtoN = (v) => { const n = Number(v) || 0; return n >= 1e9 ? `${String(Math.round(n / 1e8) / 10).replace('.', ',')} bi` : n >= 1e6 ? `${String(Math.round(n / 1e5) / 10).replace('.', ',')} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : fmt(n); };
    const virada = (() => { const a = Date.now(); let v = Math.floor(a / 864e5) * 864e5 + 21 * 3600e3; if (v <= a) v += 864e5; return v; })();
    const sel = Math.min(Math.max(0, Number(pvePreyCartela) || 0), p.cartelas.length - 1);
    const ct = p.cartelas[sel];
    const topo = el('div', 'py-topo');
    const abas = el('div', 'py-abas');
    p.cartelas.forEach((c2, i) => { const b = button(`Cartela ${i + 1}`, i === sel ? 'on' : '', () => { pvePreyCartela = i; renderPve(); }); if (!c2.vazia && c2.escolhido != null) b.append(el('i', 'py-dot')); abas.append(b); });
    topo.append(el('b', 'py-tit', '🧿 Prey'), abas, el('span', 'spacer'));
    if (p.gold) topo.append(el('span', 'py-ouro', `🪙 ${curtoN(p.gold)}`));
    topo.append(el('span', 'sub', `vira às 18:00 · ${clock(virada - Date.now())}`));
    c.append(topo);
    const layout = el('div', 'py-layout');
    const esq = el('div', 'py-esq'), dir = el('div', 'py-dir');
    // 🧭 Regiões
    const RG = p.regioes;
    const nomeReg = (r) => r.charAt(0).toUpperCase() + r.slice(1);
    if (RG && RG.recomendadas && RG.recomendadas.length) {
      const rc = el('div', 'py-card');
      const linha1 = el('div', 'py-reg-linha');
      linha1.append(el('span', 'py-rot', '🏳 REGIÕES'));
      const marc = RG.marcadas && RG.marcadas[sel];
      for (const r of RG.porRegiao) {
        const on = marc ? marc.regioes.includes(r.regiao) : false;
        const ch = el('span', `py-rg${on ? ' on' : ''}${r.total ? '' : ' vazio'}`, nomeReg(r.regiao));
        ch.title = r.total ? `${r.bons} bom(ns) de ${r.total} pokémon` : 'Sem hunt desta região no Mapa ainda';
        linha1.append(ch);
      }
      const linha2 = el('div', 'py-reg-linha');
      linha2.append(el('span', 'py-rot', '★ Recomendada'));
      for (const r of RG.recomendadas) linha2.append(el('span', 'py-rg on', nomeReg(r)));
      linha2.append(el('b', 'py-chance', `${RG.chance}%`), el('span', 'sub', 'de vir um bom'));
      const igual = marc && marc.regioes.length === RG.recomendadas.length && marc.regioes.every((x) => RG.recomendadas.includes(x));
      linha2.append(el('span', 'spacer'), el('span', igual ? 'py-aplicada' : 'py-marcar', igual ? '✓ Aplicada' : `Marque no jogo (agora: ${marc ? `${marc.chance}%` : `${RG.todas}%`})`));
      rc.append(linha1, linha2);
      esq.append(rc);
    }
    if (!ct || ct.vazia) {
      const k = el('div', 'py-card'); k.append(el('b', null, `Cartela ${sel + 1}`), el('p', 'sub', 'Sem roletada ainda hoje: a grátis do dia revela os 9 e o bônus.'));
      esq.append(k);
    } else {
      const bonusTxt = `${PREY_NOME[ct.bonus] || ct.bonus} ${ct.bonus === 'spawn' ? `+${ct.valor}` : `${ct.bonus === 'defesa' ? '−' : '+'}${ct.valor}${PREY_UNID[ct.bonus] || ''}`}`;
      const estrelas = (n) => `${'★'.repeat(n)}${'☆'.repeat(Math.max(0, 5 - n))}`;
      // Nota de cada opção (A+ a D), do que mais importa para o bônus da cartela.
      const nota = (o) => {
        if (ct.bonus === 'captura') return !o.hunt ? 'D' : o.capturado ? 'C' : 'A';
        if (o.vsMelhor == null) return 'D';
        const v = o.vsMelhor; return v >= 10 ? 'A+' : v >= 0 ? 'A' : v >= -15 ? 'B' : v >= -40 ? 'C' : 'D';
      };
      const metrica = (o) => {
        if (!o.hunt) return o.trava ? { txt: `🔒 Nv ${fmt(o.trava)}`, cls: 'trava' } : { txt: '—', cls: 'nada' };
        if (ct.bonus === 'captura') return o.capturado ? { txt: 'já tem', cls: 'meh' } : { txt: '✨ novo', cls: 'mais' };
        if (o.vsMelhor == null) return { txt: '—', cls: 'nada' };
        return { txt: `${o.vsMelhor >= 0 ? '+' : '−'}${Math.abs(o.vsMelhor)}%`, cls: o.vsMelhor >= 0 ? 'mais' : 'menos' };
      };
      const k = el('div', 'py-card');
      const cab = el('div', 'py-cab');
      cab.append(el('span', 'py-rot', `CARTELA ${ct.cartela + 1}`), el('span', 'py-bonus', bonusTxt), el('span', 'py-est', estrelas(ct.est)), el('span', 'spacer'));
      const alvo = ct.escolhido != null ? ct.opcoes.find((o) => o.pokeId === ct.escolhido) : ct.recomendado;
      if (alvo && alvo.vsMelhor != null && ct.bonus !== 'captura') cab.append(el('span', `py-pill ${alvo.vsMelhor >= 0 ? 'ok' : 'warn'}`, `${alvo.vsMelhor >= 0 ? '✓ Bom' : '⚠ Fraco'}: ${alvo.vsMelhor >= 0 ? '+' : '−'}${Math.abs(alvo.vsMelhor)}% XP/h na hunt dele`));
      k.append(cab);
      const grade = el('div', 'py-grade');
      for (const o of ct.opcoes) {
        const esc = ct.escolhido === o.pokeId, sug = ct.recomendado && o.pokeId === ct.recomendado.pokeId;
        const n = nota(o);
        const cel = el('div', `py-tile${esc ? ' esc' : ''}${sug && !esc ? ' sug' : ''}${o.hunt ? '' : ' fora'}`);
        const tp0 = (o.tipos || [])[0];
        if (tp0 && typeof TIPO_COR !== 'undefined') cel.style.setProperty('--tc', TIPO_COR[tp0] || '#777');
        cel.append(el('span', `py-nota n-${n.replace('+', 'p')}`, n));
        if (esc) cel.append(el('span', 'py-tag esc', 'escolhido'));
        else if (sug) cel.append(el('span', 'py-tag sug', 'sugestão'));
        const spr = el('div', 'py-spr'); try { spr.append(retratoEl(o.pokeId, 56, tp0, o.nome)); } catch {}
        const info = el('div', 'py-info');
        const l1 = el('div', 'py-l1'); const m = metrica(o);
        l1.append(el('b', 'py-nm', o.nome), el('span', `py-vs ${m.cls}`, m.txt));
        const l2 = el('div', 'py-l2'); l2.append(el('span', 'py-fraco', 'fraco'));
        for (const f of (o.fracos || []).slice(0, 4)) { const d = tipoChip(f); d.classList.add('mini'); l2.append(d); }
        info.append(l1, l2);
        cel.append(spr, info);
        cel.title = `${o.porque || ''}${o.hunt ? ` · ${o.hunt.nome} (Nv ${fmt(o.hunt.nivel)})` : ''}`;
        grade.append(cel);
      }
      k.append(grade);
      for (const d of ct.dicas || []) k.append(el('div', 'tip', d));
      esq.append(k);
      // Ao lado: o escolhido (ou a sugestão) e o custo de roletar cada parte.
      if (alvo) {
        const h = el('div', 'py-card py-heroi');
        const tpA = (alvo.tipos || [])[0];
        if (tpA && typeof TIPO_COR !== 'undefined') h.style.setProperty('--tc', TIPO_COR[tpA] || '#777');
        const linha = el('div', 'py-heroi-l');
        const spr = el('div', 'py-spr grande'); try { spr.append(retratoEl(alvo.pokeId, 72, tpA, alvo.nome)); } catch {}
        const tx = el('div');
        const nm = el('div', 'py-heroi-nm'); nm.append(el('b', null, alvo.nome), el('span', `py-pill ${ct.escolhido != null ? 'ok' : 'sug'}`, ct.escolhido != null ? 'escolhido' : 'escolha este'));
        const m = metrica(alvo);
        tx.append(nm, el('span', `py-vs ${m.cls}`, `${m.txt}${alvo.vsMelhor != null && ct.bonus !== 'captura' ? ' XP/h' : ''}${alvo.hunt ? ` · Nv ${fmt(alvo.hunt.nivel)}` : ''}${alvo.hunt && alvo.hunt.xpH ? ` · ${curtoN(alvo.hunt.xpH)} XP/h` : ''}`));
        linha.append(spr, tx);
        h.append(linha, el('div', 'py-acao', alvo.hunt ? `✓ Caçar em ${alvo.hunt.nome}` : alvo.trava ? `🔒 Libera no Nv ${fmt(alvo.trava)}` : 'Fora das suas hunts'));
        if (ct.escolhido != null && ct.recomendado && ct.recomendado.pokeId !== ct.escolhido) h.append(el('div', 'tip', `A sugestão era ${ct.recomendado.nome}. Para trocar, só roletando a lista.`));
        dir.append(h);
        const rr = el('div', 'py-card');
        rr.append(el('span', 'py-rot', '↻ ROLETAR'));
        const linhaR = (ic, rot, val, custo) => { const r = el('div', 'py-rr'); r.append(el('span', 'sub', `${ic} ${rot}`), el('b', null, val), el('span', 'py-custo', `↻ ${curtoN(custo)}`)); rr.append(r); };
        const cs = ct.custos || [];
        linhaR('⊙', 'Pokémon', alvo.nome, cs[0]);
        linhaR('⊕', 'Bônus', bonusTxt, cs[1]);
        linhaR('☆', 'Estrelas', estrelas(ct.est), cs[2]);
        rr.append(el('span', 'sub', 'O preço dobra a cada roletada do dia.'));
        dir.append(rr);
      }
    }
    layout.append(esq, dir);
    c.append(layout);
    c.append(el('span', 'sub py-nota-rodape', 'Notas: A+ rende mais que a sua melhor hunt, D é fraco ou fora das suas hunts. Spawn: +N dele em cada onda. Dano: luta mais curta. As duas cartelas nunca têm o mesmo pokémon.'));
  }
  box.append(c);

  const c2 = el('div', 'card');
  c2.append(el('div', 'ext-sec', '📖 Bestiário: dano extra por tipagem'));
  if (!b || !b.pronto) c2.append(el('p', 'sub', 'O Bestiário ainda não chegou do jogo (abra a conta).'));
  else if (!b.temDex) c2.append(el('p', 'sub', 'A Pokédex da conta ainda não chegou ao app: abra a conta no PokeIdle e volte aqui em alguns segundos.'));
  else {
    if (b.aqui && b.aqui.tipos.length) c2.append(el('div', 'tip ok', `Na hunt de agora (${b.aqui.nome}): ${b.aqui.tipos.map((t) => `${t.tipo} +${String(t.pct.toFixed(2)).replace('.', ',')}%`).join(' · ')} de dano.`));
    const g = el('div', 'rz-ocup');
    for (const t of b.tipos) g.append(el('span', `rz-pill${t.bp ? '' : ' vazio'}`, `${t.tipo} +${String(t.pct.toFixed(2)).replace('.', ',')}% · ${t.comBonus}/${t.especies}`));
    c2.append(g);
    if (b.perto.length) {
      c2.append(el('div', 'ext-sec', 'Degraus mais perto (nas hunts que você já libera)'));
      const l = el('div', 'rz-fila');
      for (const x of b.perto) {
        const it = el('div', 'rz-item comRet');
        it.append(retratoEl(x.pokeId, 40, (x.tipos || [])[0], x.nome), el('b', null, x.nome), el('span', 'sub', `${x.tipos.join('/')} · ${fmt(x.abates)}/${fmt(x.alvo)} abates · faltam ${fmt(x.falta)} · +${String(x.ganho.toFixed(2)).replace('.', ',')}% · caça: ${x.hunt.nome} (Nv ${fmt(x.hunt.nivel)})`));
        l.append(it);
      }
      c2.append(l);
    }
    c2.append(el('span', 'sub', 'Cada espécie dá dano contra a tipagem dela: +0,05% com 25 mil abates, +0,15% com 150 mil e +0,5% com 500 mil (vale o maior). As espécies somam, e pokémon de duas tipagens conta nas duas. Vale no PvE das hunts do Mapa.'));
  }
  box.append(c2);
}

// ---------- 🗼 Torre Eterna (04/12/2026: saiu do Trader e veio para o PvE, para todos) ----------
// O mapa da Torre do dia (e dos próximos 6), o forte contra de cada andar, o melhor time com os SEUS pokémon por faixa e
// até onde o time chega. As regras (XP, cura, reviver, AoE, bônus do andar, drops, custo) vêm dos arquivos do próprio
// jogo: quando ele muda, o app mostra o número novo sozinho. Só mostra: o app não sobe sozinho.
let torreRes = null, torreLendo = false, torreDia = null, torreFaixa = null, torreSoChefes = false;
async function torreLer() {
  if (torreLendo) return;
  torreLendo = true; renderPve();
  const r = await call('poke:pve', pveAcc, 'torre', { dia: torreDia }).catch(() => null);
  torreLendo = false;
  const motivo = r && (r.erro || r.motivo);
  torreRes = r && r.ok ? r : { ok: false, motivo: motivo ? `Não deu para ler a Torre: ${motivo}` : 'Abra uma conta do PokeIdle (logada) para ler a Torre.' };
  renderPve();
}
const torreDiaTxt = (d) => { const [, m, dd] = String(d).split('-'); return `${dd}/${m}`; };
const torreNum = (v) => String(v).replace('.', ',');
function torreTipos(tipos, comX) {
  const s = el('span', 'tw-tp');
  for (const t of tipos) { const c = tipoChip(t.t || t); if (comX && t.x) c.append(el('i', null, ` ${torreNum(t.x)}×`)); s.append(c); }
  return s;
}
function pveTorreTela(box) {
  box.append(el('p', 'sub', 'A Torre Eterna do dia: os 100 andares com o nível, os pokémon e o chefe de cada 10, o que é forte contra cada andar, o melhor time com os SEUS pokémon e até onde ele chega. As regras e os drops vêm do próprio jogo e se atualizam sozinhos. Só mostra: o app não sobe sozinho.'));
  const R = torreRes;
  if (!R && !torreLendo) { setTimeout(torreLer, 0); return; }
  if (!R) { box.append(el('p', 'sub', 'Lendo a Torre…')); return; }
  if (!R.ok) { box.append(el('p', 'sub', R.motivo || 'Sem dados.'), button('🔄 Tentar de novo', 'mini', () => { torreRes = null; torreLer(); })); return; }
  const ctl = el('div', 'actions'); ctl.style.cssText = 'justify-content:flex-start;gap:6px;flex-wrap:wrap;margin:6px 0 10px';
  for (const d of R.dias) ctl.append(button(`${d.dia === R.hoje ? 'Hoje' : torreDiaTxt(d.dia)} · ${d.nome}`, d.dia === R.dia ? 'on' : 'ghost', () => { torreDia = d.dia === R.hoje ? null : d.dia; torreRes = null; torreLer(); }));
  ctl.append(button(torreLendo ? 'Lendo…' : '🔄', 'mini', () => torreLer()));
  box.append(ctl);
  box.append(el('div', 'ext-sec', `🗼 ${R.nome}${R.dia === R.hoje ? ' — hoje' : ` — dia ${torreDiaTxt(R.dia)}`}`));
  const g = R.regras || {};
  const custo = (g.custos || []).map((c) => `andar ${c.alvo}: ${c.custo}`).join(' · ');
  const vale = R.dia === R.hoje ? `A Torre de hoje vale até ${new Date(R.viradaEm).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : `Esta rotação vale até as 18:00 do dia ${torreDiaTxt(R.dia)}.`;
  box.append(el('p', 'sub', `${vale} Custo em Boss Token por alvo: ${custo || '—'}. Dá para entrar uma vez por dia.`));
  // 📜 Regras de agora, lidas do jogo.
  // Recolhível: aberto na primeira vez; depois lembra a escolha.
  const rg = el('details', 'card tw-regras');
  let aberto = true; try { aberto = localStorage.getItem('torreRegras') !== '0'; } catch {}
  rg.open = aberto;
  rg.ontoggle = () => { try { localStorage.setItem('torreRegras', rg.open ? '1' : '0'); } catch {} };
  rg.append(el('summary', null, '📜 Regras da Torre agora (do próprio jogo)'));
  const li = (t) => rg.append(el('span', 'sub', t));
  if (g.xp) li(`⭐ XP ×${g.xp} para todo pokémon derrotado na Torre${g.xpChefe ? ` (chefe: ×${g.xpChefe})` : ''}.`);
  if (g.hpChefe) li(`👑 Chefes com ${g.hpChefe}× a vida.`);
  if (g.cura || g.revive || g.aoe) li(`👑 Depois de um chefe${g.escolhaChefeS ? `, ${g.escolhaChefeS} s para escolher` : ''}: Curar a equipe (+${g.cura}% da vida máxima em cada um de pé), Reviver um pokémon (volta com ${g.revive}% da vida, até o fim da subida) ou AoE ${g.aoe}×${g.aoe} (os golpes de um pokémon acertam o alvo e a área em volta). Sem escolha, fica ${g.padraoChefe === 'cura' ? 'a cura' : (g.padraoChefe || 'a padrão')}.`);
  if (g.dano || g.defesa) li(`🧱 Depois de um andar comum${g.escolhaComumS ? `, ${g.escolhaComumS} s` : ''}: +${g.dano}% de dano ou −${g.defesa}% de dano recebido, só no andar seguinte. Sem escolha, fica ${g.padraoComum === 'dano' ? 'o dano' : (g.padraoComum || 'o padrão')}.`);
  if (g.captura) li(`✨ +${g.captura}% de captura e de shiny na Torre, por cima dos seus boosts.`);
  li('🔁 Cooldown rotativo: na Torre, a recarga dos golpes continua quando você troca de pokémon (quem sai de campo volta com a recarga andada).');
  box.append(rg);
  const res = el('div', 'card tw-res');
  const faltam = R.alvo && R.tokens < R.custoAlvo ? ' ⚠ Faltam Boss Tokens para este alvo.' : '';
  res.append(el('b', null, R.alvo ? `🎯 Alvo sugerido: andar ${R.alvo} · custa ${R.custoAlvo} Boss Token${R.custoAlvo > 1 ? 's' : ''} (você tem ${fmt(R.tokens)})` : '🎯 Seu time ainda não chega no andar 10'),
    el('span', 'sub', `Seu time (média dos 5 mais altos) está no Nv ${fmt(R.nivelTime)}: no mesmo nível ou acima até o andar ${R.ultimo || '—'}. É uma estimativa pelo nível — a vantagem de tipo do time daqui de baixo ajuda a passar um pouco além.${faltam}`));
  box.append(res);
  box.append(el('div', 'ext-sec', '👥 Melhor time com os seus pokémon'));
  const tl = el('div', 'tw-times');
  for (const t of R.times) {
    const it = el('div', 'rz-item');
    const lin = el('div', 'tw-time');
    for (const m of t.time) { const p = el('span', 'tw-pk'); try { p.append(retratoEl(m.speciesId, 44, null, m.nome)); } catch {} p.append(el('span', null, `${m.shiny ? '✨ ' : ''}${m.nome}`), el('span', 'sub', `Nv ${fmt(m.level)}`)); lin.append(p); }
    it.append(el('b', null, `${t.de === t.ate ? `Andar ${t.de}` : `Andares ${t.de} a ${t.ate}`} · vantagem média ${torreNum(t.media)}×`), lin);
    tl.append(it);
  }
  box.append(tl);
  box.append(el('div', 'ext-sec', '🧱 Andares'));
  if (torreFaixa == null) torreFaixa = Math.min(9, Math.floor((R.ultimo || 0) / 10));
  const fx = el('div', 'actions'); fx.style.cssText = 'justify-content:flex-start;gap:4px;flex-wrap:wrap;margin:4px 0 8px';
  for (let f = 0; f < 10; f++) fx.append(button(`${f * 10 + 1}–${f * 10 + 10}`, !torreSoChefes && torreFaixa === f ? 'on' : 'ghost', () => { torreFaixa = f; torreSoChefes = false; renderPve(); }));
  fx.append(button('👑 Só os chefes', torreSoChefes ? 'on' : 'ghost', () => { torreSoChefes = !torreSoChefes; renderPve(); }));
  box.append(fx);
  const lista = torreSoChefes ? R.andares.filter((a) => a.tipo !== 'comum') : R.andares.slice(torreFaixa * 10, torreFaixa * 10 + 10);
  const pct = (v) => { const p = v * 100; return `${torreNum(p >= 1 ? Math.round(p * 100) / 100 : Number(p.toPrecision(2)))}%`; };
  const grade = el('div', 'tw-grade');
  for (const a of lista) {
    const it = el('div', `tw-and${a.tipo !== 'comum' ? ' chefe' : ''}${a.alcanca ? '' : ' longe'}`);
    const cab = el('div', 'tw-cab');
    const qual = a.tipo === 'comum' ? `${fmt(a.qtd)} pokémon` : a.tipo === 'topo' ? 'chefe final' : `chefe + acompanhantes${a.tema ? ` · tema ${a.tema}` : ''}`;
    const tt = el('div'); tt.append(el('b', null, `${a.tipo === 'topo' ? '🏁 Topo' : a.tipo === 'chefe' ? '👑 Chefe' : 'Andar'}`), el('div', 'sub', `Nv ${fmt(a.nivel)} · ${qual}`));
    cab.append(el('span', 'tw-num', String(a.andar)), tt);
    if (a.alcanca) cab.append(el('span', 'tw-ok', '✓ no seu nível'));
    const pks = el('div', 'tw-time');
    for (const e of a.esp) { const p = el('span', `tw-pk${e.chefe ? ' ch' : ''}`); try { p.append(retratoEl(e.id, e.chefe ? 52 : 40, (e.tipos || [])[0], e.nome)); } catch {} p.append(el('span', null, `${e.chefe ? '👑 ' : ''}${e.nome}`), torreTipos(e.tipos)); pks.append(p); }
    const fz = el('div', 'tw-fz');
    if (a.fortes.length) fz.append(el('span', 'sub', 'Forte contra: '), torreTipos(a.fortes, true));
    if (a.evitar.length) fz.append(el('span', 'sub', ' · Evite: '), torreTipos(a.evitar, true));
    if (a.meu) fz.append(el('span', 'sub', ` · Seu melhor: ${a.meu.nome} Nv ${fmt(a.meu.level)} (${torreNum(a.meu.x)}×)`));
    it.append(cab, pks, fz);
    const dr = R.drops && R.drops[a.andar];
    if (dr) it.append(el('div', 'sub', `🎁 Drops do chefe: ${Object.entries(dr).filter(([k]) => R.itens[k]).map(([k, v]) => `${R.itens[k]} ${pct(v)}`).join(' · ')}`));
    grade.append(it);
  }
  box.append(grade);
  box.append(el('p', 'sub', '🏆 Placar da semana: 1º lugar 50 💎 + selo · 2º a 10º 20 💎 · 11º a 100º 5 💎. Andares 20, 60 e 100 dão títulos (Aventureiro, Desbravador da Torre e O Eterno).'));
}
