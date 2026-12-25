// Idleterino — 🖼️ RETRATO DO POKÉMON (27/11/2026, visual novo; ver design/README.md).
// retratoEl(speciesId, px, tipo) devolve na hora um círculo com a cor do tipo (a "plataforma") e a 1ª letra; a imagem do
// jogo chega logo depois (pedidos juntados em lote, cache na memória). Sem conta aberta, fica a letra — nada quebra.
const RET_TIPO = { NORMAL: '--t-normal', FIRE: '--t-fire', WATER: '--t-water', GRASS: '--t-grass', ELECTRIC: '--t-electric', ICE: '--t-ice', FIGHTING: '--t-fighting', POISON: '--t-poison', GROUND: '--t-ground', FLYING: '--t-flying', PSYCHIC: '--t-psychic', BUG: '--t-bug', ROCK: '--t-rock', GHOST: '--t-ghost', DRAGON: '--t-dragon', DARK: '--t-dark', STEEL: '--t-steel', FAIRY: '--t-fairy' };
const retMem = new Map(); // `${id}|${px}` -> dataURL | null
const retEspera = new Map(); // px -> { ids:Set, els: [[id, img, el]] }
let retTimer = null;
// 🎨 IMAGENS DE ALTA QUALIDADE (04/12/2026, estudo de design): as do Pokémon HOME ou a arte oficial (repositório público do PokeAPI). Leve:
// a imagem grande é reduzida para o tamanho da tela assim que chega e só a pequena fica na memória (a grande é
// descartada); no máximo 6 downloads ao mesmo tempo; o navegador guarda no cache do disco. Sem versão 3D (formas,
// Outland, números acima de 1025), vale a imagem do jogo. Escolha em Ajustes › Imagens dos pokémon.
// 'home' (Pokémon HOME, alta qualidade), 'arte' (arte oficial, o desenho) ou 'jogo' (pixel do próprio jogo).
// 04/12/2026: o dono achou as do HOME feias; a arte oficial (a das imagens que ele mandou) virou o padrão e o HOME saiu.
let retEstilo = (() => { try { return localStorage.getItem('retEstilo') === 'jogo' ? 'jogo' : 'arte'; } catch { return 'arte'; } })();
function retEstiloSet(v) { retEstilo = v === 'jogo' ? 'jogo' : 'arte'; try { localStorage.setItem('retEstilo', retEstilo); } catch {} retMem.clear(); }
const retNacional = (id) => { const n = id >= 13000 && id < 14000 ? id - 13000 : id; return n >= 1 && n <= 1025 ? n : null; };
const ret3dFila = [], ret3dVoando = new Map(); let ret3dAtivos = 0;
function ret3d(id, px) {
  const nac = retNacional(id);
  if (!nac) return Promise.resolve(null);
  const k = `${retEstilo}|${nac}|${px}`;
  if (ret3dVoando.has(k)) return ret3dVoando.get(k);
  const pr = new Promise((res) => { ret3dFila.push(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; img.decoding = 'async';
    const fim = (url) => { img.onload = img.onerror = null; img.src = ''; ret3dAtivos--; ret3dProximo(); res(url); };
    img.onload = () => {
      try {
        // Reduz pela metade várias vezes até o tamanho final: um passo só (512 → 40) serrilha e borra.
        const s = Math.min(256, Math.round(px * Math.max(2, window.devicePixelRatio || 1)));
        let fonte = img, w = img.naturalWidth || 512;
        while (w / 2 >= s) {
          const m = document.createElement('canvas'); m.width = m.height = Math.round(w / 2);
          const gm = m.getContext('2d'); gm.imageSmoothingEnabled = true; gm.imageSmoothingQuality = 'high'; gm.drawImage(fonte, 0, 0, m.width, m.height);
          fonte = m; w = m.width;
        }
        const c = document.createElement('canvas'); c.width = c.height = s;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(fonte, 0, 0, s, s);
        fim(c.toDataURL('image/webp', 0.9));
      } catch { fim(null); }
    };
    img.onerror = () => fim(null);
    img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${nac}.png`;
  }); ret3dProximo(); });
  ret3dVoando.set(k, pr);
  pr.then(() => ret3dVoando.delete(k));
  return pr;
}
function ret3dProximo() { while (ret3dAtivos < 6 && ret3dFila.length) { ret3dAtivos++; ret3dFila.shift()(); } }
function retratoEl(speciesId, px = 56, tipo = null, nome = '') {
  const id = Number(speciesId);
  const box = document.createElement('span');
  box.className = 'retrato';
  box.style.width = box.style.height = `${px}px`;
  const cor = RET_TIPO[String(tipo || '').toUpperCase()];
  if (cor) box.style.setProperty('--rt', `var(${cor})`);
  const letra = document.createElement('b'); letra.textContent = String(nome || '?').charAt(0).toUpperCase(); letra.style.fontSize = `${Math.round(px * 0.38)}px`;
  box.append(letra);
  if (!(id > 0)) return box;
  const px2 = Math.round(px * 1.12); // a imagem sai um pouco do círculo (mais vida)
  const pinta = (url) => { if (!url) return; const img = new Image(); img.width = img.height = px2; img.alt = nome || ''; img.src = url; box.replaceChildren(img); box.classList.add('tem'); };
  // 3D primeiro (sem versão 3D ou sem internet: a imagem do jogo, como antes).
  if (retEstilo !== 'jogo' && retNacional(id)) {
    const k3 = `${retEstilo}|${id}|${px2}`;
    if (retMem.has(k3)) { pinta(retMem.get(k3)); box.classList.add('r3d'); return box; }
    ret3d(id, px2).then((url) => { if (url) { if (retMem.size > 800) retMem.delete(retMem.keys().next().value); retMem.set(k3, url); pinta(url); box.classList.add('r3d'); } else retDoJogo(id, px2, pinta); });
    return box;
  }
  retDoJogo(id, px2, pinta);
  return box;
}
// Imagem do próprio jogo (pela conta aberta), em lote e com cache na memória.
function retDoJogo(id, px2, pinta) {
  const k = `${id}|${px2}`;
  if (retMem.has(k)) { pinta(retMem.get(k)); return; }
  const fila = retEspera.get(px2) || { ids: new Set(), els: [] };
  fila.ids.add(id); fila.els.push([id, pinta]); retEspera.set(px2, fila);
  clearTimeout(retTimer); retTimer = setTimeout(retBuscar, 40);
}
async function retBuscar() {
  const lotes = [...retEspera.entries()]; retEspera.clear();
  for (const [px, f] of lotes) {
    let r = {};
    try { r = (await window.idle.invoke('poke:retratos', [...f.ids], px)) || {}; } catch {}
    for (const id of f.ids) if (r[id]) retMem.set(`${id}|${px}`, r[id]); // sem imagem agora (conta fechada): tenta de novo depois
    for (const [id, pinta] of f.els) pinta(r[id]);
  }
}
