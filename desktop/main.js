// Idleterino — a casca do app: janela, bandeja, atualização, iniciar com o sistema e o registro de
// quais sites cada sessão pode abrir. Twitch e Kick moram em platforms/ (cada um com seu login,
// sua configuração e seus canais de IPC "twitch:..." e "kick:..."). O PokeIdle mora em pokeidle.js.
const { app, BrowserWindow, ipcMain, session, shell, Tray, Menu, Notification, nativeImage, powerMonitor, dialog, clipboard, webContents, screen } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

// Lives e jogo rodando mesmo com janelas ocultas ou minimizadas.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-background-media-suspend');
// AudioServiceOutOfProcess (14/12/2026, medido): o som roda dentro do núcleo do app em vez de um processo só para ele —
// as lives estão mudas e o jogo toca pouco; com a live da Twitch, 661 → 527 MB no total (um processo a menos).
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,BackgroundVideoTrackOptimization,IntensiveWakeUpThrottling,AudioServiceOutOfProcess');
app.commandLine.appendSwitch('js-flags', '--max-semi-space-size=1');
// 🧹 (28/11/2026) Páginas do MESMO site na MESMA sessão dividem um processo só: as lives da Twitch (e a página leve da
// Twitch) viram 1 processo, as da Kick outro. Cada processo a menos poupa ~40–60 MB. Medido com 7 janelas de live:
// 7 processos → 2 e 240 MB a menos. As contas do PokeIdle têm sessão própria cada uma: continuam separadas.
app.commandLine.appendSwitch('process-per-site');

// Pasta de dados alternativa (testes sem mexer na instalação de verdade).
if (process.env.IDLETERINO_DATA) app.setPath('userData', process.env.IDLETERINO_DATA);

// ---------- 🖥️ MODO SEGURO DE VÍDEO + REGISTRO (25/11/2026: tela preta em vários PCs desde a manhã) ----------
// Janela inteira preta (nem a barra lateral) e contas "travando" juntas = o processo de VÍDEO (GPU), que é um só para
// todas as janelas do app, travou ou caiu — começou com o jogo v50 (Pokédex de 1.025 espécies, Gigantamax novos).
// O app se cura sozinho: se a tela não desenha nos primeiros 30 s, ou se o processo de vídeo cai 2× em 10 min, ele
// reabre com a aceleração de vídeo DESLIGADA (o Chrome desenha pelo processador). Dá para religar em Ajustes.
// E tudo vai para um registro (logs/idleterino.log) que a pessoa pode mandar.
const logArq = () => path.join(app.getPath('userData'), 'logs', 'idleterino.log');
function logApp(msg) {
  try {
    fs.mkdirSync(path.dirname(logArq()), { recursive: true });
    fs.appendFileSync(logArq(), `${new Date().toISOString()} v${app.getVersion()} ${msg}\n`);
    if (fs.statSync(logArq()).size > 512 * 1024) fs.writeFileSync(logArq(), fs.readFileSync(logArq(), 'utf8').slice(-256 * 1024));
  } catch {}
}
const videoArq = () => path.join(app.getPath('userData'), 'video-seguro.json');
let videoSeguro = null;
try { videoSeguro = JSON.parse(fs.readFileSync(videoArq(), 'utf8')); } catch {}
// Sem a placa de vídeo o processador desenha tudo. Se foi o app que desligou, tenta de novo ao abrir:
// depois de 1 dia, e se cair outra vez, 4, 16 e 30 dias. Desligada pela pessoa em Ajustes: não mexe.
function horaDeReligar(v, agora) { return !!(v && v.ligado && v.em > 0 && !/pela pessoa/.test(v.motivo || '') && agora - v.em >= Math.min(30, 4 ** (v.tentativas || 0)) * 86400000); }
if (horaDeReligar(videoSeguro, Date.now())) {
  videoSeguro = { ...videoSeguro, ligado: false, tentativas: (videoSeguro.tentativas || 0) + 1 };
  try { fs.writeFileSync(videoArq(), JSON.stringify(videoSeguro)); } catch {}
  logApp(`aceleração de vídeo: tentando de novo (tentativa ${videoSeguro.tentativas})`);
}
if (videoSeguro && videoSeguro.ligado) app.disableHardwareAcceleration();
function ligarVideoSeguro(motivo) {
  if (videoSeguro && videoSeguro.ligado) return false; // já está no modo seguro: não fica reabrindo
  videoSeguro = { ligado: true, motivo, em: Date.now(), tentativas: (videoSeguro && videoSeguro.tentativas) || 0 };
  try { fs.writeFileSync(videoArq(), JSON.stringify(videoSeguro)); } catch {}
  logApp(`MODO SEGURO DE VÍDEO ligado: ${motivo}. Reabrindo o app.`);
  app.relaunch();
  app.exit(0);
  return true;
}
const quedasGpu = [];
app.on('child-process-gone', (_e, d) => {
  logApp(`processo ${d.type}${d.name ? ` (${d.name})` : ''} saiu: ${d.reason}, código ${d.exitCode}`);
  if (d.type === 'GPU' && d.reason !== 'clean-exit') {
    quedasGpu.push(Date.now());
    while (quedasGpu.length && Date.now() - quedasGpu[0] > 10 * 60 * 1000) quedasGpu.shift();
    if (quedasGpu.length >= 2) ligarVideoSeguro(`o processo de vídeo caiu ${quedasGpu.length}× em 10 min`);
  }
});
app.on('render-process-gone', (_e, wc, d) => { try { logApp(`página saiu: ${d.reason} · ${String(wc.getURL()).slice(0, 80)}`); } catch {} });
process.on('uncaughtException', (e) => { logApp(`erro no processo principal: ${String(e && e.stack || e).slice(0, 600)}`); });
// Twitch e Kick recusam login de navegador desconhecido: o app se apresenta como o Chrome que ele é.
// As contas do PokeIdle usam a identificação original (o Google aceita o login com ela; ver pokeidle.js).
const ORIGINAL_UA = app.userAgentFallback;
app.userAgentFallback = app.userAgentFallback.replace(/ (Electron|idleterino|Idleterino)\/\S+/g, '');

const isLinux = process.platform === 'linux';
const ICON = path.join(__dirname, 'build', 'icon.png');

// ---------- Configuração da casca ----------
const configPath = () => path.join(app.getPath('userData'), 'pokeidle-app.json');
const DEFAULT_CONFIG = { platforms: { twitch: true, kick: true }, contas: { twitch: 1, kick: 1 }, trayHintShown: false, lastSeenVersion: null };
let config = { ...DEFAULT_CONFIG };
let firstRun = false;
function loadConfig() {
  firstRun = !fs.existsSync(configPath());
  try { config = { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(configPath(), 'utf8')) }; } catch {}
  config.platforms = { ...DEFAULT_CONFIG.platforms, ...config.platforms };
  config.contas = { ...DEFAULT_CONFIG.contas, ...config.contas };
  saveConfig();
}
function saveConfig() { fs.writeFileSync(configPath(), JSON.stringify(config, null, 2)); }

