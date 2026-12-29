// 💹 Resumo de hora em hora dos itens de boss, só com preços que as contas já viram (Radar do jogo ou a tela do RMT).
const ITENS = [[70014, 'MEGA Stone'], [70015, 'MEGA Shiny'], [59194, 'Z-Move'], [40530, 'AoE'], [70000, 'Boss Token']];
const COMISSAO = 0.15, HORA = 3600_000;
const n = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
// valor = média dos 3 menores anúncios da última hora: um anúncio solto muito barato não engana sozinho
function valorDe(precos) { const L = precos.slice().sort((a, z) => a - z).slice(0, 3); return L.length ? L.reduce((s, v) => s + v, 0) / L.length : null; }
/* 🪙 7.50 (o jogador, 28/12: "alerta apenas se cair de 9.5 ou subir de 11", "faça o aviso ser referente ao preço que eu coloco para comprar, nessa lógica"):
 * comprando a P, avisa quando o token rende menos de P + 0,5 (parar) ou mais de P + 2 (aumentar). O máximo a pagar é o maior inteiro que ainda deixa
 * 0,5 🔮 por token. O alerta sai uma vez ao cruzar a linha e só rearma 0,2 para dentro. Trocou o preço de compra, a conta recomeça. */
const tetoToken = (rende) => (rende > 0 ? Math.max(0, Math.floor(rende - 0.5 + 1e-9)) : null);
function zonaToken(r, z, preco) {
  const baixo = preco + 0.5, alto = preco + 2;
  if (r < baixo || (z === 'baixo' && r < baixo + 0.2)) return 'baixo';
  return r > alto || (z === 'alto' && r > alto - 0.2) ? 'alto' : 'meio';
}
// preço de compra: o que a pessoa escreveu no Painel; senão, o maior pago nas compras das últimas 3 h de compra (o jogo não informa o preço da ordem)
function precoDeCompra(contas, fixo) {
  if (fixo > 0) return fixo;
  const L = contas.map((r) => r.tokenPago).filter((x) => x && x.preco > 0), ult = Math.max(0, ...L.map((x) => x.em));
  return L.length ? Math.max(...L.filter((x) => ult - x.em <= 3 * HORA).map((x) => x.preco)) : null;
}
function avisoTeto(x, S, agora, preco) {   // vale depois de 10 min do outro lado da linha, com preços da última hora
  S = S || {}; if (x.rende == null || !x.fresco || !(preco > 0)) return { S, aviso: null };
  if (S.preco !== preco) S = { preco };
  const at = S.zona || 'meio', z = zonaToken(x.rende, at, preco);
  if (z === at) return { S: { preco, zona: at }, aviso: null };
  if (S.novo !== z) return { S: { preco, zona: at, novo: z, desde: agora }, aviso: null };
  if (agora - S.desde < 10 * 60_000) return { S, aviso: null };
  const t = tetoToken(x.rende), r = `Rende ${n(x.rende)} 🔮 e você paga ${n(preco)}`;
  return { S: { preco, zona: z }, aviso: z === 'baixo' ? { titulo: `🔴 Boss Token: pare de comprar a ${n(preco)} 🔮`, texto: `${r}. Só compensa até ${t}.` } : z === 'alto' ? { titulo: `🟢 Boss Token: pode aumentar para ${t} 🔮`, texto: `${r}.` } : null };
}
function resumir(contas, antes, agora) {
  const vistos = new Map();                                              // o mesmo anúncio visto por 2 contas conta uma vez, no preço mais novo
  for (const r of contas) for (const v of r.precosVistos || []) { const k = `${v.itemId}|${v.id}`, o = vistos.get(k); if (agora - v.em <= HORA && (!o || o.em < v.em)) vistos.set(k, v); }
  const guardar = {}, val = {}, difs = {};
  for (const [id] of ITENS) {
    const P = [...vistos.values()].filter((v) => v.itemId === id).map((v) => v.preco), v = valorDe(P), a = antes[id];
    if (v != null) {
      guardar[id] = { v, em: agora }; val[id] = v;
      difs[id] = a && a.v > 0 ? Math.round((v / a.v - 1) * 100) : 0;
    } else if (a) { guardar[id] = a; if (agora - a.em <= 3 * HORA) val[id] = a.v; }
  }
  // quanto um token rende no boss de agora, já sem a comissão de 15%
  const b = (contas.find((r) => r.bossHoje) || {}).bossHoje, drops = b && b.premio !== 'tickets' ? b.drops || [] : []; let rende = null, texto = 'Token: ainda sem preço dos drops';
  if (drops.length && drops.every(([id]) => val[id] > 0)) {
    rende = drops.reduce((s, [id, ch]) => s + ch * val[id], 0) * (1 - COMISSAO);
    const t = tetoToken(rende), caro = val[70000] > t;
    texto = `${caro ? '🔴' : '🟢'} Token: até ${t} 🔮 (rende ${n(rende)}${caro ? `, o mais barato está a ${n(val[70000])}` : ''})\n${drops.map(([id]) => `${(ITENS.find(([k]) => k === id) || [id, id])[1]} ${n(Math.round(val[id]))}${difs[id] ? ` (${difs[id] > 0 ? '+' : ''}${difs[id]}%)` : ''}`).join(' · ')}`;
  }
  return { titulo: 'Boss Token', texto, guardar, rende, fresco: drops.length > 0 && drops.every(([id]) => guardar[id] && guardar[id].em === agora), val: Object.fromEntries(Object.entries(guardar).map(([k, y]) => [k, y.v])) };
}
// 📦 quanto vale o que está na mochila sem anunciar (já sem a comissão); a lista por conta fica no Painel
function paraVender(contas, val) {
  let t = 0; for (const r of contas) for (const [id] of ITENS) if (id !== 70000 && r.nick && r.mochilaBoss && val && val[id] > 0) t += (Number(r.mochilaBoss[id]) || 0) * val[id] * (1 - COMISSAO);
  return t >= 1 ? `📦 Sem anunciar: ≈ ${Math.round(t).toLocaleString('pt-BR')} 🔮` : '';
}
// 💰 lucro real de hoje: vendido + o que falta vender (preço da hora, sem a comissão) − o custo dos tokens usados. Token guardado não é gasto nem lucro.
const sinal = (v) => `${v < 0 ? '−' : '+'}${Math.abs(Math.round(v)).toLocaleString('pt-BR')}`;
function lucros(contas, antes, dia, val) {
  const base = antes && antes.dia === dia ? antes.v || {} : {}, novoDia = !!(antes && antes.dia && antes.dia !== dia), v = {}, blocos = []; let total = 0, na = 0, comparou = false;
  for (const r of contas) {
    if (!r.nick) continue; const b = r.bossReal, p = (r.hoje && r.hoje.partes) || {}, outras = (Number(p.revendas) || 0) + (Number(p.itens) || 0);
    if (!b && !outras) { v[r.nick] = 0; continue; }
    let falta = 0; for (const [id, q] of Object.entries((b && b.falta) || {})) if (val && val[id] > 0) falta += q * val[id] * (1 - COMISSAO);
    // 7.47: a mesma conta do Painel (as vendas de drops de outro dia ficam à parte: o custo delas não é de hoje)
    const x = r.hoje && Number.isFinite(r.hoje.lucroG) ? r.hoje.lucroG : (b ? b.recebeu - (b.deAntes || 0) + falta - b.custo : 0) + outras; v[r.nick] = x; total += x;
    const d = base[r.nick] != null ? x - base[r.nick] : novoDia ? x : null; if (d != null) { na += d; comparou = true; }
    blocos.push(`${r.nick} ${sinal(x)}`);
  }
  if (!blocos.length) return { titulo: null, texto: '', guardar: { dia, v: { ...base, ...v } } };
  return { titulo: `Lucro hoje: ${sinal(total)} 🔮${comparou ? ` (${sinal(na)} na hora)` : ''}`, texto: blocos.join(' · '), guardar: { dia, v: { ...base, ...v } } };
}
module.exports = { precoDeCompra, resumir, tetoToken, avisoTeto, valorDe, lucros, paraVender };
