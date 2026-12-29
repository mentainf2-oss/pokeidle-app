// PokeIdle App — lado do app de PC (processo principal).
// O nosso userscript roda DENTRO de cada conta (vai junto no preload: tools/montar-preload.js). Daqui:
//  · rede do script: só a API do Claude e o precificador (o resto é recusado);
//  · leitura de cada conta a cada 30 s (window.__PKAPP_PONTE.resumoConta) para a aba Lucro;
//  · contas irmãs: cada conta sabe quem são as outras, e nunca compra nem rebaixa anúncio de uma conta sua;
//  · papel de cada conta (tudo, boss, casas, mercado) e a sugestão de onde cada uma rende mais;
//  · avisos (PC, celular pelo ntfy, Discord) das vendas, drops raros, disjuntor e vetos.
const LIBERADOS = new Set(['api.anthropic.com', 'briaoale.github.io']);
const PAPEIS = ['tudo', 'boss', 'casas', 'mercado'];

const precoHora = require('./preco-hora');
module.exports = function pkappMain({ ipcMain, views, config, send, ctx, app, path, fs, accounts }) {
  const arq = () => path.join(app.getPath('userData'), 'pkapp.json');
  let cfg = { githubToken: '', papeis: {}, avisos: true, painelNoJogo: false, parecerAvisado: {} };
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(arq(), 'utf8')) }; } catch {}
  cfg.painelNoJogo = false;   // 5.70: o painel antigo saiu do jogo (todas as funções estão no Painel do app)
  const salvar = () => { try { fs.writeFileSync(arq(), JSON.stringify(cfg, null, 2)); } catch {} };

  const resumos = new Map();      // accId -> { em, r }
  const cachePrc = new Map();     // url -> { em, status, text }

  // ---------- 🗄️ banco de dados único ----------
  // Uma conta (a líder: a primeira ligada) coleta as vendas do mercado; o app guarda 30 dias num arquivo e entrega às outras,
  // que param de coletar e de baixar planilhas. Se a líder sair, a próxima ligada assume; se ninguém entregar por 15 min, cada uma volta a coletar.
  const arqBase = () => path.join(app.getPath('userData'), 'pkapp-base.json');
  const base = { vendas: new Map(), itens: new Map(), lider: null, liderDesde: 0, enviado: {}, em: 0, sujo: false };
  try { const j = JSON.parse(fs.readFileSync(arqBase(), 'utf8')); for (const v of j.vendas || []) base.vendas.set(v.k, v); for (const v of j.itens || []) base.itens.set(v.k, v); base.liderDesde = j.liderDesde || 0; } catch {}
  // 21 dias e no máximo 150 mil vendas de pokémon (o arquivo não pode travar o app); grava sem travar a janela
  function podarBase() {
    const lim = Date.now() - 21 * 86400_000; for (const m of [base.vendas, base.itens]) for (const [k, v] of m) if (v.em < lim) m.delete(k);
    for (const [m, max] of [[base.vendas, 150000], [base.itens, 60000]]) if (m.size > max) { const velhos = [...m.entries()].sort((a, z) => a[1].em - z[1].em).slice(0, m.size - max); for (const [k] of velhos) m.delete(k); }
  }
  let salvando = false;
  async function salvarBase() {
    if (!base.sujo || salvando) return; base.sujo = false; salvando = true; podarBase();
    // 🧊 6.58: 150 mil vendas viravam um texto de ~90 MB num JSON.stringify só — o processo principal parava ~1 s a cada 10 min e todas
    // as janelas (o jogo junto) congelavam. Agora grava em pedaços de 2.000, devolvendo a vez entre eles.
    let fh = null;
    try {
      fh = await fs.promises.open(arqBase() + '.tmp', 'w');
      const pedaco = async (arr) => { for (let i = 0; i < arr.length; i += 2000) { let t = ''; for (let j = i; j < Math.min(i + 2000, arr.length); j++) t += (j ? ',' : '') + JSON.stringify(arr[j]); await fh.write(t); await new Promise((r) => setImmediate(r)); } };
      await fh.write(`{"liderDesde":${Number(base.liderDesde) || 0},"vendas":[`); await pedaco([...base.vendas.values()]);
      await fh.write('],"itens":['); await pedaco([...base.itens.values()]); await fh.write(']}');
      await fh.close(); fh = null; await fs.promises.rename(arqBase() + '.tmp', arqBase());
    } catch {} finally { if (fh) { try { await fh.close(); } catch {} } salvando = false; }
  }
  async function sincronizarBase() {
    if (Date.now() - base.em < 2 * 60_000) return; base.em = Date.now();
    const ligadas = accounts().filter((a) => { const x = resumos.get(a.id); return x && x.r && (x.r.ligado || x.r.observador) && x.r.mod && x.r.mod.analise; });
    if (!ligadas.length) return;
    const lider = ligadas.find((a) => a.id === base.lider) || ligadas[0];
    if (lider.id !== base.lider) { base.lider = lider.id; base.enviado = {}; }
    await ponte(lider.id, 'baseLiderar');   // 7.47: renova a cada volta — só a líder consulta o mercado
    const p = await ponte(lider.id, 'baseExportar', Math.max(0, base.liderDesde - 3 * 3600_000));
    if (p) {
      for (const v of p.vendas || []) { base.vendas.set(v.k, v); if (v.em > base.liderDesde) base.liderDesde = v.em; }
      for (const v of p.itens || []) base.itens.set(v.k, v);
      if ((p.vendas || []).length || (p.itens || []).length) base.sujo = true;
    }
    const precos = await ponte(lider.id, 'precosExportar', base.precosEm || 0);   // 💹 7.53: os preços da líder valem para as outras
    if (precos) { for (const a of ligadas) if (a.id !== lider.id) await ponte(a.id, 'precosImportar', precos); base.precosEm = precos.em; }
    const retro = await ponte(lider.id, 'retroExportar');                 // ⏪ 7.51: as 24 h recuperadas, uma vez
    if (Array.isArray(retro) && retro.length) {
      for (const v of retro) base.itens.set(v.k, v); base.sujo = true; let ok = true;
      for (const a of ligadas) if (a.id !== lider.id) for (let i = 0; i < retro.length; i += 3000) { const r = await ponte(a.id, 'baseImportar', { vendas: [], itens: retro.slice(i, i + 3000) }, (resumos.get(lider.id) || {}).r?.nick || nomeDa(lider.id)); if (!r || !r.ok) ok = false; }
      if (ok) await ponte(lider.id, 'retroEntregue');
    }
    const nomeLider = (resumos.get(lider.id) || {}).r?.nick || nomeDa(lider.id);
    for (const a of ligadas) {
      if (a.id === lider.id) continue;
      if (!base.enviado[a.id]) {                                          // primeira vez: o que esta conta já coletou também entra no banco (fica mais completo)
        const q = await ponte(a.id, 'baseExportar', 0);
        if (q) { for (const v of q.vendas || []) base.vendas.set(v.k, v); for (const v of q.itens || []) base.itens.set(v.k, v); if ((q.vendas || []).length) base.sujo = true; }
      }
      const e = base.enviado[a.id] || { v: 0, i: 0 }, d14 = Date.now() - 14 * 86400_000;
      const novos = (m, desde, max) => { const o = []; for (const x of m.values()) if (x.em > desde) o.push(x); return o.sort((x, y) => x.em - y.em).slice(0, max); };   // 🧊 6.58: sem copiar as 150 mil
      const v = novos(base.vendas, Math.max(e.v, d14), 6000);
      const it = novos(base.itens, Math.max(e.i, d14), 3000);
      const r = await ponte(a.id, 'baseImportar', { vendas: v, itens: it }, nomeLider);   // mesmo sem nada novo: avisa que a líder segue entregando
      if (r && r.ok) base.enviado[a.id] = { v: v.length ? v[v.length - 1].em : e.v, i: it.length ? it[it.length - 1].em : e.i };
    }
  }
  setInterval(() => { salvarBase().catch(() => {}); }, 10 * 60_000);
  const vistos = new Map();       // accId -> último log visto (texto + hora)

  // ---------- reserva de anúncio entre contas irmãs (5.90): a Fernan e a DragonLore iam no mesmo Sceptile ----------
  const reservas = new Map();      // id do anúncio -> { conta (webContents), em }
  ipcMain.handle('poke:pkapp:reservar', (e, id) => {
    const ag = Date.now(), k = String(id || '');
    if (!k) return true;
    for (const [x, r] of reservas) if (ag - r.em > 10 * 60_000) reservas.delete(x);
    const r = reservas.get(k);
    if (r && r.conta !== e.sender.id) return false;
    reservas.set(k, { conta: e.sender.id, em: ag });
    return true;
  });

  // ---------- rede do script (no lugar do GM_xmlhttpRequest do Tampermonkey) ----------
  ipcMain.handle('poke:pkapp:xhr', async (e, o) => {
    let u; try { u = new URL(String(o && o.url)); } catch { return { erro: 'endereço inválido' }; }
    if (u.protocol !== 'https:' || !LIBERADOS.has(u.hostname)) return { erro: `site não liberado: ${u.hostname}` };
    let origem = ''; try { origem = new URL(e.sender.getURL()).hostname; } catch {}
    if (!/(^|\.)pokeidle\.io$/.test(origem)) return { erro: 'pedido fora de uma conta do PokeIdle' };
    const metodo = String(o.method || 'GET').toUpperCase();
    if (!['GET', 'POST'].includes(metodo)) return { erro: 'método não liberado' };
    // precificador: um download para todas as contas (guardado 3 h)
    const cacheavel = metodo === 'GET' && u.hostname === 'briaoale.github.io';
    if (cacheavel) { const c = cachePrc.get(u.href); if (c && Date.now() - c.em < 3 * 3600_000) return { status: c.status, text: c.text }; }
    try {
      const r = await fetch(u.href, { method: metodo, headers: o.headers || {}, body: metodo === 'POST' ? o.data : undefined, signal: AbortSignal.timeout(Math.min(180000, Number(o.timeout) || 60000)) });
      const out = { status: r.status, text: await r.text() };
      if (cacheavel && r.status === 200) cachePrc.set(u.href, { em: Date.now(), ...out });
      return out;
    } catch (err) {
      return err && (err.name === 'TimeoutError' || err.name === 'AbortError') ? { timeout: true } : { erro: String(err && err.message || err) };
    }
  });

  // ---------- leitura das contas ----------
  async function lerConta(id) {
    const v = views.get(id);
    if (!v || v.webContents.isDestroyed()) return null;
    const r = await v.webContents.executeJavaScript('window.__PKAPP_PONTE ? window.__PKAPP_PONTE.resumoConta() : null').catch(() => null);
    if (r) resumos.set(id, { em: Date.now(), r });
    return r;
  }
  const nomeDa = (id) => ((accounts().find((a) => a.id === id) || {}).name || id);

  // avisos: só o que importa, sem repetir
  const AVISOS = [
    [/^🔔/, 'Atenção'], [/^📩/, 'Mensagem de jogador'], [/^💰 vendido/, 'Vendido'], [/^⚡ disjuntor/, 'Disjuntor'],
    [/^🧠 Claude vetou/, 'Claude vetou uma compra'], [/^👑 série encerrada|^👑 rotação virou|^👑 Nv /, 'Boss'],
    [/^🎯 .* chegou no Nv/, 'Meta de nível'], [/^🏠 passou a valer/, 'Casas'], [/^🧚 apareceu/, 'Fada melhor à venda'],
  ];
  function avisar(id, r) {
    if (!cfg.avisos || !ctx.alert || !Array.isArray(r.log)) return;
    const ult = vistos.get(id);
    const novos = [];
    for (const l of r.log) { const k = `${l.t}|${l.msg}`; if (k === ult) break; novos.push(l); }
    if (r.log.length) vistos.set(id, `${r.log[0].t}|${r.log[0].msg}`);
    if (ult === undefined) return;                       // primeira leitura: só marca onde parou
    for (const l of novos.reverse()) for (const [re, titulo] of AVISOS) if (re.test(l.msg)) { ctx.alert('pkapp', `${titulo} — ${r.nick || nomeDa(id)}`, l.msg.slice(0, 300), `${id}|${l.msg.slice(0, 60)}`); break; }
  }

  // 💹 7.37: preço dos itens de boss de hora em hora, com o que as contas viram (nada é perguntado ao jogo)
  async function avisarPrecos() {
    const h = Math.floor(Date.now() / 3600_000); if (Date.now() - inicioApp < 6 * 60_000) return;   // 6 min depois de abrir: dá tempo de ver anúncios
    const R = [...resumos.values()].filter((x) => Date.now() - x.em < 5 * 60_000).map((x) => x.r).filter((r) => Array.isArray(r.precosVistos));
    // 7.49: o token passou a render menos que o preço de compra + 0,5 ou mais que + 2? Avisa na hora
    if (R.length) { const a = precoHora.avisoTeto(precoHora.resumir(R, {}, Date.now()), cfg.zonaToken, Date.now(), precoHora.precoDeCompra(R, cfg.precoTokenMeu)); if (JSON.stringify(a.S) !== JSON.stringify(cfg.zonaToken)) { cfg.zonaToken = a.S; salvar(); } if (a.aviso && cfg.avisos && ctx.alert) ctx.alert('pkapp', a.aviso.titulo, a.aviso.texto, `teto|${Date.now()}`); }
    if (cfg.precoHoraV === h) return;
    if (!R.length) return;                                                // nenhuma conta lida ainda: tenta no próximo minuto
    cfg.precoHoraV = h; const x = precoHora.resumir(R, cfg.precoAntes || {}, Date.now());
    cfg.precoAntes = x.guardar; salvar();
    const l = precoHora.lucros([...resumos.values()].filter((y) => Date.now() - y.em < 5 * 60_000).map((y) => y.r), cfg.lucroRealAntes, new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10), x.val);
    cfg.lucroRealAntes = l.guardar; salvar();
    const v = precoHora.paraVender(R, x.val);                             // 📦 7.41: no lugar de um aviso por drop
    if (cfg.avisos && ctx.alert) ctx.alert('pkapp', l.titulo || x.titulo, [x.texto, l.texto, v].filter(Boolean).join('\n'), `precos|${h}`);
  }

  // parecer do dia: avisa uma vez por conta e por dia (PC, celular e Discord, pelos canais de Ajustes → Avisos)
  function avisarParecer(id, r) {
    const p = r.parecer; if (!p || !ctx.alert) return;
    cfg.parecerAvisado = cfg.parecerAvisado || {};
    if (cfg.parecerAvisado[id] === p.dia) return;
    cfg.parecerAvisado[id] = p.dia; salvar();
    if (!cfg.avisos || Date.now() - (p.em || 0) > 12 * 3600_000) return;      // parecer antigo: só marca
    const dia = String(p.dia).split('-').reverse().slice(0, 2).join('/');
    ctx.alert('pkapp', `Parecer do dia ${dia} — ${r.nick || nomeDa(id)}`, (p.linhas || []).join('\n').slice(0, 1800), `${id}|parecer|${p.dia}`);
  }
  // painel dentro do jogo: escondido por padrão (a página do app mostra tudo); dá para mostrar em Controle
  async function aplicarPainel(id, r) {
    if (!!r.painelOculto === !cfg.painelNoJogo) return;                 // já está como deve (escondido quando não é para mostrar)
    await ponte(id, 'controle', 'painel', !!cfg.painelNoJogo);
  }
  // ▶ depois de reiniciar (atualização), a conta que estava ligada volta ligada: o app de PC lembra quem estava ligado e,
  // se a conta não religar sozinha em 3 min, religa pela ponte (os ajustes — simulação/real, módulos — já ficam na conta)
  const inicioApp = Date.now(), religados = new Set();
  async function manterLigado(id, r) {
    cfg.ligados = cfg.ligados || {};
    if (Date.now() - inicioApp < 3 * 60_000) return;                    // dá tempo de a conta religar sozinha
    if (r.ligadoSalvo === false) { if (cfg.ligados[id]) { cfg.ligados[id] = false; salvar(); } return; }   // você parou: fica parado
    if (!r.observador && cfg.ligados[id] && !r.ligado && !religados.has(id)) {
      religados.add(id);
      await ponte(id, 'controle', 'ligar', true);
      if (ctx.alert && cfg.avisos) ctx.alert('pkapp', `Religado — ${r.nick || nomeDa(id)}`, 'O app estava ligado antes de reiniciar e voltou a trabalhar com os mesmos ajustes.', `${id}|religado|${inicioApp}`);
      return;
    }
    if (!!cfg.ligados[id] !== !!r.ligado) { cfg.ligados[id] = !!r.ligado; salvar(); }
  }
  async function ponte(id, metodo, ...args) {
    const v = views.get(id); if (!v || v.webContents.isDestroyed()) return null;
    return v.webContents.executeJavaScript(`window.__PKAPP_PONTE ? window.__PKAPP_PONTE[${JSON.stringify(metodo)}](...${JSON.stringify(args)}) : null`).catch(() => null);
  }

  // contas irmãs: cada conta recebe a lista das OUTRAS (id de vendedor e nick)
  async function avisarIrmas() {
    const todas = [...resumos.entries()].map(([id, x]) => ({ id, vendedorId: x.r.vendedorId, nick: x.r.nick, anuncios: x.r.anuncios || [] })).filter((x) => x.vendedorId != null || x.nick);
    for (const [id] of resumos) {
      const v = views.get(id); if (!v || v.webContents.isDestroyed()) continue;
      const outras = todas.filter((x) => x.id !== id).map(({ vendedorId, nick, anuncios }) => ({ vendedorId, nick, anuncios }));
      await v.webContents.executeJavaScript(`window.__PKAPP_PONTE && window.__PKAPP_PONTE.definirIrmas(${JSON.stringify(outras)})`).catch(() => {});
    }
  }

  // papel escolhido no app: aplica na conta quando ela estiver diferente
  async function aplicarPapeis() {
    for (const [id, x] of resumos) {
      const quer = cfg.papeis[id];
      if (!quer || quer === x.r.papel) continue;
      const v = views.get(id); if (!v || v.webContents.isDestroyed()) continue;
      await v.webContents.executeJavaScript(`window.__PKAPP_PONTE && window.__PKAPP_PONTE.aplicarPapel(${JSON.stringify(quer)})`).catch(() => {});
    }
  }

  // ---------- onde cada conta rende mais (sugestão de papéis) ----------
  // Boss vai para a conta com mais tokens (o boss rende por token); casas para quem tem vitrine sobrando; o resto, mercado.
  function sugerir() {
    const L = [...resumos.entries()].map(([id, x]) => ({ id, r: x.r }));
    const out = {}, porque = {};
    if (!L.length) return { papeis: out, porque };
    const boss = L.slice().sort((a, z) => (z.r.tokens || 0) - (a.r.tokens || 0))[0];
    if ((boss.r.tokens || 0) >= 200) { out[boss.id] = 'boss'; porque[boss.id] = `${boss.r.tokens} tokens: o boss rende por token`; }
    for (const x of L) {
      if (out[x.id]) continue;
      const v = x.r.vitrine || {};
      if ((v.fila || 0) >= 8) { out[x.id] = 'mercado'; porque[x.id] = `fila de venda com ${v.fila}: casas produzem mais do que a vitrine vende`; }
      else { out[x.id] = 'casas'; porque[x.id] = `vitrine com folga (${v.livres || 0} livres, fila ${v.fila || 0})`; }
    }
    return { papeis: out, porque };
  }

  function estado() {
    const contas = accounts().map((a) => { const x = resumos.get(a.id); return { id: a.id, nome: a.name, em: x ? x.em : null, r: x ? x.r : null, papel: cfg.papeis[a.id] || (x && x.r && x.r.papel) || 'tudo' }; });
    const soma = (f) => contas.reduce((s, c) => s + (c.r ? Number(f(c.r)) || 0 : 0), 0);
    const total = {
      coins: soma((r) => r.coins), gemas: soma((r) => r.gemas), tokens: soma((r) => r.tokens), gemasHoje: soma((r) => r.gemasHoje),
      d1: { recC: soma((r) => r.real && r.real.d1.gold.recebido), gasC: soma((r) => r.real && r.real.d1.gold.gasto), recG: soma((r) => r.real && r.real.d1.orb.recebido), gasG: soma((r) => r.real && r.real.d1.orb.gasto) },
      d7: { recC: soma((r) => r.real && r.real.d7.gold.recebido), gasC: soma((r) => r.real && r.real.d7.gold.gasto), recG: soma((r) => r.real && r.real.d7.orb.recebido), gasG: soma((r) => r.real && r.real.d7.orb.gasto) },
      revendasC: soma((r) => r.revendas7 && r.revendas7.lucroC), bossG: soma((r) => r.boss && r.boss.lucro), cambio: (contas.find((c) => c.r && c.r.cambio) || { r: {} }).r.cambio || null,
    };
    total.hoje = { lucroG: soma((r) => r.hoje && r.hoje.lucroG), caixaG: soma((r) => r.hoje && r.hoje.caixaG), vendas: soma((r) => r.hoje && r.hoje.vendas), compras: soma((r) => r.hoje && r.hoje.compras),
      revendas: soma((r) => r.hoje && r.hoje.revendas), prejuizos: soma((r) => r.hoje && r.hoje.prejuizos), decisoes: soma((r) => r.hoje && r.hoje.decisoes), erros: soma((r) => r.hoje && r.hoje.erros), apiUsd: soma((r) => r.api && r.api.usd) };
    total.base = { vendas: base.vendas.size, itens: base.itens.size, lider: base.lider ? ((resumos.get(base.lider) || {}).r?.nick || nomeDa(base.lider)) : null };
    return { contas, total, sugestao: sugerir(), papeis: PAPEIS, temToken: !!cfg.githubToken, avisos: !!cfg.avisos, precoTokenMeu: cfg.precoTokenMeu || null, precoTokenLido: precoHora.precoDeCompra(contas.map((c) => c.r).filter(Boolean), 0), painelNoJogo: !!cfg.painelNoJogo };
  }

  ipcMain.handle('poke:pkapp:estado', () => estado());
  ipcMain.handle('poke:pkapp:papel', async (_e, id, papel) => {
    if (!PAPEIS.includes(papel)) return estado();
    cfg.papeis[id] = papel; salvar(); await aplicarPapeis(); await lerConta(id); return estado();
  });
  ipcMain.handle('poke:pkapp:aplicarSugestao', async () => {
    const s = sugerir(); Object.assign(cfg.papeis, s.papeis); salvar(); await aplicarPapeis(); return estado();
  });
  ipcMain.handle('poke:pkapp:token', (_e, tok) => { cfg.githubToken = String(tok || '').trim().slice(0, 200); salvar(); return estado(); });
  ipcMain.handle('poke:pkapp:precoToken', (_e, v) => { const x = Number(v); cfg.precoTokenMeu = x > 0 && x <= 100 ? x : null; salvar(); return estado(); });
  ipcMain.handle('poke:pkapp:avisos', (_e, on) => { cfg.avisos = !!on; salvar(); return estado(); });
  ipcMain.handle('poke:pkapp:painel', async (_e, on) => { cfg.painelNoJogo = false; salvar(); for (const [id, x] of resumos) await aplicarPainel(id, x.r); return estado(); });
  const CONTROLES = new Set(['ligar', 'simulacao', 'mod', 'fecharDia']);
  ipcMain.handle('poke:pkapp:controle', async (_e, id, acao, valor) => {
    if (!CONTROLES.has(acao)) return estado();
    if (acao === 'mod' && !(valor && typeof valor.k === 'string')) return estado();
    if (acao === 'ligar') { (cfg.ligados ||= {})[id] = !!valor; salvar(); }
    await ponte(id, 'controle', acao, valor); await lerConta(id); return estado();
  });
  // copiar os ajustes de uma conta para outra (a de destino fica em simulação)
  ipcMain.handle('poke:pkapp:copiarAjustes', async (_e, de, para) => {
    if (!de || !para || de === para) return { ok: false, erro: 'escolha duas contas diferentes' };
    const txt = await ponte(de, 'exportarAjustes'); if (!txt) return { ok: false, erro: 'a conta de origem não respondeu' };
    const r = await ponte(para, 'importarAjustes', txt); await lerConta(para);
    return r || { ok: false, erro: 'a conta de destino não respondeu' };
  });
  // parecer: os dias fechados de cada conta e o dia de hoje até agora
  ipcMain.handle('poke:pkapp:relatorios', async () => {
    const out = [];
    for (const a of accounts()) {
      const rels = await ponte(a.id, 'relatorios'), hojeP = await ponte(a.id, 'parecerHoje'), x = resumos.get(a.id);
      out.push({ id: a.id, nome: (x && x.r && x.r.nick) || a.name, relatorios: rels || [], hoje: hojeP, aprendizado: x && x.r && x.r.aprendizado });
    }
    return out;
  });
  // 💬 pedidos rápidos do chat do painel (regras com prazo: "enquanto o boost durar, hunt; depois, boss")
  ipcMain.handle('poke:pkapp:pedido', async (_e, id, texto) => { const r = await ponte(id, 'pedido', String(texto || '').slice(0, 300)); await lerConta(id); return r || { ok: false, erro: 'a conta não respondeu' }; });
  ipcMain.handle('poke:pkapp:pedidos', async (_e, id) => (await ponte(id, 'pedidos')) || []);
  ipcMain.handle('poke:pkapp:cancelarPedido', async (_e, id, pid, depois) => { await ponte(id, 'cancelarPedido', String(pid), !!depois); await lerConta(id); return (await ponte(id, 'pedidos')) || []; });
  ipcMain.handle('poke:pkapp:explorador', async () => {
    const out = [];
    for (const a of accounts()) { const x = await ponte(a.id, 'explorador'), r = resumos.get(a.id); if (x) out.push({ conta: (r && r.r && r.r.nick) || a.name, ...x }); }
    return out;
  });
  // ---------- 📗 livro de mercado: compras e vendas de pokémon de cada conta, guardadas também em arquivo ----------
  // userData/pkapp-livro/<conta>.json — se o jogo perder o localStorage, o app devolve o livro para a conta.
  const dirLivro = () => path.join(app.getPath('userData'), 'pkapp-livro');
  const chaveL = (x) => `${x.pid}|${Math.round((x.em || 0) / 60000)}`;
  const lerLivroArq = (id) => { try { const j = JSON.parse(fs.readFileSync(path.join(dirLivro(), `${String(id).replace(/[^\w-]/g, '_')}.json`), 'utf8')); return Array.isArray(j) ? j : []; } catch { return []; } };
  const livroEm = new Map();
  async function sincronizarLivro(id, forcar) {
    if (!forcar && Date.now() - (livroEm.get(id) || 0) < 5 * 60_000) return lerLivroArq(id);
    livroEm.set(id, Date.now());
    const vivo = await ponte(id, 'livro'); if (!Array.isArray(vivo)) return lerLivroArq(id);
    const arqv = lerLivroArq(id), m = new Map();
    for (const x of arqv) m.set(chaveL(x), x);
    for (const x of vivo) { const k = chaveL(x), y = m.get(k); if (!y || x.venda || !y.venda) m.set(k, x); }   // a anotação com venda vence
    const tudo = [...m.values()].sort((a, z) => z.em - a.em).slice(0, 5000);
    const vm = new Map(vivo.map((x) => [chaveL(x), x])), faltam = tudo.filter((x) => { const v = vm.get(chaveL(x)); return !v || (x.venda && !v.venda); });
    if (faltam.length) await ponte(id, 'livroImportar', faltam.slice(0, 3000));
    try { fs.mkdirSync(dirLivro(), { recursive: true }); fs.writeFileSync(path.join(dirLivro(), `${String(id).replace(/[^\w-]/g, '_')}.json`), JSON.stringify(tudo)); } catch {}
    return tudo;
  }
  // 🪞 painel antigo espelhado no Painel do app (5.70): HTML de uma aba e os cliques/mudanças devolvidos à conta
  ipcMain.handle('poke:pkapp:espelho', async (_e, id, aba) => ponte(id, 'painelEspelho', aba));
  ipcMain.handle('poke:pkapp:estudoEsp', async (_e, id) => ponte(id, 'estudoEspecies'));
  ipcMain.handle('poke:pkapp:bossTodas', async () => {
    const out = [];
    for (const [id] of views) { const r = await ponte(id, 'bossResumo'); out.push({ id, nome: resumos.get(id)?.r?.nick || id, r }); }
    return out;
  });
  // 🏠 7.48 o que está nas casas e por quanto vender, em todas as contas
  ipcMain.handle('poke:pkapp:paraVender', async () => {
    const out = [];
    for (const [id] of views) { const r = await ponte(id, 'analiseCasas'); out.push({ id, nome: resumos.get(id)?.r?.nick || id, r }); }
    return out;
  });
  // 💼 6.39 patrimônio de todas as contas (pedido do jogador: quanto tenho em Gemas se vender tudo)
  ipcMain.handle('poke:pkapp:patrimonio', async () => {
    const out = [];
    for (const [id] of views) { const r = await ponte(id, 'patrimonio'); out.push({ id, nome: resumos.get(id)?.r?.nick || id, r }); }
    return out;
  });
  // ⏱️ 7.30 lucro por hora de cada fonte, nas contas abertas
  ipcMain.handle('poke:pkapp:lucroFontes', async (_e, dias) => {
    const out = [];
    for (const [id] of views) { const r = await ponte(id, 'lucroFontes', dias === 1 ? 1 : 7); out.push({ id, nome: resumos.get(id)?.r?.nick || id, r }); }
    return out;
  });
  ipcMain.handle('poke:pkapp:relBoss', async (_e, id, iniciar) => ponte(id, iniciar ? 'relatorioBoss' : 'relatorioBossUltimo'));
  ipcMain.handle('poke:pkapp:espelhoEvento', async (_e, id, aba, pkx, tipo, valor, confirmado) => ponte(id, 'painelEvento', aba, pkx, tipo, valor, !!confirmado));
  ipcMain.handle('poke:pkapp:espelhoCss', async (_e, id) => ponte(id, 'painelCss'));
  ipcMain.handle('poke:pkapp:livroColecao', async (_e, id) => { const n = await ponte(id, 'livroDaColecao'); await sincronizarLivro(id, true); return typeof n === 'number' ? n : null; });
  ipcMain.handle('poke:pkapp:livro', async (_e, id) => {
    const out = [];
    for (const a of accounts()) { if (id && a.id !== id) continue; const L = await sincronizarLivro(a.id, true), x = resumos.get(a.id); for (const d of L || []) out.push({ conta: (x && x.r && x.r.nick) || a.name, contaId: a.id, ...d }); }
    return out.sort((a, z) => z.em - a.em);
  });
  ipcMain.handle('poke:pkapp:decisoes', async (_e, cat) => {
    const out = [];
    for (const a of accounts()) { const L = await ponte(a.id, 'decisoes', cat || null), x = resumos.get(a.id); for (const d of L || []) out.push({ conta: (x && x.r && x.r.nick) || a.name, ...d }); }
    return out.sort((a, z) => z.em - a.em).slice(0, 600);
  });

  async function tick() {
    for (const a of accounts()) { const r = await lerConta(a.id); if (r) { avisar(a.id, r); avisarParecer(a.id, r); await aplicarPainel(a.id, r); await manterLigado(a.id, r); try { await sincronizarLivro(a.id); } catch {} } }
    try { await avisarPrecos(); } catch (err) { console.error('[pkapp] preços', err); }
    await avisarIrmas();
    await aplicarPapeis();
    try { await sincronizarBase(); } catch {}
    send('pkapp:estado', estado());
  }
  // 🗼 6.98: conta subindo a Torre Eterna (leitura dos últimos 3 min) — reabrir ou atualizar agora derrubaria a conexão no meio da subida
  const naTorre = (id) => [...resumos.entries()].some(([i, x]) => (id == null || i === id) && x.r && x.r.torre && Date.now() - x.em < 3 * 60_000);
  return { tick, naTorre };
};
