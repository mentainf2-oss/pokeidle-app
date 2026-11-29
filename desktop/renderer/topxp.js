// Idleterino — PvE › 📈 Top XP: o top 100 de XP com o ritmo de cada um e a previsão de nível da conta.
// Tudo vem do próprio jogo: o ranking de nível (o servidor manda 100 linhas, a tela dele mostra 50), o perfil público
// de cada um (XP de agora) e os dados da sua conta (ritmo da sessão, buffs com o fim, prey, hunts por nível).
// Só leitura. O XP/h de cada jogador sai de duas leituras do top 100 (a de agora e uma de 15 min a 36 h antes).
const TX_HIST = 'topxpHist', TX_OPC = 'topxpOpc', TX_H = 3600000, TX_DIA = 86400000;
const txXpNv = (L) => (50 / 3) * (L ** 3 - 6 * L ** 2 + 17 * L - 12);
// Nível com fração (6132,68 = Nv 6.132 com 68% do caminho até o próximo).
function txNivelDe(xp) {
  let lo = 1, hi = 2;
  while (txXpNv(hi) <= xp && hi < 1e7) hi *= 2;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (txXpNv(m) <= xp) lo = m; else hi = m; }
  const L = Math.floor(lo);
  return L + Math.max(0, Math.min(0.999, (xp - txXpNv(L)) / (txXpNv(L + 1) - txXpNv(L))));
}
const txNum = (v) => {
  const a = Math.abs(Number(v) || 0);
  const f = (x, s) => `${x.toLocaleString('pt-BR', { maximumFractionDigits: x >= 100 ? 0 : x >= 10 ? 1 : 2 })} ${s}`;
  return a >= 1e12 ? f(v / 1e12, 'tri') : a >= 1e9 ? f(v / 1e9, 'bi') : a >= 1e6 ? f(v / 1e6, 'mi') : a >= 1e4 ? f(v / 1e3, 'mil') : fmt(Math.round(v || 0));
};
const txQuando = (ts) => new Date(ts).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const txHora = (ts) => new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const txPct = (x) => `${String(Math.round(x * 10) / 10).replace('.', ',')}%`;
let txOpc = { fds: true, fdsPct: 10, renovar: {}, preyRenova: true, subir: true, horasDia: 24, eventos: [], auto: true, alvo: 0, ordem: 'xp', guild: '', ...(casasLer(TX_OPC, null) || {}) };
const txGravar = () => casasGravar(TX_OPC, txOpc);
// De onde vem cada buff que o jogo manda (o id da parte do bônus de XP). Id que o app não conhece = bônus novo do jogo.
const TX_ORIGEM = { vip: 'você ativou', boostXp: 'você ativou (Loja)', boostPokexp: 'você ativou (Loja)', sacrificio: 'você ativou', twitch: 'você resgatou (Twitch)', kick: 'você resgatou (Kick)',
  guildBoost: 'da sua guild', guild: 'da sua guild', evento: 'evento do jogo', raid: 'evento do jogo', atrasados: 'do jogo', outros: 'do jogo' };
// Buff ligou, desligou ou mudou o fim no jogo: a tela relê a cada minuto e se redesenha só quando mudou.
const txAssinatura = (d) => (d && d.partes ? d.partes.map((x) => `${x.id}:${x.tr}:${x.ate}`).join('|') + `|${(d.prey || []).length}|${d.huntAgora ? d.huntAgora.nome : ''}` : '');
let txVigia = null;
function txVigiar(acc, sig) {
  clearTimeout(txVigia);
  txVigia = setTimeout(async () => {
    if (typeof page === 'undefined' || page !== 'pve' || pveTab !== 'topxp' || pveAcc !== acc) return;
    const d = await call('poke:pve', acc, 'previsao').catch(() => null);
    if (page !== 'pve' || pveTab !== 'topxp' || pveAcc !== acc) return;
    if (d && d.pronto && txAssinatura(d) !== sig) { pveCache.set(`${acc}|previsao|`, { at: Date.now(), v: d }); toast('⚡ Os buffs de XP mudaram: previsão refeita.'); renderPve(); return; }
    txVigiar(acc, sig);
  }, 60000);
}
const txHist = () => { const h = casasLer(TX_HIST, []); return Array.isArray(h) ? h : []; };
function txGuardar(res) {
  const rows = (res.linhas || []).map((l) => {
    const p = res.perfis && res.perfis[l.nick.toLowerCase()];
    return p ? { n: l.nick, r: l.rank, l: p.level, x: p.xp, d: p.derrotas, t: p.tag, g: p.guild, e: p.em } : { n: l.nick, r: l.rank, l: l.level, x: l.valor, d: null, t: '', g: '', e: 0 };
  });
  if (!rows.length) return;
  const h = txHist().filter((x) => res.em - x.em < 3 * TX_DIA);
  h.push({ em: res.em, inicio: res.inicio, rows });
  while (h.length > 6) h.shift();
  casasGravar(TX_HIST, h);
}
// As minhas contas (nick em minúsculas) para destacar na tabela.
const txMeus = () => new Set(((S.poke && S.poke.accounts) || []).map((a) => String((a.info && a.info.nick) || '').toLowerCase()).filter((n) => n && n !== '—'));

