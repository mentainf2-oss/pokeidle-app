// Regras que o jogador pediu e que nenhuma versão nova pode quebrar (rodadas no teste antes de publicar).
// Cada regra: nome, pedido do jogador (data) e a checagem, rodando dentro da página do jogo com window.__PKAPP.
// Uso no teste: const falhas = await page.evaluate(REGRAS_SRC) — devolve a lista de regras quebradas.
window.__REGRAS_DO_JOGADOR = async function () {
  const A = window.__PKAPP, R = A._regras(), CFG = A.CFG, E = A.E, M = A.M, falhas = [], ok = [];
  for (let i = 0; i < 60 && !A.PRC.pronto(); i++) await new Promise((r) => setTimeout(r, 1000));
  if (R.migracoesApp && !CFG.mig695) R.migracoesApp();
  const salva = JSON.stringify(CFG), salvaE = { giroTotalAte: CFG.giroTotalAte };
  const regra = async (nome, fn) => { try { const r = await fn(); if (r === true) ok.push(nome); else falhas.push(`${nome}: ${r === false ? 'falhou' : r}`); } catch (e) { falhas.push(`${nome}: erro ${String(e && e.message || e).slice(0, 160)}`); } };
  try {
    // 🏠 casas
    await regra('giro total não liga o giro das casas (08/12 "não deixe a Fernan sem poke nas casas")', () => { CFG.giro = 'nunca'; CFG.giroTotalAte = Date.now() + 3600_000; return R.emGiro() === false || 'emGiro() ligou com o giro em Nunca'; });
    await regra('casas sobem até o alvo normal com o giro em Nunca (não Nv 500)', () => { CFG.giro = 'nunca'; CFG.giroTotalAte = Date.now() + 3600_000; const a = R.alvoDoPokemon({ pokemonId: 1, bot: true, xp: 0, nome: 'Garchomp' }, CFG.casas?.[0] ?? 0); return a > (CFG.giroNivelMax || 500) || CFG.nivelMaxCasa <= (CFG.giroNivelMax || 500) || `alvo ${a}`; });
    // ✨ shiny e preços
    await regra('shiny entra no preço justo ou acima (nunca abaixo) — "shiny vale mais"', () => {
      const f = { nome: 'Dragonair', speciesId: 148, level: 445, potencia: 1, quality: 1.165, shiny: true, ivs: { hp: 27, atk: 32, def: 32, spAtk: 9, spDef: 30, speed: 17 }, nota: 6.019 };
      const r = A.PRC.precificar(f); if (!r) return 'precificador sem preço';
      CFG.giroTotalAte = Date.now() + 3600_000;   // nem no giro total
      const x = R.alvoRapidoAnuncio({ tipo: 'pokemon', moeda: 'orb', ficha: f, pokemonId: 999001, criadoEm: Date.now() });
      return (x && x.preco >= r.justo) || `entrou a ${x && x.preco} com justo ${r.justo}`;
    });
    // 📗 anúncios do app
    // 👑 boss e drops
    await regra('teto do token à mão nunca passa do que ele rende (16/12 "sempre lucrando")', () => { const g = CFG.tokenPrecoMaxGemas; CFG.tokenPrecoMaxGemas = 999; const auto = R.tetoTokenGemas(), t = R.tetoDoJogador(70000, 'orb'); CFG.tokenPrecoMaxGemas = g; return !(auto > 0) || t <= auto || `teto ${t} > rende−2 ${auto}`; });
    await regra('anúncio recém-criado não nasce velho (23/12)', () => { (E.vistoEm ||= {}).undefined = Date.now() - 280 * 3600_000; const d = Date.now() - R.desdeQuando({ tipo: 'pokemon', pokemonId: 999777 }); return d < 5000 || `idade ${d}`; });
    await regra('sorteio perdido não conta no disjuntor (23/12)', () => { const g = E.gastosRecentes; E.gastosRecentes = [{ em: Date.now(), total: 300, moeda: 'orb', id: 'x1' }, { em: Date.now(), total: 50, moeda: 'orb', id: 'x2' }]; R.soltarDisjuntor('x1'); const n = E.gastosRecentes.reduce((a, x) => a + x.total, 0); E.gastosRecentes = g; return n === 50 || `sobrou ${n}`; });
    await regra('lucro da revenda vem do livro, não do câmbio do anúncio (23/12 Swampert)', () => { const em = Date.now() - 60_000, L = A.LIVRO, r0 = E.real; L.unshift({ pid: '999555', nome: 'Swampert', nv: 1581, custo: 200e6, moeda: 'gold', em: em - 86400_000, origem: 'sniper', venda: { bruto: 273.2e6, recebe: 232.2e6, moeda: 'gold', em } }); (E.anunciosPk ||= {})['999555'] = { pid: 999555, nome: 'Swampert Nv ~2037', em: em - 3600_000, custo: 60, moeda: 'orb', ficha: { level: 2037 } }; E.real = { ...(r0 || {}), vendas: [{ tipo: 'pokemon', desc: 'Swampert Nv 2037', em, bruto: 273.2e6, liquido: 232.2e6, moeda: 'gold' }] }; const x = R.revendasDoApp(1)[0]; L.shift(); delete E.anunciosPk['999555']; E.real = r0; return (x && Math.round(x.lucroC / 1e6) === 32) || `lucro ${x && x.lucroC}`; });
    await regra('só consulta: nenhum comando do jogo sai do app (Termos, 28/12)', () => ['market.comprar', 'market.anunciar', 'market.editar', 'hunt.select', 'centro.curar', 'boss.desafiar', 'chat.dm', 'orb.transferir'].every((t) => R._enviar({ t }) === false) || 'um comando passou');
    await regra('casas: espera só se subir render 10%+ em até 7 dias; senão vende já (28/12 "aba de análise das casas")', () => {
      const P = A.planoDaCasa, x = R.xpDoNivel ? R.xpDoNivel(400) : 1, ag = { nv: 400, liq: 100e6 };
      const v = P({ agora: ag, niveis: [{ nv: 500, liq: 105e6 }], xpAgora: x, xpH: 1e15 }), e = P({ agora: ag, niveis: [{ nv: 500, liq: 150e6 }], xpAgora: x, xpH: 1e15 }), l = P({ agora: ag, niveis: [{ nv: 500, liq: 150e6 }], xpAgora: 0, xpH: 1 });
      return (v.acao === 'vender' && e.acao === 'esperar' && e.nv === 500 && l.acao === 'vender') || JSON.stringify({ v, e, l });
    });
    await regra('drop caindo baixa o teto do token e para de comprar/lutar (23/12 "analisando o mercado para ver se não vai cair o preço")', () => {
      const r0 = M.resumo, e0 = M._estRay, rec0 = M.recentesOrb, b0 = { ...E.boss }, L0 = E.bossLivro, tk = CFG.tokenPrecoMaxGemas, cc = CFG.tokenPrecoMax; CFG.tokenLucroMinGemas = 0.5;
      const it = (p) => Object.fromEntries([[59194, 249], [40530, 360], [70014, 81], [70015, 498]].map(([id, v]) => [id, { tend: { cur: v, pctDia: p } }]));
      M.resumo = { ...r0, 59194: { minOrb: 249 }, 40530: { minOrb: 360 }, 70014: { minOrb: 81 }, 70015: { minOrb: 498 }, 70000: { minOrb: 7, minGold: 0 } }; M.recentesOrb = {}; E.boss.lutas = 0; CFG.tokenPrecoMaxGemas = 7;
      E.bossLivro = { v: 3, ids: {}, dias: {}, lotes: [{ qtd: 50, unitG: 7, em: Date.now() }] };
      const med = (p) => { M._estRay = { em: Date.now(), itens: it(p) }; const l = R.lucroDaLuta('mega', 2, { custoTokenG: 7 }); return { teto: R.tetoDoJogador(70000, 'orb'), luta: l && l.lucro }; };
      const est = med(0), cai = med(-0.1), sobe = med(0.2);
      M.resumo = r0; M._estRay = e0; M.recentesOrb = rec0; Object.assign(E.boss, b0); E.bossLivro = L0; CFG.tokenPrecoMaxGemas = tk;
      return (est.teto === 7 && est.luta >= 0.4 && cai.teto < 6.5 && cai.luta < 0 && sobe.teto === 7 && Math.abs(sobe.luta - est.luta) < 0.01) || JSON.stringify({ est, cai, sobe });
    });
    await regra('lucro do boss não conta venda de dia sem custo anotado (25/12 "deixe as informações mais claras")', () => { const c = R.contaBoss([{ dia: '2026-12-08', lutas: 0, custoUsados: 0, dropsValor: 0, recebido: 36268 }, { dia: '2026-12-24', lutas: 100, custoUsados: 700, dropsValor: 760, recebido: 900 }]); return (Math.round(c.tudo.lucro) === 60 && c.semCusto === 36268) || JSON.stringify(c); });
    await regra('chave de casa: a conta desconta a comissão e não conta Mítica (25/12 "se valer a pena comprar fragmentos de chave")', () => { const k = R.contaChave({ comum: 449, incomum: 1869, rara: 9400 }, 129); return (k && k.custo === 1290 && Math.round(k.vale) === 1062 && k.pct < -0.15) || JSON.stringify(k); });
    await regra('upar caros: compra o 1º estágio e compara com a última forma no nível alto (25/12 "comprando no primeiro estágio e revendendo level mais alto")', () => {
      const g = [M.base, M.baseOrb, M.evo, E.evoFalha, M._linhasC], em = Date.now() - 86400_000, v = (nome, nv, preco, n) => Array.from({ length: n }, () => ({ nome, nv, preco, em, moeda: 'gold' })); try {
        M._linhasC = null; E.evoFalha = {}; M.baseOrb = []; M.evo = { Bagon: { para: 'Shelgon', nivel: 30, paraId: 372 }, Shelgon: { para: 'Salamence', nivel: 50, paraId: 373 }, Rattata: { para: 'Raticate', nivel: 20, paraId: 20 } };
        M.base = [...v('Bagon', 100, 30e6, 20), ...v('Salamence', 1000, 500e6, 20), ...v('Rattata', 100, 25e6, 20), ...v('Raticate', 1000, 26e6, 20), ...v('Lixo', 100, 1e6, 300)];
        const L = R.linhasCaras(5e9); if (L.length !== 1 || L[0].passos.join('>') !== 'Bagon>Shelgon>Salamence' || !(L[0].lucro > 350e6)) return JSON.stringify(L);
        E.evoFalha = { Shelgon: Date.now() }; return R.linhasCaras(5e9).length === 0 || 'não tirou a linha que não evolui';
      } finally { [M.base, M.baseOrb, M.evo, E.evoFalha, M._linhasC] = g; }
    });
    await regra('Coleção: estágio inicial vale pelo que a última forma vende; Depot, equipe e shiny ficam fora (25/12 "tenho muitos pokémons em estágio inicial…")', () => {
      const g = [M.pokemons, M.evo, M.base, M.baseOrb, M.automation, E.postos, E.filaVenda, M._valCol, E.pkDoJogador, M._ixRef]; try {
        const ag = Date.now(), v = (nome, nv, preco) => ({ nome, nv, preco, nota: 3.6, pot: 1, iv: 100, em: ag - 3600e3, shiny: false });
        M.evo = { Zx1: { para: 'Zx2', paraId: 2, nivel: 40 } }; M.base = [...Array.from({ length: 300 }, (_, i) => v('Outro', 100 + i, 30e6)), ...Array.from({ length: 12 }, () => v('Zx1', 100, 20e6)), ...Array.from({ length: 12 }, () => v('Zx2', 1000, 500e6))]; M.baseOrb = [];
        const b = { nome: 'Zx1', level: 60, xp: 0, slot: null, nota: 3.6, quality: 1, potencia: 1, ivs: { a: 50, b: 50 } }; M.pokemons = [{ ...b, id: 81 }, { ...b, id: 82, slot: 1 }, { ...b, id: 83, shiny: true }, { ...b, id: 84 }]; M.automation = { pokemonTravado: [81, 82, 83] }; E.postos = {}; E.filaVenda = []; E.pkDoJogador = {}; M._valCol = null;
        const L = R.planoColecao(5e9), x = L[0]; return (L.length === 1 && x.p.id === 81 && x.fim === 'Zx2' && x.ganho > 200e6 && x.L >= 800 && x.L <= 1250) || JSON.stringify(L.map((y) => [y.p.id, y.fim, y.L, y.ganho]));
      } finally { [M.pokemons, M.evo, M.base, M.baseOrb, M.automation, E.postos, E.filaVenda, M._valCol, E.pkDoJogador, M._ixRef] = g; M._valCol = null; M._ixRef = null; }
    });
    await regra('token: teto automático em Gemas acompanha os drops e deixa o lucro mínimo (25/12)', () => {
      const g = [CFG.tokenPrecoMaxGemas, CFG.tokenAutoCompra]; try { CFG.tokenPrecoMaxGemas = 0; CFG.tokenAutoCompra = true; const e = R.evTokenGemas(), t = R.tetoDoJogador(70000, 'orb'); return !(e?.liq > 0) || t <= Math.max(0.0001, e.liq - (CFG.tokenLucroMinGemas ?? 2)) + 0.11 || `${t} ${e?.liq}`; } finally { [CFG.tokenPrecoMaxGemas, CFG.tokenAutoCompra] = g; }
    });
    await regra('mercado: nota abaixo de 3,5 não vai para a venda nem para as casas; shiny e P5 podem (regra do jogo, 26/12)', () => {
      const A = R.aceitaMercado, r = [A(1.83, 1, false), A(3.5, 1, false), A(3.7, 1, false, 40), A(2, 5, false), A(2, 1, true, 20), A(null, 1, false)].map(Number).join(''); return r === '010111' || r;
    });
    await regra('casas: uma hora de boss não derruba a velocidade medida da casa', () => { const v = R.mediaCasa(1000, 0, 1); return (v > 850 && v < 900 && R.mediaCasa(1000, 0, 24) < 60) || v; });
    await regra('preços: usa a janela mais recente com vendas suficientes (26/12 "o mercado vai mudando")', () => { const d = (n, dias, preco) => Array.from({ length: n }, () => ({ em: Date.now() - dias * 86400_000, preco })), T = R.recentes, r = [T([...d(6, 1, 50), ...d(30, 10, 100)], 6).length, T([...d(2, 1, 50), ...d(5, 3, 60), ...d(9, 12, 100)], 6).length, T(d(9, 12, 100), 5, [2, 4, 7]).length].join(); return r === '6,7,0' || r; });
    await regra('mercado: lê o motivo da recusa e a espera; compra pendente velha sai da conta (26/12)', () => { const A = R.esperaDoAviso, P = { a: { em: Date.now() - 3600_000 }, b: { em: Date.now() } }, n = R.limparPendentes(P), r = [A('market.travaItemEspera', { min: 12 }), A('ev.outro', {}), n, Object.keys(P).join('')].join(); return r === '740000,,1,b' || r; });
    await regra('casas: app recém-aberto não tira pré-evolução da casa (Eevee, 26/12)', () => { const g = M.evo; try { M.evo = null; return R.vendavelNoFim({ nome: 'Eevee', nota: 2.1, potencia: 1, ivs: {}, quality: 1 }) === true || 'tirou'; } finally { M.evo = g; } });
    await regra('patrimônio: pedra, item preso e item sem venda ficam fora; anúncio solto não manda no preço (26/12 "ninguém compra")', () => { const F = R.motivoItemFora, P = R.precoDeVenda, i = (nome, x = {}) => F(1, 5, { nome, aceita: true, lidas: true, vendas: 9, ...x }), r = [i('Fire Stone'), i('Mega Stone'), i('Mega Stone Fragment'), i('TM Disk Piece'), i('Beast Ball', { aceita: false }), i('X', { presos: 5 }), i('Y', { vendas: 0 }), i('AoE TM Disk')].map((x) => (x ? 1 : 0)).join('') + [P(100, 5), P(100, 90), P(100, 900), P(0, 40), P(100, 0)].map(Math.round).join(); return r === '1100111175,90,110,40,100' || r; });
    await regra('patrimônio: soma sem erro, tira o vendido e não dá valor a nota baixa (26/12)', async () => { const g = [M.pokemons, M.foraPk, M.itens]; try { M.pokemons = [{ id: 'pa', nome: 'Rattata', level: 60, nota: 1.5, potencia: 1 }, { id: 'pb', nome: 'Rattata', level: 60, nota: 4, potencia: 1 }]; M.foraPk = new Set(['pb']); M.itens = { 999001: 3 }; const x = await R.patrimonio(), l = await R.valorPokemon({ nome: 'Rattata', nota: 1.5 }, (c) => c); return (Number.isFinite(x.total) && x.pk.fora >= 1 && !x.pk.lista.some((p) => p.nome === 'Rattata' && p.nv === 60) && l.v === 0) || JSON.stringify([x.total, x.pk.n, x.pk.fora]); } finally { [M.pokemons, M.foraPk, M.itens] = g; } });
    await regra('lucro por hora: boss pela hora de luta, o resto pela hora do dia (26/12)', () => { const v = (o, c, l) => ({ compra: { preco: c, moeda: 'orb', origem: o }, venda: { liquido: l, moeda: 'orb' } }), x = R.somarFontes({ rv: [v('casa', 100, 340), v('sniper', 100, 76), v('histórico', 10, 34)], its: [{ lucro: 48, moeda: 'orb', vq: 3 }], boss: { lucro: 120, lutas: 180, horas: 1 }, horas: 24, casas: 5, emG: (q) => q }), r = [x.boss.porH, x.casa.porH, x.casa.porCasa, x.sniper.porH, x.outros.porH, x.itens.porH, x.total.g, x.total.porH].join(), y = R.lucroFontes(7); return (r === '120,10,2,-1,1,2,408,17' && Number.isFinite(y.total.g)) || r + JSON.stringify(y).slice(0, 200); });
    await regra('patrimônio e venda: AoE e Z-Move do pokémon contam (26/12)', () => { const g = [M.medias, M.resumo, M.baseOrb]; try { M.medias = { 40530: { orb: { media: 100, unidades: 9 } }, 59194: { orb: { media: 200, unidades: 9 } } }; M.resumo = {}; M.baseOrb = [10, 20, 30].map((preco) => ({ nome: 'Zzz', shiny: true, preco, em: Date.now() })).concat([{ nome: 'Zzz', shiny: true, preco: 9000, em: Date.now(), tmAoe: true }]); const v = R.valorTm({ tmAoe: true, tmElemental: 'FIRE' }), i = R.valorTm({ tmElemental: 'FIRE', zmoveInicial: true }), a = R.valorPokemon({ nome: 'Zzz', shiny: true, level: 60, nota: 5 }, (c) => c), b = R.valorPokemon({ nome: 'Zzz', shiny: true, level: 60, nota: 5, tmAoe: 1 }, (c) => c), r = [v.aoe, v.z, i.total, Math.round(b.v - a.v), R.tetoDaEspecie('Zzz', true, null, true).n].join(); return r === '1000,2000,0,900,3' || r; } finally { [M.medias, M.resumo, M.baseOrb] = g; } });
    await regra('mochila: item que acabou some da conta do app (27/12, 55 drops fantasmas)', () => { const g = [M.itens, M.tokens, M.bolas]; try { R.aplicarEstado({ items: { 70000: 5, 40530: 12 } }); R.aplicarEstado({ gold: M.gold }); const a = M.itens[40530]; R.aplicarEstado({ items: { 1: 2 } }); return (a === 12 && M.itens[40530] === undefined && M.tokens === 0 && M.itens[1] === 2) || JSON.stringify([a, M.itens, M.tokens]); } finally { [M.itens, M.tokens, M.bolas] = g; } });
    await regra('só observa: nada é enviado ao jogo, anota compra e venda pelo aviso e avisa o que importa (27/12)', () => {
      const g = [M.ws, E.real], env = []; try {
        M.ws = { readyState: 1, send: (x) => env.push(x) }; E.real = { em: Date.now(), vendas: [], compras: [] };
        const c = R.anotarNegocio({ id: 'q1', total: 21, moeda: 'orb', descricao: '3× Boss Token' }, 'compra'), d = R.anotarNegocio({ id: 'q1', total: 21, moeda: 'orb', descricao: '3× Boss Token' }, 'compra'), v = R.anotarNegocio({ id: 'q2', valor: 100, moeda: 'orb', descricao: '1× Zzz' }, 'venda');
        const k = R.avisosObs({ pocao: 10, revive: 500, bola: 9000, revives5: 12, tokens: 120, noBoss: false, casas: [], vagas: 0 }).map((x) => x.k).join(), z = R.avisosObs({ pocao: null, revive: 90, bola: 900, revives5: 0, tokens: 120, noBoss: true, casas: [], vagas: 0 }).length;
        const r = [env.length, c?.qtd, c?.itemId, d, v?.liquido === 100 && v.bruto > 100, k, z].join('|'); return r === '0|3|70000||true|pocao,fraco,boss|0' || r;
      } finally { [M.ws, E.real] = g; }
    });
    await regra('recados repetidos somem, os outros ficam (27/12)', () => { const f = R.recadoRepetido, r = [f('Outro jogador levou este anúncio no sorteio da liberação.', false), f('Bem-vindo ao Centro Pokemon! Precisa de alguma coisa?', true), f('Bem-vindo ao Centro Pokemon!', false), f('Arena de Rayquaza!', true), f('Você não tem Gemas suficientes', true)].join(); return r === 'true,true,false,true,false' || r; });
    await regra('venda: a comissão sai uma vez só, venda parcial repetida conta, e as antigas são corrigidas uma vez (27/12)', () => {
      const g = E.real; try {
        E.real = { em: Date.now(), vendas: [], compras: [] };
        const ev = { id: 'p1', itemId: 70015, tipo: 'item', valor: 420, moeda: 'orb', descricao: '5× Zzz' }, a = R.anotarNegocio(ev, 'venda'); a.em -= 60_000; const b = R.anotarNegocio(ev, 'venda'), c = R.anotarNegocio(ev, 'venda');
        const em = Date.now(), dia = new Date(em - 3 * 3600_000).toISOString().slice(0, 10), R0 = { vendas: [{ id: 'obs-9-venda', em, itemId: 70015, qtd: 5, moeda: 'orb', bruto: 420, liquido: 357 }] };
        const L = { ids: { 'vobs-9-venda': em }, dias: { [dia]: { vendas: { 70015: { qtd: 5, liqG: 357 } } } }, vendasLog: [{ em, id: 70015, qtd: 5, bruto: 420, moeda: 'orb', liqG: 357 }] };
        const n = [R.corrigirVendasObs(R0, L), R.corrigirVendasObs(R0, L)], r = [a.liquido, a.bruto, !!b, c, E.real.vendas.length, n, R0.vendas[0].liquido, Math.round(L.dias[dia].vendas[70015].liqG), Math.round(L.vendasLog[0].liqG)].join('|');
        return r === '420|494|true||2|1,0|420|420|420' || r;
      } finally { E.real = g; }
    });
    await regra('preços de hora em hora: anota só item de boss em Gemas, e anúncio repetido conta uma vez (27/12)', () => {
      const L = [], g = R.anotarPreco, a = (o) => g({ tipo: 'item', moeda: 'orb', itemId: 70015, preco: 600, id: 1, ...o }, L, 1e12);
      a({}); a({ preco: 550 }); a({ id: 2, moeda: 'gold' }); a({ id: 3, itemId: 5 }); a({ id: 4, tipo: 'pokemon' });
      return L.length === 1 && L[0].preco === 550 || JSON.stringify(L);
    });
    await regra('preços: a mensagem do Radar chega inteira até a lista (27/12: o filtro de mensagens descartava)', () => {
      const L = R.precosVistos, n = L.length; R.receber(JSON.stringify({ t: 'mercado.radar', achados: [{ id: 'teste-r', tipo: 'item', itemId: 70014, moeda: 'orb', preco: 119, qtd: 1 }], mais: 0 }));
      const ok = L.length === n + 1 && L[L.length - 1].preco === 119; if (ok) L.pop(); return ok || `ficou com ${L.length - n}`;
    });
    await regra('tokens acabaram: volta à hunt em 30 s; nunca entre lutas, na Torre ou logo que você para (27/12)', () => {
      const b = { nick: 'x', slug: 'torterra', noCentro: true, emBoss: false, bossAuto: false, torre: null, fora: false, desde: 1000, tokens: 0 }, d = (o, t) => R.deveVoltar({ ...b, ...o }, 1000 + t);
      const r = [d({}, 31e3), d({}, 10e3), d({ bossAuto: true }, 9e5), d({ torre: {} }, 9e5), d({ tokens: 50 }, 60e3), d({ tokens: 50 }, 121e3), d({ noCentro: false }, 9e5), d({ bossAuto: true, tokens: 50 }, 9e5), d({ bossAuto: true }, 61e3), d({ bossAuto: true }, 31e3), d({ slug: null }, 31e3)].map(Number).join('');
      return r === '10100100101' || r;
    });
    await regra('lucro real: comprado, usado, vendido e o que falta vender saem do livro do dia (27/12)', () => {
      const g = E.bossLivro, ag = Date.parse('2026-12-27T20:00:00Z'); try {
        E.bossLivro = { v: 3, ids: {}, lotes: [], dias: { '2026-12-27': { lutas: 100, tokComprados: 150, tokGastoG: 1200, custoUsadosG: 800, drops: { 70014: 3, 70015: 2 }, vendas: { 70014: { qtd: 1, liqG: 85 }, 70015: { qtd: 2, liqG: 1060 } } } } };
        const b = R.bossRealHoje(ag); return JSON.stringify([b.comprou, b.gastou, b.custo, b.vendeu, b.recebeu, b.falta]) === '[150,1200,800,3,1145,{"70014":2}]' || JSON.stringify(b);
      } finally { E.bossLivro = g; }
    });
    await regra('painel: o vendido entra pelo que rendeu e só o resto pelo preço de agora; sobra de ontem não soma (27/12)', () => {
      const v = R.valorRealDrops({ drops: { 1: 3, 2: 2 }, vendas: { 1: { qtd: 1, liqG: 80 }, 2: { qtd: 4, liqG: 1000 } } }, () => 200);
      const g = [E.bossLivro, E.bossDia], _ = 0; let t; try {
        E.bossDia = { dia: E.dia, lutas: 100, vit: 100, drops: { 70014: 1 }, durs: [], inicio: 0, fim: 1 };
        E.bossLivro = { v: 3, ids: {}, lotes: [], dias: { [E.dia]: { lutas: 100, custoUsadosG: 850, drops: { 70014: 1 }, vendas: { 70014: { qtd: 1, liqG: 900 } } } } };
        t = R.resultadoBossDia();
      } finally { [E.bossLivro, E.bossDia] = g; }
      return (Math.round(v.recebido) === 580 && Math.round(v.falta) === 340 && Math.round(t.lucro) === 50 && t.custoTk === 8.5) || JSON.stringify([v, t && [t.lucro, t.custoTk]]);
    });
    await regra('boss: Rayquaza em Tickets faz Groudon, nunca Kyogre; nos outros dias, Rayquaza (25/12)', () => {
      const g = [CFG.bossRegiao, CFG.bossKey]; try {
        CFG.bossRegiao = 'hoenn'; CFG.bossKey = 'rayquaza'; const t0 = Date.parse('2026-12-25T21:30:00Z'), L = [0, 1, 2, 3].map((d) => { const b = R.bossDoDia(t0 + d * 86400_000); return `${b.key}/${b.premio}`; }).join(' ');
        return L === 'groudon/tm rayquaza/mega rayquaza/tm groudon/tm' || L;
      } finally { [CFG.bossRegiao, CFG.bossKey] = g; }
    });
    await regra('boss: depois de reiniciar, sabe qual boss o jogo está repetindo (25/12 "mesmo no dia de ticket ele continuou no Rayquaza")', () => {
      const g = [M.emBoss, M.bossAuto, M.bossKeyAtual, M.bossAutoKey]; try {
        M.bossKeyAtual = null; M.bossAutoKey = null;
        R.aplicarEstado({ boss: { auto: true, autoKey: 'rayquaza', arena: { key: 'rayquaza' } } }); const a = M.bossAutoKey === 'rayquaza' && M.bossKeyAtual === 'rayquaza' && M.emBoss;
        R.aplicarEstado({ boss: { auto: false, autoKey: null, arena: null } }); return (a && M.bossAutoKey === null && !M.emBoss) || JSON.stringify([a, M.bossAutoKey, M.emBoss]);
      } finally { [M.emBoss, M.bossAuto, M.bossKeyAtual, M.bossAutoKey] = g; }
    });
    await regra('Fada: compara no mesmo nível e só avisa quando aparece melhor (25/12 "analise todo dia o mercado para ver se aparece alguma melhor")', () => {
      const ref = { at: 40394, nv: 7823 }, a = R.compararFada({ level: 3127 }, { spAtk: 20496 }, ref), b = R.compararFada({ level: 4011 }, { spAtk: 20413 }, ref); if (!a || Math.round(a.ganho * 100) !== 27 || b) return JSON.stringify({ a, b });
      const g = M.gemas; try { M.gemas = 14000; const x = (id, xp, preco) => ({ id, principal: true, xpFalta: xp, preco, moeda: 'orb' }); return (R.novidadeFada([x(1, 100, 9000)], {}).length === 1 && !R.novidadeFada([x(2, 95, 9000)], { p: x(1, 100) }).length && !R.novidadeFada([x(3, 50, 34000)], { p: x(1, 100) }).length && R.novidadeFada([x(4, 50, 9000)], { p: x(1, 100) }).length === 1) || 'novidade errada'; } finally { M.gemas = g; }
    });
    await regra('sem nível mínimo de venda: Nv 500 não é mais base (08/12)', () => (CFG.nivelMinVenda || 0) === 0 || `nivelMinVenda = ${CFG.nivelMinVenda}`);
    await regra('casas sobem até o Nv 2.000 (08/12 "suba para 2 mil")', () => (CFG.nivelMaxCasa || 0) >= 2000 || `nivelMaxCasa = ${CFG.nivelMaxCasa}`);
    await regra('nem o giro rápido corta as casas no Nv 500 (08/12 "tire o giro de 500")', () => { CFG.giro = 'sempre'; const a = R.alvoDoPokemon({ pokemonId: 2, bot: true, xp: 0, nome: 'Garchomp', alvoNv: 1500 }, CFG.casas?.[0] ?? 0); CFG.giro = 'nunca'; return a > 500 || `alvo ${a} com o giro ligado`; });
    await regra('compra para casa aceita pokémon acima do Nv 200 (08/12)', () => (CFG.compraNivelMax || 0) > 200 || `compraNivelMax = ${CFG.compraNivelMax}`);
    // 🏪 vitrine
    await regra('10 vagas de pokémon e 10 de itens, separadas (07/12)', () => ((CFG.vagasPk ?? 10) >= 10 && (CFG.limiteAnunciosItens ?? 10) >= 10) || `vagasPk ${CFG.vagasPk}, itens ${CFG.limiteAnunciosItens}`);
    await regra('coleção: só fica quem passa de 3,5 na evolução final (07/12)', () => CFG.soNotaBoaColecao !== false);
  } finally {
    const c = JSON.parse(salva); for (const k of Object.keys(CFG)) if (!(k in c)) delete CFG[k]; Object.assign(CFG, c);
  }
  return { falhas, ok: ok.length };
};
