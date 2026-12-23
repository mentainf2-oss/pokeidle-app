// 🎟️ RESGATE AUTOMÁTICO DOS BÔNUS DO POKEIDLE (Twitch e Kick) — pedido do dono do app (07/12/2026):
// "resgatar automaticamente os bônus da Twitch e da Kick, dando prioridade para XP, depois Capture, depois
// Shiny Lure, tentando deixar o XP sempre ativo em ambas as plataformas".
//
// Como funciona: a cada consulta (1 min) cada plataforma olha o tempo que o PRÓPRIO JOGO mostra de cada bônus
// (+15% XP, Capture Boost, Secret/Shiny Lure). Se o XP está abaixo do alvo (padrão 6 h), resgata XP no canal
// oficial que tiver pontos. Com o XP garantido, Capture e depois Lure (alvo 3 h), mas só com pontos de sobra:
// sempre fica guardado nos canais o bastante para 24 h de XP. Sem pontos para o XP, não gasta em mais nada.
//
// O resgate é feito como uma pessoa faria: abre o chat popout do canal numa janela invisível, abre "pontos do
// canal", clica na recompensa e em "Resgatar". Depois confere a queda do saldo e, no jogo, se o tempo subiu.
// Se o jogo não creditar (conta não vinculada, streamer desconectado), pausa 6 h e avisa.

const ORDEM = ['xp', 'capture', 'lure'];
const NOME = { xp: 'XP', capture: 'Capture Boost', lure: 'Shiny Lure' };
const H = 3600_000;

const DEFAULT = { on: true, xpAlvoH: 6, outrosAlvoH: 3, reservaXpH: 24, maxDia: 40 };

/* Escolhe o que resgatar agora.
 * restanteH: { xp, capture, lure } em horas (do jogo)
 * canais: [{ slug, nome, points, packs: [{ kind, hours, cost }] }] — só canais oficiais ativos no jogo
 * Devolve { slug, nome, pack, motivo } ou { nada: 'por quê' }. */
function decidir(restanteH, canais, cfg, bloqueado = () => false) {
  const totalPts = canais.reduce((t, c) => t + (c.points || 0), 0);
  const xpPorH = Math.min(...canais.flatMap((c) => c.packs.filter((p) => p.kind === 'xp').map((p) => p.cost / p.hours)), Infinity);
  const reserva = Number.isFinite(xpPorH) ? xpPorH * cfg.reservaXpH : 0;
  const guardando = [], semPontos = [];
  for (const kind of ORDEM) {
    const alvo = kind === 'xp' ? cfg.xpAlvoH : cfg.outrosAlvoH;
    const tem = restanteH[kind] || 0;
    if (tem >= alvo) continue;
    const falta = alvo - tem;
    const opcoes = [];
    for (const c of canais) for (const p of c.packs) {
      if (p.kind !== kind || !(p.cost > 0) || p.cost > (c.points || 0) || bloqueado(c.slug, p)) continue;
      if (kind !== 'xp' && totalPts - p.cost < reserva) { if (!guardando.includes(kind)) guardando.push(kind); continue; }   // guarda pontos para 24 h de XP
      opcoes.push({ c, p, porH: p.cost / p.hours });
    }
    if (!opcoes.length) {
      if (kind === 'xp') return { nada: `XP com ${tem.toFixed(1)} h no jogo, mas nenhum canal oficial tem pontos para um pacote de XP — guardando os pontos para o XP` };
      if (!guardando.includes(kind)) semPontos.push(kind);
      continue;
    }
    // Mais barato por hora; entre iguais, o menor pacote que cobre o que falta (ou o maior, se nenhum cobre);
    // entre canais, o que tem mais pontos.
    opcoes.sort((a, z) => (a.porH - z.porH)
      || ((z.c.live ? 1 : 0) - (a.c.live ? 1 : 0))   // canal ao vivo primeiro (recompensas carregadas)
      || ((a.p.hours >= falta ? 0 : 1) - (z.p.hours >= falta ? 0 : 1))
      || (a.p.hours >= falta ? a.p.hours - z.p.hours : z.p.hours - a.p.hours)
      || ((z.c.points || 0) - (a.c.points || 0)));
    const o = opcoes[0];
    return { slug: o.c.slug, nome: o.c.nome || o.c.slug, pack: o.p, motivo: `${NOME[kind]} com ${tem.toFixed(1)} h no jogo (alvo ${alvo} h)` };
  }
  if (semPontos.length) return { nada: `XP ok; ${semPontos.map((k) => NOME[k]).join(' e ')} abaixo do alvo, sem pontos para o pacote em nenhum canal oficial${guardando.length ? `; ${guardando.map((k) => NOME[k]).join(' e ')}: pontos guardados para o XP` : ''}` };
  if (guardando.length) return { nada: `XP ok; ${guardando.map((k) => NOME[k]).join(' e ')} abaixo do alvo, mas os pontos ficam guardados para ${cfg.reservaXpH} h de XP` };
  return { nada: `XP, Capture e Lure acima do alvo no jogo — nada a resgatar` };
}