// ---------- Top 100: a tabela com o ritmo ----------
function txTabela() {
  const h = txHist();
  if (!h.length) return null;
  const B = h[h.length - 1];
  let A = null;
  for (let i = h.length - 2; i >= 0; i--) { const g = B.em - h[i].em; if (g >= 15 * 60000 && g <= 36 * TX_H) { A = h[i]; break; } }
  const daA = new Map(A ? A.rows.map((r) => [r.n.toLowerCase(), r]) : []);
  const linhas = B.rows.map((r) => {
    const a = daA.get(r.n.toLowerCase());
    let xpH = null, abH = null;
    if (a && a.e && r.e && r.e - a.e > 10 * 60000) {
      const hs = (r.e - a.e) / TX_H;
      xpH = Math.max(0, (r.x - a.x) / hs);
      if (r.d != null && a.d != null) abH = Math.max(0, (r.d - a.d) / hs);
    }
    const Lf = txNivelDe(r.x);
    return { ...r, Lf, xpH, abH, nvDia: xpH != null ? txNivelDe(r.x + xpH * 24) - Lf : null };
  });
  // O ranking do jogo usa o XP guardado; a posição daqui é pelo XP de agora (o do perfil).
  const vivo = linhas.slice().sort((a, b) => b.x - a.x);
  vivo.forEach((r, i) => { r.pos = i + 1; });
  vivo.forEach((r, i) => {
    const cima = vivo[i - 1];
    if (!cima) return;
    r.gap = cima.x - r.x; r.cima = cima.n;
    if (r.xpH != null && cima.xpH != null && r.xpH > cima.xpH) r.passaH = r.gap / (r.xpH - cima.xpH);
  });
  const em24 = linhas.slice().sort((a, b) => (b.x + (b.xpH || 0) * 24) - (a.x + (a.xpH || 0) * 24));
  em24.forEach((r, i) => { r.pos24 = i + 1; });
  const comRitmo = linhas.filter((r) => r.xpH != null);
  const rapidos = comRitmo.slice().sort((a, b) => b.xpH - a.xpH);
  rapidos.forEach((r, i) => { r.rankH = i + 1; });
  return { B, A, linhas: vivo, comRitmo: comRitmo.length, maxH: rapidos[0] ? rapidos[0].xpH : 0 };
}

