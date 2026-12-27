// 💹 Resumo de hora em hora dos itens de boss, só com preços que as contas já viram (Radar do jogo ou a tela do RMT).
const ITENS = [[70014, 'MEGA Stone'], [70015, 'MEGA Shiny'], [59194, 'Z-Move'], [40530, 'AoE'], [70000, 'Boss Token']];
const COMISSAO = 0.15, HORA = 3600_000;
const n = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const hm = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
// valor = média dos 3 menores anúncios da última hora: um anúncio solto muito barato não engana sozinho
function valorDe(precos) { const L = precos.slice().sort((a, z) => a - z).slice(0, 3); return L.length ? L.reduce((s, v) => s + v, 0) / L.length : null; }
function resumir(contas, antes, agora) {
  const vistos = new Map();                                              // o mesmo anúncio visto por 2 contas conta uma vez, no preço mais novo
  for (const r of contas) for (const v of r.precosVistos || []) { const k = `${v.itemId}|${v.id}`, o = vistos.get(k); if (agora - v.em <= HORA && (!o || o.em < v.em)) vistos.set(k, v); }
  const guardar = {}, linhas = [], val = {};
  for (const [id, nome] of ITENS) {
    const P = [...vistos.values()].filter((v) => v.itemId === id).map((v) => v.preco), v = valorDe(P), a = antes[id];
    if (v != null) {
      guardar[id] = { v, em: agora }; val[id] = v;
      const d = a && a.v > 0 ? Math.round((v / a.v - 1) * 100) : null;
      linhas.push(`${nome}: ${n(v)} 🔮${d == null ? '' : d === 0 ? ' (igual)' : ` (${d > 0 ? '+' : ''}${d}%)`}`);
    } else if (a) { guardar[id] = a; if (agora - a.em <= 3 * HORA) val[id] = a.v; linhas.push(`${nome}: sem anúncio novo (${n(a.v)} 🔮 às ${hm(a.em)})`); }
    else linhas.push(`${nome}: ainda não vi preço`);
  }
  // quanto um token rende no boss de agora, já sem a comissão de 15%
  const b = (contas.find((r) => r.bossHoje) || {}).bossHoje; let rende = null;
  if (b && b.premio !== 'tickets' && (b.drops || []).length && b.drops.every(([id]) => val[id] > 0)) {
    rende = b.drops.reduce((s, [id, ch]) => s + ch * val[id], 0) * (1 - COMISSAO);
    linhas.push(`Token rende ${n(rende)} 🔮 no ${b.nome.replace(/^./, (x) => x.toUpperCase())}: pague até ${Math.max(0, Math.floor(rende - 1))} 🔮`);
  }
  const viu = Object.keys(guardar).length > 0;
  return { titulo: 'Preços dos itens de boss', texto: viu ? linhas.join('\n') : 'Nenhum anúncio novo apareceu no Radar ainda. Confira se o Radar da HrnFarm está ligado.', guardar, rende, val: Object.fromEntries(Object.entries(guardar).map(([k, y]) => [k, y.v])) };
}
// 📦 o que cada conta tem na mochila para vender; o valor já sai sem a comissão de 15%
function paraVender(contas, val) {
  const linhas = []; let total = 0;
  for (const r of contas) {
    const M = r.mochilaBoss; if (!M || !r.nick) continue; const p = []; let soma = 0, sem = false;
    for (const [id, nome] of ITENS) { const q = id === 70000 ? 0 : Number(M[id]) || 0; if (!q) continue; p.push(`${q} ${nome}`); if (val && val[id] > 0) soma += q * val[id] * (1 - COMISSAO); else sem = true; }
    total += soma; linhas.push(`${r.nick}: ${p.length ? `${p.join(', ')}${soma ? ` ≈ ${Math.round(soma).toLocaleString('pt-BR')} 🔮` : ''}${sem ? ' (falta preço)' : ''}` : 'nada'}`);
  }
  if (total) linhas.push(`Total: ≈ ${Math.round(total).toLocaleString('pt-BR')} 🔮`);
  return linhas.join('\n') || 'ainda não li as mochilas';
}
// 💰 lucro de hoje de cada conta (o mesmo número do Painel) e quanto entrou desde o aviso anterior
const sinal = (v) => `${v < 0 ? '−' : '+'}${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`;
function lucros(contas, antes, dia) {
  const base = antes && antes.dia === dia ? antes.v || {} : {}, novoDia = !!(antes && antes.dia && antes.dia !== dia), v = {}, linhas = []; let total = 0, na = 0, comparou = false;
  for (const r of contas) {
    const x = r.hoje && r.hoje.lucroG; if (typeof x !== 'number' || !r.nick) continue;
    v[r.nick] = x; total += x; const d = base[r.nick] != null ? x - base[r.nick] : novoDia ? x : null; if (d != null) { na += d; comparou = true; }
    linhas.push(`${r.nick}: ${sinal(x)} 🔮${d == null ? '' : ` (${sinal(d)} na hora)`}`);
  }
  if (!linhas.length) return { titulo: null, texto: '', guardar: antes || null };
  return { titulo: `Lucro hoje: ${sinal(total)} 🔮${comparou ? ` (${sinal(na)} na hora)` : ''}`, texto: linhas.join('\n'), guardar: { dia, v: { ...base, ...v } } };
}
module.exports = { resumir, valorDe, lucros, paraVender };