/* Scripts da página (chat popout da Twitch ou da Kick), um por passo. Cada passo acha o elemento, guarda em
 * window.__raEl e devolve onde ele está; o clique é feito pelo app com mouse "de verdade" (sendInputEvent), como
 * uma pessoa — a Kick abre o menu de pontos no pointerdown, e .click() sozinho não abria (07/12/2026).
 *   botao    → o saldo de pontos no rodapé/resumo
 *   lista    → a recompensa do PokeIdle do tipo e das horas pedidas
 *   resgatar → o botão "Resgatar"
 *   erro     → mensagem de erro depois do resgate
 *   sintetico→ dispara pointer/mouse/click no último elemento (plano B se o clique real não abriu nada) */
function scriptPasso(plataforma, passo, kind, hours, esperaMs = 15000) {
  return `(async () => {
  const KIND = ${JSON.stringify(kind)}, HOURS = ${Number(hours) || 1}, PLAT = ${JSON.stringify(plataforma)}, PASSO = ${JSON.stringify(passo)};
  const RE = { xp: /\\bXP\\b/i, capture: /capture/i, lure: /lure|shiny/i };
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const vis = (e) => !!e && e.getClientRects().length > 0;
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const tx = (e) => norm(e.innerText || e.textContent);
  const ate = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v = null; try { v = fn(); } catch {} if (v) return v; await dormir(300); } return null; };
  const clicavel = (e) => { let x = e; for (let i = 0; x && i < 7; i++, x = x.parentElement) { if (x.matches && x.matches('button,[role="button"],a')) return x; try { if (getComputedStyle(x).cursor === 'pointer') return x; } catch {} } return e; };
  const titulos = () => [...document.querySelectorAll('p,span,div,h2,h3,h4,h5,h6,strong,b,label')]
    .filter((e) => vis(e) && [...e.childNodes].every((n) => n.nodeType === 3 || (n.nodeType === 1 && /^(BR|WBR)$/.test(n.nodeName))) && /^b[oô]nus\\b/i.test(tx(e)) && /15\\s*%/.test(tx(e)));
  const horasDe = (t) => Number((t.match(/\\((\\d+)\\s*h\\)/i) || [0, 1])[1]) || 1;
  const onde = (e) => { try { e.scrollIntoView({ block: 'center', inline: 'center' }); } catch {} const r = e.getBoundingClientRect(); window.__raEl = e; return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; };
  const botoesVis = () => [...document.querySelectorAll('button,[role="button"]')].filter(vis).map((b) => norm(b.getAttribute('aria-label') || b.textContent).slice(0, 28)).filter(Boolean).slice(-14);
  if (PASSO === 'sintetico') {
    const e = window.__raEl; if (!e) return { ok: false };
    const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    for (const [T, n] of [[PointerEvent, 'pointerover'], [PointerEvent, 'pointerenter'], [MouseEvent, 'mouseover'], [PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup'], [MouseEvent, 'click']]) { try { e.dispatchEvent(new T(n, o)); } catch {} }
    return { ok: true };
  }
  if (PASSO === 'botao') {
    window.__raAntes = new Set(titulos());
    const acha = () => {
      if (PLAT === 'twitch') {
        const box = document.querySelector('[data-test-selector="community-points-summary"]');
        const bs = [...(box || document).querySelectorAll('button')].filter((b) => vis(b) && !b.querySelector('.claimable-bonus__icon') && !/claim|resgatar b[oô]nus|coletar/i.test(b.getAttribute('aria-label') || ''));
        if (box && bs.length) return bs[0];
      }
      const ar = [...document.querySelectorAll('button,[role="button"]')].filter((b) => vis(b) && /pontos do canal|channel points|saldos? de pontos|points balance|bits and points|pontos e bits/i.test(b.getAttribute('aria-label') || ''));
      if (ar.length) return ar[0];
      const H0 = innerHeight;   // Kick: o saldo ("1,3 mil", "820") no rodapé do chat
      const num = [...document.querySelectorAll('button,[role="button"]')].filter((b) => vis(b) && /^[\\d.,]+\\s*(mil|k|mi|m)?$/i.test(norm(b.textContent)) && b.getBoundingClientRect().top > H0 * 0.6);
      num.sort((a, z) => z.getBoundingClientRect().top - a.getBoundingClientRect().top || a.getBoundingClientRect().left - z.getBoundingClientRect().left);
      return num[0] || null;
    };
    const bt = await ate(acha, ${Number(esperaMs) || 15000});
    if (!bt) return { ok: false, botoes: botoesVis() };
    return { ok: true, ...onde(bt), rotulo: norm(bt.getAttribute('aria-label') || bt.textContent).slice(0, 30) };
  }
  if (PASSO === 'lista') {
    const antes = window.__raAntes || new Set();
    const novos = () => { const n = titulos().filter((e) => !antes.has(e)); return n.length ? n : null; };
    let lista = await ate(novos, ${Number(esperaMs) || 15000});
    if (!lista) {
      const aba = [...document.querySelectorAll('button,[role="tab"]')].find((b) => vis(b) && /^(recompensas|rewards)$/i.test(norm(b.textContent)));
      if (aba) { aba.click(); lista = await ate(novos, 5000); }
    }
    if (!lista) return { ok: false, botoes: botoesVis(), textos: [...document.querySelectorAll('p,span,h2,h3,h4')].filter((e) => vis(e) && e.children.length === 0 && /pontos|points|recompens|reward|b[oô]nus/i.test(e.textContent)).map((e) => norm(e.textContent).slice(0, 40)).slice(-8) };
    const achadas = lista.map((e) => tx(e).slice(0, 60));
    const alvo = lista.find((e) => RE[KIND].test(tx(e)) && horasDe(tx(e)) === HOURS);
    if (!alvo) return { ok: false, achadas, naoExiste: true };
    // 20/12/2026 (o jogador: "o resgate da Twitch não está funcionando"): a Twitch mudou a loja para "Power-ups e recompensas" — o
    // título fica FORA do botão (o botão é o quadrado colorido com o preço, "1.500"). Clicar no título não abria nada e o resgate parava
    // em "botão Resgatar". Agora sobe do título até o primeiro bloco que tem um botão só, e clica nele.
    const botaoDoCartao = (e) => { let x = e; for (let i = 0; x && i < 6; i++, x = x.parentElement) { const bs = [...x.querySelectorAll('button,[role="button"]')].filter(vis); if (bs.length === 1) return bs[0]; if (bs.length > 1) break; } return clicavel(e); };
    return { ok: true, achadas, titulo: tx(alvo), ...onde(botaoDoCartao(alvo)) };
  }
  if (PASSO === 'resgatar') {
    const rb = await ate(() => [...document.querySelectorAll('button')].find((b) => vis(b) && !b.disabled && (/^(resgatar|redeem)(?![a-zà-ú])(?!\\s*(b[oô]nus|bonus))/i.test(norm(b.textContent)) || /^(resgatar|redeem)(?![a-zà-ú])(?!\\s*(b[oô]nus|bonus))/i.test(norm(b.getAttribute('aria-label'))))), ${Number(esperaMs) || 15000});
    if (!rb) return { ok: false, botoes: botoesVis() };
    window.__raTexto = document.body.innerText.length;
    return { ok: true, ...onde(rb), rotulo: norm(rb.textContent).slice(0, 30) };
  }
  if (PASSO === 'erro') {
    await dormir(3000);
    const erro = [...document.querySelectorAll('p,span,div')].filter((e) => e.children.length === 0 && vis(e))
      .map((e) => norm(e.textContent)).find((t) => t.length < 160 && /insuficiente|not enough|n[aã]o foi poss[ií]vel|unable to|algo deu errado|something went wrong|tente novamente|try again|esgotad|out of stock|limite|cooldown/i.test(t));
    return { ok: !erro, erro: erro || null, mudou: document.body.innerText.length !== window.__raTexto };
  }
  return { ok: false };
})()`;
}

