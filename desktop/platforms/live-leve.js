// 🪶 LIVE OCULTA LEVE (25/12/2026, medido com 1 live da Kick + 1 da Twitch em 160p, monitor de 240 Hz):
// a janela da live é transparente, mas o Windows desenha ela de verdade. As animações da página e o vídeo faziam o processo
// de vídeo repintar na taxa do monitor (60 a 240 vezes por segundo) para ninguém ver. Vídeo + Kick + Twitch: 113% → 17% de
// um núcleo, com o vídeo tocando igual (30 quadros por segundo, 160p, o tempo andando) e a página "visível" como antes.
//  · animações e transições desligadas;
//  · a página pede quadro 4 vezes por segundo em vez de 60 a 240;
//  · nada é pintado (opacidade 0). NÃO usar visibility:hidden: a página da Kick entra em laço e gasta 3× mais.
// Só na janela que ninguém vê: quando a pessoa abre a live, a página recarrega e este ajuste não entra.
const { contextBridge, ipcRenderer } = require('electron');

let oculta = false;
try { oculta = ipcRenderer.sendSync('live:oculta') === true; } catch {}
if (oculta) {
  try {
    contextBridge.executeInMainWorld({
      func: () => {
        try {
          const fila = new Map(); let n = 0, tm = null;
          const roda = () => { tm = null; const l = [...fila.values()]; fila.clear(); const t = performance.now(); for (const f of l) { try { f(t); } catch (e) { setTimeout(() => { throw e; }); } } };
          // Só depois de carregar (ou 25 s): segurar os quadros durante a carga atrasava a página.
          let segura = false; const comeca = () => { segura = true; };
          window.addEventListener('load', () => setTimeout(comeca, 2000), { once: true }); setTimeout(comeca, 25000);
          const nativo = window.requestAnimationFrame.bind(window);
          window.requestAnimationFrame = (f) => { const id = ++n; fila.set(id, f); if (!segura) nativo((t) => { const g = fila.get(id); if (g) { fila.delete(id); g(t); } }); else if (!tm) tm = setTimeout(roda, 250); return id; };
          window.cancelAnimationFrame = (id) => { fila.delete(id); };
          const por = () => {
            if (!document.documentElement) { setTimeout(por, 20); return; }
            const s = document.createElement('style'); s.id = 'live-leve';
            s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}body{opacity:0!important}';
            document.documentElement.append(s);
          };
          por();
        } catch {}
      },
    });
  } catch {}
}
