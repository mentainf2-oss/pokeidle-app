// Idleterino — contas do PokeIdle.
// Cada conta é uma página do jogo (pokeidle.io/app) com sessão própria ("persist:poke-<id>"), num
// WebContentsView. Só a conta aberta na tela é desenhada; as outras seguem conectadas e caçando
// sem aparecer (o jogo precisa da página ligada: a caça roda no servidor, mas pelo socket dela).
//
// Modo de tela por conta, escolha do usuário (as mesmas opções do jogo, gravadas nas preferências
// do próprio jogo antes de a página carregar): Cena ligada, Otimizado, Economia ou ULTRA Economia.
// Medido em 05/11/2026: ULTRA usa ~30% menos memória e quase nada de CPU.
//
// Regra do jogo: no máximo 4 contas por pessoa (identificadas por IP). O app trava em 4 e nunca
// oferece forma de burlar isso.
const { BrowserWindow, WebContentsView, ipcMain, session, app } = require('electron');
const path = require('path');
const fs = require('fs');

const GAME = 'https://pokeidle.io/app';
const MAX_ACCOUNTS = 4;   // regra do PokeIdle: até 4 contas por pessoa
const MAX_WINDOWS = 8;    // contas de outros sites também cabem, mas o total fica em 8 para não pesar
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const isPokeIdle = (url) => /(^|\.)pokeidle\.io$/.test(hostOf(url));
const urlOf = (a) => a.url || GAME;
const MODES = {
  cena: { 'cfg-otimizado': '0', 'cfg-economia': '0', 'cfg-ultra': '0' },
  otimizado: { 'cfg-otimizado': '1', 'cfg-economia': '0', 'cfg-ultra': '0' },
  economia: { 'cfg-otimizado': '0', 'cfg-economia': '1', 'cfg-ultra': '0' },
  ultra: { 'cfg-otimizado': '0', 'cfg-economia': '0', 'cfg-ultra': '1' },
};
const READ_MS = 30 * 1000;

// Identificação por endereço: o login do Google só aceita a identificação original do app (com
// "Electron"); o Cloudflare do jogo (verificação "Confirme que é humano") desconfia dela e falha.
// Então: páginas do Google com a original; o jogo e o resto como o Chrome que o app é.
const GOOGLE_LOGIN = /(^|\.)(google\.com|google\.[a-z.]{2,6}|youtube\.com|gstatic\.com|googleusercontent\.com)$/;
const wantsOriginalUA = (url) => GOOGLE_LOGIN.test(hostOf(url));
const sessionsWithUA = new WeakSet();

// Só o jogo e as páginas de login que ele usa abrem nas sessões das contas.
// twitch.tv e kick.com: o jogo leva para o login delas ao vincular o Bônus Twitch/Kick da conta.
// accounts.youtube.com (07/12/2026, vídeo do Francisco: Google aceitava a senha e o jogo voltava para o login): depois da
// senha o Google passa por accounts.youtube.com/accounts/SetSID antes de voltar ao jogo; bloqueado, o "Avançar" não fazia
// nada e atualizar a página repetia o mesmo bloqueio. (accounts.blogger.com: a mesma etapa, em algumas contas.)
const TRUSTED = ['pokeidle.io', 'challenges.cloudflare.com', 'google.com', 'accounts.google.com', 'accounts.youtube.com', 'accounts.blogger.com', 'discord.com', 'twitch.tv', 'kick.com'];
// Depois da senha, o Google passa pelo domínio do país (accounts.google.com.br): sem isso o login com Google travava
// no "Avançar" (relato com vídeo na Twitch, 03/12/2026; a regra das contas do jogo tinha o mesmo buraco).
const GOOGLE_CONTA = /(^|\.)google\.(com?\.)?[a-z]{2,3}$|(^|\.)(gstatic\.com|googleusercontent\.com)$/;
function isTrustedUrl(url) {
  if (url === 'about:blank') return true;
  try {
    const { protocol, hostname } = new URL(url);
    // 10/12/2026 (o jogador: "não consigo logar com o Google nas duas contas que estão fora, fica voltando para a tela de login"):
    // quando o Google pede a senha de novo, no fim ele passa por accounts.youtube.com e pelo google.com.br para gravar o login —
    // essas páginas eram bloqueadas aqui, o login do Google não gravava e voltava para o começo. Agora todo domínio do Google vale.
    return protocol === 'https:' && (TRUSTED.some((d) => hostname === d || hostname.endsWith(`.${d}`)) || GOOGLE_LOGIN.test(hostname) || GOOGLE_CONTA.test(hostname));
  } catch { return false; }
}

// O que a tela pede para ler de cada conta (só leitura, nada é clicado).
const READ_SCRIPT = `(() => {
  const q = (s) => document.querySelector(s);
  const txt = (s) => { const e = q(s); return e ? e.textContent.trim().replace(/\\s+/g, ' ') : null; };
  const app = q('#app');
  const ultra = document.documentElement.classList.contains('modo-ultra');
  const T = (() => { try { return window.__idleterinoMercado && window.__idleterinoMercado.treinador ? window.__idleterinoMercado.treinador() : null; } catch { return null; } })();
  const T_ok = !!(T && T.nick && Date.now() - T.at < 5 * 60 * 1000);
  const nf = (x) => Number(x || 0).toLocaleString('pt-BR');
  const domNick = txt('#tr-nick');
  const nickV = domNick && domNick !== '—' ? domNick : (T_ok ? T.nick : domNick);
  const temTela = domNick && domNick !== '—';
  const logged = (!!app && !app.classList.contains('hidden')) || (ultra && T_ok);
  const ativos = [...document.querySelectorAll('#tr-ativos .tr-ativo')].map((e) => ({
    kind: e.classList.contains('twitch') ? 'twitch' : e.classList.contains('kick') ? 'kick' : e.classList.contains('vip') ? 'vip'
      : e.classList.contains('passe-vip') ? 'passe' : e.classList.contains('guild-boost') ? 'guild' : 'item',
    text: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60), title: (e.title || '').slice(0, 200),
    end: Number(e.dataset.twFim || e.dataset.kkFim) || null,
  }));
  const autos = ['auto-ball-captura', 'auto-ball-sem-parar', 'auto-revive', 'auto-potion', 'auto-voltar-hunt']
    .map((id) => { const c = q('#' + id); return c ? { id, on: !!c.checked } : null; }).filter(Boolean);
  return {
    temSessao: (() => { try { const x = JSON.parse(localStorage.getItem('sessao') || 'null'); return !!(x && x.token); } catch { return false; } })(),
    logged, nick: nickV, level: temTela ? txt('#tr-level') : (T_ok ? String(T.level) : txt('#tr-level')), gold: temTela ? txt('#tr-gold') : (T_ok ? nf(T.gold) : txt('#tr-gold')), gems: txt('#tr-gemas'), diamonds: txt('#tr-diamantes'),
    xp: temTela ? txt('#tr-xp-txt') : (T_ok ? nf(T.dentro) + ' / ' + nf(T.faixa) + ' xp' : txt('#tr-xp-txt')), ultraFonte: !temTela && T_ok, guildTag: T && T.guildTag ? T.guildTag : null, guild: txt('#tr-guild'), xpH: txt('#sessao-xp-treinador-h'), where: txt('#eco-onde'), ativos, autos,
    autoCount: txt('#auto-cnt'),
    // O placar da sessão que o próprio jogo grava (o mesmo do painel do modo Economia).
    sess: (() => { try { const n = nickV && nickV !== '—' ? nickV : null; const o = n && JSON.parse(localStorage.getItem('sessao-hunt:' + n.toLowerCase()) || 'null');
      return o && o.ms > 0 ? { ms: o.ms, xpTreinador: +o.xpTreinador || 0, xpPokemon: +o.xpPokemon || 0, gold: +o.gold || 0, abates: +o.abates || 0, capturas: +o.capturas || 0, shVistos: +o.shiniesVistos || 0, shCapt: +o.shinies || 0, lucroH: txt('#sessao-lucro-h') } : null; } catch { return null; } })(),
    voto: (() => { try { return window.__idleterinoMercado && window.__idleterinoMercado.voto ? window.__idleterinoMercado.voto() : null; } catch { return null; } })(),
    evento: (() => { const f = q('#evento-faixa'); return f && !f.classList.contains('hidden') ? { texto: txt('#evento-texto'), tempo: txt('#evento-tempo') } : null; })(),
    bonusXp: (() => { try { return window.__idleterinoMercado ? window.__idleterinoMercado.bonusXp() : null; } catch { return null; } })(),
    hunts: (() => { try { return window.__idleterinoMercado ? window.__idleterinoMercado.hunts() : null; } catch { return null; } })(),
    canais: (() => { try { return window.__idleterinoMercado ? window.__idleterinoMercado.canais() : null; } catch { return null; } })(),
    quedas: (() => { try { return window.__idleterinoMercado && window.__idleterinoMercado.quedas ? window.__idleterinoMercado.quedas() : []; } catch { return []; } })(),
    shiny: (() => { try { return window.__idleterinoMercado && window.__idleterinoMercado.shinyInfo ? window.__idleterinoMercado.shinyInfo() : null; } catch { return null; } })(),
    mercado: (() => { try { const r = window.__idleterinoMercado && window.__idleterinoMercado.ler(); if (!r) return null;
      const out = {};
      if (r.meus) out.meus = { at: r.meus.at, linhas: (r.meus.m.linhas || []).slice(0, 40).map((a) => ({ id: a.id, pk: a.pokemonId != null ? a.pokemonId : (a.ficha && a.ficha.id != null ? a.ficha.id : null), tipo: a.tipo, nome: (a.ficha && (a.ficha.nome || (a.ficha.casaId ? 'Casa' : a.ficha.caixaId ? 'Caixa' : ''))) || a.nome || '—', level: a.ficha && a.ficha.level, shiny: !!(a.ficha && a.ficha.shiny), qtd: a.qtd || 1, preco: a.preco, moeda: a.moeda, retidoAte: a.compravelEm || 0, sp: a.ficha && a.ficha.speciesId, iv: a.ficha && a.ficha.ivs ? Object.values(a.ficha.ivs).reduce((t, x) => t + (Number(x) || 0), 0) : 0, q: a.ficha && (a.ficha.quality != null ? a.ficha.quality : a.ficha.qualidade), pot: a.ficha && a.ficha.potencia, ivs: (a.ficha && a.ficha.ivs) || null, refino: (a.ficha && a.ficha.refino) || null, aoe: !!(a.ficha && (a.ficha.tmAoe === true || a.ficha.tmAoe === 1)), favoritos: a.favoritos })) };
      const hist = (m) => (m.linhas || []).slice(0, 30).map((l) => ({ em: l.em, tipo: l.tipo, descricao: l.descricao, shiny: !!(l.ficha && l.ficha.shiny), bruto: l.bruto, moeda: l.moeda, vendedor: l.vendedor, comprador: l.comprador }));
      if (r.historico) out.vendas = { at: r.historico.at, linhas: hist(r.historico.m) };
      const g = Object.keys(r).filter((k) => k.indexOf('historicoGlobal:') === 0).map((k) => r[k]);
      if (g.length) out.global = { at: Math.max(...g.map((x) => x.at)), linhas: g.flatMap((x) => hist(x.m)) };
      return out; } catch { return null; } })(),
    mode: document.documentElement.classList.contains('modo-ultra') ? 'ultra'
      : localStorage.getItem('cfg-economia') === '1' ? 'economia' : localStorage.getItem('cfg-otimizado') === '1' ? 'otimizado' : 'cena',
  };
})()`;