/* Faz o resgate numa janela já carregada: passo a passo, com clique de mouse de verdade e, se o clique não abrir
 * o próximo passo, um clique sintético como plano B. Devolve o registro do que aconteceu. */
async function resgatarNaJanela(wc, plataforma, kind, hours) {
  const out = { plat: plataforma, passo: 'botão de pontos' };
  const js = (passo, ms) => Promise.race([wc.executeJavaScript(scriptPasso(plataforma, passo, kind, hours, ms), true), new Promise((_, z) => setTimeout(() => z(new Error('timeout no passo ' + passo)), (ms || 15000) + 15000))]);
  const clicar = async (r) => {
    for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) {
      wc.sendInputEvent(type === 'mouseMove' ? { type, x: r.x, y: r.y } : { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
      await new Promise((z) => setTimeout(z, type === 'mouseDown' ? 90 : 40));
    }
  };
  // passo com plano B: clica de verdade no anterior; se o seguinte não aparecer, clique sintético e tenta de novo
  const proximo = async (anterior, passo, nome, ms) => {
    await clicar(anterior);
    let r = await js(passo, ms);
    if (!r.ok && !r.naoExiste) { await js('sintetico'); out.sintetico = (out.sintetico || 0) + 1; r = await js(passo, 8000); }
    out.passo = nome; return r;
  };
  const dormir = (ms) => new Promise((z) => setTimeout(z, ms));
  let b = await js('botao', 40000);
  if (!b.ok) { out.botoes = b.botoes; return out; }
  // deixa a página terminar de carregar as recompensas do canal (aberto cedo, a Kick mostrava "Não há recompensas
  // disponíveis · temporariamente pausadas" e não atualizava — 07/12/2026)
  await dormir(6000);
  b = await js('botao', 10000);
  if (!b.ok) { out.botoes = b.botoes; return out; }
  out.botao = b.rotulo;
  let l = await proximo(b, 'lista', 'lista de recompensas', 12000);
  if (!l.ok && !l.naoExiste) {
    // fecha e abre de novo o menu de pontos (as recompensas chegam depois do primeiro desenho)
    out.reabriu = true;
    try { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); } catch {}
    await dormir(5000);
    const b2 = await js('botao', 10000);
    if (b2.ok) { await clicar(b2); await dormir(1500); const vis = await js('lista', 3000); if (!vis.ok && !vis.naoExiste) { await clicar(b2); await dormir(1500); } l = await js('lista', 12000); }
    if (!l.ok && l.textos && l.textos.some((t) => /pausad|n[aã]o h[aá] recompensas|no rewards|paused/i.test(t))) { out.passo = 'recompensas pausadas no canal'; out.textos = l.textos; return out; }
  }
  if (l.achadas) out.achadas = l.achadas;
  if (l.naoExiste) { out.passo = 'pacote não existe neste canal'; return out; }
  if (!l.ok) { out.botoes = l.botoes; out.textos = l.textos; return out; }
  out.titulo = l.titulo;
  const rb = await proximo(l, 'resgatar', 'botão Resgatar', 10000);
  if (!rb.ok) { out.botoes = rb.botoes; return out; }
  await clicar(rb);
  out.clicou = true; out.passo = 'resgatado';
  const e = await js('erro', 1000).catch(() => ({}));
  if (e.erro) out.erro = e.erro;
  return out;
}