// ---------- Previsão: a conta hora a hora ----------
const txEhFds = (ts) => { const w = new Date(ts).getDay(); return w === 0 || w === 6; };
function txProxMeiaNoite(ts) { const d = new Date(ts); d.setHours(24, 0, 0, 0); return d.getTime(); }
function txFimDoFds(ts) { let t = txProxMeiaNoite(ts); while (txEhFds(t)) t += TX_DIA; return t; }
function txSimular(d, tab) {
  const o = txOpc, agora = Date.now();
  const f = Math.min(24, Math.max(1, Number(o.horasDia) || 24)) / 24;
  const partes = d.partes || [];
  const valeParte = (x, ts, L) => {
    if (x.id === 'atrasados') return !(x.alvo > 0) || L < x.alvo;
    if (x.permanente || !(x.ate > 0) || (x.renovavel && o.renovar[x.id])) return true;
    return ts < x.ate;
  };
  const eventoReal = (ts) => partes.some((x) => x.id === 'evento' && x.ate > 0 && ts < x.ate);
  // O fim de semana de agora não entra pela regra: se ele tivesse bônus, o jogo já estaria mandando.
  const fdsAgoraAte = txEhFds(agora) ? txFimDoFds(agora) : 0;
  const fds = (ts) => (o.fds && txEhFds(ts) && ts >= fdsAgoraAte && !eventoReal(ts) ? 1 + (Number(o.fdsPct) || 10) / 100 : 1);
  const eventos = (Array.isArray(o.eventos) ? o.eventos : []).filter((e) => e && e.ate > agora && e.pct > 0);
  const manual = (ts) => (eventoReal(ts) ? 1 : eventos.reduce((m, e) => (ts >= e.de && ts < e.ate ? m * (1 + e.pct / 100) : m), 1));
  const meiaNoite = txProxMeiaNoite(agora);
  const preyX = (d.prey || []).reduce((m, p) => m * (1 + p.pct / 100), 1);
  const prey = (ts) => (o.preyRenova || ts < meiaNoite ? preyX : 1);
  const niveis = d.niveis || [];
  const rel = (L) => { if (!o.subir) return 1; let r = 1; for (const h of niveis) if (h.nivel <= L && h.rel > r) r = h.rel; return r; };
  const fator = (ts, L) => partes.reduce((m, x) => (valeParte(x, ts, L) ? m * x.tr : m), 1) * fds(ts) * manual(ts) * prey(ts) * rel(L);
  const xpH0 = d.medido > 0 ? d.medido : d.modelo;
  if (!(xpH0 > 0)) return null;
  const base = xpH0 / fator(agora, d.L);
  // Os de cima no top 100 (cada um no ritmo medido dele, sem mudar).
  const meu = String(d.nick || '').toLowerCase();
  const rivais = tab ? tab.linhas.filter((r) => r.n.toLowerCase() !== meu && r.xpH != null && r.e) : [];
  const xpRival = (r, ts) => r.x + r.xpH * ((ts - r.e) / TX_H);
  const posEm = (ts, xp) => 1 + rivais.reduce((n, r) => n + (xpRival(r, ts) > xp ? 1 : 0), 0);
  const cimaAgora = rivais.filter((r) => xpRival(r, agora) > d.xp).sort((a, b) => xpRival(a, agora) - xpRival(b, agora)).slice(0, 3);
  const alvos = new Set();
  for (let k = 1; k <= 3; k++) alvos.add((Math.floor(d.L / 100) + k) * 100);
  alvos.add((Math.floor(d.L / 500) + 1) * 500); alvos.add((Math.floor(d.L / 1000) + 1) * 1000);
  if (o.alvo > d.L) alvos.add(Math.floor(o.alvo));
  const faltam = [...alvos].filter((n) => n > d.L).sort((a, b) => a - b);
  const marcos = [], serie = [];
  const PASSO = 15 * 60000, HORIZ = 60 * TX_DIA;
  let L = d.L, xp = d.xp, relAgora = rel(L);
  const ativos = new Set(partes.filter((x) => valeParte(x, agora, L)).map((x) => x.id));
  const passados = new Set();
  const pos0 = rivais.length ? posEm(agora, xp) : null;
  let pos24 = null, topAlvo = pos0 && pos0 > 50 ? 50 : pos0 && pos0 > 10 ? 10 : pos0 && pos0 > 1 ? 1 : null;
  let preyAvisado = o.preyRenova || !(preyX > 1);
  const fdsAvisos = new Set();
  for (let t = 0; t <= HORIZ; t += PASSO) {
    const ts = agora + t;
    if (t % (3 * TX_H) === 0 && t <= 14 * TX_DIA) serie.push([ts, txNivelDe(xp)]);
    if (t > 0) {
      xp += base * fator(ts - PASSO, L) * (PASSO / TX_H) * f;
      while (xp >= txXpNv(L + 1)) L++;
    }
    while (faltam.length && L >= faltam[0]) marcos.push({ ts, tipo: 'nivel', txt: `Nível ${fmt(faltam.shift())}` });
    for (const x of partes) if (ativos.has(x.id) && !valeParte(x, ts, L)) { ativos.delete(x.id); marcos.push({ ts, tipo: 'buff', txt: `Acaba ${x.nome}`, sub: 'o ritmo cai' }); }
    if (!preyAvisado && ts >= meiaNoite) { preyAvisado = true; marcos.push({ ts, tipo: 'buff', txt: 'Acaba a prey de hoje', sub: 'virada do dia' }); }
    const r2 = rel(L);
    if (r2 > relAgora) { const h = niveis.filter((x) => x.nivel <= L).pop(); marcos.push({ ts, tipo: 'hunt', txt: `Libera ${h ? h.nome : 'hunt nova'}${h ? ` (Nv ${fmt(h.nivel)})` : ''}`, sub: `+${Math.round((r2 / relAgora - 1) * 100)}% de XP` }); relAgora = r2; }
    if (o.fds && t <= 14 * TX_DIA) { const k = new Date(ts).toDateString(); if (fds(ts) > 1 && !txEhFds(ts - PASSO) && !fdsAvisos.has(k)) { fdsAvisos.add(k); marcos.push({ ts, tipo: 'fds', txt: `Começa o fim de semana +${o.fdsPct}%`, sub: 'regra sua' }); } }
    if (rivais.length && t % TX_H === 0) {
      for (const r of cimaAgora) if (!passados.has(r.n) && xp > xpRival(r, ts)) { passados.add(r.n); marcos.push({ ts, tipo: 'passa', txt: `Passa ${r.n}` }); }
      if (t === 24 * TX_H) pos24 = posEm(ts, xp);
      if (topAlvo && posEm(ts, xp) <= topAlvo) { marcos.push({ ts, tipo: 'top', txt: topAlvo === 1 ? 'Vira o 1º do XP' : `Entra no top ${topAlvo}` }); topAlvo = topAlvo === 50 ? 10 : topAlvo === 10 ? 1 : null; }
    }
    if (!faltam.length && t > 14 * TX_DIA && !topAlvo) break;
  }
  marcos.sort((a, b) => a.ts - b.ts);
  const em = (h) => { const p = serie.find((s) => s[0] >= agora + h * TX_H); return p ? p[1] : null; };
  return { xpH0, base, serie, marcos: marcos.slice(0, 16), em24: em(24), em7: em(7 * 24), pos0, pos24, fatorAgora: fator(agora, d.L), cimaAgora, fdsAgoraAte };
}