module.exports = function createPokeIdle(ctx) {
  const configPath = () => path.join(app.getPath('userData'), 'pokeidle.json');
  // optimizeMb (Otimizar ao pesar) DESLIGADO de fábrica (o dono, 29/11/2026: "isso tá trazendo comentários de desinformação,
  // 'tá dando reload toda hora'"): quem quiser liga nos Ajustes.
  const DEFAULT = { accounts: [], selected: null, autoBackgroundUltra: true, autoFreezeMin: 0, optimizeEvery: 0, optimizeMb: 0, otimizarAuto: true };
  let config = { ...DEFAULT };
  // Lê o arquivo DENTRO do mesmo objeto: quem recebeu `config` antes do start() (o Trader) continua apontando para ele.
  // (Antes trocava o objeto, e o Trader ficava gravando num objeto que nunca ia para o disco: tudo voltava ao abrir.)
  const loadConfig = () => {
    try {
      const novo = { ...DEFAULT, ...JSON.parse(fs.readFileSync(configPath(), 'utf8')) };
      // Quem veio da 0.3.59–0.3.63 com o 900 MB que vinha de fábrica passa para desligado (uma vez só). Quem escolheu outro
      // limite de propósito (700, 1,2 GB, 1,5 GB) continua com ele.
      if (!novo.otimPesarV2) { if (Number(novo.optimizeMb) === 900) novo.optimizeMb = 0; novo.otimPesarV2 = true; }
      // 0.3.91 (14/12/2026, o dono: "faça o que for melhor pro app"): uma vez para todo mundo, ULTRA automático no fundo e o
      // Otimizar sozinho novo ligados; o Congelar ALTs sozinho sai (só congelava conta que já não era desenhada).
      if (!novo.leveV3) novo.leveV3 = true;   // PokeIdle App: mantém os modos que o jogador escolheu (o Idleterino ligava o ULTRA no fundo de todas)
      for (const k of Object.keys(config)) delete config[k];
      Object.assign(config, novo);
    } catch {}
  };
  const saveConfig = () => fs.writeFileSync(configPath(), JSON.stringify(config, null, 2));

  let mainWin = null;
  const views = new Map();   // id -> WebContentsView
  const info = new Map();    // id -> última leitura
  const frozen = new Map();  // id -> imagem (dataURL) da tela congelada
  let visible = false;       // a página PokeIdle está aberta na tela?
  let bounds = null;         // área onde a conta aparece (vem da tela)
  let lastSeen = new Map();  // id -> quando foi vista pela última vez (para congelar sozinho)

  const send = (ch, p) => ctx.send(`poke:${ch}`, p);
  const partitionOf = (id) => `persist:poke-${id}`;
  const account = (id) => config.accounts.find((a) => a.id === id);

  // Modo que vale agora para a conta: o escolhido, ou ULTRA quando ela está no fundo (se a pessoa ligou isso).
  // Contas na tela: só a escolhida, ou várias lado a lado ("Ver juntas": a tela manda um retângulo por conta).
  let tiles = null; // { id: {x,y,width,height} } no modo juntas
  const isShown = (id) => visible && (tiles ? !!tiles[id] : config.selected === id);
  function effectiveMode(a) {
    const inFront = isShown(a.id);
    // A conta principal com o Trader (ele, o Auto hunt e os sorteios rodam nela) fica SEMPRE no modo dela: ir ao ULTRA
    // no fundo recarregava o jogo a cada troca de aba do app — e o "Ver no Market" do Trader perdia o anúncio
    // (vídeo de um usuário, 19/11/2026).
    let comTrader = false; try { comTrader = !!trader && a.id === mainAccId(); } catch {} // (o Trader carrega depois)
    const falta = esperaUltra(a.id);
    if (!inFront && config.autoBackgroundUltra && !comTrader && falta === 0) return 'ultra';
    return a.mode;
  }
  // ⏳ ESPERA DE 2 MIN ANTES DO ULTRA NO FUNDO (10/12/2026, ideia do estudo do Hubzy): ir ao ULTRA recarregava o jogo. Quem
  // alterna entre contas rápido recarregava a cada troca. Agora a conta que SAI da tela espera 2 min no modo dela; se
  // voltar antes, nada recarrega. Conta que nunca esteve na tela desde que o app abriu vai direto (como antes).
  const ULTRA_ESPERA_MS = 2 * 60 * 1000;
  const saiuDaFrente = new Map(); // id -> quando saiu da tela
  const naFrente = new Set();
  const ultraTimer = new Map();
  function esperaUltra(id) {
    if (isShown(id)) {
      naFrente.add(id); saiuDaFrente.delete(id);
      const t = ultraTimer.get(id); if (t) { clearTimeout(t); ultraTimer.delete(id); }
      return 0;
    }
    if (naFrente.has(id)) { naFrente.delete(id); saiuDaFrente.set(id, Date.now()); }
    const s0 = saiuDaFrente.get(id);
    return s0 ? Math.max(0, s0 + ULTRA_ESPERA_MS - Date.now()) : 0;
  }

  // Grava as preferências do jogo e recarrega quando elas não batem com o modo pedido. SAIR do ULTRA não recarrega
  // mais: o jogo troca na hora pelo botão "Sair do ULTRA" dele (as outras chaves já gravadas valem na mesma hora).
  // A conta está no meio de um login (Google, Discord ou a volta /auth do jogo): nada automático mexe nela.
  // 04/12/2026 (vídeo do PaNaCa: "Avançar" do Google não respondia): os modos gravavam as configurações do jogo NA PÁGINA
  // DO GOOGLE e a recarregavam, e o otimizar/limite de memória podiam reabrir a conta no jogo no meio do login.
  function emLogin(id) {
    const v = views.get(id);
    if (!v || v.webContents.isDestroyed()) return false;
    let u; try { u = new URL(v.webContents.getURL()); } catch { return false; }
    if (!/^https?:$/.test(u.protocol)) return false;
    return !isPokeIdle(u.href) || /^\/auth(\/|$)/i.test(u.pathname);
  }

  async function applyMode(id) {
    const a = account(id); const v = views.get(id);
    if (!a || !v || v.webContents.isDestroyed() || !isPokeIdle(urlOf(a)) || emLogin(id)) return;
    // 6.84: logo depois da volta do login (Google/Discord) o jogo está trocando o login por uma sessão — recarregar agora perde o login.
    if (Date.now() - (v.webContents.__authAt || 0) < 30_000) { setTimeout(() => applyMode(id), 31_000); return; }
    const want = MODES[effectiveMode(a)] || MODES.cena;
    // Ainda na espera do ULTRA no fundo: volta aqui quando os 2 min acabarem.
    if (config.autoBackgroundUltra && !isShown(id)) {
      const falta = esperaUltra(id);
      if (falta > 0 && !ultraTimer.has(id)) ultraTimer.set(id, setTimeout(() => { ultraTimer.delete(id); applyMode(id); }, falta + 500));
    }
    const r = await v.webContents.executeJavaScript(`(() => { const p = ${JSON.stringify(want)}; let c = false;
      const eraUltra = localStorage.getItem('cfg-ultra') === '1';
      for (const k in p) if (localStorage.getItem(k) !== p[k]) { localStorage.setItem(k, p[k]); c = true; }
      if (!c) return 'igual';
      // Só o ULTRA mudou, de ligado para desligado, com o jogo já aberto: o botão dele faz a troca sem recarregar.
      const sair = document.getElementById('ultra-sair');
      if (eraUltra && p['cfg-ultra'] === '0' && sair && document.documentElement.classList.contains('modo-ultra')) {
        document.documentElement.classList.toggle('modo-economia', p['cfg-economia'] === '1');
        sair.click();
        return 'aovivo';
      }
      // 23/12/2026 (Fujin: "qualquer coisinha trava alguma conta e fica 1 min off"): ENTRAR no ULTRA também não recarrega mais.
      // O interruptor do ULTRA nas Configurações do jogo troca na hora, sem derrubar a conexão. Se não der (conta ainda
      // entrando, ou o jogo mudou a tela), recarrega como antes.
      const app = document.getElementById('app'), abrir = document.getElementById('btn-config');
      if (!eraUltra && p['cfg-ultra'] === '1' && abrir && app && !app.classList.contains('hidden')) {
        try {
          localStorage.setItem('cfg-ultra', '0'); // quem liga é o botão do jogo
          document.documentElement.classList.remove('modo-economia');
          abrir.click();
          const bt = document.querySelector('#cfg-corpo #cfg-ultra');
          if (bt) bt.click();
        } catch {}
        localStorage.setItem('cfg-ultra', '1');
        if (document.documentElement.classList.contains('modo-ultra')) return 'aovivo';
      }
      return 'recarregar'; })()`).catch(() => 'igual');
    if (r === 'recarregar') { if (ctx.log) ctx.log(`conta ${config.accounts.indexOf(a) + 1} recarregada para trocar de modo`); v.webContents.reload(); }
  }

  const navTrail = new Map();   // conta -> últimas páginas (diagnóstico do login)
  const anotarTrilha = (id, tipo, url, extra = '', ua = '') => {
    let t = String(url || '');
    try { const u = new URL(t); const q = [...u.searchParams.entries()].map(([k, x]) => (/^(code|state|token|scope|authuser|prompt|hd|session|sid|nonce|access_token|id_token|ida|d)$/i.test(k) ? k : `${k}=${String(x).slice(0, 60)}`)).join('&'); t = `${u.hostname}${u.pathname}${q ? `?${q}` : ''}`; } catch {}
    const L = navTrail.get(id) || []; L.push({ t: Date.now(), tipo, url: t.slice(0, 160), extra: String(extra).slice(0, 80), ua }); while (L.length > 14) L.shift(); navTrail.set(id, L);
  };
  let loginAberto = null;
  function abrirLoginGoogle(id, contaWc, url) {
    if (loginAberto && !loginAberto.isDestroyed()) { loginAberto.focus(); return; }
    const pop = new BrowserWindow({ width: 520, height: 720, autoHideMenuBar: true, title: 'Login com Google', webPreferences: { session: contaWc.session, sandbox: true, contextIsolation: true } });
    loginAberto = pop;
    const w = pop.webContents; w.__loginPopup = true;
    w.setUserAgent(ctx.originalUA);
    let fim = false;
    const terminar = (motivo) => {
      if (fim) return; fim = true;
      anotarTrilha(id, 'login', '', motivo, 'P');
      if (!pop.isDestroyed()) pop.close();
      const a = account(id);
      if (!contaWc.isDestroyed() && a) contaWc.loadURL(urlOf(a));
    };
    w.on('did-start-navigation', (_e, u, _i, main) => { if (main) anotarTrilha(id, 'janela vai', u, '', 'P'); });
    w.on('did-redirect-navigation', (_e, u, _i, main) => { if (main) anotarTrilha(id, 'janela redir', u, '', 'P'); });
    w.on('did-fail-load', (_e, code, desc, u, main) => { if (main) anotarTrilha(id, 'janela falhou', u, `${code} ${desc}`, 'P'); });
    w.on('did-navigate', (_e, u, code) => {
      anotarTrilha(id, 'janela abriu', u, code, 'P');
      let p = ''; try { p = new URL(u).pathname; } catch {}
      if (!isPokeIdle(u) || /^\/auth(\/|$)/i.test(p)) return;
      // Voltou ao jogo: espera o jogo gravar a sessão (até 40 s) e só então fecha a janela e abre a conta.
      const t0 = Date.now();
      const olhar = async () => {
        if (fim || w.isDestroyed()) return;
        const ok = await w.executeJavaScript(`(() => { try { const x = JSON.parse(localStorage.getItem('sessao') || 'null'); return !!(x && x.token); } catch { return false; } })()`).catch(() => false);
        if (ok) return terminar('sessão gravada');
        if (Date.now() - t0 > 40_000) return terminar('sem sessão em 40 s');
        setTimeout(olhar, 1000);
      };
      setTimeout(olhar, 1500);
    });
    pop.on('closed', () => { if (loginAberto === pop) loginAberto = null; if (!fim) { fim = true; anotarTrilha(id, 'login', '', 'janela fechada', 'P'); const a = account(id); if (!contaWc.isDestroyed() && a) contaWc.loadURL(urlOf(a)); } });
    anotarTrilha(id, 'login', url, 'janela do Google aberta', 'P');
    pop.loadURL(url);
  }
  function followUA(wc) {
    if (!ctx.originalUA || wc.__idleUA) return;
    wc.__idleUA = true;
    const plain = app.userAgentFallback;
    // Troca só antes de a navegação começar (trocar no meio de um redirecionamento cancela a
    // navegação). O botão "Login com Google" do jogo vai para /auth/google, que redireciona ao Google.
    const toGoogle = (url) => wantsOriginalUA(url) || /^\/auth\/google/i.test((() => { try { return new URL(url).pathname; } catch { return ''; } })());
    const set = (want) => { if (!wc.isDestroyed() && wc.getUserAgent() !== want) wc.setUserAgent(want); };
    wc.on('will-navigate', (e, url) => {
      if (wc.__loginPopup || !toGoogle(url) || wc.getUserAgent() === ctx.originalUA) return;
      // 6.85: o login com Google vai numa JANELA SEPARADA da mesma conta (mesma sessão), com a identificação do Google do começo
      // ao fim; a página da conta não é tocada. Na volta, quando o jogo grava a sessão, a janela fecha e a conta abre o jogo.
      // (10/12: na página da própria conta, a volta do Google era cortada no meio — "falhou -3" em /app — e a sessão se perdia.)
      const id = [...views].find(([, v]) => v.webContents === wc)?.[0];
      if (id && isPokeIdle(url)) { e.preventDefault(); abrirLoginGoogle(id, wc, url); return; }
      // Segura a navegação, troca a identificação e abre o mesmo endereço já com ela.
      e.preventDefault();
      set(ctx.originalUA);
      wc.loadURL(url);
    });
    // Voltou do Google para o jogo: as próximas cargas (e o Cloudflare) já vão como Chrome comum.
    // 10/12/2026 (o jogador: "a segunda conta fica no loop infinito de login com o Google"): a página que volta do Google já
    // carregou com a identificação do Google, e a verificação "Confirme que é humano" do jogo (Cloudflare) falha nela — o login
    // (Google ou senha) é recusado e a tela volta. Voltou ao jogo com a identificação errada: troca e recarrega uma vez.
    let recarregou = 0;
    wc.on('did-navigate', (_e, url) => {
      if (wc.__loginPopup || toGoogle(url)) return;
      const errada = wc.getUserAgent() !== plain;
      set(plain);
      // 6.84: NUNCA logo depois da volta do Google — o jogo troca o login por uma sessão nos primeiros segundos de /app, e
      // recarregar no meio (a trilha de 10/12 mostrou "falhou -3" em /app) perdia a sessão: a conta voltava ao login para sempre.
      // Espera 30 s; se aí ainda não houver sessão, recarrega (a verificação do Cloudflare passa com a identificação do jogo).
      if (errada && isPokeIdle(url) && Date.now() - recarregou > 10_000) {
        recarregou = Date.now();
        setTimeout(async () => {
          if (wc.isDestroyed()) return;
          const temSessao = await wc.executeJavaScript(`(() => { try { const x = JSON.parse(localStorage.getItem('sessao') || 'null'); return !!(x && x.token); } catch { return false; } })()`).catch(() => true);
          if (!temSessao && !wc.isDestroyed()) wc.reload();
        }, 30_000);
      }
    });
    set(toGoogle(wc.getURL()) ? ctx.originalUA : plain);
  }
  app.on('web-contents-created', (_e, wc) => {
    const p = config && config.accounts.map((a) => session.fromPartition(partitionOf(a.id)));
    if (p && p.includes(wc.session)) followUA(wc);
  });

  // Zoom de cada conta: menos zoom = o jogo cabe mais coisa (layout largo, com a busca do mercado).
  const ZMIN = 0.5, ZMAX = 1.5;
  function applyZoom(id) { const a = account(id); const v = views.get(id); if (a && v && !v.webContents.isDestroyed()) v.webContents.setZoomFactor(a.zoom || 1); }
  function setZoom(id, z) {
    const a = account(id); if (!a) return;
    a.zoom = Math.round(Math.min(ZMAX, Math.max(ZMIN, Number(z) || 1)) * 100) / 100;
    saveConfig(); applyZoom(id);
  }

  function createView(a) {
    const ses = session.fromPartition(partitionOf(a.id));
    // Identificação original do app, sem mexer: o login com Google (Gmail) funciona assim, como no
    // teste de 05/11/2026; tirar o "Electron" fazia o Google recusar o login.
    if (ctx.originalUA && !sessionsWithUA.has(ses)) {
      sessionsWithUA.add(ses);
      const plain = app.userAgentFallback; // já sem o "Electron" (main.js)
      // Cabeçalho de cada pedido conforme o site de destino.
      ses.webRequest.onBeforeSendHeaders((d, cb) => {
        const h = d.requestHeaders;
        const key = Object.keys(h).find((k) => k.toLowerCase() === 'user-agent') || 'User-Agent';
        h[key] = wantsOriginalUA(d.url) ? ctx.originalUA : plain;
        cb({ requestHeaders: h });
      });
    }
    // Sem a janela "Segurança do Windows — chave de acesso" no login com Google (igual à Twitch e à Kick).
    if (!ses.__semChave) { ses.__semChave = true; try { ses.registerPreloadScript({ type: 'frame', id: 'sem-chave-de-acesso', filePath: path.join(__dirname, 'platforms', 'sem-chave-de-acesso.js') }); } catch {} }
    const ALLOWED = new Set(['clipboard-sanitized-write', 'notifications', 'fullscreen']);
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(ALLOWED.has(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => ALLOWED.has(perm));
    // Câmera, microfone, USB, Bluetooth, serial e HID: nunca.
    ses.setDevicePermissionHandler(() => false);
    const gameHost = hostOf(urlOf(a));
    ctx.registerTrust(partitionOf(a.id), (url) => isTrustedUrl(url) || hostOf(url) === gameHost || hostOf(url).endsWith(`.${gameHost}`));
    const v = new WebContentsView({ webPreferences: { partition: partitionOf(a.id), preload: path.join(__dirname, fs.existsSync(path.join(__dirname, 'poke-preload.gerado.js')) ? 'poke-preload.gerado.js' : 'poke-preload.js'), backgroundThrottling: false, spellcheck: false } });
    v.setBackgroundColor('#090a0f');
    followUA(v.webContents);
    // 10/12/2026 (login com Google em loop): guarda as últimas páginas por onde a conta passou (sem os códigos do login) para
    // mostrar na faixa da conta enquanto ela está fora do jogo — é o que diz em que passo o login volta.
    const trilha = (tipo, url, extra = '') => anotarTrilha(a.id, tipo, url, extra, v.webContents.getUserAgent().includes('Electron') ? 'G' : 'J');
    const marcaAuth = (url) => { try { const u = new URL(url); if (isPokeIdle(url) && /^\/auth(\/|$)/i.test(u.pathname)) v.webContents.__authAt = Date.now(); } catch {} };
    v.webContents.on('did-start-navigation', (_e, url, _inPage, main) => { if (main) { marcaAuth(url); trilha('vai', url); } });
    v.webContents.on('did-redirect-navigation', (_e, url, _inPage, main) => { if (main) { marcaAuth(url); trilha('redir', url); } });
    v.webContents.on('did-navigate', (_e, url, code) => trilha('abriu', url, code));
    v.webContents.on('did-fail-load', (_e, code, desc, url, main) => { if (main) trilha('falhou', url, `${code} ${desc}`); });
    v.webContents.setAudioMuted(!!a.muted);
    v.webContents.on('console-message', (e) => { if (e.level === 'error' && !/Content Security Policy/.test(e.message || '') && !(info.get(a.id) || {}).logged) erroPagina.set(a.id, String(e.message || '').replace(/[\w-]{24,}/g, '…').replace(/\s+/g, ' ').slice(0, 160)); });
    v.webContents.on('did-finish-load', () => { applyZoom(a.id); applyMode(a.id); setTimeout(() => readOne(a.id), 4000); setTimeout(() => mandarPainelCfg(a.id), 2000); });
    // Ctrl + rodinha do mouse dentro do jogo também muda o zoom (e fica salvo na conta).
    v.webContents.on('zoom-changed', (_e, dir) => { setZoom(a.id, (account(a.id) || {}).zoom + (dir === 'in' ? 0.1 : -0.1)); send('status', snapshot()); });
    // Caiu ou não carregou: tenta de novo sozinho (a conta precisa ficar conectada).
    const retry = () => setTimeout(() => { if (views.get(a.id) === v && !v.webContents.isDestroyed() && !emLogin(a.id)) v.webContents.loadURL(urlOf(a)); }, 20 * 1000);
    // 7.34 (26/12: a HRNF ficou preta 3 vezes em 20 min, uns 25 s cada): guarda o motivo no histórico da conta e volta em 3 s; se cair de novo em 5 min, espera os 20 s.
    let caiuEm = 0;
    v.webContents.on('render-process-gone', (_e, d) => {
      if (views.get(a.id) !== v) return;   // foi o próprio app que fechou para reabrir
      const ag = Date.now(), seguida = ag - caiuEm < 5 * 60 * 1000; caiuEm = ag;
      const L = optLog.get(a.id) || []; L.unshift({ t: ag, mb: null, motivo: `a tela do jogo caiu (${(d && d.reason) || '?'})` }); optLog.set(a.id, L.slice(0, 5));
      if (seguida) return retry();
      setTimeout(() => { if (views.get(a.id) === v && !v.webContents.isDestroyed() && !emLogin(a.id)) v.webContents.loadURL(urlOf(a)); }, 3000);
    });
    v.webContents.on('did-fail-load', (_e, code, _d, _u, main) => { if (main && code !== -3) retry(); });
    // Página travada (congelou): se em 15 s não voltar a responder, abre a conta de novo num processo
    // novo — o mesmo que fechar e abrir o app, sem perder o login.
    let travadaTimer = null;
    v.webContents.on('unresponsive', () => {
      travadas.add(a.id);
      clearTimeout(travadaTimer);
      travadaTimer = setTimeout(() => { if (views.get(a.id) === v && !v.webContents.isDestroyed() && podeReabrirTravada(a.id)) reopen(a.id, 'travou'); }, 15 * 1000);
    });
    v.webContents.on('responsive', () => { travadas.delete(a.id); clearTimeout(travadaTimer); });
    // Quando a pessoa mexe na conta: o "Otimizar sozinho" espera ela parar.
    v.webContents.on('before-input-event', () => lastInput.set(a.id, Date.now()));
    openedAt.set(a.id, Date.now());
    // Primeiro as extensões que o usuário ligou, depois o jogo (para elas valerem desde o começo).
    Promise.resolve(ctx.applyExtensions ? ctx.applyExtensions(partitionOf(a.id)) : null).catch(() => {}).finally(() => { if (!v.webContents.isDestroyed()) v.webContents.loadURL(urlOf(a)); });
    views.set(a.id, v);
    return v;
  }

  // Coloca na janela só a conta aberta (as outras ficam fora, sem desenhar).
  function layout() {
    if (!mainWin || mainWin.isDestroyed()) return;
    const cv = mainWin.contentView;
    for (const [id, v] of views) {
      const rect = tiles ? tiles[id] : (config.selected === id ? bounds : null);
      const show = visible && rect && !frozen.has(id);
      const attached = cv.children.includes(v);
      if (show) { if (!attached) cv.addChildView(v); v.setBounds(rect); lastSeen.set(id, Date.now()); }
      else if (attached) cv.removeChildView(v);
    }
  }

  let huntLevels = []; // [{ nome, nivel }] do jogo, em ordem de nível
  async function readOne(id) {
    setTimeout(() => readHunt(id).catch(() => {}), 1500);
    const v = views.get(id);
    const acc = account(id);
    if (!v || v.webContents.isDestroyed() || !acc || !isPokeIdle(urlOf(acc))) return;
    let u = null;
    try { u = new URL(v.webContents.getURL()); } catch {}
    const naTelaDoJogo = u && isPokeIdle(u.href) && (u.pathname === '/app' || u.pathname.startsWith('/app/'));
    // 17/11/2026 (izn: login com Google voltava para a tela de login): a volta do Google passa por /auth/... — enquanto
    // o login acontece, o app NÃO mexe. Fora disso, 60 s (eram 20) antes de voltar para o jogo.
    const noLogin = u && /^\/auth(\/|$)/i.test(u.pathname);
    if (u && isPokeIdle(u.href) && !naTelaDoJogo && !noLogin && !v.webContents.isLoading()) {
      if (!fora.has(id)) { fora.set(id, Date.now()); setTimeout(() => readOne(id), 61 * 1000); }
      else if (Date.now() - fora.get(id) > 60 * 1000) { fora.delete(id); v.webContents.loadURL(urlOf(acc)); }
    } else fora.delete(id);
    // Sinal de vida: a página congelada não responde (e conta parada não dispara o aviso do Electron,
    // que depende de clique). Sem resposta em 15 s, a conta é reaberta num processo novo.
    if (!v.webContents.isLoading()) {
      const vivo = await Promise.race([v.webContents.executeJavaScript('1').then(() => true, () => true), new Promise((res) => setTimeout(() => res(false), 15 * 1000))]);
      if (!vivo) {
        const n = (semResposta.get(id) || 0) + 1;
        semResposta.set(id, n);
        if (n >= 4 && views.get(id) === v && podeReabrirTravada(id)) { semResposta.delete(id); reopen(id, 'travou'); }
        return;
      }
      semResposta.delete(id);
    }
    const r = await v.webContents.executeJavaScript(READ_SCRIPT).catch(() => null);
    guardarPartidas(id, v).catch(() => {});
    if (r) {
      const canais = r.canais; delete r.canais;
      // Quedas da conexão do jogo (código do WebSocket), para separar internet/servidor do que é do app.
      for (const q of r.quedas || []) if (ctx.log) ctx.log(`conta ${config.accounts.indexOf(acc) + 1}: conexão com o jogo caiu às ${new Date(q.em).toLocaleTimeString('pt-BR')} (código ${q.codigo}, durou ${q.durou} s)`);
      delete r.quedas;
      if (Array.isArray(r.hunts) && r.hunts.length) huntLevels = r.hunts;
      delete r.hunts;
      const prev = info.get(id);
      info.set(id, { ...r, at: Date.now(), huntRank: prev ? prev.huntRank : null });
      // Login feito (a sessão já está salva) mas a tela continua no login: é o "trava e só entra
      // fechando e abrindo o app". O app faz isso sozinho, só nesta conta.
      if (!r.logged && r.temSessao) {
        if (!stuckSince.has(id)) stuckSince.set(id, Date.now());
        // 150 s (eram 60; o próprio jogo espera até 120 s pela entrada) e no máximo 1 vez a cada 5 min: com o servidor do jogo lento (o 0% demorando), recarregar no meio
        // da conexão atrapalhava em vez de ajudar.
        else if (Date.now() - stuckSince.get(id) > 150 * 1000 && Date.now() - (lastReopen.get(id) || 0) > 5 * 60 * 1000) { stuckSince.delete(id); limparArquivosDoJogo(id).then((limpou) => { if (!(info.get(id) || {}).logged) reopen(id, 'login preso' + (limpou ? ' (arquivos do jogo baixados de novo)' : '') + (erroPagina.get(id) ? ' · erro: ' + erroPagina.get(id) : '')); }); }
        setTimeout(() => readOne(id), 15 * 1000); // confere de novo logo
      } else stuckSince.delete(id);
      // Diário: horas logadas, histórico do dia e vigia (conta parada, caiu, shiny).
      // No ULTRA a tela não mostra a hunt: vale o nome que a sugestão de hunt leu pela conexão.
      const hrAtual = prev && prev.huntRank && prev.huntRank.atualEst && prev.huntRank.atualEst.nome;
      if (ctx.onPokeRead) { try { ctx.onPokeRead(id, { ...r, where: r.where && r.where !== '—' ? r.where : (hrAtual || null) }); } catch {} }
      if (canais && ctx.onOfficial) { try { ctx.onOfficial(canais, id); } catch {} }
      send('status', snapshot());
    }
  }
  // MINHAS PARTIDAS: o núcleo resume cada partida ranqueada (do replay que o jogo manda); aqui elas vão para um arquivo
  // (as últimas 100 de cada conta), para não se perderem quando a conta é otimizada ou o app fecha.
  const partidasPath = () => path.join(app.getPath('userData'), 'pvp-partidas.json');
  async function guardarPartidas(id, v) {
    if (!v || v.webContents.isDestroyed()) return;
    const novas = await v.webContents.executeJavaScript('window.__idleterinoMercado && window.__idleterinoMercado.pvpPartidasDesde ? window.__idleterinoMercado.pvpPartidasDesde(0) : []').catch(() => []);
    if (!Array.isArray(novas) || !novas.length) return;
    const todas = readJson(partidasPath(), {}) || {};
    const lista = Array.isArray(todas[id]) ? todas[id] : [];
    const chave = (x) => (x.id != null ? `id${x.id}` : `${x.oponente && x.oponente.nick}|${x.delta}|${Math.round((x.em || 0) / 60000)}`);
    const vistas = new Set(lista.map(chave));
    let mudou = false;
    for (const x of novas) { const k = chave(x); if (vistas.has(k)) continue; vistas.add(k); delete x.seq; lista.push(x); mudou = true; }
    if (!mudou) return;
    todas[id] = lista.sort((a, b) => (a.em || 0) - (b.em || 0)).slice(-100);
    try { fs.writeFileSync(partidasPath(), JSON.stringify(todas)); } catch {}
  }
  async function readAll() { for (const id of views.keys()) await readOne(id); autoFreeze(); }

  // ---------- Otimizar: fecha e abre a conta num processo novo ----------
  // Libera a memória que a página acumula com horas aberta. O login e o placar da sessão ficam (estão
  // salvos na conta). "Otimizar sozinho" faz isso no tempo escolhido, sempre (a tela fica aberta e "mexendo" o tempo todo).
  const memBase = new Map();      // conta -> memória 5 min depois de abrir (base do Otimizar ao pesar)
  const stuckSince = new Map(), lastReopen = new Map(), lastInput = new Map(), openedAt = new Map(), travadas = new Set(), fora = new Map();
  const optLog = new Map(); // id -> [{ t, mb, motivo }]
  function memOf(id) {
    const v = views.get(id);
    if (!v || v.webContents.isDestroyed()) return null;
    try {
      const pid = v.webContents.getOSProcessId();
      const m = app.getAppMetrics().find((x) => x.pid === pid);
      // 15/12/2026: memória PRIVADA (a do Gerenciador de Tarefas). O working set somava ~300 MB compartilhados com os outros
      // processos: as contas ULTRA apareciam com ~430 MB e ocupam ~140 MB de verdade (medido no PC do dono).
      return m ? Math.round((m.memory.privateBytes || m.memory.workingSetSize || 0) / 1024) : null;
    } catch { return null; }
  }
  // 🔁 SEM REABRIR EM CICLO (14/12/2026, Fujin: "apertei Otimizar todas e parece que ficam recarregando infinito"): com as
  // contas carregando juntas o PC fica a 100% e o jogo, ainda abrindo, demora mais de 15 s para responder — o app achava que
  // a conta travou e reabria, ela carregava de novo e "travava" de novo. Agora: nada de "travou" nos primeiros 3 min depois
  // de abrir/reabrir, o sinal de vida precisa falhar 4 vezes seguidas (2 min; a leitura é a cada 30 s) e cada conta reabre por "travou" no máximo
  // 1 vez a cada 10 min.
  const CARENCIA_MS = 3 * 60 * 1000, TRAVOU_INTERVALO_MS = 10 * 60 * 1000;
  const semResposta = new Map(); // id -> quantas leituras seguidas sem resposta
  const ultimaTravada = new Map(); // id -> quando reabriu por "travou"
  function podeReabrirTravada(id) {
    const agora = Date.now();
    if (agora - Math.max(openedAt.get(id) || 0, lastReopen.get(id) || 0) < CARENCIA_MS) return false;
    if (agora - (ultimaTravada.get(id) || 0) < TRAVOU_INTERVALO_MS) return false;
    ultimaTravada.set(id, agora);
    return true;
  }
  // Um arquivo do jogo guardado estragado (o PC ou o app caiu no meio) prende a conta no 0% por dias: reabrir lê o mesmo arquivo.
  // Apaga só o cache desta conta, no máximo 1 vez a cada 30 min. Login, opções e o que o jogo salvou ficam.
  const limpouEm = new Map(), erroPagina = new Map();
  async function limparArquivosDoJogo(id) {
    if (Date.now() - (limpouEm.get(id) || 0) < 30 * 60 * 1000) return false;
    limpouEm.set(id, Date.now());
    try { const ses = session.fromPartition(partitionOf(id)); await ses.clearCache(); await ses.clearCodeCaches({}); return true; } catch { return false; }
  }
  function reopen(id, motivo) {
    const a = account(id);
    const old = views.get(id);
    if (!a || !old) return false;
    const mb = memOf(id);
    try { if (mainWin && !mainWin.isDestroyed() && mainWin.contentView.children.includes(old)) mainWin.contentView.removeChildView(old); } catch {}
    views.delete(id);
    travadas.delete(id); stuckSince.delete(id); fora.delete(id);
    // Com o process-per-site (main.js), a página nova entraria no MESMO processo da antiga (travado ou cheio): encerra ele antes.
    try { old.webContents.forcefullyCrashRenderer(); } catch {}
    try { old.webContents.close(); } catch {}
    createView(a);
    layout();
    lastReopen.set(id, Date.now());
    if (ctx.log) ctx.log(`conta ${config.accounts.indexOf(a) + 1} reaberta pelo app: ${motivo} · ${mb || 0} MB`);
    if (ctx.onPokeEvent) { try { ctx.onPokeEvent(id, 'reaberta', motivo); } catch {} }
    const log = optLog.get(id) || [];
    log.unshift({ t: Date.now(), mb, motivo });
    optLog.set(id, log.slice(0, 5));
    send('status', snapshot());
    return true;
  }
  const ocupada = (id) => isShown(id) && mainWin && !mainWin.isDestroyed() && mainWin.isFocused() && Date.now() - (lastInput.get(id) || 0) < 2 * 60 * 1000;
  // 🧠 OTIMIZAR SOZINHO, UM SÓ (14/12/2026, o dono: "olha o tanto de coisa escrito otimizar… e não está otimizando").
  // Antes eram três opções (Otimizar ao pesar, Otimizar sozinho a cada X h e Congelar ALTs) e quase ninguém ligava.
  // Agora é uma, LIGADA de fábrica, que só reabre a conta quando NINGUÉM está olhando:
  //  · conta fora da tela (ou o app minimizado / na bandeja há 10 min): reabre se passou de 700 MB, ou de 400 MB aberta há 6 h;
  //  · conta na tela com você usando: só se passar de 2 GB e ficar 10 min sem ninguém mexer nela.
  // 23/12/2026: cada conta no máximo 1 vez a cada 2 h (eram 30 min: com 4 contas dava uma queda a cada poucos minutos), e uma por minuto. Reabrir zera a memória (medido: a conta desenhada
  // cresce ~13 MB/min no Economia e coleta de lixo não devolve) e não perde o login nem a sessão.
  // Limites em memória privada no Windows (os antigos 900/2.000 eram em working set, ~300 MB a mais).
  const privada = process.platform === 'win32';
// PokeIdle App: o nosso script guarda o banco de vendas na página (a conta já abre com ~800 MB); com os 700 MB do Idleterino toda conta
  // reabriria a cada 2 h ("a HRNF recarrega toda hora"). Aqui: 2,2 GB fora da tela, 3 GB na tela parada, e no máximo 1 vez a cada 6 h.
  const OTIM = { fundoMb: 2200, velhaMb: Infinity, telaMb: 3000, fundoMs: 6 * 3600 * 1000, longeMs: 10 * 60 * 1000, intervaloMs: 6 * 3600 * 1000 };
  let longeDesde = 0;
  function autoOptimize() {
    if (config.otimizarAuto === false || !mainWin || mainWin.isDestroyed()) return;
    const agora = Date.now();
    // Sem foco NÃO conta como longe: com o app num 2º monitor a pessoa continua vendo o jogo.
    const longe = !mainWin.isVisible() || mainWin.isMinimized();
    if (!longe) longeDesde = 0; else if (!longeDesde) longeDesde = agora;
    const appLonge = !!longeDesde && agora - longeDesde >= OTIM.longeMs;
    for (const a of config.accounts) {
      if (!views.has(a.id) || emLogin(a.id)) continue;
      const desde = Math.max(openedAt.get(a.id) || 0, lastReopen.get(a.id) || 0);
      if (agora - desde < OTIM.intervaloMs) continue;
      const mb = memOf(a.id) || 0;
      const vista = isShown(a.id) && !appLonge;
      let motivo = null;
      if (!vista) {
        if (mb >= OTIM.fundoMb) motivo = `sozinho: ${mb} MB fora da tela`;
        else if (mb >= OTIM.velhaMb && agora - desde >= OTIM.fundoMs) motivo = `sozinho: 6 h aberta, ${mb} MB`;
      } else if (mb >= OTIM.telaMb && agora - (lastInput.get(a.id) || 0) >= OTIM.longeMs) motivo = `sozinho: ${mb} MB na tela, parada`;
      if (motivo && trader && trader.naTorre && trader.naTorre(a.id)) continue;   // 🗼 PokeIdle App: não reabre no meio da Torre
      if (motivo) { reopen(a.id, motivo); return; }
    }
  }

  // Sugestão de hunt de cada conta (AoE, bicicleta, efetividade e as contas do jogo), a cada 2 min.
  const lastHunt = new Map();
  async function readHunt(id) {
    const v = views.get(id);
    const acc = account(id);
    if (!v || v.webContents.isDestroyed() || !acc || !isPokeIdle(urlOf(acc))) return;
    if (Date.now() - (lastHunt.get(id) || 0) < 2 * 60 * 1000) return;
    const r = await v.webContents.executeJavaScript('window.__idleterinoMercado ? window.__idleterinoMercado.huntRank() : null').catch(() => null);
    if (r && r.pronto) lastHunt.set(id, Date.now());
    if (r && r.pronto) { const cur = info.get(id); if (cur) { cur.huntRank = r; send('status', snapshot()); } }
  }

  // ---------- Radar de atualizações do jogo ----------
  // A conta principal lê, a cada 30 min, a versão do jogo, o texto do "!" (Novidades) e os números que o app usa
  // (bikes, Outland, drops, shiny, taxas, casas, bosses) mais a impressão digital dos módulos do jogo. Mudou a versão:
  // compara com a foto anterior, guarda o que mudou (e em que parte do app) e avisa. As contas do app já leem os
  // números do próprio jogo, então elas passam a usar os novos sozinhas; o radar mostra o que mudou.
  const radarPath = () => path.join(app.getPath('userData'), 'radar-jogo.json');
  let radarDados = { ultimo: null, historico: [], visto: null };
  try { const d = JSON.parse(fs.readFileSync(radarPath(), 'utf8')); if (d && Array.isArray(d.historico)) radarDados = { ultimo: d.ultimo || null, historico: d.historico, visto: d.visto || null }; } catch {}
  const radarSalvar = () => { try { fs.writeFileSync(radarPath(), JSON.stringify(radarDados)); } catch {} };
  const radarGet = () => ({ historico: radarDados.historico, visto: radarDados.visto, versao: radarDados.ultimo && radarDados.ultimo.versao, build: radarDados.ultimo && radarDados.ultimo.build, em: radarDados.ultimo && radarDados.ultimo.em });
  function radarComparar(antes, agora) {
    const mudancas = [];
    const na = (antes && antes.numeros) || {}, nb = agora.numeros || {};
    for (const k of Object.keys(nb)) {
      if (!na[k]) { if (antes && antes.numeros) mudancas.push({ k, nome: nb[k].nome, area: nb[k].area, antes: null, depois: nb[k].v, tipo: 'novo' }); continue; }
      if (na[k].v !== nb[k].v) mudancas.push({ k, nome: nb[k].nome, area: nb[k].area, antes: na[k].v, depois: nb[k].v, tipo: 'mudou' });
    }
    for (const k of Object.keys(na)) if (!nb[k]) mudancas.push({ k, nome: na[k].nome, area: na[k].area, antes: na[k].v, depois: null, tipo: 'saiu' });
    const ma = (antes && antes.modulos) || {}, mb = agora.modulos || {};
    const modulos = Object.keys(mb).filter((f) => ma[f] && ma[f] !== mb[f]).map((f) => ({ arquivo: f, area: (agora.areasModulos || {})[f] || '' }));
    return { mudancas, modulos };
  }
  let radarRodando = false;
  async function radarCheck(forcar) {
    if (radarRodando) return;
    const v = views.get(mainAccId());
    if (!v || v.webContents.isDestroyed()) return;
    radarRodando = true;
    try {
      const r = await v.webContents.executeJavaScript('window.__idleterinoMercado && window.__idleterinoMercado.radar ? window.__idleterinoMercado.radar() : null').catch(() => null);
      if (!r || (!r.build && r.aviso == null) || !r.numeros || !Object.keys(r.numeros).length) return;
      const antes = radarDados.ultimo;
      const mesmaVersao = antes && antes.build === r.build && antes.aviso === r.aviso;
      const { mudancas, modulos } = radarComparar(antes, r);
      // Mesma versão e nada mudou: só atualiza a foto (sem histórico novo).
      if (mesmaVersao && !mudancas.length && !modulos.length) { radarDados.ultimo = r; if (forcar) radarSalvar(); return; }
      const titulo = (r.textos.find((t) => t.k === 'Titulo') || r.textos.find((t) => /titulo/i.test(t.k)) || {}).t || (r.versao ? `Versão ${r.versao}` : 'Atualização do jogo');
      const ent = { id: `${r.build || ''}|${r.aviso || ''}|${Date.now()}`, em: Date.now(), build: r.build, versao: r.versao, aviso: r.aviso, data: r.data, titulo,
        textos: r.textos, mudancas, modulos, primeira: !antes, novaNovidade: !antes || antes.aviso !== r.aviso };
      // A mesma novidade de antes, só com números mexidos (patch pequeno): junta na entrada dela.
      const topo = radarDados.historico[0];
      if (topo && topo.aviso === r.aviso && !ent.novaNovidade && topo.build !== r.build) { ent.textos = []; ent.titulo = `Ajuste na versão ${r.build || ''}`.trim(); }
      radarDados.historico.unshift(ent);
      radarDados.historico = radarDados.historico.slice(0, 30);
      radarDados.ultimo = r;
      radarSalvar();
      send('radar', radarGet());
      if (antes && (ent.novaNovidade || mudancas.length || modulos.length) && ctx.notify) {
        const resumo = mudancas.slice(0, 3).map((m) => `${m.nome}: ${m.antes ?? '—'} → ${m.depois ?? '—'}`).join(' · ');
        ctx.notify(`🆕 PokeIdle atualizou${r.versao ? ` (v${r.versao})` : ''}`, `${titulo}${resumo ? ` — ${resumo}` : ''}. O app já usa os números novos. Veja em PvE › Atualizações do jogo.`);
      }
    } finally { radarRodando = false; }
  }

  // ---------- PvP: meta do top 100, lida pela conta principal uma vez por dia ----------
  // Só as consultas que o jogo faz na tela de PvP (a tabela) e no perfil público de um jogador, uma a
  // cada 5 s. O resultado fica salvo neste PC (pvp-meta.json) e a aba PvP mostra sem esperar.
  const PVP_N = 100; // top 100 (o dono, 01/12/2026: "aumentar o meta para leitura de top 100")
  const PVP_EVERY = 24 * 60 * 60 * 1000;
  const pvpPath = () => path.join(app.getPath('userData'), 'pvp-meta.json');
  let pvpMeta = null;
  try { pvpMeta = JSON.parse(fs.readFileSync(pvpPath(), 'utf8')); } catch {}
  let pvpRunning = false;
  const mainAccId = () => (account(config.mainId) ? config.mainId : (config.accounts.find((a) => isPokeIdle(urlOf(a))) || {}).id);
  // Arquétipos: times do top que dividem 3 ou mais pokémon formam um grupo. Cada grupo ganha uma
  // nota (quantos usam, PR médio e taxa de vitória média) e uma tier: S, A, B ou C.
  function buildArchetypes(linhas, perfis) {
    const teams = linhas.filter((l) => perfis[l.nick] && perfis[l.nick].time && perfis[l.nick].time.length)
      .map((l) => ({ ...l, sp: perfis[l.nick].time.map((k) => k.speciesId), wr: l.v / Math.max(1, l.v + l.d) }));
    const groups = [];
    for (const t of teams) {
      const g = groups.find((x) => t.sp.filter((id) => x.seed.includes(id)).length >= 3);
      if (g) g.teams.push(t); else groups.push({ seed: t.sp, teams: [t] });
    }
    const maxN = Math.max(1, ...groups.map((g) => g.teams.length));
    const prs = teams.map((t) => t.pr);
    const minPr = Math.min(...prs), maxPr = Math.max(...prs);
    const out = groups.map((g, i) => {
      const freq = {};
      for (const t of g.teams) for (const id of t.sp) freq[id] = (freq[id] || 0) + 1;
      const core = Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([id]) => Number(id));
      const n = g.teams.length;
      const pr = g.teams.reduce((s2, t) => s2 + t.pr, 0) / n;
      const wr = g.teams.reduce((s2, t) => s2 + t.wr, 0) / n;
      const score = 0.45 * (n / maxN) + 0.35 * ((pr - minPr) / Math.max(1, maxPr - minPr)) + 0.2 * wr;
      return { id: i, key: core.slice(0, 3).sort((a, b) => a - b).join('-'), core: core.slice(0, 5), n, pr: Math.round(pr), wr: Math.round(wr * 1000) / 1000, best: Math.min(...g.teams.map((t) => t.pos)), nicks: g.teams.map((t) => t.nick), rep: g.teams[0].nick, score };
    }).sort((a, b) => b.score - a.score);
    const ranked = out.filter((a) => a.n >= 2);
    ranked.forEach((a, i) => { const q = i / Math.max(1, ranked.length); a.tier = q < 0.2 ? 'S' : q < 0.5 ? 'A' : q < 0.8 ? 'B' : 'C'; });
    for (const a of out) if (!a.tier) a.tier = 'U'; // time único (ninguém mais no top usa parecido)
    const porNick = {};
    for (const a of out) for (const nk of a.nicks) porNick[nk] = a.id;
    return { arqs: out, porNick };
  }
  // Histórico do meta (14 leituras) para a tendência: uso de cada espécie e de cada arquétipo.
  const histPath = () => path.join(app.getPath('userData'), 'pvp-historico.json');
  const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  async function pvpCollect(force = false) {
    if (pvpRunning) return false;
    if (!force && pvpMeta && Date.now() - pvpMeta.at < PVP_EVERY) return false;
    const id = mainAccId();
    const v = id && views.get(id);
    if (!v || v.webContents.isDestroyed()) return false;
    pvpRunning = true;
    send('status', snapshot());
    try {
      const r = await v.webContents.executeJavaScript(`window.__idleterinoMercado ? window.__idleterinoMercado.pvpColetar(${PVP_N}, 5000) : { ok: false }`).catch(() => null);
      if (!r || !r.ok) return false;
      const d = await v.webContents.executeJavaScript('window.__idleterinoMercado.pvpLer()').catch(() => null);
      if (!d || !d.linhas || !d.linhas.length) return false;
      const linhas = d.linhas.slice(0, PVP_N);
      const { arqs, porNick } = buildArchetypes(linhas, d.perfis);
      // Melhores espécies contra o meta (qualquer uma, inclusive Mega), num pokémon de referência do
      // nível/potência típicos do top, em duelo 1×1 do jogo contra cada pokémon do top.
      const entries = [];
      for (const l of linhas) { const p = d.perfis[l.nick]; if (!p) continue; const w = 1 + (51 - Math.min(50, l.pos)) / 50; for (const k of p.time) entries.push({ ...k, w, arq: porNick[l.nick] }); }
      const lv = entries.map((e) => e.level).sort((a, b) => a - b);
      const med = (arr) => arr.length ? arr[Math.floor(arr.length / 2)] : null;
      const num = (arr) => arr.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
      const medObj = (campo, chaves) => Object.fromEntries(chaves.map((k) => [k, med(num(entries.map((e) => Number((e[campo] || {})[k])))) || 0]));
      // Pokémon de referência = a mediana do top: nível, potência, qualidade, IV e refino (o mesmo investimento).
      const ref = { level: med(lv) || 3000, potencia: med(num(entries.map((e) => Number(e.potencia)))) || 2, quality: med(num(entries.map((e) => Number(e.quality)))) || 1.25,
        ivs: medObj('ivs', ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']), refino: medObj('refino', ['hp', 'atk', 'def', 'spAtk', 'spDef']),
        shiny: entries.filter((e) => e.shiny).length > entries.length / 2 }; // o shiny dá ×3 nos status no jogo
      const cand = await v.webContents.executeJavaScript(`window.__idleterinoMercado.candidatos(${JSON.stringify(entries)}, ${JSON.stringify({ ref, top: 40 })})`).catch(() => null);
      const candidatos = cand && Array.isArray(cand.lista) ? cand.lista : [];
      // Preço no Market agora: os melhores candidatos e os mais usados do top.
      const usados = {};
      for (const e of entries) usados[e.nome || e.speciesId] = (usados[e.nome || e.speciesId] || 0) + 1;
      const nomes = [...new Set([...candidatos.filter((x) => !x.lend).slice(0, 20).map((x) => x.nome), ...Object.entries(usados).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n]) => n)])].filter((n) => typeof n === 'string');
      const precos = await v.webContents.executeJavaScript(`window.__idleterinoMercado.precos(${JSON.stringify(nomes)})`).catch(() => null);
      pvpMeta = { at: Date.now(), linhas, perfis: d.perfis, info: d.info, tabelaTipos: d.tabelaTipos, passivas: d.passivas || null, arqs, porNick, ref, candidatos, precos: precos && !precos.erro ? precos : {} };
      fs.writeFileSync(pvpPath(), JSON.stringify(pvpMeta));
      // tendência
      const hist = readJson(histPath(), []);
      const uso = {};
      for (const e of entries) uso[e.speciesId] = (uso[e.speciesId] || 0) + 1;
      hist.push({ at: pvpMeta.at, uso, arqs: Object.fromEntries(arqs.map((a) => [a.key, a.n])) });
      fs.writeFileSync(histPath(), JSON.stringify(hist.slice(-14)));
      return true;
    } finally { pvpRunning = false; send('status', snapshot()); }
  }
  const mePath = () => path.join(app.getPath('userData'), 'pvp-eu.json');
  async function pvpSnapshotMe() {
    const all = readJson(mePath(), {});
    for (const a of config.accounts) {
      const v = views.get(a.id);
      if (!v || v.webContents.isDestroyed() || !isPokeIdle(urlOf(a))) continue;
      const p = await v.webContents.executeJavaScript('window.__idleterinoMercado ? window.__idleterinoMercado.pvpEu() : null').catch(() => null);
      if (!p || p.pontos == null) continue;
      const list = all[a.id] || (all[a.id] = []);
      const last = list[list.length - 1];
      const row = { t: Date.now(), pr: p.pontos, pico: p.pico, v: p.vitorias, d: p.derrotas, seq: p.sequencia, tier: p.tierId, div: p.divisaoNum, pos: p.posicao, decai: p.decaiEm };
      if (!last || last.pr !== row.pr || last.v !== row.v || last.d !== row.d || Date.now() - last.t > 6 * 3600 * 1000) list.push(row);
      all[a.id] = list.filter((r) => Date.now() - r.t < 30 * 86400000).slice(-500);
    }
    fs.writeFileSync(mePath(), JSON.stringify(all));
  }
  // Alerta de Market: as espécies que a pessoa marcou ("avise quando baratear"), a cada 30 min.
  async function pvpWatch() {
    const names = (config.pvpWatch || []).slice(0, 8);
    if (!names.length) return;
    const v = views.get(mainAccId());
    if (!v || v.webContents.isDestroyed()) return;
    const r = await v.webContents.executeJavaScript(`window.__idleterinoMercado.precos(${JSON.stringify(names)})`).catch(() => null);
    if (!r || r.erro) return;
    config.pvpWatchHist = config.pvpWatchHist || {};
    for (const n of names) {
      const row = (r[n] || []).find((x) => String(x.nome).toLowerCase() === String(n).toLowerCase()) || (r[n] || [])[0];
      if (!row) continue;
      const h = config.pvpWatchHist[n] || (config.pvpWatchHist[n] = []);
      for (const [moeda, campo, nome] of [['orb', 'minOrb', 'gemas'], ['gold', 'minGold', 'coins']]) {
        const val = Number(row[campo]);
        if (!(val > 0)) continue;
        const prev = h.map((x) => x[moeda]).filter((x) => x > 0).sort((a, b) => a - b);
        const mediana = prev.length >= 3 ? prev[Math.floor(prev.length / 2)] : null;
        if (mediana && val <= mediana * 0.85 && (ctx.alert || ctx.notify)) (ctx.alert ? (t, b) => ctx.alert('mercado', t, b, n) : ctx.notify)(`${row.nome} mais barato no Market`, `A partir de ${val.toLocaleString('pt-BR')} ${nome} (antes ~${mediana.toLocaleString('pt-BR')}). ${row.anuncios} ofertas. Abra o Market no jogo para ver.`);
      }
      h.push({ t: Date.now(), orb: Number(row.minOrb) || 0, gold: Number(row.minGold) || 0 });
      config.pvpWatchHist[n] = h.slice(-12);
    }
    saveConfig();
  }
  // 📍 As formações que os adversários usaram de verdade nas partidas de TODAS as suas contas (o replay traz as casas).
  function formacoesReais() {
    const todas = readJson(partidasPath(), {}) || {};
    const out = [];
    for (const lista of Object.values(todas)) for (const p of lista || []) { const e = p && p.ele; if (e && Array.isArray(e.pks) && e.pks.some((k) => k.casa != null)) out.push({ nick: e.nick, em: p.em, venci: !!p.venci, pks: e.pks.map((k) => ({ nome: k.nome, casa: k.casa })) }); }
    return out.sort((a, b) => (b.em || 0) - (a.em || 0)).slice(0, 300);
  }
  // Dados ao vivo da conta (os pokémon dela, o PvP dela) + o meta salvo.
  async function pvpGet(accId) {
    const id = account(accId) ? accId : mainAccId();
    const v = id && views.get(id);
    let live = null, prog = null;
    if (v && !v.webContents.isDestroyed()) {
      const ids = pvpMeta ? [...new Set(Object.values(pvpMeta.perfis || {}).flatMap((p) => (p.time || []).map((k) => k.speciesId)))] : [];
      live = await v.webContents.executeJavaScript(`window.__idleterinoMercado ? window.__idleterinoMercado.pvpLer(${JSON.stringify(ids)}) : null`).catch(() => null);
      const mv = views.get(mainAccId());
      if (pvpRunning && mv && !mv.webContents.isDestroyed()) prog = await mv.webContents.executeJavaScript('window.__idleterinoMercado.pvpEstado()').catch(() => null);
    }
    if (v && !v.webContents.isDestroyed()) await guardarPartidas(id, v).catch(() => {});
    return { meta: pvpMeta, hist: readJson(histPath(), []), me: (readJson(mePath(), {})[id] || []), partidas: (readJson(partidasPath(), {}) || {})[id] || [], formacoes: formacoesReais(), watch: config.pvpWatch || [], watchHist: config.pvpWatchHist || {}, running: pvpRunning, prog, accountId: id, live: live && !live.erro ? { meus: live.meus, info: live.info, euPvp: live.euPvp, nick: live.nick, nivel: live.nivel, tabelaTipos: live.tabelaTipos, meuTime: live.meuTime || null, passivas: live.passivas || null } : null };
  }

  // Mercado no Início: as mesmas consultas dos botões do mercado do jogo, pela conexão da própria
  // conta, a cada 10 min (bem menos do que abrir o mercado na mão). "Meus anúncios" e "Histórico de
  // vendas" de cada conta; a Tabela de preços (3 páginas) só pela principal.
  const MARKET_MS = 10 * 60 * 1000;
  let lastMarket = 0;
  const ask = (v, t, pagina) => v.webContents.executeJavaScript(`!!(window.__idleterinoMercado && window.__idleterinoMercado.pedir(${JSON.stringify(t)}, ${Number(pagina) || 0}))`).catch(() => false);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function askMarket() {
    lastMarket = Date.now();
    const mainId = account(config.mainId) ? config.mainId : (config.accounts[0] || {}).id;
    for (const a of config.accounts) {
      const v = views.get(a.id);
      if (!v || v.webContents.isDestroyed() || !isPokeIdle(urlOf(a))) continue;
      await ask(v, 'market.meus'); await wait(1500);
      await ask(v, 'market.historico', 0); await wait(1500);
      if (a.id === mainId) for (const p of [0, 1, 2]) { await ask(v, 'market.historicoGlobal', p); await wait(1500); }
    }
    setTimeout(readAll, 3000);
  }

  // Voto no IdleHub.io (era o TopIdle até 21/11/2026): o jogo abre o link de votar no navegador (main.js). Guardamos quando
  // cada conta abriu o voto; o tempo de verdade vem do próprio jogo (info.voto, rota /idlehub/me). Sem ele, conta 24h.
  const VOTE_MS = 24 * 60 * 60 * 1000;
  const ehLinkDeVoto = (h) => /(^|\.)idlehub\.io$/i.test(h);
  function noteOutside(partition, url) {
    let u; try { u = new URL(url); } catch { return; }
    if (!ehLinkDeVoto(u.hostname)) return;
    const a = config.accounts.find((x) => partitionOf(x.id) === partition);
    if (!a) return;
    config.votes = { ...(config.votes || {}), [a.id]: { at: Date.now(), url: u.href } };
    saveConfig(); send('status', snapshot());
  }

  // Congelar: foto da tela no lugar da página, que para de ser desenhada. Um clique volta.
  async function freeze(id) {
    const v = views.get(id);
    if (!v) return;
    let url = null;
    // O print vai em todo status: guarda pequeno (JPEG até 640 px), a tela mostra ele escurecido e borrado.
    try {
      let img = await v.webContents.capturePage();
      if (img.getSize().width > 640) img = img.resize({ width: 640, quality: 'good' });
      url = 'data:image/jpeg;base64,' + img.toJPEG(70).toString('base64');
    } catch {}
    frozen.set(id, url || '');
    layout();
    send('status', snapshot());
  }
  function unfreeze(id) { frozen.delete(id); layout(); send('status', snapshot()); }
  function autoFreeze() {
    if (!config.autoFreezeMin) return;
    const limit = config.autoFreezeMin * 60 * 1000;
    for (const a of config.accounts) {
      if (frozen.has(a.id) || isShown(a.id)) continue;
      if (Date.now() - (lastSeen.get(a.id) || 0) > limit) frozen.set(a.id, '');
    }
  }

  function snapshot() {
    return {
      max: MAX_ACCOUNTS, selected: config.selected,
      mainId: account(config.mainId) ? config.mainId : (config.accounts[0] ? config.accounts[0].id : null), autoBackgroundUltra: config.autoBackgroundUltra, autoFreezeMin: config.autoFreezeMin,
      pokeCount: config.accounts.filter((a) => isPokeIdle(urlOf(a))).length, maxWindows: MAX_WINDOWS, defaultUrl: GAME,
      optimizeEvery: config.optimizeEvery || 0, optimizeMb: Number(config.optimizeMb) || 0, otimizarAuto: config.otimizarAuto !== false, painel: painelDe(), resumos: Object.fromEntries(resumos),
      voteMs: VOTE_MS, marketAt: lastMarket, hunts: huntLevels, pvpAt: pvpMeta ? pvpMeta.at : 0, pvpRunning,
      accounts: config.accounts.map((a) => ({ ...a, navs: navTrail.get(a.id) || [], horas: ctx.horasOf ? ctx.horasOf(a.id) : null, memMB: memOf(a.id), optLog: optLog.get(a.id) || [], optNext: config.optimizeEvery ? Math.max(openedAt.get(a.id) || 0, lastReopen.get(a.id) || 0) + config.optimizeEvery * 60000 : null, vote: (config.votes || {})[a.id] || null, url: urlOf(a), isPoke: isPokeIdle(urlOf(a)), host: hostOf(urlOf(a)), effectiveMode: effectiveMode(a), zoom: a.zoom || 1, info: info.get(a.id) || null, frozen: frozen.has(a.id), frozenImg: frozen.get(a.id) || null })),
    };
  }

  // ---------- IPC ----------
  ipcMain.handle('poke:state', () => snapshot());
  ipcMain.handle('poke:add', (_e, name, rawUrl) => {
    let url = String(rawUrl || GAME).trim();
    // Outro protocolo (ftp:, file:, javascript:…) não entra; sem protocolo, vira https://.
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url) && !/^https?:\/\//i.test(url)) return { ...snapshot(), error: 'Use um endereço que comece com https://' };
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try {
      const u = new URL(url);
      if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !/\.[a-z]{2,}$/i.test(u.hostname)) throw 0;
      url = u.href;
    } catch { return { ...snapshot(), error: 'Endereço inválido' }; }
    if (isPokeIdle(url) && config.accounts.filter((a) => isPokeIdle(urlOf(a))).length >= MAX_ACCOUNTS) return { ...snapshot(), error: 'O PokeIdle permite até 4 contas por pessoa.' };
    if (config.accounts.length >= MAX_WINDOWS) return { ...snapshot(), error: `Máximo de ${MAX_WINDOWS} contas no app.` };
    const id = Math.random().toString(36).slice(2, 10);
    const a = { id, url, name: String(name || `Conta ${config.accounts.length + 1}`).slice(0, 24), mode: config.accounts.length ? 'ultra' : 'cena', muted: true };
    config.accounts.push(a);
    config.selected = id;
    saveConfig();
    createView(a);
    layout();
    return snapshot();
  });
  ipcMain.handle('poke:remove', async (_e, id) => {
    const v = views.get(id);
    if (v) { if (mainWin && mainWin.contentView.children.includes(v)) mainWin.contentView.removeChildView(v); v.webContents.close(); views.delete(id); }
    // Apaga o login e os dados desta conta neste PC.
    try { await session.fromPartition(partitionOf(id)).clearStorageData(); } catch {}
    config.accounts = config.accounts.filter((a) => a.id !== id);
    if (config.selected === id) config.selected = config.accounts[0] ? config.accounts[0].id : null;
    info.delete(id); frozen.delete(id);
    saveConfig();
    layout();
    return snapshot();
  });
  ipcMain.handle('poke:rename', (_e, id, name) => { const a = account(id); if (a) { a.name = String(name || a.name).slice(0, 24); saveConfig(); } return snapshot(); });
  ipcMain.handle('poke:select', (_e, id) => {
    for (const a0 of config.accounts) esperaUltra(a0.id); // quem estava na tela antes da troca
    const prev = config.selected;
    config.selected = account(id) ? id : config.selected;
    saveConfig();
    layout();
    // Com o "ULTRA no fundo", a que saiu da frente e a que entrou trocam de modo.
    if (config.autoBackgroundUltra) { if (prev && prev !== id) applyMode(prev); applyMode(id); }
    return snapshot();
  });
  ipcMain.handle('poke:mode', (_e, id, mode) => {
    const a = account(id);
    if (a && MODES[mode]) { a.mode = mode; saveConfig(); applyMode(id); }
    return snapshot();
  });
  // Conta principal: a pessoa escolhe; sem escolha, é a primeira conta adicionada.
  // Muda a ordem das contas na lista (0.3.83, pedido da Lexipedia): sobe (-1) ou desce (+1) uma posição.
  // A Principal fica a mesma (sem escolha, ela era "a primeira": fixa antes de trocar).
  ipcMain.handle('poke:move', (_e, id, dir) => {
    const L = config.accounts, i = L.findIndex((x) => x.id === id), j = i + (Number(dir) < 0 ? -1 : 1);
    if (i >= 0 && j >= 0 && j < L.length) {
      if (!account(config.mainId)) config.mainId = mainAccId() || L[0].id;
      [L[i], L[j]] = [L[j], L[i]];
      saveConfig();
    }
    return snapshot();
  });
  ipcMain.handle('poke:main', (_e, id) => { if (account(id)) { config.mainId = id; saveConfig(); } return snapshot(); });
  ipcMain.handle('poke:zoom', (_e, id, z) => { setZoom(id, z); return snapshot(); });
  ipcMain.handle('poke:mute', (_e, id, muted) => { const a = account(id); const v = views.get(id); if (a) { a.muted = !!muted; saveConfig(); if (v) v.webContents.setAudioMuted(a.muted); } return snapshot(); });
  ipcMain.handle('poke:autoBackgroundUltra', (_e, on) => { config.autoBackgroundUltra = !!on; saveConfig(); for (const a of config.accounts) applyMode(a.id); return snapshot(); });
  ipcMain.handle('poke:autoFreezeMin', (_e, n) => { config.autoFreezeMin = Math.max(0, Math.min(120, Number(n) || 0)); saveConfig(); return snapshot(); });
  ipcMain.handle('poke:freeze', (_e, id) => freeze(id).then(snapshot));
  ipcMain.handle('poke:unfreeze', (_e, id) => { unfreeze(id); return snapshot(); });
  // ↻ Recarregar: sempre leva de volta à página do JOGO (recarregar a página de retorno do login do
  // Google, já usada, deixava a tela parada). Conta travada (não responde) é reaberta num processo novo.
  ipcMain.handle('poke:reload', (_e, id) => {
    const v = views.get(id); const a = account(id);
    if (!v || !a) return snapshot();
    if (v.webContents.isDestroyed() || v.webContents.isCrashed() || travadas.has(id)) reopen(id, 'recarregar');
    else if (info.get(id) && !info.get(id).logged && info.get(id).temSessao) { limpouEm.delete(id); limparArquivosDoJogo(id).then(() => { if (views.get(id) === v) reopen(id, 'recarregar (arquivos do jogo baixados de novo)'); }); }
    else v.webContents.loadURL(urlOf(a));
    return snapshot();
  });
  // A tela diz onde a conta aparece e se a página PokeIdle está aberta.
  const toRect = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) });
  ipcMain.handle('poke:market:refresh', () => { if (Date.now() - lastMarket > 60 * 1000) askMarket(); return snapshot(); });
  ipcMain.handle('poke:vote', (_e, id) => {
    // O link que o jogo deu agora (IdleHub, com o nick da conta); senão o último aberto, se for do IdleHub (o do TopIdle antigo não vale mais).
    const iv = (info.get(id) || {}).voto;
    const v = (config.votes || {})[id];
    let url = iv && iv.url ? iv.url : v && v.url ? v.url : null;
    try { if (!url || new URL(url).protocol !== 'https:' || !ehLinkDeVoto(new URL(url).hostname)) url = null; } catch { url = null; }
    if (url && ctx.openOutside) { ctx.openOutside(url); config.votes = { ...(config.votes || {}), [id]: { at: Date.now(), url } }; saveConfig(); }
    // Depois de votar, o jogo atualiza o tempo: pergunta de novo em seguida.
    const vw = views.get(id);
    if (vw) setTimeout(() => { try { vw.webContents.executeJavaScript('window.__idleterinoMercado && window.__idleterinoMercado.voto(true)').catch(() => {}); } catch {} }, 60000);
    return snapshot();
  });
  ipcMain.handle('poke:optimize', (_e, id) => { reopen(id, 'manual'); return snapshot(); });
  ipcMain.handle('poke:optimizeAll', async () => {
    // Uma de cada vez: a próxima só reabre quando a anterior terminou de carregar (no máximo 40 s) — juntas, elas disputavam
    // o PC inteiro e demoravam muito mais.
    for (const a of config.accounts) {
      if (!views.has(a.id)) continue;
      reopen(a.id, 'manual');
      const v = views.get(a.id);
      await new Promise((r) => {
        const fim = setTimeout(r, 40 * 1000);
        try { v.webContents.once('did-stop-loading', () => { clearTimeout(fim); setTimeout(r, 3000); }); } catch { clearTimeout(fim); r(); }
      });
    }
    return snapshot();
  });
  ipcMain.handle('poke:optimizeMb', (_e, mb) => { config.optimizeMb = [0, 700, 900, 1200, 1500].includes(Number(mb)) ? Number(mb) : 0; saveConfig(); return snapshot(); });
  ipcMain.handle('poke:otimizarAuto', (_e, on) => { config.otimizarAuto = !!on; saveConfig(); return snapshot(); });
  ipcMain.handle('poke:optimizeEvery', (_e, min) => { config.optimizeEvery = [0, 30, 60, 120, 300].includes(Number(min)) ? Number(min) : 0; saveConfig(); return snapshot(); });
  ipcMain.handle('poke:pvp:get', (_e, accId) => pvpGet(accId));
  ipcMain.handle('poke:radar:get', () => radarGet());
  ipcMain.handle('poke:radar:agora', async () => { await radarCheck(true).catch(() => {}); return radarGet(); });
  ipcMain.handle('poke:radar:visto', () => { radarDados.visto = radarDados.historico[0] ? radarDados.historico[0].id : null; radarSalvar(); return radarGet(); });
  // "Ver no Market": abre o anúncio no jogo (o mesmo caminho do link do #comércio).
  ipcMain.handle('poke:anuncio:abrir', async (_e, id) => { const r = await api.abrirAnuncio(id).catch(() => ({ erro: 'Não deu para abrir o anúncio.' })); return r; });
  // Aba PvE: as contas leem os dados do próprio jogo (próximas hunts, evoluções).
  ipcMain.handle('poke:pve', async (_e, accId, o, arg) => {
    if (!['nivel', 'proximas', 'evolucoes', 'meus', 'buscar', 'mercado', 'casas', 'shiny', 'boss', 'outland', 'prey', 'bestiario', 'topxp', 'previsao', 'torre'].includes(o)) return null;
    const v = views.get(accId) || views.get(mainAccId());
    if (!v || v.webContents.isDestroyed()) return { erro: 'Conta do PokeIdle fechada.' };
    return v.webContents.executeJavaScript(`window.__idleterinoMercado && window.__idleterinoMercado.pve ? window.__idleterinoMercado.pve(${JSON.stringify(o)}, ${JSON.stringify(arg == null ? null : arg)}) : null`).catch(() => null);
  });
  // 🖼️ Retratos dos pokémon (a imagem do próprio jogo, de frente e centralizada) pela conta principal.
  ipcMain.handle('poke:retratos', async (_e, ids, px) => {
    const lista = (Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 80);
    const tryIds = [mainAccId(), ...[...views.keys()]].filter(Boolean);
    for (const id of tryIds) {
      const v = views.get(id);
      if (!v || v.webContents.isDestroyed()) continue;
      const r = await v.webContents.executeJavaScript(`window.__idleterinoMercado && window.__idleterinoMercado.retratos ? window.__idleterinoMercado.retratos(${JSON.stringify(lista)}, ${Number(px) || 96}) : null`).catch(() => null);
      if (r) return r;
    }
    return {};
  });
  // 📊 Tipos, alcance e status de espécies (para o Planejador montar o time de uma comp do Tracker).
  ipcMain.handle('poke:pvp:info', async (_e, accId, ids) => {
    const id = account(accId) ? accId : mainAccId();
    const v = id && views.get(id);
    const lista = (Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 10);
    if (!v || v.webContents.isDestroyed() || !lista.length) return {};
    const r = await v.webContents.executeJavaScript(`window.__idleterinoMercado ? window.__idleterinoMercado.pvpLer(${JSON.stringify(lista)}) : null`).catch(() => null);
    return (r && r.info) || {};
  });
  // 👥 Time de outro jogador (perfil público, pela conta escolhida).
  ipcMain.handle('poke:pvp:perfil', async (_e, accId, nick) => {
    const id = account(accId) ? accId : mainAccId();
    const v = id && views.get(id);
    if (!v || v.webContents.isDestroyed()) return { erro: 'Abra a conta do PokeIdle no app.' };
    if (typeof nick !== 'string' || nick.length > 32) return { erro: 'Nick inválido.' };
    return v.webContents.executeJavaScript(`window.__idleterinoMercado && window.__idleterinoMercado.pvpPerfil ? window.__idleterinoMercado.pvpPerfil(${JSON.stringify(nick)}) : { erro: 'Atualize a página do jogo.' }`).catch(() => ({ erro: 'Não deu para consultar agora.' }));
  });
  ipcMain.handle('poke:pvp:duel', async (_e, accId, a, b) => {
    const id = account(accId) ? accId : mainAccId();
    const v = id && views.get(id);
    if (!v || v.webContents.isDestroyed()) return null;
    return v.webContents.executeJavaScript(`window.__idleterinoMercado.duelos(${JSON.stringify(a || [])}, ${JSON.stringify(b || [])})`).catch(() => null);
  });
  // Busca no Market na hora: as espécies mais fortes contra o meta (sem lendário) e as ofertas delas.
  let buscando = false;
  ipcMain.handle('poke:pvp:mercado', async (_e, moeda) => {
    if (buscando) return { erro: 'Já estou procurando. Espere terminar.' };
    if (!pvpMeta || !pvpMeta.candidatos) return { erro: 'Atualize o meta primeiro.' };
    const v = views.get(mainAccId());
    if (!v || v.webContents.isDestroyed()) return { erro: 'A conta principal precisa estar aberta no app.' };
    buscando = true;
    try {
      const entries = [];
      for (const l of pvpMeta.linhas) { const p = pvpMeta.perfis[l.nick]; if (!p) continue; const w = 1 + (51 - Math.min(50, l.pos)) / 50; for (const k of p.time) entries.push({ ...k, w }); }
      const ids = pvpMeta.candidatos.filter((x) => !x.lend).slice(0, 15).map((x) => x.speciesId);
      const r = await v.webContents.executeJavaScript(`window.__idleterinoMercado.ofertas(${JSON.stringify(ids)}, ${JSON.stringify(moeda === 'gold' ? 'gold' : 'orb')}, ${JSON.stringify(entries)})`).catch(() => null);
      if (!r) return { erro: 'Não consegui consultar o Market agora.' };
      if (r.erro === 'mercado-aberto') return { erro: 'Feche o Market dentro do jogo e tente de novo (com ele aberto, a consulta apareceria na sua tela).', lista: r.lista || [] };
      return { lista: r.lista || [], em: Date.now() };
    } finally { buscando = false; }
  });
  ipcMain.handle('poke:pvp:watch', (_e, names) => {
    config.pvpWatch = [...new Set((Array.isArray(names) ? names : []).map((n) => String(n).slice(0, 40)))].slice(0, 8);
    saveConfig();
    setTimeout(() => pvpWatch().catch(() => {}), 2000);
    return config.pvpWatch;
  });
  // COMO CADA ESPÉCIE JOGA DE VERDADE (Tracker do próprio PokeIdle, pokeidle.io/tracker, público e sem login): por
  // espécie, nas partidas da temporada — dano e dano recebido por entrada, sobrevivência, abates e winrate. O Planejador
  // usa para saber o PAPEL de cada um (tanque, soldado, assassino, atirador, mago). As 300 mais usadas (3 consultas),
  // guardadas 6 h por faixa de rank, em memória e em arquivo.
  const trackerPath = () => path.join(app.getPath('userData'), 'pvp-tracker.json');
  const FAIXAS_TRACKER = new Set(['todas', 'baixo', 'alto', 'bronze', 'prata', 'ouro', 'platina', 'diamante', 'mestre']);
  let trackerCache = null; // { [faixa]: { em, ... } }
  ipcMain.handle('poke:pvp:tracker', (_e, faixa0) => trackerLer(faixa0));
  async function trackerLer(faixa0) {
    const faixa = FAIXAS_TRACKER.has(faixa0) ? faixa0 : 'todas';
    if (!trackerCache) trackerCache = readJson(trackerPath(), {}) || {};
    const c = trackerCache[faixa];
    if (c && Date.now() - c.em < 6 * 3600 * 1000) return c;
    try {
      const especies = {};
      let base = null;
      for (let pagina = 0; pagina < 3; pagina++) {
        const u = new URL('https://pokeidle.io/tracker/api/meta');
        u.searchParams.set('ordem', 'uso'); u.searchParams.set('limite', '100'); u.searchParams.set('pagina', String(pagina));
        if (faixa !== 'todas') u.searchParams.set('faixa', faixa);
        const r = await fetch(u, { headers: { accept: 'application/json' } });
        if (!r.ok) break;
        const j = await r.json();
        base = base || j;
        for (const x of j.linhas || []) {
          especies[x.id] = { nome: x.nome, partidas: x.partidas, winrate: x.winrate, dano: x.danoPorEntrada, recebido: x.recebidoPorEntrada, sobrev: x.sobrevivencia, abates: x.abatesPorEntrada };
        }
        if (!(j.linhas || []).length || (pagina + 1) * 100 >= (j.total || 0)) break;
        await new Promise((res) => setTimeout(res, 400));
      }
      if (!Object.keys(especies).length) return c || null;
      const out = { em: Date.now(), faixa, temporada: base && base.temporada, amostra: base && base.amostra, especies };
      trackerCache[faixa] = out;
      try { fs.writeFileSync(trackerPath(), JSON.stringify(trackerCache)); } catch {}
      return out;
    } catch { return c || null; }
  }

  // ---------- 📊 COMPS DO TOP (27/11/2026, o jeito dos sites de TFT: MetaTFT / TFT Academy) ----------
  // Partidas REAIS do top 100 (Tracker público do jogo: ladder + partidas de cada um). Cada time vira uma "comp" (times que
  // dividem 3+ pokémon); para cada comp: jogos, vitórias, taxa de vitória (corrigida pela amostra), quantos jogadores usam,
  // PR médio, tendência (últimas 48 h × antes), o pokémon que carrega (mais dano) e quem sobrevive. CONFRONTOS: quando os
  // dois lados da partida são do top 100, a mesma partida aparece na lista dos dois (mesmo "em") — dá a comp contra comp sem
  // nenhuma consulta a mais. Leitura gentil: 51 consultas, uma a cada 0,5 s, no máximo 1× a cada 6 h (ou no botão).
  const compsPath = () => path.join(app.getPath('userData'), 'pvp-comps.json');
  let compsCache = null, compsLendo = null;
  ipcMain.handle('poke:pvp:comps', (_e, forcar) => compsLer(!!forcar));
  async function compsLer(forcar) {
    if (!compsCache) compsCache = readJson(compsPath(), null);
    // v2 (28/11/2026): a página do ladder começa em 0 — a 1 é do 51º ao 100º (a leitura antiga não era o top 100).
    // v3 (01/12/2026): top 100 — as páginas 0 (1º–50º) e 1 (51º–100º).
    if (compsCache && compsCache.v !== 3) compsCache = null;
    // 2 h (29/11/2026): as passivas entraram e o meta do top está mudando rápido (antes 6 h).
    if (compsCache && !forcar && Date.now() - compsCache.em < 2 * 3600 * 1000) return compsCache;
    if (compsLendo) return compsLendo;
    compsLendo = (async () => {
      const api = async (rota, q) => { const u = new URL(`https://pokeidle.io/tracker/api/${rota}`); for (const [k, v] of Object.entries(q || {})) u.searchParams.set(k, String(v)); const r = await fetch(u, { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`tracker ${rota} ${r.status}`); return r.json(); };
      const espera = (ms) => new Promise((res) => setTimeout(res, ms));
      const lad = await api('ladder', { pagina: 0, limite: 50 });
      let lad2 = null; try { lad2 = await api('ladder', { pagina: 1, limite: 50 }); } catch {}
      const top = [...(lad.linhas || []), ...((lad2 && lad2.linhas) || [])].slice(0, 100).map((l, i) => ({ nick: l.nick, pr: Number(l.pontos ?? l.pr) || 0, pos: Number(l.pos ?? l.posicao) || i + 1 }));
      const jogos = []; // { nick, em, venci, pr, pks:[{id,nome,nivel,dano,abates,caiu}], op }
      for (const t of top) {
        try {
          const j = await api('partidas', { nick: t.nick });
          for (const p of (j.partidas || []).slice(0, 25)) {
            const pks = ((p.eu && p.eu.pks) || []).map((k) => ({ id: Number(k.id), nome: k.nome, nivel: Number(k.nivel) || 0, dano: Number(k.dano) || 0, abates: Number(k.abates) || 0, caiu: !!k.caiu }));
            if (pks.length < 3) continue;
            jogos.push({ nick: t.nick, em: p.em, venci: !!p.venci, pr: Number(p.antes) || t.pr, pks, op: p.oponente && p.oponente.nick ? String(p.oponente.nick) : null, dur: Number(p.duracaoMs) || 0 });
          }
        } catch {}
        await espera(500);
      }
      // Agrupar em comps: núcleo = os 3 que mais aparecem juntos; time entra na comp com quem divide 3+ pokémon.
      const comps = [];
      const ids = (g) => g.pks.map((k) => k.id);
      for (const g of jogos.slice().sort((a, b) => String(a.em).localeCompare(String(b.em)))) {
        const s = new Set(ids(g));
        let c = comps.find((x) => x.core.filter((id) => s.has(id)).length >= 3);
        if (!c) { c = { core: ids(g).slice(0, 5), conta: new Map(), jogos: [] }; comps.push(c); }
        c.jogos.push(g); for (const id of s) c.conta.set(id, (c.conta.get(id) || 0) + 1);
        c.core = [...c.conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
      }
      const nomeDe = new Map(); for (const g of jogos) for (const k of g.pks) nomeDe.set(k.id, k.nome);
      const agora = Date.now(), H48 = 48 * 3600 * 1000;
      const wilson = (v, n) => { if (!n) return 0; const z = 1.28, ph = v / n; return (ph + z * z / (2 * n) - z * Math.sqrt((ph * (1 - ph) + z * z / (4 * n)) / n)) / (1 + z * z / n); };
      const compDe = new Map(); // jogo -> comp
      const out = comps.filter((c) => c.jogos.length >= 3).map((c, i) => {
        const n = c.jogos.length, v = c.jogos.filter((g) => g.venci).length;
        const rec = c.jogos.filter((g) => agora - Date.parse(g.em) < H48), ant = c.jogos.filter((g) => agora - Date.parse(g.em) >= H48);
        const wrR = rec.length ? rec.filter((g) => g.venci).length / rec.length : null, wrA = ant.length ? ant.filter((g) => g.venci).length / ant.length : null;
        // Quem carrega: a média da fatia do dano do time e o quanto termina de pé, por pokémon do núcleo.
        const mvp = c.core.map((id) => { let fat = 0, pe = 0, k = 0, ab = 0; for (const g of c.jogos) { const x = g.pks.find((p) => p.id === id); if (!x) continue; const tot = g.pks.reduce((s, p) => s + p.dano, 0) || 1; fat += x.dano / tot; pe += x.caiu ? 0 : 1; ab += x.abates; k++; } return { id, nome: nomeDe.get(id) || `#${id}`, uso: c.conta.get(id), dano: k ? Math.round((fat / k) * 100) : 0, pe: k ? Math.round((pe / k) * 100) : 0, abates: k ? Math.round((ab / k) * 10) / 10 : 0 }; });
        const obj = { id: i + 1, core: c.core, nomes: c.core.map((id) => nomeDe.get(id) || `#${id}`), jogos: n, vitorias: v, wr: Math.round((v / n) * 1000) / 10, wrAjust: Math.round(wilson(v, n) * 1000) / 10,
          jogadores: [...new Set(c.jogos.map((g) => g.nick))], pr: Math.round(c.jogos.reduce((s, g) => s + g.pr, 0) / n), nivel: Math.round(c.jogos.reduce((s, g) => s + g.pks.reduce((a, p) => a + p.nivel, 0) / g.pks.length, 0) / n),
          tendencia: { usoRec: rec.length, usoAnt: ant.length, wrRec: wrR == null ? null : Math.round(wrR * 100), wrAnt: wrA == null ? null : Math.round(wrA * 100) },
          mvp: mvp.sort((a, b) => b.dano - a.dano), duracao: Math.round(c.jogos.reduce((s, g) => s + g.dur, 0) / n / 1000) };
        for (const g of c.jogos) compDe.set(g, obj.id);
        return obj;
      });
      // Confrontos: a mesma partida na lista dos dois lados (mesmo "em" e os nicks cruzados).
      const porEm = new Map(); for (const g of jogos) { const k = `${g.em}`; (porEm.get(k) || porEm.set(k, []).get(k)).push(g); }
      const mt = new Map(); // "a|b" -> { v, n }
      for (const lista of porEm.values()) {
        for (const g of lista) {
          const o = lista.find((x) => x !== g && x.nick.toLowerCase() === String(g.op || '').toLowerCase());
          const a = compDe.get(g), b = o && compDe.get(o);
          if (!a || !b || a === b) continue;
          const k = `${a}|${b}`; const m = mt.get(k) || { v: 0, n: 0 }; m.n++; if (g.venci) m.v++; mt.set(k, m);
        }
      }
      for (const c of out) {
        const vs = [];
        for (const [k, m] of mt) { const [a, b] = k.split('|').map(Number); if (a === c.id && m.n >= 2) vs.push({ contra: b, n: m.n, wr: Math.round((m.v / m.n) * 100) }); }
        c.confrontos = vs.sort((x, y) => y.n - x.n);
      }
      // Tier como nos sites de TFT: só comp de verdade (2+ jogadores do top usando e 15+ jogos) entra na tier list, pela
      // vitória corrigida pela amostra (S = os ~15% melhores). Time de UM jogador só com vitória alta vira "⚡ anti-meta"
      // (o caso do Soshimaru): aparece à parte, porque ninguém mais joga assim.
      const ord = out.filter((c) => c.jogadores.length >= 2 && c.jogos >= 15).sort((a, b) => b.wrAjust - a.wrAjust);
      ord.forEach((c, i) => { const q = i / Math.max(1, ord.length); c.tier = q < 0.15 ? 'S' : q < 0.4 ? 'A' : q < 0.7 ? 'B' : 'C'; });
      for (const c of out) if (!c.tier) c.tier = c.jogadores.length === 1 && c.jogos >= 10 && c.wr >= 55 ? 'X' : 'N';
      out.sort((a, b) => ('SABCXN'.indexOf(a.tier) - 'SABCXN'.indexOf(b.tier)) || b.wrAjust - a.wrAjust);
      // Por pokémon, de TODAS as partidas (não só das comps): o meta real do Futuro meta no Trader.
      const porPk = new Map(); for (const g of jogos) for (const k of g.pks) { const o = porPk.get(k.nome) || { nome: k.nome, jogos: 0, vit: 0 }; o.jogos++; if (g.venci) o.vit++; porPk.set(k.nome, o); }
      const res = { v: 3, em: Date.now(), temporada: lad.temporada || null, jogadores: top.length, partidas: jogos.length, confrontos: [...mt.values()].reduce((s, m) => s + m.n, 0), comps: out.slice(0, 60), pokemons: [...porPk.values()].sort((a, b) => b.jogos - a.jogos).slice(0, 400) };
      compsCache = res;
      try { fs.writeFileSync(compsPath(), JSON.stringify(res)); } catch {}
      return res;
    })().catch((e) => ({ erro: String(e && e.message || e), ...(compsCache || {}) })).finally(() => { setTimeout(() => { compsLendo = null; }, 0); });
    return compsLendo;
  }

  // ---------- Tier list do Idleterino (PvP e PvE) ----------
  // Três fontes, cada uma com o seu peso, e a nota final vira S/A/B/C/D:
  //  · NOSSOS dados: o duelo do jogo contra os times do top 100 (candidatos do meta), o Tracker oficial (winrate real
  //    em partidas, com a amostra) e quantos times do top 100 usam a espécie;
  //  · o JOGO: em quantas hunts a espécie tira ×5,5/×2,5 com os tipos dela e o ataque base (PvE);
  //  · a STAFF (pokeidleguide.io, listas públicas de PvP e de hunt): referência, com peso menor.
  const staffPath = () => path.join(app.getPath('userData'), 'tier-staff.json');
  let staffCache = null;
  async function staffLer() {
    if (!staffCache) staffCache = readJson(staffPath(), null);
    if (staffCache && Date.now() - staffCache.em < 6 * 3600 * 1000) return staffCache;
    try {
      const r = await fetch('https://pokeidleguide.io/api/tier-staff', { headers: { accept: 'application/json' } });
      if (!r.ok) return staffCache;
      const j = await r.json();
      const listas = (j.listas || []).filter((l) => l && Array.isArray(l.linhas) && ['pvp', 'hunt', 'megas', 'comeco'].includes(l.categoria)).map((l) => ({
        id: l.id, categoria: l.categoria, titulo: String(l.titulo || ''), autor: l.autor ? `${l.autor.nome || ''}${l.autor.cargo ? ` (${l.autor.cargo})` : ''}` : '', atualizadaEm: l.atualizadaEm || l.criadaEm || null,
        linhas: l.linhas.map((x) => ({ rotulo: String(x.rotulo || ''), itens: (x.itens || []).map((s) => String(s)).filter((s) => /^[ps]:\d+$/.test(s)).map((s) => Number(s.slice(2))) })),
      }));
      staffCache = { em: Date.now(), listas };
      try { fs.writeFileSync(staffPath(), JSON.stringify(staffCache)); } catch {}
      return staffCache;
    } catch { return staffCache; }
  }
  // Nota de 0 a 1 pela posição na lista da staff (a 1ª linha vale 1, a última ~0,15). Várias listas: a média.
  function staffNotas(listas, cats) {
    const soma = {}, qtd = {};
    for (const l of listas.filter((x) => cats.includes(x.categoria))) {
      const n = l.linhas.length;
      l.linhas.forEach((ln, i) => { const v = n > 1 ? 1 - (i / (n - 1)) * 0.85 : 1; for (const id of ln.itens) { soma[id] = (soma[id] || 0) + v; qtd[id] = (qtd[id] || 0) + 1; } });
    }
    const out = {}; for (const id of Object.keys(soma)) out[id] = soma[id] / qtd[id];
    return out;
  }
  const limitar = (x) => Math.max(0, Math.min(1, x));
  // Tiers pela posição na lista ordenada pela nota: S (10%), A (20%), B (30%), C (25%), D (o resto).
  function emTiers(lista) {
    const n = lista.length; const cortes = [['S', 0.1], ['A', 0.3], ['B', 0.6], ['C', 0.85], ['D', 1]];
    // Quantos em cada tier (no mínimo 1 no S): o corte é pela posição, não por um valor fixo da nota.
    const ate = cortes.map(([t, c]) => [t, Math.max(1, Math.round(n * c))]);
    return lista.map((x, i) => ({ ...x, tier: (ate.find(([, k]) => i < k) || ['D'])[0] }));
  }
  let tierCache = null;
  ipcMain.handle('poke:tier', async (_e, forcar) => {
    if (!forcar && tierCache && Date.now() - tierCache.em < 30 * 60 * 1000) return tierCache;
    const v = views.get(mainAccId());
    if (!v || v.webContents.isDestroyed()) return { erro: 'A conta principal precisa estar aberta no app.' };
    const staff = (await staffLer()) || { listas: [] };
    const tracker = await trackerLer('todas').catch(() => null);
    const notaStaffPvp = staffNotas(staff.listas, ['pvp']);
    const notaStaffPve = staffNotas(staff.listas, ['hunt', 'megas']);
    // Uso no top 100 (quantos times usam cada espécie): vai para o jogo calcular os counters.
    const uso = {};
    if (pvpMeta && pvpMeta.perfis) for (const p of Object.values(pvpMeta.perfis)) { const vs = new Set(); for (const k of (p && p.time) || []) if (k.speciesId != null && !vs.has(k.speciesId)) { vs.add(k.speciesId); uso[k.speciesId] = (uso[k.speciesId] || 0) + 1; } }
    const nTimes = pvpMeta && pvpMeta.perfis ? Object.values(pvpMeta.perfis).filter((p) => p && Array.isArray(p.time) && p.time.length).length : 0;
    const usoLista = Object.entries(uso).map(([id, n]) => ({ id: Number(id), n }));
    const ids = [...new Set([...Object.keys(notaStaffPvp), ...Object.keys(notaStaffPve), ...Object.keys((tracker && tracker.especies) || {}), ...Object.keys(uso)].map(Number))];
    const jg = await v.webContents.executeJavaScript(`window.__idleterinoMercado && window.__idleterinoMercado.tierDados ? window.__idleterinoMercado.tierDados(${JSON.stringify(ids)}, ${JSON.stringify(usoLista)}) : null`).catch(() => null);
    if (!jg || !jg.pronto) return { erro: (jg && jg.erro) || 'A conta principal precisa estar logada no jogo.' };
    const fichaDe = (id) => jg.nomes[id] || (jg.pve || []).find((x) => x.id === Number(id)) || null;
    // ---- PvP ----
    const cand = new Map(((pvpMeta && pvpMeta.candidatos) || []).map((x) => [Number(x.speciesId), x]));
    const maxUso = Math.max(1, ...Object.values(uso));
    const tr = (tracker && tracker.especies) || {};
    const wrDe = (id) => { const t = tr[id]; if (!t || !(Number(t.partidas) >= 10)) return null; let wr = Number(t.winrate); if (wr > 1) wr /= 100; return { wr, n: Number(t.partidas) }; };
    const trIds = Object.entries(tr).filter(([, x]) => Number(x.partidas) >= 30).sort((a, b) => b[1].partidas - a[1].partidas).slice(0, 80).map(([id]) => Number(id));
    const idsPvp = new Set([...cand.keys(), ...trIds, ...Object.keys(notaStaffPvp).map(Number), ...Object.keys(uso).map(Number).filter((id) => uso[id] >= 2)]);
    const pvp = [];
    for (const id of idsPvp) {
      const f = fichaDe(id) || (cand.get(id) ? { id, nome: cand.get(id).nome, tipos: cand.get(id).tipos || [], lend: !!cand.get(id).lend } : tr[id] ? { id, nome: tr[id].nome, tipos: [] } : null);
      if (!f || !f.nome) continue;
      const partes = []; const motivos = [];
      const c = cand.get(id);
      if (c && c.win != null) { partes.push([0.4, limitar((c.win - 0.3) / 0.5)]); motivos.push(`vence ${Math.round(c.win * 100)}% dos duelos contra o top 100`); }
      const w = wrDe(id);
      if (w) {
        const wrAj = (w.wr * w.n + 0.5 * 50) / (w.n + 50); // amostra pequena puxa para 50%
        partes.push([0.25, limitar((wrAj - 0.4) / 0.25)]);
        motivos.push(`winrate ${Math.round(w.wr * 100)}% em ${w.n.toLocaleString('pt-BR')} partidas no Tracker`);
      }
      if (uso[id]) { partes.push([0.15, uso[id] / maxUso]); motivos.push(`${uso[id]} time(s) do top 100 usam`); }
      // A staff só SOMA (estar no D da lista deles não é pior do que não estar): ×0,90 fora da lista, até ×1,00 no topo.
      const st = notaStaffPvp[id];
      if (st != null) motivos.push(`na lista de PvP da staff (${st >= 0.8 ? 'no topo' : st >= 0.5 ? 'no meio' : 'embaixo'})`);
      const fontes = partes.length;
      if (!fontes && st == null) continue;
      const pw = partes.reduce((s2, [w2]) => s2 + w2, 0);
      const base = pw ? partes.reduce((s2, [w2, x]) => s2 + w2 * x, 0) / pw : 0.45; // só a staff, sem dado nosso: nota neutra
      const nota = base * (0.85 + 0.05 * Math.min(3, fontes)) * (st != null ? 0.9 + 0.1 * st : 0.9);
      pvp.push({ id, nome: f.nome, tipos: f.tipos || [], lend: !!f.lend, mega: /^Mega /.test(f.nome), nota: Math.round(nota * 1000) / 1000, fontes, motivos });
    }
    pvp.sort((a, b) => b.nota - a.nota);
    // ---- PvP: os MAIS USADOS do top 100 ----
    const maisUsados = Object.entries(uso).map(([id, n]) => {
      const f = fichaDe(id) || (cand.get(Number(id)) ? { nome: cand.get(Number(id)).nome, tipos: cand.get(Number(id)).tipos || [] } : null);
      if (!f || !f.nome) return null;
      const w = wrDe(id); const c = cand.get(Number(id));
      return { id: Number(id), nome: f.nome, tipos: f.tipos || [], lend: !!f.lend, n, pct: nTimes ? Math.round((n / nTimes) * 100) : null,
        wr: w ? Math.round(w.wr * 100) : null, partidas: w ? w.n : null, win: c && c.win != null ? Math.round(c.win * 100) : null };
    }).filter(Boolean).sort((a, b) => b.n - a.n || (b.wr || 0) - (a.wr || 0)).slice(0, 40);
    // ---- PvP: COUNTERS do meta (bate super efetivo nos mais usados, apanha pouco deles, e tem força para isso) ----
    const porId = new Map((jg.pve || []).map((x) => [x.id, x]));
    const counters = (jg.counters || []).map((k) => {
      const f = porId.get(k.id); if (!f) return null;
      const c = cand.get(k.id);
      const forca = c && c.win != null ? limitar((c.win - 0.3) / 0.5) : limitar((f.bst - 450) / 250) * 0.7;
      const nota = 0.6 * limitar((k.vant - 0.5 * k.risco) / 0.6) + 0.4 * forca;
      const nomeDe = (id) => { const g = fichaDe(id); return g && g.nome ? g.nome : `#${id}`; };
      return { id: k.id, nome: f.nome, tipos: f.tipos, lend: !!f.lend, nota: Math.round(nota * 1000) / 1000, vant: Math.round(k.vant * 100), risco: Math.round(k.risco * 100),
        win: c && c.win != null ? Math.round(c.win * 100) : null, bate: k.bate.map(nomeDe) };
    }).filter((x) => x && x.vant >= 15).sort((a, b) => b.nota - a.nota).slice(0, 60);
    // ---- PvE (farm) ----
    // Pedido do dono (17/11/2026): para farmar o que importa é BATER e ser RÁPIDO — ataque ou SP-ataque (o maior) e
    // velocidade. Tanque (HP e defesas altos, ataque baixo, lento) não serve para farm, mesmo com bons tipos. Os tipos
    // contra as hunts (×5,5 / ×2,5) ainda contam, mas pesam menos que os status.
    const lista = jg.pve || [];
    const maxCob = Math.max(1, ...lista.map((x) => x.x55 + 0.4 * x.x25));
    const pve = lista.map((x) => {
      const s = x.st || { atk: x.atk, spa: 0, spe: 60, hp: 60, def: 60, spd: 60 };
      const ofens = Math.max(s.atk, s.spa), aguenta = (s.hp + s.def + s.spd) / 3;
      const ofN = limitar((ofens - 60) / 110), spN = limitar((s.spe - 40) / 100);
      const farm = 0.55 * ofN + 0.45 * spN;
      const cob = (x.x55 + 0.4 * x.x25) / maxCob;
      const tanque = aguenta > ofens * 1.05 && s.spe < 80;
      const perfil = tanque ? 'tanque' : s.spe >= 95 && ofens >= 110 ? 'rapido' : ofens >= 120 ? 'forte' : s.spe < 55 ? 'lento' : 'medio';
      const motivos = [`ATK ${s.atk} · SP.ATK ${s.spa} · VEL ${s.spe}`, `tira ×5,5 em ${x.x55} e ×2,5 em ${x.x25} das ${jg.hunts} hunts`];
      if (tanque) motivos.push(`perfil de tanque (HP e defesas ${Math.round(aguenta)} × ataque ${ofens}): aguenta, mas mata devagar`);
      else if (s.spe < 55) motivos.push(`lento (VEL ${s.spe}): ataca menos vezes`);
      const st = notaStaffPve[x.id];
      if (st != null) motivos.push(`na lista de hunt/megas da staff (${st >= 0.8 ? 'no topo' : st >= 0.5 ? 'no meio' : 'embaixo'})`);
      const base = (0.25 * cob + 0.75 * farm) * (tanque ? 0.8 : 1);
      return { id: x.id, nome: x.nome, tipos: x.tipos, lend: x.lend, mega: x.mega, st: s, perfil, hunt: x.hunt || null,
        nota: Math.round(base * (st != null ? 0.95 + 0.05 * st : 0.95) * 1000) / 1000, motivos };
    }).sort((a, b) => b.nota - a.nota);
    tierCache = {
      em: Date.now(), pvp: emTiers(pvp.slice(0, 60)), pve: emTiers(pve.slice(0, 80)), maisUsados, counters: emTiers(counters), nTimes,
      fontes: { metaEm: pvpMeta ? pvpMeta.at : null, trackerEm: tracker ? tracker.em : null, trackerAmostra: tracker ? tracker.amostra : null, temporada: tracker ? tracker.temporada : null,
        staff: staff.listas.map((l) => ({ titulo: l.titulo, categoria: l.categoria, autor: l.autor, atualizadaEm: l.atualizadaEm })), hunts: jg.hunts },
    };
    return tierCache;
  });
  ipcMain.handle('poke:pvp:refresh', () => {
    if (pvpRunning) return { ok: true, running: true };
    if (pvpMeta && Date.now() - pvpMeta.at < 30 * 60 * 1000) return { ok: false, error: 'O meta foi atualizado há pouco. Dá para pedir de novo 30 min depois da última leitura.' };
    pvpCollect(true).catch(() => {});
    return { ok: true, running: true };
  });
  // ---------- 📋 PAINEL DO IDLETERINO FORA DO ULTRA (27/11/2026) ----------
  // A escolha: 'duas' (padrão), 'faixa' (em cima de cada conta, na tela do app), 'estoque' (no GASTOS do Economia do
  // jogo) ou 'nenhum'. A faixa lê um resumo pequeno de cada conta a cada 8 s, só com a tela do PokeIdle aberta.
  const RESUMO_MS = 8 * 1000;
  const PAINEIS = ['duas', 'faixa', 'estoque', 'nenhum'];
  const painelDe = () => (PAINEIS.includes(config.painel) ? config.painel : 'duas');
  const comFaixa = () => ['duas', 'faixa'].includes(painelDe());
  const comEstoque = () => ['duas', 'estoque'].includes(painelDe());
  const resumos = new Map(); // id -> resumo da conta
  function mandarPainelCfg(id) {
    const v = views.get(id);
    if (!v || v.webContents.isDestroyed()) return;
    v.webContents.executeJavaScript(`window.__idleterinoMercado && window.__idleterinoMercado.painelCfg ? window.__idleterinoMercado.painelCfg(${JSON.stringify({ estoque: comEstoque() })}) : null`).catch(() => {});
  }
  let lendoResumos = false;
  async function lerResumos() {
    if (!visible || !comFaixa() || lendoResumos) return;
    lendoResumos = true;
    try {
      const out = {};
      for (const [id, v] of views) {
        const a = account(id);
        if (!a || !isPokeIdle(urlOf(a)) || v.webContents.isDestroyed() || v.webContents.isLoading()) continue;
        const r = await v.webContents.executeJavaScript('window.__idleterinoMercado && window.__idleterinoMercado.resumo ? window.__idleterinoMercado.resumo() : null').catch(() => null);
        if (r) { resumos.set(id, { ...r, at: Date.now() }); out[id] = resumos.get(id); }
      }
      if (Object.keys(out).length) send('resumo', out);
    } finally { lendoResumos = false; }
  }
  ipcMain.handle('poke:painel', (_e, p) => {
    if (PAINEIS.includes(p)) { config.painel = p; saveConfig(); }
    for (const id of views.keys()) mandarPainelCfg(id);
    if (comFaixa()) setTimeout(() => lerResumos().catch(() => {}), 300);
    return snapshot();
  });

  ipcMain.handle('poke:view', (_e, isVisible, rect, tileRects) => {
    for (const a0 of config.accounts) esperaUltra(a0.id); // quem estava na tela antes da troca
    const before = config.accounts.map((a) => isShown(a.id)).join();
    visible = !!isVisible;
    bounds = rect ? toRect(rect) : bounds;
    tiles = null;
    if (tileRects && typeof tileRects === 'object') {
      tiles = {};
      for (const [id, r] of Object.entries(tileRects)) if (account(id) && r && r.width > 0 && r.height > 0) tiles[id] = toRect(r);
    }
    layout();
    // Abriu a tela do PokeIdle: a faixa ganha números logo (sem esperar os 8 s).
    if (visible && comFaixa() && (!resumos.size || [...resumos.values()].some((r) => Date.now() - r.at > RESUMO_MS))) setTimeout(() => lerResumos().catch(() => {}), 200);
    // Quem entrou ou saiu da tela troca de modo (se "ULTRA automático no fundo" estiver ligado).
    if (config.autoBackgroundUltra && before !== config.accounts.map((a) => isShown(a.id)).join()) for (const a of config.accounts) applyMode(a.id);
    return true;
  });

  // ---------- TRADER (escondido, só no app do dono): o Market de 5 em 5 min pela conta principal ----------
  // A conta principal varre as ofertas novas, compara com a Tabela de preços do jogo e avisa as pechinchas.
  // Compra sozinha só em COINS e só dentro dos limites daqui (gema: só avisa). Tudo desligado por padrão.
  // TRADER: só no PC do dono (trader-main.js fica fora do Git e do app público). Sem o arquivo, nada existe.
  // PokeIdle App (mentainf2-oss): no lugar do Trader pago do Idleterino entra o nosso app — roda em TODAS as contas
  // (pkapp-main.js), com o painel de Lucro e a coordenação entre contas. Sem licença, sem pacote fechado.
  let trader = null;
  const traderArgs = { ipcMain, views, mainAccId, config, saveConfig, send, ctx, app, path, fs, accounts: () => config.accounts };
  try { trader = require('./pkapp-main')(traderArgs); } catch (e) { console.error('[pkapp]', e); }
  let traderTick = null;
  const ligarTick = () => { if (trader && !traderTick) { traderTick = setInterval(() => trader.tick().catch(() => {}), 30 * 1000); timers.push(traderTick); } };
  function vigiarPlano() {}
  const timers = [];
  let iniciado = false;
  vigiarPlano();
  function start() {
    loadConfig();
    for (const a of config.accounts) createView(a);
    timers.push(setInterval(readAll, READ_MS));
    timers.push(setInterval(autoOptimize, 60 * 1000));
    timers.push(setInterval(() => lerResumos().catch(() => {}), RESUMO_MS));
    iniciado = true;
    ligarTick();
    setTimeout(askMarket, 60 * 1000);
    // PvP: confere de hora em hora se o meta tem mais de um dia; a primeira, 3 min depois de abrir.
    setTimeout(() => pvpCollect().catch(() => {}), 3 * 60 * 1000);
    timers.push(setInterval(() => pvpCollect().catch(() => {}), 60 * 60 * 1000));
    setTimeout(() => pvpSnapshotMe().catch(() => {}), 2 * 60 * 1000);
    timers.push(setInterval(() => pvpSnapshotMe().catch(() => {}), 60 * 60 * 1000));
    timers.push(setInterval(() => pvpWatch().catch(() => {}), 30 * 60 * 1000));
    // Radar de atualizações do jogo: 90 s depois de abrir e a cada 30 min.
    setTimeout(() => radarCheck().catch(() => {}), 90 * 1000);
    timers.push(setInterval(() => radarCheck().catch(() => {}), 30 * 60 * 1000));
    // Com o comércio da guild ligado, a leitura dos anúncios vem a cada 5 min (senão, 10 min).
    timers.push(setInterval(() => { const cada = ctx.comercioAtivo && ctx.comercioAtivo() ? 5 * 60 * 1000 : MARKET_MS; if (Date.now() - lastMarket >= cada - 5000) askMarket(); }, 60 * 1000));
  }
  const api = {
    partitions: () => config.accounts.map((a) => partitionOf(a.id)),
    reloadAll: () => { for (const v of views.values()) if (!v.webContents.isDestroyed()) v.webContents.reload(); },
    start, snapshot, setMain: (w) => { mainWin = w; mainWin.on('resize', () => send('relayout', true)); },
    trayInfo: () => ({ accounts: config.accounts.length }),
    noteOutside,
    // Para o diário (modo noite e painel): ler as contas e trocar o modo / o otimizar sozinho.
    accounts: () => config.accounts.map((a) => ({ ...a, isPoke: isPokeIdle(urlOf(a)) })),
    // "Levar para o celular": o login do PokeIdle desta conta (o `sessao` da página), só a pedido da pessoa.
    lerSessao: async (id) => {
      const v = views.get(id);
      if (!v || v.webContents.isDestroyed()) return null;
      const txt = await v.webContents.executeJavaScript("localStorage.getItem('sessao')").catch(() => null);
      try { return txt ? JSON.parse(txt) : null; } catch { return null; }
    },
    infoOf: (id) => info.get(id) || null,
    setModes: (map) => { for (const [id, m] of Object.entries(map || {})) { const a = account(id); if (a && MODES[m] && a.mode !== m) { a.mode = m; applyMode(id); } } saveConfig(); send('status', snapshot()); },
    getOptimizeEvery: () => config.optimizeEvery || 0,
    mainId: () => mainAccId(),
    refreshMarket: () => { if (Date.now() - lastMarket > 60 * 1000) askMarket(); },
    // Comércio: a nota e os stats da ficha de um anúncio, calculados na página do jogo desta conta.
    fichaNota: async (accId, f) => {
      const v = views.get(accId);
      if (!v || v.webContents.isDestroyed()) return null;
      return v.webContents.executeJavaScript(`window.__idleterinoMercado && window.__idleterinoMercado.fichaNota ? window.__idleterinoMercado.fichaNota(${JSON.stringify(f)}) : null`).catch(() => null);
    },
    // Link do #comércio no Discord: leva ao anúncio no Market do jogo, na conta logada (a da frente,
    // senão a principal). Usa o mesmo caminho do link de anúncio do chat do jogo: o jogo busca o
    // anúncio na hora e mostra a folha dele. Comprar continua sendo um clique da pessoa.
    abrirAnuncio: async (anuncioId) => {
      const n = Number(anuncioId);
      if (!Number.isSafeInteger(n) || n <= 0) return { erro: 'Link de anúncio inválido.' };
      const logada = (a) => a && isPokeIdle(urlOf(a)) && views.get(a.id) && (info.get(a.id) || {}).logged;
      const acc = [account(config.selected), account(mainAccId()), ...config.accounts].find(logada);
      if (!acc) return { erro: 'Entre numa conta do PokeIdle no Idleterino para ver o anúncio.' };
      for (const a0 of config.accounts) esperaUltra(a0.id); // quem estava na tela antes da troca
      const prev = config.selected;
      config.selected = acc.id; saveConfig();
      frozen.delete(acc.id);
      if (config.autoBackgroundUltra) { if (prev && prev !== acc.id) applyMode(prev); applyMode(acc.id); }
      layout();
      send('abrir', snapshot());
      // No ULTRA o jogo esconde tudo: sai dele pelo botão "Sair" da própria caixa (sem recarregar) e,
      // quando a pessoa fechar o Market, o app põe a conta de volta no modo dela.
      const js = `(async () => { const dorme = (ms) => new Promise((r) => setTimeout(r, ms)); let saiuUltra = false;
        for (let i = 0; i < 60; i++) { const box = document.getElementById('chat-msgs');
          if (box && document.querySelector('.menu-topo')) {
            const sair = document.documentElement.classList.contains('modo-ultra') && document.getElementById('ultra-sair');
            if (sair) { sair.click(); saiuUltra = true; await dorme(700); }
            const b = document.createElement('button'); b.type = 'button'; b.className = 'm-anuncio-link';
            b.dataset.anuncio = '${n}'; b.style.display = 'none'; box.appendChild(b); b.click(); b.remove(); return { ok: true, saiuUltra }; }
          await dorme(250); } return { ok: false }; })()`;
      const wc = views.get(acc.id).webContents;
      const r = await wc.executeJavaScript(js).catch(() => ({ ok: false }));
      if (r.saiuUltra) {
        // Volta para o ULTRA quando o Market fechar (confere a cada 3 s, por até 30 min).
        const fim = Date.now() + 30 * 60 * 1000;
        const vigia = setInterval(async () => {
          if (wc.isDestroyed()) return clearInterval(vigia);
          const aberto = await wc.executeJavaScript("(() => { const m = document.getElementById('modal'); return !!m && getComputedStyle(m).display !== 'none'; })()").catch(() => false);
          if (!aberto || Date.now() > fim) { clearInterval(vigia); applyMode(acc.id); }
        }, 3000);
      }
      const i = info.get(acc.id) || {};
      return r.ok ? { ok: true, nick: i.nick && i.nick !== '—' ? i.nick : acc.name } : { erro: 'O jogo ainda está carregando. Clique no link de novo em instantes.' };
    },
    // ⏱️ Desempenho (Ajustes): o processo de cada conta do PokeIdle, com o nome e o modo.
    processos: () => [...views].map(([id, v]) => { try { const a = account(id) || {}; const i = info.get(id) || {}; return { pid: v.webContents.getOSProcessId(), nome: i.nick && i.nick !== '—' ? i.nick : a.name, modo: a.mode || null }; } catch { return null; } }).filter(Boolean),
    naTorre: () => { try { return !!(trader && trader.naTorre && trader.naTorre()); } catch { return false; } },
    setOptimizeEvery: (min) => { config.optimizeEvery = [0, 30, 60, 120, 300].includes(Number(min)) ? Number(min) : 0; saveConfig(); send('status', snapshot()); },
  };
  return api;
};