/* Liga o resgate automático num módulo de plataforma. `api`:
 *   ns, config (objeto salvo), saveConfig(), send(ch, payload), notify(t, b),
 *   tempoJogo(kind) -> fim em ms ou null, temLeitura() -> bool,
 *   canais() -> [{ slug, nome, points, packs }], abrirJanela() -> BrowserWindow invisível (sem página), atualizar(),
 *   urlChat(slug), saldo(slug) -> Promise<number|null> (relê o saldo do canal), loggedIn() -> bool */
function criar(api) {
  const cfg = () => (api.config.autoResgate = { ...DEFAULT, ...(api.config.autoResgate || {}) });
  let ocupado = false, ultimaTentativa = 0, estado = '';
  const falhas = new Map();   // `${slug}|${kind}:${hours}` -> até quando evitar
  const dia = () => new Date().toISOString().slice(0, 10);
  const bloqueado = (slug, p) => (falhas.get(`${slug}|${p.kind}:${p.hours}`) || 0) > Date.now() || (falhas.get(slug) || 0) > Date.now();
  const anotar = (r) => {
    const c = cfg();
    c.historico = [r, ...(c.historico || [])].slice(0, 30);
    if (r.ok) { c.porDia = c.porDia || {}; c.porDia[dia()] = (c.porDia[dia()] || 0) + 1; for (const k of Object.keys(c.porDia)) if (k < new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)) delete c.porDia[k]; }
    api.saveConfig();
  };

  async function rodar() {
    const c = cfg();
    if (!c.on || ocupado || !api.loggedIn()) return;
    if (Date.now() - ultimaTentativa < 2 * 60_000) return;
    if ((c.pausadoAte || 0) > Date.now()) { estado = `pausado até ${new Date(c.pausadoAte).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}: ${c.pausaMotivo || ''}`; return; }
    if (!api.temLeitura()) { estado = 'esperando o jogo (abra a conta vinculada no app para ler o tempo de bônus)'; return; }
    const agora = Date.now();
    // o maior entre o que o jogo mostra e o que o app já resgatou (se a leitura do jogo estiver velha, não compra de novo)
    const fim = (k) => Math.max(api.tempoJogo(k) || 0, (c.local || {})[k] || 0);
    const restanteH = Object.fromEntries(ORDEM.map((k) => [k, Math.max(0, (fim(k) - agora) / H)]));
    // O último resgate ainda não apareceu no jogo: espera até 10 min; sem crédito, pausa (não gasta mais pontos à toa).
    const pend = c.pendente;
    if (pend) {
      const fimAgora = api.tempoJogo(pend.kind) || 0, lido = api.leituraEm ? api.leituraEm() : Date.now();
      if (fimAgora >= (pend.fimAntes || 0) + pend.hours * H * 0.5) { c.pendente = null; api.saveConfig(); }
      else if (lido < pend.t + 60_000) {
        // o jogo ainda não mandou o tempo de bônus depois do resgate: espera (no máximo 30 min, depois segue sem pausar)
        if (agora - pend.t < 30 * 60_000) { estado = `esperando o jogo mostrar ${NOME[pend.kind]} ${pend.hours} h (${pend.nome})`; return; }
        c.pendente = null; api.saveConfig();
      } else if (lido - pend.t < 10 * 60_000) { estado = `esperando o jogo creditar ${NOME[pend.kind]} ${pend.hours} h (${pend.nome})`; return; }
      else {
        c.pendente = null; c.pausadoAte = agora + 6 * H; c.pausaMotivo = `o resgate de ${NOME[pend.kind]} ${pend.hours} h em ${pend.nome} não apareceu no jogo em 10 min (a ${api.ns === 'twitch' ? 'Twitch' : 'Kick'} está vinculada à conta? o streamer está conectado ao jogo?)`;
        api.saveConfig();
        api.notify(`Resgate automático pausado (${api.ns === 'twitch' ? 'Twitch' : 'Kick'})`, c.pausaMotivo);
        api.send('toast', `⏸️ Resgate automático pausado 6 h: ${c.pausaMotivo}`);
        return;
      }
    }
    if (((c.porDia || {})[dia()] || 0) >= c.maxDia) { estado = `limite de ${c.maxDia} resgates hoje`; return; }
    // pacotes que a loja de cada canal mostrou da última vez (a Kick não tem todos em todo canal)
    const vistos = c.vistos || {};
    const canais = api.canais().map((ch) => { const v = vistos[ch.slug]; return v && Date.now() - v.em < 3 * 86400_000 ? { ...ch, packs: ch.packs.filter((p) => v.packs.includes(`${p.kind}:${p.hours}`)) } : ch; });
    const d = decidir(restanteH, canais, c, bloqueado);
    if (d.nada) { estado = d.nada; return; }
    ocupado = true; ultimaTentativa = agora;
    estado = `resgatando ${NOME[d.pack.kind]} ${d.pack.hours} h em ${d.nome}…`;
    api.atualizar();
    const r = { t: agora, slug: d.slug, nome: d.nome, kind: d.pack.kind, hours: d.pack.hours, cost: d.pack.cost, motivo: d.motivo, ok: false };
    let win = null;
    try {
      const antes = await api.saldo(d.slug);
      win = api.abrirJanela();
      await Promise.race([win.loadURL(api.urlChat(d.slug)), new Promise((_, z) => setTimeout(() => z(new Error('timeout ao abrir o chat')), 45_000))]);
      const pg = await Promise.race([resgatarNaJanela(win.webContents, api.ns, d.pack.kind, d.pack.hours), new Promise((_, z) => setTimeout(() => z(new Error('timeout na página')), 150_000))]);
      r.pagina = pg;
      if (pg && Array.isArray(pg.achadas) && pg.achadas.length) {
        const RE = { xp: /\bXP\b/i, capture: /capture/i, lure: /lure|shiny/i };
        const packs = pg.achadas.map((t) => { const k = Object.keys(RE).find((x) => RE[x].test(t)); return k ? `${k}:${Number((t.match(/\((\d+)\s*h\)/i) || [0, 1])[1]) || 1}` : null; }).filter(Boolean);
        if (packs.length) { c.vistos = { ...(c.vistos || {}), [d.slug]: { em: Date.now(), packs } }; }
      }
      if (pg && pg.clicou) {
        let depois = null;
        for (let i = 0; i < 4; i++) { await new Promise((z) => setTimeout(z, 5000)); depois = await api.saldo(d.slug); if (antes != null && depois != null && antes - depois >= d.pack.cost * 0.8) break; }
        r.saldo = [antes, depois];
        r.ok = antes != null && depois != null && antes - depois >= d.pack.cost * 0.8;
        if (!r.ok) r.erro = pg.erro || 'o saldo não caiu depois de clicar em Resgatar';
      } else r.erro = pg ? `parou em: ${pg.passo}${pg.botao ? ` · clicou em "${pg.botao}"` : ''}${pg.botoes ? ` · botões: ${pg.botoes.join(' | ')}` : ''}${pg.textos && pg.textos.length ? ` · textos: ${pg.textos.join(' | ')}` : ''}` : 'a página não respondeu';
    } catch (e) { r.erro = String(e.message || e); }
    finally { try { if (win && !win.isDestroyed()) win.destroy(); } catch {} ocupado = false; }
    if (r.ok) {
      c.pendente = { t: Date.now(), kind: d.pack.kind, hours: d.pack.hours, nome: d.nome, fimAntes: api.tempoJogo(d.pack.kind) || Date.now() };
      c.local = c.local || {};
      c.local[d.pack.kind] = Math.max(Date.now(), api.tempoJogo(d.pack.kind) || 0, c.local[d.pack.kind] || 0) + d.pack.hours * H;
      estado = `✓ resgatou ${NOME[d.pack.kind]} ${d.pack.hours} h em ${d.nome} (${d.pack.cost} pts)`;
      api.send('toast', `🎟️ ${api.ns === 'twitch' ? 'Twitch' : 'Kick'}: resgatei ${NOME[d.pack.kind]} ${d.pack.hours} h em ${d.nome} (${d.pack.cost} pts) — ${d.motivo}`);
    } else {
      // pacote que não existe no canal: evita aquele pacote 12 h; outra falha: aquele canal 30 min
      if (r.pagina && /não existe/.test(r.pagina.passo || '')) falhas.set(`${d.slug}|${d.pack.kind}:${d.pack.hours}`, Date.now() + 12 * H);
      else if (r.pagina && /pausadas/.test(r.pagina.passo || '')) falhas.set(d.slug, Date.now() + 2 * H);
      else falhas.set(d.slug, Date.now() + 30 * 60_000);
      estado = `✗ não consegui resgatar em ${d.nome}: ${r.erro}`;
    }
    anotar(r);
    api.atualizar();
  }

  return {
    rodar: () => rodar().catch((e) => { ocupado = false; estado = 'erro: ' + (e.message || e); }),
    snapshot: () => { const c = cfg(); return { on: c.on, xpAlvoH: c.xpAlvoH, outrosAlvoH: c.outrosAlvoH, reservaXpH: c.reservaXpH, estado, hoje: (c.porDia || {})[dia()] || 0, historico: (c.historico || []).slice(0, 8), pausadoAte: c.pausadoAte || 0 }; },
    set: (k, v) => {
      const c = cfg();
      if (k === 'on') { c.on = !!v; if (v) { c.pausadoAte = 0; falhas.clear(); ultimaTentativa = 0; } }
      else if (['xpAlvoH', 'outrosAlvoH', 'reservaXpH'].includes(k)) { const n = Number(v); if (n >= 0 && n <= 200) c[k] = n; }
      api.saveConfig();
    },
  };
}

module.exports = { criar, decidir, scriptPasso, resgatarNaJanela, ORDEM, NOME };