function txGrafico(sim) {
  const s = sim.serie;
  if (s.length < 2) return null;
  const W = 720, H = 210, pl = 54, pr = 12, pt = 12, pb = 26;
  const t0 = s[0][0], t1 = s[s.length - 1][0];
  const y0 = Math.floor(s[0][1]), y1 = Math.max(y0 + 1, Math.ceil(s[s.length - 1][1]));
  const X = (t) => pl + ((t - t0) / (t1 - t0)) * (W - pl - pr);
  const Y = (v) => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="tx-graf" role="img" aria-label="Nível previsto nos próximos 14 dias">`;
  // Fins de semana (com a regra ligada).
  for (let t = txProxMeiaNoite(t0) - TX_DIA; t < t1; t += TX_DIA) {
    if (!txOpc.fds || !txEhFds(t + 1) || t + 1 < sim.fdsAgoraAte) continue;
    const a = Math.max(t0, t), b = Math.min(t1, t + TX_DIA);
    if (b > a) svg += `<rect x="${X(a).toFixed(1)}" y="${pt}" width="${(X(b) - X(a)).toFixed(1)}" height="${H - pt - pb}" class="tx-fds"/>`;
  }
  for (let k = 0; k <= 3; k++) {
    const v = y0 + ((y1 - y0) * k) / 3, y = Y(v).toFixed(1);
    svg += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="tx-grade"/><text x="${pl - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end" class="tx-eixo">${Math.round(v).toLocaleString('pt-BR')}</text>`;
  }
  for (let t = txProxMeiaNoite(t0); t < t1; t += 2 * TX_DIA) {
    const x = X(t).toFixed(1);
    svg += `<text x="${x}" y="${H - 8}" text-anchor="middle" class="tx-eixo">${new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</text>`;
  }
  const pts = s.map(([t, v]) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`);
  svg += `<path d="M${pts[0]} L${pts.join(' L')} L${X(t1).toFixed(1)},${H - pb} L${pl},${H - pb} Z" class="tx-area"/>`;
  svg += `<path d="M${pts.join(' L')}" class="tx-linha"/>`;
  for (const m of sim.marcos) {
    if (m.ts > t1 || (m.tipo !== 'nivel' && m.tipo !== 'hunt' && m.tipo !== 'passa')) continue;
    const p = s.find((q) => q[0] >= m.ts) || s[s.length - 1];
    svg += `<circle cx="${X(m.ts).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="4.5" class="tx-ponto tx-${m.tipo}"><title></title></circle>`;
  }
  svg += '</svg>';
  const box = el('div', 'tx-graf-box');
  box.innerHTML = svg;
  // Os nomes dos marcos (texto do jogo) entram como texto, nunca como HTML.
  const titulos = box.querySelectorAll('title');
  let i = 0;
  for (const m of sim.marcos) { if (m.ts > t1 || (m.tipo !== 'nivel' && m.tipo !== 'hunt' && m.tipo !== 'passa')) continue; if (titulos[i]) titulos[i].textContent = `${m.txt} · ${txQuando(m.ts)}`; i++; }
  return box;
}

// ---------- Leitura do top 100 (≈5 min, uma consulta a cada 3 s) ----------
let txLendo = null, txTimer = null, txAutoTimer = null, txAutoEm = 0;
const txRedesenhar = () => { if (typeof page !== 'undefined' && page === 'pve' && pveTab === 'topxp') renderPve(); };
async function txLer(acc) {
  if (txLendo) return;
  const r = await call('poke:pve', acc, 'topxp', { acao: 'coletar' }).catch(() => null);
  if (!r || !r.ok) { toast((r && r.motivo) || 'Abra a conta do PokeIdle no app e tente de novo.'); return; }
  txLendo = { acc, feitos: 0, total: 100, desde: Date.now() };
  clearTimeout(txAutoTimer); txAutoEm = 0;
  txPoll(); txRedesenhar();
}
function txPoll() {
  clearTimeout(txTimer);
  txTimer = setTimeout(async () => {
    if (!txLendo) return;
    const e = await call('poke:pve', txLendo.acc, 'topxp', {}).catch(() => null);
    if (!e) { txLendo = null; toast('A conta do PokeIdle fechou no meio da leitura.'); txRedesenhar(); return; }
    if (e.resultado) {
      txGuardar(e.resultado);
      const acc = txLendo.acc; txLendo = null;
      toast('📈 Top 100 de XP lido.');
      const t = txTabela();
      // Sem leitura anterior para comparar: lê de novo sozinho em 30 min (aí sai o XP/h de cada um).
      if (txOpc.auto && t && !t.A) { txAutoEm = Date.now() + 30 * 60000; txAutoTimer = setTimeout(() => { txAutoEm = 0; txLer(acc); }, 30 * 60000); }
      txRedesenhar(); return;
    }
    if (!e.coletando) { txLendo = null; if (e.erro) toast(e.erro); txRedesenhar(); return; }
    txLendo.feitos = e.feitos || 0; txLendo.total = e.total || 100;
    const p = document.getElementById('tx-prog');
    if (p) p.textContent = `Lendo o perfil de cada um: ${txLendo.feitos}/${txLendo.total}…`;
    const b = document.getElementById('tx-barra');
    if (b) b.style.width = `${Math.round((txLendo.feitos / Math.max(1, txLendo.total)) * 100)}%`;
    txPoll();
  }, 3000);
}