// ---------- 🖥️ Tamanho da janela (o dono, 28/11/2026: "uma opção de resolução quando abrir o app e com ele aberto, da
// forma que quiser, com base no seu monitor") ----------
// config.janela = { abrir: 'ultimo' | 'max' | 'tamanho' | 'padrao', w, h, ultimo: { x, y, w, h, max } }.
const JANELA_PADRAO = [1440, 900], JANELA_MIN = [980, 620], JANELA_MIN_PEQ = [800, 500];
const JANELA_TAMANHOS = [[1280, 720], [1366, 768], [1440, 900], [1600, 900], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]];
const janelaCfg = () => ({ abrir: 'ultimo', ...(config.janela || {}) });
const minDe = (w, h) => (w < JANELA_MIN[0] || h < JANELA_MIN[1] ? JANELA_MIN_PEQ : JANELA_MIN);
// Cabe no monitor (área útil, sem a barra de tarefas) e fica centralizada nele.
function caberNo(display, w, h) {
  const a = display.workArea;
  const W = Math.max(JANELA_MIN_PEQ[0], Math.min(Math.round(w), a.width)), H = Math.max(JANELA_MIN_PEQ[1], Math.min(Math.round(h), a.height));
  return { width: W, height: H, x: a.x + Math.round((a.width - W) / 2), y: a.y + Math.round((a.height - H) / 2) };
}
function janelaInicial() {
  const c = janelaCfg();
  const prim = screen.getPrimaryDisplay();
  if (c.abrir === 'max') return { bounds: caberNo(prim, JANELA_PADRAO[0], JANELA_PADRAO[1]), max: true, min: JANELA_MIN };
  if (c.abrir === 'tamanho' && c.w > 0 && c.h > 0) return { bounds: caberNo(prim, c.w, c.h), max: false, min: minDe(c.w, c.h) };
  if (c.abrir === 'ultimo' && c.ultimo && c.ultimo.w > 0) {
    // Volta onde estava, se aquele monitor ainda existir (senão, no principal).
    const d = screen.getDisplayMatching({ x: c.ultimo.x, y: c.ultimo.y, width: c.ultimo.w, height: c.ultimo.h });
    const dentro = d && c.ultimo.x >= d.bounds.x - 50 && c.ultimo.y >= d.bounds.y - 50 && c.ultimo.x < d.bounds.x + d.bounds.width - 100;
    const b = dentro ? { x: c.ultimo.x, y: c.ultimo.y, width: Math.min(c.ultimo.w, d.workArea.width), height: Math.min(c.ultimo.h, d.workArea.height) } : caberNo(prim, c.ultimo.w, c.ultimo.h);
    return { bounds: b, max: !!c.ultimo.max, min: minDe(b.width, b.height) };
  }
  return { bounds: caberNo(prim, JANELA_PADRAO[0], JANELA_PADRAO[1]), max: false, min: JANELA_MIN };
}
// Guarda como a janela está (tamanho, posição, maximizada) para o "do jeito que fechou".
function vigiarJanela(win) {
  let t = null;
  const guardar = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
      const max = win.isMaximized(); const b = max ? win.getNormalBounds() : win.getBounds();
      config.janela = { ...janelaCfg(), ultimo: { x: b.x, y: b.y, w: b.width, h: b.height, max } };
      saveConfig();
    }, 800);
  };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, guardar);
}
function janelaEstado() {
  const win = mainWin && !mainWin.isDestroyed() ? mainWin : null;
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const b = win ? win.getBounds() : null;
  return { cfg: janelaCfg(), monitor: { w: d.workArea.width, h: d.workArea.height, total: [d.size.width, d.size.height], escala: d.scaleFactor, fisico: [Math.round(d.size.width * d.scaleFactor), Math.round(d.size.height * d.scaleFactor)] },
    atual: b ? { w: b.width, h: b.height, max: win.isMaximized(), cheia: win.isFullScreen() } : null,
    tamanhos: JANELA_TAMANHOS.filter(([w, h]) => w <= d.workArea.width && h <= d.workArea.height), padrao: JANELA_PADRAO, minimo: JANELA_MIN_PEQ };
}
ipcMain.handle('app:janela', (_e, o) => {
  const win = mainWin && !mainWin.isDestroyed() ? mainWin : null;
  if (o && typeof o === 'object') {
    const c = janelaCfg();
    if (['ultimo', 'max', 'tamanho', 'padrao'].includes(o.abrir)) c.abrir = o.abrir;
    if (Number(o.w) > 0 && Number(o.h) > 0) { c.w = Math.max(JANELA_MIN_PEQ[0], Math.min(10000, Math.round(Number(o.w)))); c.h = Math.max(JANELA_MIN_PEQ[1], Math.min(10000, Math.round(Number(o.h)))); }
    config.janela = c; saveConfig();
    if (win && o.aplicar) {
      if (win.isFullScreen()) win.setFullScreen(false);
      if (o.aplicar === 'max') win.maximize();
      else if (o.aplicar === 'cheia') win.setFullScreen(true);
      else {
        const pct = Number(o.pct) > 0 ? Math.min(1, Number(o.pct)) : 0;
        const d = screen.getDisplayMatching(win.getBounds());
        const w = pct ? d.workArea.width * pct : c.w, h = pct ? d.workArea.height * pct : c.h;
        if (win.isMaximized()) win.unmaximize();
        const nb = caberNo(d, w, h);
        const m = minDe(nb.width, nb.height); win.setMinimumSize(m[0], m[1]);
        win.setBounds(nb);
      }
    }
  }
  return janelaEstado();
});

// ---------- Quais sites cada sessão pode abrir ----------
// Cada módulo registra a sua partição e a sua regra. A janela do app (sessão padrão) só abre os
// próprios arquivos. Pop-ups de login abrem numa janela normal com a mesma sessão.
const trusts = new Map(); // partição -> (url) => boolean
function trustFor(wc) {
  for (const [partition, fn] of trusts) if (wc.session === session.fromPartition(partition)) return { partition, fn };
  return null;
}
let lastOutside = 0;
function openOutside(url) {
  try { if (new URL(url).protocol !== 'https:') return; } catch { return; }
  if (Date.now() - lastOutside < 2000) return;
  lastOutside = Date.now();
  shell.openExternal(url).catch(() => {});
}
const sessoesComDownload = new WeakSet();
app.on('web-contents-created', (_e, wc) => {
  // Ferramentas de desenvolvedor fechadas no app instalado: ninguém abre o console de uma conta
  // para copiar cookies ou injetar código.
  if (app.isPackaged) wc.on('devtools-opened', () => wc.closeDevTools());
  // Nenhuma página baixa programa (exe, scripts, instaladores) pelo app.
  // 5.67: um ouvinte de download por SESSÃO (antes era um por página: com a página fechada, o ouvinte velho chamava a página
  // destruída e dava o erro de JavaScript do processo principal ao salvar a planilha, travando o app)
  const sess = wc.session;
  if (sess && !sessoesComDownload.has(sess)) {
    sessoesComDownload.add(sess);
    const contaPoke = () => { try { return /[\\/]Partitions[\\/]poke-/i.test(String(sess.storagePath || '')) || /^persist:poke-/.test(String((trustFor(wc) || {}).partition || '')); } catch { return /[\\/]Partitions[\\/]poke-/i.test(String(sess.storagePath || '')); } };
    sess.on('will-download', (event, item) => {
      try {
        const nome = item.getFilename();
        // Nenhuma página baixa programa (exe, scripts, instaladores) pelo app.
        if (/\.(exe|msi|bat|cmd|com|scr|ps1|vbs|js|jar|dll|appimage|deb|sh|apk|dmg|pkg)$/i.test(nome)) return event.preventDefault();
        // PokeIdle App: a planilha .csv/.xlsx das contas vai calada para Documentos\PokeIdle App\planilhas (sem janela de salvar);
        // guarda 14 dias e apaga as mais velhas
        if ((/\.(csv|xlsx)$/i.test(nome) && contaPoke()) || /^pokeidle-vendas-.*\.csv$/i.test(nome)) {
          let pasta = path.join(app.getPath('documents'), 'PokeIdle App', 'planilhas');
          try { fs.mkdirSync(pasta, { recursive: true }); } catch { pasta = path.join(app.getPath('userData'), 'planilhas'); fs.mkdirSync(pasta, { recursive: true }); }
          item.setSavePath(path.join(pasta, nome.replace(/[\\/:*?"<>|]/g, '_')));
          const lim = Date.now() - 14 * 86400_000;
          for (const f of fs.readdirSync(pasta)) { const fp = path.join(pasta, f); try { if (/\.csv$/i.test(f) && fs.statSync(fp).mtimeMs < lim) fs.unlinkSync(fp); } catch {} }
        }
      } catch (e) { try { logApp(`download: ${String((e && e.message) || e).slice(0, 200)}`); } catch {} }
    });
  }
  // Páginas não podem trocar de janela para endereços estranhos (file://, javascript:, etc.).
  wc.on('will-attach-webview', (event) => event.preventDefault());
  // Nenhuma página segura o fechamento ("Deseja sair do site?"): uma live escondida da Kick fazia
  // o Sair parar no meio, com a janela fechada e o app ainda rodando.
  wc.on('will-prevent-unload', (event) => event.preventDefault());
  wc.setWindowOpenHandler(({ url }) => {
    const t = trustFor(wc);
    // Contas do PokeIdle: link de outro site (ex.: "Votar no TopIdle", Discord) abre no navegador
    // padrão da pessoa, fora da sessão da conta. Só https e no máximo um a cada 2 s.
    if (t && !t.fn(url) && t.partition.startsWith('persist:poke-')) { openOutside(url); poke.noteOutside(t.partition, url); return { action: 'deny' }; }
    return t && t.fn(url) ? {
      action: 'allow',
      overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, icon: ICON, webPreferences: { partition: t.partition } },
    } : { action: 'deny' };
  });
  const guard = (details) => {
    if (!details.isMainFrame) return;
    const t = trustFor(wc);
    const ok = t ? t.fn(details.url) : details.url.startsWith('file://');
    if (!ok) {
      details.preventDefault();
      // Contas do jogo: anota o que foi barrado (só site e caminho; a parte com ?código/token nunca é gravada), para o
      // próximo "não consigo logar" mostrar em qual endereço o login parou. Até ~200 KB.
      if (t && t.partition.startsWith('persist:poke-')) {
        try {
          const u = new URL(details.url);
          const arq = path.join(app.getPath('userData'), 'navegacao-barrada.log');
          let tam = 0; try { tam = fs.statSync(arq).size; } catch {}
          if (tam < 200 * 1024) fs.appendFileSync(arq, `${new Date().toISOString()} ${t.partition} ${u.protocol}//${u.hostname}${u.pathname}\n`);
        } catch {}
      }
    }
  };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);
});

// ---------- Janela, avisos, bandeja ----------
let mainWin = null;
const send = (channel, payload) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(channel, payload); };
const liveNotifications = new Set();
function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: ICON });
  liveNotifications.add(n);
  n.on('click', () => { liveNotifications.delete(n); if (onClick) onClick(); });
  n.on('close', () => liveNotifications.delete(n));
  n.show();
}
// Sair de vez: fecha tudo à força. Usado se algo segurar o fechamento normal.
function forceQuit() {
  app.isQuitting = true;
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.destroy();
  app.quit();
}
function showMain() {
  if (!mainWin) return;
  // Janela já fechada = o app estava saindo e travou: termina a saída (abre de novo pelo atalho).
  if (mainWin.isDestroyed()) return forceQuit();
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}
function quitApp() { app.isQuitting = true; app.quit(); }