// ---------- A tela ----------
async function pveTopXp(box) {
  box.append(el('p', 'sub', 'Juntando os dados da conta…'));
  const d = await pveGet('previsao', null, 60000).catch(() => null);
  if (page !== 'pve' || pveTab !== 'topxp') return;
  box.replaceChildren();
  const tab = txTabela();
  txVigiar(pveAcc, txAssinatura(d));
  txPrevisaoCard(box, d, tab);
  txTopCard(box, tab, d);
}

function txStat(rot, val, sub, cls) {
  const s = el('div', `tx-stat${cls ? ` ${cls}` : ''}`);
  s.append(el('span', 'tx-stat-rot', rot), el('b', null, val));
  if (sub) s.append(el('span', 'sub', sub));
  return s;
}

function txPrevisaoCard(box, d, tab) {
  const c = el('div', 'card tx-card');
  const nick = d && d.nick ? d.nick : '';
  c.append(el('h3', null, `🔮 Previsão de nível${nick ? ` — ${nick}` : ''}`));
  if (!d || d.erro || !d.pronto) { c.append(el('p', 'sub', 'A conta escolhida precisa estar aberta e logada no jogo.')); box.append(c); return; }
  const sim = txSimular(d, tab);
  if (!sim) { c.append(el('div', 'tip warn', 'Para prever, a conta precisa estar caçando há uns 30 minutos (o app usa o seu ritmo real da sessão). Ponha a conta para caçar e volte aqui.')); box.append(c); return; }
  const Lf = txNivelDe(d.xp);
  const stats = el('div', 'tx-stats');
  stats.append(
    txStat('Nível agora', fmt(d.L), `${Math.floor((Lf - d.L) * 100)}% para o ${fmt(d.L + 1)}`),
    txStat('Seu ritmo', `${txNum(sim.xpH0)}/h`, d.medido > 0 ? `medido na sessão (${tempoCasa(d.sessaoMin * 60000)})` : 'estimado pela hunt de agora', 'tx-destaque'),
    txStat('Em 24 h', sim.em24 != null ? `Nv ${fmt(Math.floor(sim.em24))}` : '—', sim.em24 != null ? `+${String(Math.round((sim.em24 - Lf) * 10) / 10).replace('.', ',')} níveis` : null),
    txStat('Em 7 dias', sim.em7 != null ? `Nv ${fmt(Math.floor(sim.em7))}` : '—', sim.em7 != null ? `+${fmt(Math.round(sim.em7 - Lf))} níveis` : null),
  );
  if (sim.pos0) stats.append(txStat('No top 100 de XP', `${sim.pos0}º`, sim.pos24 ? `${sim.pos24}º em 24 h` : null));
  c.append(stats);
  const g = txGrafico(sim);
  if (g) { c.append(g); c.append(el('p', 'small', `Próximos 14 dias${txOpc.fds ? ' · faixas: fins de semana com a regra de +' + txOpc.fdsPct + '%' : ''} · pontos: níveis redondos, hunt nova e ultrapassagens.`)); }

  // Quando você chega.
  const ms = el('div', 'tx-marcos');
  ms.append(el('div', 'ext-sec', '📅 Quando você chega'));
  if (!sim.marcos.length) ms.append(el('p', 'sub', 'Nada nos próximos 60 dias neste ritmo.'));
  for (const m of sim.marcos) {
    const ln = el('div', `tx-marco tx-m-${m.tipo}`);
    ln.append(el('span', 'tx-dot'), el('b', null, m.txt), el('span', 'sub', `${txQuando(m.ts)} · em ${tempoCasa(m.ts - Date.now())}${m.sub ? ` · ${m.sub}` : ''}`));
    ms.append(ln);
  }
  const alvoLn = el('div', 'casa-alvo');
  const inp = el('input'); inp.type = 'number'; inp.min = String(d.L + 1); inp.step = '100'; inp.placeholder = 'outro nível'; inp.value = txOpc.alvo > d.L ? String(txOpc.alvo) : '';
  inp.onchange = () => { const n = Math.floor(Number(inp.value) || 0); txOpc.alvo = n > d.L ? n : 0; txGravar(); txRedesenhar(); };
  alvoLn.append(el('span', 'sub', 'Quero saber quando chego no'), inp);
  ms.append(alvoLn);
  c.append(ms);

  // O que entra na conta.
  const fx = el('div', 'tx-fatores');
  fx.append(el('div', 'ext-sec', '⚙️ O que entra na conta'));
  const linha = (titulo, valor, prazo, ctl) => { const l = el('div', 'casa-buff'); l.append(el('b', null, titulo), el('span', 'up', valor), el('span', 'sub', prazo)); if (ctl) l.append(ctl); fx.append(l); };
  const chk = (rot, on, mudou, dica) => { const l = el('label', 'casa-chk'); const i = el('input'); i.type = 'checkbox'; i.checked = !!on; i.onchange = () => { mudou(i.checked); txGravar(); txRedesenhar(); }; if (dica) l.title = dica; l.append(i, el('span', null, rot)); return l; };
  const pct = (m) => `+${String(Math.round((m - 1) * 1000) / 10).replace('.', ',')}%`;
  for (const x of d.partes || []) {
    const origem = TX_ORIGEM[x.id] || 'bônus novo do jogo';
    const prazo = `${origem} · ${x.id === 'atrasados' ? `até o Nv ${fmt(x.alvo)}` : x.permanente ? 'permanente' : `acaba ${txQuando(x.ate)}`}`;
    const ctl = !x.permanente && x.id !== 'atrasados' && x.renovavel ? chk('vou renovar', txOpc.renovar[x.id], (v) => { if (v) txOpc.renovar[x.id] = true; else delete txOpc.renovar[x.id]; }, 'Marcado: o app conta que você compra ou resgata de novo e este buff não acaba.') : null;
    linha(x.nome, x.tr >= 1 ? pct(x.tr) : `−${Math.round((1 - x.tr) * 100)}%`, prazo, ctl);
  }
  if (!(d.partes || []).length) fx.append(el('p', 'sub', 'Nenhum buff de XP do treinador ligado agora.'));
  for (const p of d.prey || []) linha(`Prey: ${p.nome}`, `≈ +${txPct(p.pct)}`, `${p.bonus === 'spawn' ? 'Spawn' : 'Dano'} ${p.est}★ · vale até a virada do dia`, chk('escolho de novo todo dia', txOpc.preyRenova, (v) => { txOpc.preyRenova = v; }));
  if (d.huntAgora) {
    const ja = (d.niveis || []).filter((h) => h.nivel <= d.L).pop();
    const prox = (d.niveis || []).find((h) => h.nivel > d.L);
    const ref = ja ? ja.rel : 1;
    const txtH = [ja ? `você já libera ${ja.nome} (Nv ${fmt(ja.nivel)}), que dá ${xTxt(ja.rel)} o XP desta` : null,
      prox ? `próxima melhor: ${prox.nome} no Nv ${fmt(prox.nivel)} (+${Math.round((prox.rel / ref - 1) * 100)}%)` : null].filter(Boolean).join(' · ') || 'é a melhor que você libera';
    linha(`Hunt: ${d.huntAgora.nome}`, `Nv ${fmt(d.huntAgora.nivel)}`, txtH,
      chk('subir de hunt quando liberar', txOpc.subir, (v) => { txOpc.subir = v; }));
  }
  // Fim de semana: o jogo não avisa antes, então é uma regra sua.
  const fdsSel = el('select');
  for (const v of [5, 10, 15, 20, 25, 50]) { const op = el('option', null, `+${v}%`); op.value = String(v); fdsSel.append(op); }
  fdsSel.value = String(txOpc.fdsPct || 10);
  fdsSel.onchange = () => { txOpc.fdsPct = Number(fdsSel.value) || 10; txGravar(); txRedesenhar(); };
  const fdsBox = el('span', 'tx-inline'); fdsBox.append(chk('contar', txOpc.fds, (v) => { txOpc.fds = v; }, 'O jogo não publica o bônus de fim de semana antes. Ligado: o app conta sábado e domingo com o bônus escolhido.'), fdsSel);
  linha('Fim de semana', txOpc.fds ? `+${txOpc.fdsPct}%` : 'desligado', sim.fdsAgoraAte ? 'sábado e domingo (o de agora não tem bônus no jogo)' : 'sábado e domingo', fdsBox);
  // Eventos que vêm (a pessoa anota quando o jogo anunciar).
  const evs = (txOpc.eventos || []).filter((e) => e.ate > Date.now());
  for (const e of evs) {
    const rm = button('tirar', 'mini ghost', () => { txOpc.eventos = txOpc.eventos.filter((x) => x !== e && !(x.de === e.de && x.ate === e.ate)); txGravar(); txRedesenhar(); });
    linha(`Evento: ${e.nome || 'anotado'}`, `+${e.pct}%`, `anotado por você · ${txHora(e.de)} até ${txHora(e.ate)}`, rm);
  }
  const det = el('details', 'tx-evento');
  det.append(el('summary', null, '➕ Anotar um evento que vem (quando o jogo anunciar)'));
  const fr = el('div', 'tx-ev-form');
  const nm = el('input'); nm.placeholder = 'nome (opcional)'; nm.maxLength = 30;
  const de = el('input'); de.type = 'datetime-local';
  const ate = el('input'); ate.type = 'datetime-local';
  const pc = el('input'); pc.type = 'number'; pc.min = '1'; pc.max = '500'; pc.value = '20'; pc.title = '% de XP a mais';
  fr.append(nm, el('span', 'sub', 'de'), de, el('span', 'sub', 'até'), ate, pc, el('span', 'sub', '%'),
    button('Anotar', 'mini', () => {
      const a = new Date(de.value).getTime(), b = new Date(ate.value).getTime(), p = Math.round(Number(pc.value) || 0);
      if (!(a > 0) || !(b > a) || !(p > 0)) { toast('Preencha o começo, o fim e o % do evento.'); return; }
      txOpc.eventos = [...(txOpc.eventos || []).filter((x) => x.ate > Date.now()), { nome: nm.value.trim().slice(0, 30), de: a, ate: b, pct: Math.min(500, p) }].slice(-5);
      txGravar(); txRedesenhar();
    }));
  det.append(fr);
  fx.append(det);
  const hs = el('select'); hs.title = 'Quantas horas por dia a conta fica farmando';
  for (const h of [24, 20, 16, 12, 8, 4]) { const op = el('option', null, h === 24 ? 'farmando 24h por dia' : `farmando ${h}h por dia`); op.value = String(h); hs.append(op); }
  hs.value = String(txOpc.horasDia || 24);
  hs.onchange = () => { txOpc.horasDia = Number(hs.value) || 24; txGravar(); txRedesenhar(); };
  const ops = el('div', 'casa-ops'); ops.append(hs); fx.append(ops);
  c.append(fx);
  c.append(el('p', 'small', 'Estimativa: parte do seu ritmo real da sessão e muda o XP quando um buff acaba, quando você libera uma hunt melhor, no fim de semana (regra sua) e nos eventos que você anotar. O jogo não publica a agenda de eventos, então evento novo só entra quando você anota. Os outros jogadores seguem no ritmo medido deles.'));
  box.append(c);
}

function txTopCard(box, tab, d) {
  const c = el('div', 'card tx-card');
  c.append(el('h3', null, '🏆 Top 100 de XP'));
  c.append(el('p', 'sub', 'O ranking de nível do jogo vai até o 100º (a tela do jogo mostra 50). O app lê o perfil de cada um (o XP de agora) e compara com a leitura anterior para achar quem sobe mais rápido. Leva uns 5 minutos, uma consulta a cada 3 segundos, e não aparece na tela do jogo.'));
  const acoes = el('div', 'actions');
  if (txLendo) {
    acoes.append(button('Parar', 'ghost', async () => { await call('poke:pve', txLendo.acc, 'topxp', { acao: 'parar' }).catch(() => {}); }));
  } else acoes.append(button(tab ? '🔄 Ler de novo (≈5 min)' : '📥 Ler o top 100 (≈5 min)', 'primary', () => txLer(pveAcc)));
  const auto = el('label', 'casa-chk'); const ai = el('input'); ai.type = 'checkbox'; ai.checked = !!txOpc.auto;
  ai.onchange = () => { txOpc.auto = ai.checked; txGravar(); if (!ai.checked) { clearTimeout(txAutoTimer); txAutoEm = 0; } };
  auto.title = 'Sem uma leitura anterior, o XP/h ainda não sai. Ligado: o app lê de novo sozinho 30 min depois da primeira.';
  auto.append(ai, el('span', null, 'ler de novo sozinho em 30 min para medir o ritmo'));
  acoes.append(auto);
  c.append(acoes);
  if (txLendo) {
    const pr = el('div', 'tx-prog'); const b = el('div', 'tx-barra'); b.id = 'tx-barra'; b.style.width = `${Math.round((txLendo.feitos / Math.max(1, txLendo.total)) * 100)}%`; pr.append(b);
    c.append(pr, el('p', 'sub', `Lendo o perfil de cada um: ${txLendo.feitos}/${txLendo.total}…`));
    c.lastChild.id = 'tx-prog';
  } else if (txAutoEm) c.append(el('p', 'sub', `⏱️ Lê de novo sozinho às ${timeStr(txAutoEm)} (o app precisa ficar aberto).`));
  if (!tab) { box.append(c); return; }
  c.append(el('p', 'small', tab.A ? `Leitura de ${txHora(tab.B.em)} comparada com a de ${txHora(tab.A.em)} · ${tab.comRitmo} de ${tab.linhas.length} com ritmo medido.` : `Leitura de ${txHora(tab.B.em)}. O XP/h aparece na próxima leitura (de 15 min a 36 h depois desta).`));

  const meus = txMeus();
  const eu = String((d && d.nick) || '').toLowerCase();
  const minhaGuild = (tab.linhas.find((r) => r.n.toLowerCase() === eu) || {}).t || '';
  // Ordem e filtro.
  const barra = el('div', 'pvp-tabs tx-filtros');
  for (const [k, l] of [['xp', 'XP total'], ['h', 'XP por hora'], ['dia', 'Níveis por dia'], ['sobe', 'Mais sobe em 24 h']]) {
    barra.append(button(l, txOpc.ordem === k ? 'on' : '', () => { txOpc.ordem = k; txGravar(); txRedesenhar(); }));
  }
  const gs = el('select');
  const guilds = [...new Set(tab.linhas.map((r) => r.t).filter(Boolean))].sort();
  const op0 = el('option', null, 'Todas as guilds'); op0.value = ''; gs.append(op0);
  for (const g of guilds) { const o = el('option', null, `${g}${g === minhaGuild ? ' (sua)' : ''}`); o.value = g; gs.append(o); }
  gs.value = guilds.includes(txOpc.guild) ? txOpc.guild : '';
  gs.onchange = () => { txOpc.guild = gs.value; txGravar(); txRedesenhar(); };
  barra.append(gs);
  c.append(barra);

  let lista = tab.linhas.slice();
  if (txOpc.guild) lista = lista.filter((r) => r.t === txOpc.guild);
  const v = (x) => (x == null ? -1 : x);
  if (txOpc.ordem === 'h') lista.sort((a, b) => v(b.xpH) - v(a.xpH));
  else if (txOpc.ordem === 'dia') lista.sort((a, b) => v(b.nvDia) - v(a.nvDia));
  else if (txOpc.ordem === 'sobe') lista.sort((a, b) => (b.pos - b.pos24) - (a.pos - a.pos24) || a.pos - b.pos);

  const wrap = el('div', 'tx-tab-wrap');
  const t = el('table', 'tx-tab');
  const th = el('tr');
  for (const [h, dica] of [['#', 'Posição pelo XP de agora'], ['Jogador', null], ['Nível', 'Nível de agora e quantos níveis sobe por dia neste ritmo'], ['XP total', null], ['XP/h', 'Média entre as duas leituras'], ['Abates/h', null], ['Passa o de cima', 'Em quanto tempo passa quem está logo acima, no ritmo dos dois'], ['Em 24 h', 'Posição daqui a 24 h no ritmo de cada um']]) {
    const x = el('th', null, h); if (dica) x.title = dica; th.append(x);
  }
  const thead = el('thead'); thead.append(th); t.append(thead);
  const tb = el('tbody');
  for (const r of lista) {
    const k = r.n.toLowerCase();
    const tr = el('tr', `${meus.has(k) ? 'tx-meu' : ''}${k === eu ? ' tx-eu' : ''}${r.xpH === 0 ? ' tx-parado' : ''}`);
    const pos = el('td', 'tx-pos', r.pos <= 3 ? ['🥇', '🥈', '🥉'][r.pos - 1] : String(r.pos));
    if (r.pos !== r.r) pos.title = `No ranking do jogo (XP guardado): ${r.r}º`;
    const jog = el('td', 'tx-jog');
    jog.append(el('b', null, r.n));
    if (r.t) { const g = el('span', 'tx-tag', r.t); g.title = r.g || r.t; jog.append(g); }
    const nv = el('td', 'tx-nv');
    nv.append(el('b', null, fmt(r.l)));
    const pb = el('span', 'tx-nvbar'); const pf = el('i'); pf.style.width = `${Math.round((r.Lf - Math.floor(r.Lf)) * 100)}%`; pb.append(pf); nv.append(pb);
    if (r.nvDia != null) nv.append(el('span', 'sub', `+${String(Math.round(r.nvDia * 10) / 10).replace('.', ',')}/dia`));
    const xpH = el('td', 'tx-h');
    if (r.xpH == null) xpH.append(el('span', 'sub', '—'));
    else if (r.xpH === 0) xpH.append(el('span', 'sub', 'parado'));
    else { const bar = el('span', 'tx-hbar'); const bi = el('i'); bi.style.width = `${Math.max(3, Math.round((r.xpH / Math.max(1, tab.maxH)) * 100))}%`; bar.append(bi); xpH.append(el('b', null, txNum(r.xpH)), bar); }
    const ab = el('td', 'tx-num', r.abH == null ? '—' : fmt(Math.round(r.abH)));
    const passa = el('td', 'tx-num', r.pos === 1 ? '—' : r.passaH != null ? (r.passaH <= 60 * 24 ? tempoCasa(r.passaH * TX_H) : 'mais de 60 dias') : r.xpH != null ? 'não alcança' : '—');
    if (r.cima) passa.title = `${r.cima}: ${txNum(r.gap)} XP à frente`;
    const p24 = el('td', 'tx-num');
    if (r.xpH != null) { const dlt = r.pos - r.pos24; p24.append(el('span', null, `${r.pos24}º `), el('span', dlt > 0 ? 'up' : dlt < 0 ? 'down' : 'sub', dlt > 0 ? `▲${dlt}` : dlt < 0 ? `▼${-dlt}` : '=')); } else p24.textContent = '—';
    tr.append(pos, jog, nv, el('td', 'tx-num', txNum(r.x)), xpH, ab, passa, p24);
    tb.append(tr);
  }
  t.append(tb); wrap.append(t); c.append(wrap);
  if (eu && !tab.linhas.some((r) => r.n.toLowerCase() === eu) && d && d.xp) {
    const ult = tab.linhas[tab.linhas.length - 1];
    if (ult) c.append(el('div', 'tip', `${d.nick} está fora do top 100: faltam ${txNum(Math.max(0, ult.x - d.xp))} de XP para passar o 100º (${ult.n}).`));
  }
  c.append(el('p', 'small', 'XP total e nível vêm do perfil público de cada um no momento da leitura. "Parado" = não ganhou XP entre as duas leituras. Quem o jogo não respondeu fica com o XP guardado do ranking e sem ritmo.'));
  box.append(c);
}