// Iniciar com o sistema (o portátil roda de uma pasta temporária: vale o .exe original).
const LOGIN_ITEM = { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: ['--hidden'] };
const autostartFile = () => path.join(process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config'), 'autostart', 'pokeidle-app.desktop');
const isOpenAtLogin = () => (isLinux ? fs.existsSync(autostartFile()) : app.getLoginItemSettings(LOGIN_ITEM).openAtLogin);
function setOpenAtLogin(on) {
  if (!isLinux) return app.setLoginItemSettings({ ...LOGIN_ITEM, openAtLogin: on });
  const file = autostartFile();
  if (!on) return fs.rmSync(file, { force: true });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=PokeIdle App\nExec="${process.env.APPIMAGE || process.execPath}" --hidden\nIcon=idleterino\nX-GNOME-Autostart-enabled=true\n`);
}

let tray = null;
const clock = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
function updateTray() {
  if (!tray) return;
  const now = Date.now();
  const lines = ['PokeIdle App'];
  // Várias contas na mesma plataforma: uma linha só, com a soma delas (o balão da bandeja tem 127 letras).
  for (const plat of PLATS) {
    const infos = contasDe(plat).map((m) => m.trayInfo()).filter((i) => i.started);
    if (!infos.length) continue;
    const name = plat === 'twitch' ? 'Twitch' : 'Kick';
    const watching = infos.reduce((t, i) => t + i.watching, 0), gained = infos.reduce((t, i) => t + i.gained, 0);
    const active = infos[0].bonuses.filter((b) => b.endsAt).map((b) => `${b.name.replace('+15% ', '')} ${clock(b.endsAt - now)}`);
    lines.push(`${name}${infos.length > 1 ? ` (${infos.length} contas)` : ''}: ${watching} assistindo${gained ? ` · +${gained} pts` : ''}${active.length ? ` · ${active.join(', ')}` : ''}`);
  }
  tray.setToolTip(lines.join('\n').slice(0, 127));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir PokeIdle App', click: showMain },
    ...(update && update.state === 'ready' ? [{ label: `Atualizar agora (${update.version})`, click: installUpdate }] : []),
    { type: 'separator' },
    { label: 'Sair', click: quitApp },
  ]));
}

// ---------- Módulos ----------
let filaPesada = Promise.resolve();
const ctx = {
  log: (m) => logApp(m),
  send, notify, showMain, quit: quitApp, updateTray, isOpenAtLogin,
  registerTrust: (partition, fn) => trusts.set(partition, fn),
  openOutside,
  originalUA: ORIGINAL_UA,
  aoCelular: {}, // cada conta da Twitch/Kick se encadeia aqui (ver platforms/)
  // Janelas temporárias pesadas (baú da Twitch, resgate de boost: ~150 MB cada por alguns segundos) uma por vez no app
  // todo. Com várias contas, várias abriam juntas e a memória dava pico.
  umPorVez: (fn) => { const r = filaPesada.then(fn, fn); filaPesada = r.catch(() => {}); return r; },
};
// Até 4 contas por plataforma, todas juntando pontos ao mesmo tempo. A conta 1 é a de sempre ("twitch", "kick");
// as outras ("twitch2", "kick3"…) têm sessão, configuração e canais de IPC próprios. Cada conta usa a mesma fórmula
// de pontos (vagas, rodízio, 160p) e só existe se a pessoa adicionar: sem conta extra, nada a mais na memória.
// Conta removida só para (o IPC dela já está registrado): se voltar, a mesma instância liga de novo.
const PLATS = ['twitch', 'kick'];
const MAX_CONTAS = 4;
const modules = {}; // ns ('twitch', 'twitch2', 'kick'…) -> módulo
function criarConta(plat, n) {
  const ns = n > 1 ? `${plat}${n}` : plat;
  if (modules[ns]) return modules[ns];
  const m = require(`./platforms/${plat}`)(n > 1 ? Object.assign(Object.create(ctx), { conta: n }) : ctx);
  modules[ns] = m;
  return m;
}
for (const plat of PLATS) criarConta(plat, 1);
const contasDe = (plat) => Object.values(modules).filter((m) => m.plat === plat && m.conta <= qtdContas(plat)).sort((a, b) => a.conta - b.conta);
const qtdContas = (plat) => Math.max(1, Math.min(MAX_CONTAS, Number((config.contas || {})[plat]) || 1));
const contaLigada = (m) => !!config.platforms[m.plat] && m.conta <= qtdContas(m.plat);
// Prepara a sessão de uma conta nova (as do início são preparadas no whenReady).
function prepararConta(m) {
  m.loadConfig();
  m.setupSession();
  if (m.plat === 'kick') session.fromPartition(m.partition).setUserAgent(ORIGINAL_UA);
  if (mainWin) m.setMain(mainWin);
}
// Lista oficial de canais vinda do jogo: novos canais entram sozinhos na Twitch e na Kick (em todas as contas).
ctx.onOfficial = (canais, accountId) => {
  for (const plat of PLATS) {
    const b = canais && canais[plat];
    if (!b) continue;
    const mods = Object.values(modules).filter((m) => m.plat === plat);
    // 21/12/2026: junto do fim dos bônus vai a conta da Twitch/Kick vinculada àquela conta do PokeIdle (login), se a
    // conexão do jogo está viva, quando o jogo mandou esses bônus (at) e o desvio do relógio do servidor. Cada conta do
    // app usa só a leitura das contas do PokeIdle vinculadas a ela (setGameBonus/minhasLeituras nos módulos).
    const meta = { login: b.login || '', vinculado: b.vinculado, vivo: b.vivo !== false, at: Number(b.at) || 0, desvio: Number(b.desvio) || 0, contas: qtdContas(plat) };
    for (const m of mods) if (m.setGameBonus) m.setGameBonus(accountId, b.bonus, meta);
    // Preço dos bônus na Kick muda junto com o jogo (estado.kick.recompensas).
    if (plat === 'kick') {
      let mud = null;
      for (const m of mods) if (m.setGamePrices) mud = m.setGamePrices(b.recompensas) || mud;
      if (mud && mud.length) { send('twitch:toast', `💲 O PokeIdle mudou o preço na Kick: ${mud.join(' · ')}`); notify('Preço da Kick mudou no PokeIdle', mud.join(' · ')); }
    }
    let fresh = [];
    if (Array.isArray(b.oficiais)) for (const m of mods) { const f = m.syncOfficial(b.oficiais); if (m.conta === 1) fresh = f; }
    const nome = plat === 'twitch' ? 'Twitch' : 'Kick';
    if (fresh.length) send('twitch:toast', `${fresh.length === 1 ? 'Novo canal oficial' : 'Novos canais oficiais'} na ${nome}: ${fresh.join(', ')}`);
    if (fresh.saiu && fresh.saiu.length) send('twitch:toast', `${fresh.saiu.length === 1 ? 'Saiu do PokeIdle' : 'Saíram do PokeIdle'} (${nome}): ${fresh.saiu.join(', ')}. Tirei do app; se voltar, volta sozinho.`);
  }
};
const poke = require('./pokeidle')(ctx);
// Extensões: só nas sessões das contas do PokeIdle.
ctx.mainWin = () => mainWin;
ctx.pokePartitions = () => poke.partitions();
ctx.reloadPoke = () => poke.reloadAll();
const extensions = require('./extensions')(ctx);
ctx.applyExtensions = (partition) => extensions.applyTo(partition);
// Diário: horas logadas, histórico, vigia com avisos (PC, celular, Discord), modo noite e painel Wi-Fi.
const diario = require('./diario')(ctx, poke);
// #comércio da guild no Discord: anúncios do Market postados sozinhos (webhook do canal).
const comercio = require('./comercio')(ctx, poke);
// "Levar para o celular": as contas do PokeIdle vão para o Idleterino Android por QR Code + PIN.
require('./celular')(ctx, poke);
ctx.comercioAtivo = () => comercio.ativo();
ctx.refreshMarket = () => poke.refreshMarket();
ctx.onPokeRead = (id, r) => { diario.onRead(id, r); comercio.onRead(id, r).catch(() => {}); };
ctx.onPokeEvent = (id, kind, motivo) => diario.onEvent(id, kind, motivo);
ctx.horasOf = (id) => diario.horasOf(id);
ctx.alert = (tipo, titulo, texto, chave) => diario.alerta(tipo, titulo, texto, chave);
// Rede de segurança: backups das configurações, proteção ao abrir e voltar de versão.
const seg = require('./seguranca')();

function setPlatform(ns, on) {
  config.platforms[ns] = !!on;
  saveConfig();
  for (const m of Object.values(modules)) if (m.plat === ns) { if (contaLigada(m)) m.start(); else m.stop(); }
  updateTray();
  send('app:state', appState());
}

// Quantas contas da plataforma juntam pontos (1 a 4). As novas ligam na hora; as que saem param.
function setContas(plat, n) {
  const qtd = Math.max(1, Math.min(MAX_CONTAS, Number(n) || 1));
  config.contas = { ...(config.contas || {}), [plat]: qtd };
  saveConfig();
  for (let i = 2; i <= qtd; i++) {
    const novo = !modules[`${plat}${i}`];
    const m = criarConta(plat, i);
    if (novo) prepararConta(m);
  }
  setPlatform(plat, config.platforms[plat]);
}

function appState() {
  return {
    version: app.getVersion(), platform: process.platform, openAtLogin: isOpenAtLogin(),
    platforms: config.platforms, contas: { twitch: qtdContas('twitch'), kick: qtdContas('kick') }, maxContas: MAX_CONTAS, firstRun,
    fullscreen: !!(mainWin && !mainWin.isDestroyed() && mainWin.isFullScreen()),
    news: config.lastSeenVersion && config.lastSeenVersion !== app.getVersion(),
    update,
    seg: { falhas: seg.falhas(), canRollback: seg.canRollback() },
  };
}

// ---------- Atualização automática (GitHub Releases) ----------
// O Início mostra uma faixa quando sai versão nova, com o botão "Atualizar agora" (sem precisar
// sair pela bandeja). Instalador do Windows e AppImage: baixa sozinho e o botão instala e reabre.
// Portátil e .deb não se atualizam sozinhos: a faixa leva ao site para baixar.
const SITE = 'https://github.com/mentainf2-oss/pokeidle-app/releases';
let update = null; // { state: 'downloading' | 'ready' | 'manual', version, percent }
let procurarAgora = null; // botão "Procurar atualização" (Ajustes e Início)
let procurarAtualizacao = null; // "Procurar atualização" em Ajustes (sem esperar a checagem de hora em hora)
function setUpdate(u) { update = u; send('app:state', appState()); updateTray(); }
const newer = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
function installUpdate() {
  if (!update) return false;
  if (update.state === 'manual') { shell.openExternal(SITE).catch(() => {}); return true; }
  if (update.state !== 'ready') return false;
  seg.backupNow(`antes da ${update.version}`);
  app.isQuitting = true;
  // Silencioso, e o PRÓPRIO instalador reabre o app no fim (--force-run): ele recria o atalho do Menu
  // Iniciar na instalação e, sem atalho, abre o Idleterino.exe direto (templates do electron-builder).
  // 17/11/2026: antes um ajudante escondido do sistema, com o comando codificado, reabria o app — o mesmo
  // jeito que vírus usam para se esconder, e antivírus (caso do Diogo) bloqueavam o Idleterino como
  // "trojan" na atualização. NUNCA voltar a usar ajudante escondido/codificado.
  // 10/12/2026 (o jogador: duas contas saíram do jogo depois das atualizações): grava em disco os cookies e o armazenamento de
  // todas as contas ANTES de fechar para instalar — o instalador fecha o app à força e o login recém-renovado se perdia.
  const flush = [session.defaultSession, ...[...trusts.keys()].map((p) => session.fromPartition(p))].map((ses) => Promise.all([ses.cookies.flushStore().catch(() => {}), Promise.resolve().then(() => ses.flushStorageData()).catch(() => {})]));
  Promise.race([Promise.all(flush), new Promise((r) => setTimeout(r, 4000))]).finally(() => setImmediate(() => autoUpdater.quitAndInstall(true, true)));
  return true;
}
/* 🌙 26/12/2026 (o jogador aprovou): cada versão reinicia o app e isso interrompia teste de hunt, compras e casas no meio do dia. A versão nova espera a
 * madrugada (4h–6h, PC sem uso há 5 min). Só a marcada [urgente] sai na hora, como antes. PC desligado de madrugada: depois de 36 h entra no primeiro
 * momento sem uso (10 min). O botão "Atualizar agora" continua valendo a qualquer hora. */
function podeInstalar({ urgente, hora, ocioso, esperaMs, torre }) {
  if (torre) return false; if (urgente) return ocioso >= 120 || esperaMs > 30 * 60 * 1000;
  return (hora >= 4 && hora < 6 && ocioso >= 300) || (esperaMs > 36 * 3600 * 1000 && ocioso >= 600);
}
function setupAutoUpdate() {
  if (!app.isPackaged) return;
  // Token só de leitura (aba Lucro → Ajustes do app): só é preciso se o repositório estiver privado.
  const tokenSalvo = () => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'pkapp.json'), 'utf8')).githubToken || ''; } catch { return ''; } };
  const auto = !process.env.PORTABLE_EXECUTABLE_FILE && !(isLinux && !process.env.APPIMAGE);
  if (!auto) {
    // Portátil e .deb: só confere a versão publicada e avisa.
    const check = () => { const tok = tokenSalvo(); return fetch('https://api.github.com/repos/mentainf2-oss/pokeidle-app/releases/latest', { headers: { Accept: 'application/vnd.github+json', ...(tok ? { Authorization: `token ${tok}` } : {}) } })
      .then((r) => (r.ok ? r.json() : {})).then((j) => {
        const v = String(j.tag_name || '').replace(/^desktop-v|^v/, '');
        if (/^[\d.]+$/.test(v) && newer(v, app.getVersion()) && !seg.skipped(v)) setUpdate({ state: 'manual', version: v });
      }).catch(() => {}); };
    check();
    setInterval(check, 15 * 60 * 1000);
    procurarAgora = async () => { await check(); return update ? { status: 'nova', version: update.version } : { status: 'atual' }; };
    return;
  }
  // Repositório público: atualiza sem token. Privado: com o token salvo. Confere a cada 15 min.
  const configurarFeed = () => {
    const tok = tokenSalvo();
    if (tok) { autoUpdater.setFeedURL({ provider: 'github', owner: 'mentainf2-oss', repo: 'pokeidle-app', private: true, token: tok }); autoUpdater.requestHeaders = { Authorization: `token ${tok}` }; }
    else autoUpdater.setFeedURL({ provider: 'github', owner: 'mentainf2-oss', repo: 'pokeidle-app' });
  };
  configurarFeed();
  autoUpdater.autoDownload = false;
  autoUpdater.on('error', () => { if (update && update.state === 'downloading') setUpdate(null); });
  autoUpdater.on('update-available', (i) => {
    if (seg.skipped(i.version)) return;
    if (update && update.version === i.version && (update.state === 'ready' || update.state === 'downloading')) return;   // já baixada: a conferência de 15 em 15 min não baixa de novo
    setUpdate({ state: 'downloading', version: i.version, percent: 0 });
    autoUpdater.downloadUpdate().catch(() => { if (update && update.state === 'downloading') setUpdate(null); });
  });
  autoUpdater.on('download-progress', (p) => { if (update) { update.percent = Math.round(p.percent || 0); send('app:state', appState()); } });
  // Atualiza sozinho de madrugada (podeInstalar, acima). O app fecha e
  // reabre em segundos e as contas voltam logadas; o jogo continua do ponto em que estava.
  let pronta = 0, urgente = false;
  autoUpdater.on('update-downloaded', (i) => {
    setUpdate({ state: 'ready', version: i.version });
    if (!pronta) pronta = Date.now(); urgente = /\[urgente\]/i.test(JSON.stringify(i.releaseNotes || ''));
    if (urgente) notify('Correção importante pronta', `O PokeIdle App ${i.version} vai se instalar sozinho em instantes.`, showMain);
    else notify('Atualização pronta', `O PokeIdle App ${i.version} se instala sozinho de madrugada (ou clique em "Atualizar agora" no Início).`, showMain);
  });
  setInterval(() => {
    if (!pronta || !update || update.state !== 'ready') return;
    let ocioso = 0; try { ocioso = powerMonitor.getSystemIdleTime(); } catch {}
    // 🗼 6.98: espera a subida da Torre Eterna acabar (o botão "Atualizar agora" continua valendo na hora)
    if (podeInstalar({ urgente, hora: new Date().getHours(), ocioso, esperaMs: Date.now() - pronta, torre: !!(poke.naTorre && poke.naTorre()) })) installUpdate();
  }, 30 * 1000);
  const check = () => { configurarFeed(); autoUpdater.checkForUpdates().catch(() => {}); };
  check();
  setInterval(check, 15 * 60 * 1000);
  procurarAgora = async () => {
    if (update && update.state === 'ready') return { status: 'pronta', version: update.version };
    if (update && update.state === 'downloading') return { status: 'baixando', version: update.version, percent: update.percent || 0 };
    configurarFeed();
    try {
      const r = await autoUpdater.checkForUpdates();
      const v = r && r.updateInfo && r.updateInfo.version;
      if (v && newer(v, app.getVersion())) return { status: 'nova', version: v };
      return { status: 'atual', version: app.getVersion() };
    } catch (e) { const m = String((e && e.message) || e); if (/404|latest\.yml|Cannot find/i.test(m)) return { status: 'montando' }; return { status: 'erro', erro: m.slice(0, 160) }; }
  };
}

// ---------- IPC da casca ----------
ipcMain.handle('app:state', () => appState());
ipcMain.handle('app:platform', (_e, ns, on) => { if (PLATS.includes(ns)) setPlatform(ns, on); return appState(); });
ipcMain.handle('app:contas', (_e, plat, n) => { if (PLATS.includes(plat)) setContas(plat, n); return appState(); });
ipcMain.handle('app:autostart', (_e, on) => { try { setOpenAtLogin(!!on); } catch {} return appState(); });
// 🪶 Live oculta leve (platforms/live-leve.js): a página pergunta, ao carregar, se alguém está vendo esta janela.
ipcMain.on('live:oculta', (e) => { let o = false; try { const w = BrowserWindow.fromWebContents(e.sender); o = !!w && (!w.isVisible() || w.getOpacity() === 0); } catch {} e.returnValue = o; });
// 🖥️ Modo seguro de vídeo: ver/religar a aceleração (reabre o app) e abrir a pasta do registro.
ipcMain.handle('app:video', (_e, o) => {
  if (o && o.religar) { try { fs.unlinkSync(videoArq()); } catch {} logApp('aceleração de vídeo religada pela pessoa'); app.relaunch(); app.exit(0); return null; }
  if (o && o.desligar) { ligarVideoSeguro('desligada pela pessoa em Ajustes'); return null; }
  if (o && o.log) { try { fs.mkdirSync(path.dirname(logArq()), { recursive: true }); if (!fs.existsSync(logArq())) logApp('registro criado'); shell.showItemInFolder(logArq()); } catch {} return null; }
  return { seguro: !!(videoSeguro && videoSeguro.ligado), motivo: videoSeguro && videoSeguro.motivo, em: videoSeguro && videoSeguro.em };
});
ipcMain.handle('app:introDone', () => { config.lastSeenVersion = app.getVersion(); firstRun = false; saveConfig(); return appState(); });
ipcMain.handle('app:quit', quitApp);
ipcMain.handle('app:checkUpdate', async () => (procurarAgora ? procurarAgora() : { status: 'dev' }));
// ⏱️ DESEMPENHO (27/11/2026): quanto cada parte do app gasta agora — cada conta do PokeIdle, cada live da Twitch e da
// Kick, a tela do app, o processo de vídeo (GPU) e o resto. Só lê (app.getAppMetrics); a CPU é desde a última leitura.
ipcMain.handle('app:desempenho', () => medirDesempenho());
// 📈 Registro do desempenho (14/12/2026): a cada 5 min a mesma medição do painel vai para <dados>/desempenho.jsonl (as
// últimas ~600 leituras, ~2 dias), para o suporte ver o que pesou e quando, sem precisar de print. Só números e nomes
// das partes (conta do PokeIdle, live, tela) — nada de login nem de conteúdo das páginas.
function gravarDesempenho() {
  try {
    const d = medirDesempenho();
    if (!d || d.erro) return;
    const arq = path.join(app.getPath('userData'), 'desempenho.jsonl');
    const linha = JSON.stringify({ t: new Date().toISOString(), v: app.getVersion(), total: d.total, grupos: d.grupos, lista: d.lista.map((x) => [x.nome, x.mb, x.cpu]) }) + '\n';
    let antigo = ''; try { antigo = fs.readFileSync(arq, 'utf8'); } catch {}
    const linhas = (antigo + linha).split('\n').filter(Boolean).slice(-600);
    fs.writeFileSync(arq, linhas.join('\n') + '\n');
  } catch {}
}
setInterval(gravarDesempenho, 5 * 60 * 1000);
function medirDesempenho() {
  try {
    const met = app.getAppMetrics();
    const porPid = new Map(met.map((m) => [m.pid, m]));
    const rot = new Map();
    try { for (const p of (poke.processos ? poke.processos() : [])) rot.set(p.pid, { grupo: 'pokeidle', nome: `PokeIdle · ${p.nome}${p.modo ? ` (${p.modo})` : ''}` }); } catch {}
    const porProc = new Map(); // pid -> quantas páginas moram nele (lives do mesmo site dividem o processo)
    for (const wc of webContents.getAllWebContents()) { try { const p = wc.getOSProcessId(); if (p) porProc.set(p, (porProc.get(p) || 0) + 1); } catch {} }
    for (const wc of webContents.getAllWebContents()) {
      let pid = 0; try { pid = wc.getOSProcessId(); } catch {}
      if (!pid || rot.has(pid)) continue;
      const nPag = porProc.get(pid) || 1;
      const url = String(wc.getURL() || ''); let host = ''; try { host = new URL(url).hostname; } catch {}
      if (mainWin && !mainWin.isDestroyed() && wc === mainWin.webContents) rot.set(pid, { grupo: 'app', nome: 'Tela do app' });
      else if (/twitch\.tv$/.test(host)) rot.set(pid, { grupo: 'twitch', nome: nPag > 1 ? `Twitch · ${nPag} páginas juntas` : `Twitch · ${url.split('/')[3] || 'página'}` });
      else if (/kick\.com$/.test(host)) rot.set(pid, { grupo: 'kick', nome: nPag > 1 ? `Kick · ${nPag} páginas juntas` : `Kick · ${url.split('/')[3] || 'página'}` });
      else rot.set(pid, { grupo: 'outro', nome: host || wc.getTitle() || 'página' });
    }
    const lista = met.map((m) => {
      const r = rot.get(m.pid) || (m.type === 'GPU' ? { grupo: 'video', nome: 'Vídeo (GPU)' } : m.type === 'Browser' ? { grupo: 'app', nome: 'Núcleo do app' } : { grupo: 'outro', nome: m.serviceName || m.type });
      return { ...r, pid: m.pid, mb: Math.round((m.memory.privateBytes || m.memory.workingSetSize || 0) / 1024), cpu: Math.round((m.cpu.percentCPUUsage || 0) * 10) / 10 };
    }).sort((a, b) => b.mb - a.mb);
    const grupos = {};
    for (const x of lista) { const g = grupos[x.grupo] || (grupos[x.grupo] = { mb: 0, cpu: 0, n: 0 }); g.mb += x.mb; g.cpu += x.cpu; g.n++; }
    return { lista, grupos, total: { mb: lista.reduce((s, x) => s + x.mb, 0), cpu: Math.round(lista.reduce((s, x) => s + x.cpu, 0) * 10) / 10 }, nucleos: require('os').cpus().length, ramGb: Math.round((require('os').totalmem() / 1073741824) * 10) / 10 };
  } catch (e) { return { erro: String(e && e.message || e) }; }
}
// 🧹 ALÍVIO DE MEMÓRIA (28/11/2026): de tempos em tempos cada página do app (contas do PokeIdle, lives, janelas
// ocultas) recebe o mesmo aviso que o Windows manda quando a memória acaba — o Chromium joga fora o que dá para
// refazer (imagens já decodificadas, caches de desenho, sobras do JavaScript). Medido numa conta do PokeIdle: a página
// caiu de 526 para 377 MB e o processo de vídeo de 386 para 287 MB, e ficou lá. Não recarrega nada nem mexe no jogo.
// Não mexe no que está aparecendo na tela (a janela do app aberta e a conta mostrada nela) com o aviso — só no fundo.
// 🗑️ CONTA NA TELA (28/11/2026, "volta a 1 GB minutos depois de otimizar"): medido — só a conta DESENHADA cresce
// (~13 MB/min no Economia: o painel, o chat e as capturas do jogo mudam o tempo todo e a memória do Blink fragmenta,
// 450 MB reservados para ~50 MB vivos). Coleta de lixo e aviso de memória NÃO devolvem isso; tirar a conta da tela
// devolve ~120 MB e ela para de crescer. Só reabrir a página zera. Por isso a coleta da tela é só no botão.
const criadoEm = new WeakMap();
app.on('web-contents-created', (_e, wc) => criadoEm.set(wc, Date.now()));
async function comDepurador(wc, fn) {
  const dbg = wc.debugger;
  const jaLigado = dbg.isAttached();
  if (!jaLigado) dbg.attach('1.3');
  try { await fn(dbg); } finally { if (!jaLigado) { try { dbg.detach(); } catch {} } }
}
// soTela: o que está na tela; sem soTela: o que está no fundo. Os dois recebem aviso de memória + coleta de lixo.
async function aliviarMemoria(soTela = false) {
  const naTela = new Set();
  if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && !mainWin.isMinimized()) {
    naTela.add(mainWin.webContents.id);
    try { for (const v of mainWin.contentView.children) if (v.webContents) naTela.add(v.webContents.id); } catch {}
  }
  const feitos = new Set();
  for (const wc of webContents.getAllWebContents()) {
    try {
      if (wc.isDestroyed() || wc.getType() === 'remote') continue;
      if (wc.isLoading()) continue;
      // Página recém-aberta: o Twitch/Kick ainda vão ligar o depurador deles nela (160p, chat) — não atrapalha.
      if (Date.now() - (criadoEm.get(wc) || 0) < 2 * 60 * 1000) continue;
      const janela = BrowserWindow.fromWebContents(wc);
      const vista = naTela.has(wc.id) || (janela && janela.isFocused() && janela.isVisible());
      if (vista !== soTela) continue;
      const pid = wc.getOSProcessId();
      if (!pid || feitos.has(pid)) continue;
      feitos.add(pid);
      await comDepurador(wc, async (dbg) => {
        // 15/12/2026, medido na conta principal do dono (na tela): aviso crítico + coleta = 830 → 716 MB em 0,3 s. Vale também
        // para o que está na tela (antes, só a coleta — e só no botão).
        await dbg.sendCommand('Memory.simulatePressureNotification', { level: 'critical' });
        await dbg.sendCommand('HeapProfiler.collectGarbage').catch(() => {});
      });
    } catch {}
  }
}
setInterval(() => { aliviarMemoria().then(() => aliviarMemoria(true)).catch(() => {}); }, Number(process.env.IDLETERINO_ALIVIO_MS) || 5 * 60 * 1000);
ipcMain.handle('app:aliviar', () => aliviarMemoria().then(() => aliviarMemoria(true)).then(() => true, () => false));
// 📸 Imagem que a tela do app desenhou (o cartão do posicionamento do Planejador) → área de transferência, para colar
// no Discord. Só PNG em data URL, até 12 MB.
ipcMain.handle('app:copiarImagem', (_e, url) => {
  try {
    if (typeof url !== 'string' || !url.startsWith('data:image/png;base64,') || url.length > 12 * 1024 * 1024) return { ok: false };
    const img = nativeImage.createFromDataURL(url);
    if (img.isEmpty()) return { ok: false };
    clipboard.writeImage(img);
    return { ok: true };
  } catch { return { ok: false }; }
});
// 📸 Copiar um pedaço da tela do app (ex.: o tabuleiro do Planejador) para colar no Discord. Só a janela do próprio app.
ipcMain.handle('app:copiarPrint', async (e, r) => {
  try {
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    const rect = { x: n(r && r.x), y: n(r && r.y), width: n(r && r.width), height: n(r && r.height) };
    if (rect.width < 20 || rect.height < 20 || rect.width > 4000 || rect.height > 4000) return { ok: false };
    const img = await e.sender.capturePage(rect);
    if (!img || img.isEmpty()) return { ok: false };
    clipboard.writeImage(img);
    return { ok: true };
  } catch { return { ok: false }; }
});
// Tela cheia da janela (modo foco do PokeIdle): F11 em qualquer tela do app ou o botão da faixa.
function toggleFullscreen() { if (mainWin && !mainWin.isDestroyed()) mainWin.setFullScreen(!mainWin.isFullScreen()); }
ipcMain.handle('app:fullscreen', () => { toggleFullscreen(); return appState(); });
app.on('web-contents-created', (_e, wc) => {
  wc.on('before-input-event', (ev, input) => { if (input.type === 'keyDown' && input.key === 'F11' && !input.alt && !input.control) { ev.preventDefault(); toggleFullscreen(); } });
});
ipcMain.handle('app:update:install', () => installUpdate());
ipcMain.handle('app:update:check', async () => { if (procurarAtualizacao) await procurarAtualizacao(); return appState(); });
// Segurança e versões
ipcMain.handle('app:seg:state', () => ({ backups: seg.list(), falhas: seg.falhas(), canRollback: seg.canRollback(), version: app.getVersion(), minRollback: seg.MIN_ROLLBACK }));
ipcMain.handle('app:seg:backup', () => { const id = seg.backupNow('feito por você'); return { ok: !!id, backups: seg.list() }; });
ipcMain.handle('app:seg:restore', async (_e, id) => {
  const { response } = await dialog.showMessageBox(mainWin, { type: 'question', buttons: ['Restaurar e reabrir', 'Cancelar'], defaultId: 0, cancelId: 1, title: 'Restaurar backup',
    message: 'Restaurar as configurações deste backup?', detail: 'Contas, canais, ajustes, extensões e histórico voltam como estavam. Os logins não mudam. O app fecha e abre de novo. As configurações de agora viram um backup, para dar para desfazer.' });
  if (response !== 0) return { ok: false, canceled: true };
  app.isQuitting = true;
  diario.save();
  return seg.restore(id);
});
ipcMain.handle('app:seg:versions', () => seg.versions());
let voltando = false;
ipcMain.handle('app:seg:rollback', async (_e, version) => {
  if (voltando) return { ok: false, error: 'Já estou fazendo isso.' };
  if (!seg.canRollback()) return { ok: false, error: 'Voltar de versão funciona no app instalado do Windows. No portátil e no Linux, baixe a versão no GitHub.' };
  const { response } = await dialog.showMessageBox(mainWin, { type: 'warning', buttons: [`Voltar para a ${version}`, 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Voltar de versão',
    message: `Instalar de volta o Idleterino ${version}?`, detail: `O app baixa a ${version} do GitHub, confere a assinatura, fecha, instala e abre de novo. A versão ${app.getVersion()} fica marcada para não voltar sozinha (quando sair uma correção, ela chega normalmente). Os logins e as configurações continuam.` });
  if (response !== 0) return { ok: false, canceled: true };
  voltando = true;
  try {
    const file = await seg.download(version, (p) => send('app:seg:progress', p));
    seg.skip(app.getVersion());
    seg.backupNow(`antes de voltar para a ${version}`);
    diario.save();
    if (!seg.runInstaller(file)) throw new Error('Não consegui iniciar o instalador.');
    app.isQuitting = true;
    setTimeout(() => forceQuit(), 500);
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e.message || e) }; } finally { voltando = false; }
});
// Wrapped e Cartão do Treinador: salvar ou copiar a imagem.
const pngOf = (dataUrl) => { const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || '')); return m ? Buffer.from(m[1], 'base64') : null; };
ipcMain.handle('app:image:save', async (_e, dataUrl, name) => {
  const buf = pngOf(dataUrl); if (!buf) return false;
  const safe = String(name || 'idleterino').replace(/[^\w\- ]+/g, '').slice(0, 60) || 'idleterino';
  const r = await dialog.showSaveDialog(mainWin, { title: 'Salvar imagem', defaultPath: path.join(app.getPath('pictures'), `${safe}.png`), filters: [{ name: 'Imagem PNG', extensions: ['png'] }] });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, buf);
  return true;
});
// Modo Streamer: prévia do overlay numa janela do app (só o endereço local do overlay).
let overlayWin = null;
ipcMain.handle('app:stream:preview', (_e, url) => {
  let u; try { u = new URL(String(url)); } catch { return false; }
  if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || u.pathname !== '/overlay') return false;
  if (overlayWin && !overlayWin.isDestroyed()) { overlayWin.loadURL(u.href); overlayWin.show(); overlayWin.focus(); return true; }
  overlayWin = new BrowserWindow({ width: 960, height: 460, autoHideMenuBar: true, backgroundColor: '#3a3f4b', title: 'Prévia do overlay (no OBS o fundo fica transparente)', icon: ICON, webPreferences: { partition: 'overlay-previa', sandbox: true, contextIsolation: true } });
  overlayWin.on('page-title-updated', (ev) => ev.preventDefault());
  overlayWin.on('closed', () => { overlayWin = null; });
  overlayWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlayWin.loadURL(u.href);
  return true;
});
ipcMain.handle('app:image:copy', (_e, dataUrl) => { const buf = pngOf(dataUrl); if (!buf) return false; clipboard.writeImage(nativeImage.createFromBuffer(buf)); return true; });
// Ferramentas da comunidade numa janela do app, com sessão própria (sem acesso às contas).
// Precificador de Pokémon, do briaoale (liberado por ele no Discord do PokeIdle).
// 6.68: o site mudou para briaoale.github.io/tools/ em 07/12 (o endereço antigo não carrega mais os preços)
const TOOLS = { precificador: { url: 'https://briaoale.github.io/tools/precificador-pokemon/', title: 'Precificador de Pokémon — por briaoale' } };
const toolWins = new Map();
trusts.set('persist:tools', (url) => { try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'briaoale.github.io' && (u.pathname.startsWith('/tools/') || u.pathname.startsWith('/precificador-pokemon')); } catch { return false; } });
ipcMain.handle('app:tool:open', (_e, name) => {
  const t = TOOLS[name];
  if (!t) return false;
  const open = toolWins.get(name);
  if (open && !open.isDestroyed()) { open.show(); open.focus(); return true; }
  const win = new BrowserWindow({ width: 1240, height: 820, minWidth: 700, minHeight: 500, autoHideMenuBar: true, backgroundColor: '#1b1b1b', title: t.title, icon: ICON, webPreferences: { partition: 'persist:tools', spellcheck: false, sandbox: true, contextIsolation: true } });
  win.on('page-title-updated', (ev) => ev.preventDefault());
  win.on('closed', () => toolWins.delete(name));
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  toolWins.set(name, win);
  win.loadURL(t.url);
  return true;
});
// Apaga TODOS os logins guardados neste PC (Twitch, Kick e todas as contas do PokeIdle). A lista de
// canais, as contas cadastradas e as preferências ficam; cada uma pede login de novo.
ipcMain.handle('app:wipeLogins', async () => {
  const { response } = await require('electron').dialog.showMessageBox(mainWin, {
    type: 'warning', buttons: ['Apagar todos os logins', 'Cancelar'], defaultId: 1, cancelId: 1,
    title: 'Apagar logins', message: 'Apagar todos os logins guardados neste PC?',
    detail: 'Twitch, Kick e todas as contas do PokeIdle vão pedir login de novo. Suas contas continuam existindo normalmente nos sites.',
  });
  if (response !== 0) return false;
  for (const m of Object.values(modules)) if (m.started) m.stop();
  const partitions = [...trusts.keys()];
  for (const p of partitions) {
    const ses = session.fromPartition(p);
    try { await ses.clearStorageData(); await ses.clearCache(); await ses.clearAuthCache(); } catch {}
  }
  for (const m of Object.values(modules)) if (contaLigada(m)) m.start();
  poke.reloadAll();
  return true;
});

// ---------- Início ----------
if (!app.requestSingleInstanceLock()) app.quit();
// idleterino://anuncio/<id>: o botão "Abrir no Idleterino" dos posts do #comércio (via a página do site,
// porque o Discord só deixa clicar em link https). Só aceita o número do anúncio, nada mais.
const PROTOCOLO = 'pokeidleapp';
let linkPendente = null;
function linkDe(argv) {
  const a = (argv || []).find((x) => typeof x === 'string' && x.toLowerCase().startsWith(`${PROTOCOLO}://`));
  const m = a && /^pokeidleapp:\/\/anuncio\/(\d{1,12})\/?(?:[?#].*)?$/i.exec(a);
  return m ? Number(m[1]) : null;
}
async function abrirLink(id) {
  if (!id) return;
  showMain();
  if (!appPronto) { linkPendente = id; return; }
  const r = await poke.abrirAnuncio(id).catch(() => ({ erro: 'Não deu para abrir o anúncio.' }));
  send('twitch:toast', r.ok ? `🏪 Abrindo o anúncio no Market (${r.nick})…` : `⚠ ${r.erro}`);
}
let appPronto = false;
app.on('second-instance', (_e, argv) => { showMain(); abrirLink(linkDe(argv)); });
if (app.isPackaged && !process.env.IDLETERINO_DATA) {
  // Versão de teste (pasta separada) não registra o link: ele é da versão instalada.
  try {
    const exe = process.env.PORTABLE_EXECUTABLE_FILE;
    if (exe) app.setAsDefaultProtocolClient(PROTOCOLO, exe, []); else app.setAsDefaultProtocolClient(PROTOCOLO);
  } catch {}
}
linkPendente = linkDe(process.argv);
app.setAppUserModelId(app.isPackaged ? 'com.mentainf2.pokeidleapp' : 'com.mentainf2.pokeidleapp.teste');

app.whenReady().then(() => {
  // Antes de qualquer módulo ler ou gravar as configurações: backup e contagem de aberturas.
  const abertura = seg.beforeStart();
  setTimeout(() => seg.markOk(), 2 * 60 * 1000);
  loadConfig();
  // 🖼️ ÍCONE NA BARRA DE TAREFAS (14/12/2026, o dono: "quando abro o app não aparece a logo"). A barra do Windows pega o
  // ícone do atalho do Menu Iniciar que tem o mesmo ID do app — e o instalador cria esse atalho com o ícone VAZIO (",0"):
  // daí o ícone genérico. Na abertura, se o atalho estiver sem ícone, o app preenche com o próprio .exe (só o ícone; alvo,
  // ID e notificações ficam iguais). Testado no PC do dono. E, uma vez por versão, pede ao Windows para renovar o cache de
  // ícones (o mesmo "ie4uinit -show" que se roda à mão).
  let atalhoCorrigido = false;
  if (process.platform === 'win32' && app.isPackaged) {
    try {
      const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', `${app.getName()}.lnk`);
      if (fs.existsSync(lnk)) {
        const l = shell.readShortcutLink(lnk);
        if (!l.icon && l.target && path.resolve(l.target).toLowerCase() === path.resolve(process.execPath).toLowerCase()) {
          atalhoCorrigido = shell.writeShortcutLink(lnk, 'update', { icon: process.execPath, iconIndex: 0 });
        }
      }
    } catch {}
  }
  if (process.platform === 'win32' && app.isPackaged && (atalhoCorrigido || config.iconeCacheV !== app.getVersion())) {
    try {
      const ie4 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'ie4uinit.exe');
      if (fs.existsSync(ie4)) require('child_process').spawn(ie4, ['-show'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } catch {}
    config.iconeCacheV = app.getVersion();
    try { saveConfig(); } catch {}
  }
  // 15/12/2026: mesmo com o atalho certo, a barra do dono seguia genérica. O que resolveu (testado no PC dele): cada janela
  // diz ao Windows o ícone dela (RelaunchIconResource). Vale para todas as janelas do app, inclusive lojas e entrar.
  if (process.platform === 'win32' && app.isPackaged) {
    const detalhes = { appId: 'com.mentainf2.pokeidleapp', appIconPath: process.execPath, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'PokeIdle App' };
    app.on('browser-window-created', (_e, w) => { try { w.setAppDetails(detalhes); } catch {} });
  }
  // Contas extras da Twitch e da Kick (2 a 4) que a pessoa já tinha adicionado.
  for (const plat of PLATS) for (let i = 2; i <= qtdContas(plat); i++) criarConta(plat, i);
  for (const m of Object.values(modules)) { m.loadConfig(); m.setupSession(); }
  // Kick com a identificação original do app, como no Kickterino: é assim que o login com Google
  // funciona (sem o "Electron" o Google recusa). A Twitch continua sem ele, como no Twitchterino.
  for (const m of Object.values(modules)) if (m.plat === 'kick') session.fromPartition(m.partition).setUserAgent(ORIGINAL_UA);
  const ji = janelaInicial();
  mainWin = new BrowserWindow({
    ...ji.bounds, minWidth: ji.min[0], minHeight: ji.min[1], backgroundColor: '#0a0b10', title: 'PokeIdle App',
    show: !process.argv.includes('--hidden'), icon: ICON, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (ji.max) mainWin.maximize();
  vigiarJanela(mainWin);
  mainWin.setMenuBarVisibility(false);
  for (const ev of ['enter-full-screen', 'leave-full-screen']) mainWin.on(ev, () => send('app:state', appState()));
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // 🖥️ A tela desenhou? A janela avisa ("app:pintou") de dentro de um quadro de desenho (requestAnimationFrame): com o
  // vídeo travado esse quadro nunca vem. 30 s sem ele, com a janela À VISTA = tela preta → modo seguro de vídeo.
  let pintou = false;
  ipcMain.handle('app:pintou', () => { if (process.env.IDLETERINO_TESTE_TELA_PRETA && !(videoSeguro && videoSeguro.ligado)) return true; // só nos testes: finge que não desenhou
    if (!pintou) logApp(`tela desenhou${videoSeguro && videoSeguro.ligado ? ' (modo seguro de vídeo)' : ''}`); pintou = true; return true; });
  setTimeout(() => {
    if (pintou || !mainWin || mainWin.isDestroyed() || !mainWin.isVisible() || mainWin.isMinimized()) return;
    logApp('a tela não desenhou em 30 s depois de abrir');
    ligarVideoSeguro('a tela não desenhou em 30 s ao abrir (tela preta)');
  }, 30 * 1000);
  mainWin.webContents.on('render-process-gone', (_e, d) => { logApp(`janela principal caiu: ${d.reason}`); if (!mainWin.isDestroyed()) setTimeout(() => { try { mainWin.reload(); } catch {} }, 1500); });
  mainWin.webContents.on('unresponsive', () => logApp('janela principal sem resposta'));
  mainWin.webContents.on('responsive', () => logApp('janela principal voltou a responder'));
  for (const m of Object.values(modules)) m.setMain(mainWin);
  poke.setMain(mainWin);
  // Fechar a janela não para nada: o app continua na bandeja.
  mainWin.on('close', (e) => {
    if (app.isQuitting) return;
    e.preventDefault();
    mainWin.hide();
    if (!config.trayHintShown) {
      config.trayHintShown = true;
      saveConfig();
      notify('O Idleterino continua rodando', isLinux
        ? 'Ele fica na bandeja do sistema. Se o ícone não aparecer, abra o app de novo pelo menu. Para sair de vez, use Sair nas configurações.'
        : 'Ele fica na bandeja, perto do relógio. Para sair de vez: botão direito no ícone > Sair.', showMain);
    }
  });
  // A janela só fecha de verdade ao sair. Se em 4 s o app ainda estiver vivo, fecha o resto à força.
  mainWin.on('closed', () => setTimeout(forceQuit, 4000));
  mainWin.on('query-session-end', () => { app.isQuitting = true; });
  mainWin.on('session-end', () => { app.isQuitting = true; });

  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.on('click', showMain);
  updateTray();
  powerMonitor.on('resume', () => { for (const m of Object.values(modules)) if (m.started) m.recoverAfterResume(); });
  // Voltou para o PC (abriu a janela ou desbloqueou a tela): com o modo noite ligado há 4 h, sai o relatório.
  mainWin.on('focus', () => diario.onWake());
  powerMonitor.on('unlock-screen', () => diario.onWake());
  setupAutoUpdate();
  diario.start();
  for (const m of Object.values(modules)) if (contaLigada(m)) m.start();
  extensions.load();
  poke.start();
  appPronto = true;
  // Abriu o app pelo link do #comércio: espera o jogo carregar e a conta logar (até 2 min).
  if (linkPendente) {
    const id = linkPendente; linkPendente = null;
    let tentativas = 0;
    const tentar = async () => {
      const r = await poke.abrirAnuncio(id).catch(() => ({ erro: 'Não deu para abrir o anúncio.' }));
      if (r.ok) return send('twitch:toast', `🏪 Abrindo o anúncio no Market (${r.nick})…`);
      if (++tentativas < 24) return setTimeout(tentar, 5000);
      send('twitch:toast', `⚠ ${r.erro}`);
    };
    setTimeout(tentar, 4000);
  }
  // A mesma versão caiu 3 vezes seguidas logo ao abrir: oferece as saídas.
  if (abertura.falhas >= 3) {
    setTimeout(async () => {
      showMain();
      const { response } = await dialog.showMessageBox(mainWin, { type: 'warning', buttons: ['Ver backups e versões', 'Continuar'], defaultId: 0, cancelId: 1, title: 'O Idleterino fechou sozinho',
        message: `O Idleterino ${app.getVersion()} fechou sozinho ${abertura.falhas} vezes seguidas logo depois de abrir.`,
        detail: 'Você pode restaurar as configurações de antes (backup) ou voltar para a versão anterior. Se continuar, tudo segue normal.' });
      if (response === 0) send('app:goto', 'seguranca');
    }, 3000);
  }
});

// Saiu pelo Sair: a abertura foi boa (não conta como falha). O diário grava o que falta.
app.on('before-quit', () => { app.isQuitting = true; seg.markOk(); try { diario.save(); diario.stopServer(); } catch {} });
app.on('window-all-closed', () => app.quit());
