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
    await regra('casa nunca fica vazia (encherQualquer existe e está ligado)', () => typeof R.encherQualquer === 'function' && CFG.casaNuncaVazia !== false);
    // ✨ shiny e preços
    await regra('shiny entra no preço justo ou acima (nunca abaixo) — "shiny vale mais"', () => {
      const f = { nome: 'Dragonair', speciesId: 148, level: 445, potencia: 1, quality: 1.165, shiny: true, ivs: { hp: 27, atk: 32, def: 32, spAtk: 9, spDef: 30, speed: 17 }, nota: 6.019 };
      const r = A.PRC.precificar(f); if (!r) return 'precificador sem preço';
      CFG.giroTotalAte = Date.now() + 3600_000;   // nem no giro total
      const x = R.alvoRapidoAnuncio({ tipo: 'pokemon', moeda: 'orb', ficha: f, pokemonId: 999001, criadoEm: Date.now() });
      return (x && x.preco >= r.justo) || `entrou a ${x && x.preco} com justo ${r.justo}`;
    });
    await regra('pokémon caro entra acima do justo (08/12 "sempre coloque um pouco acima")', () => { const v = R.precoAncora(3000, 4000, 'orb'); return v > 3000 && v <= 4000 || `âncora ${v}`; });
    await regra('barato não ganha âncora', () => R.precoAncora(500, 900, 'orb') === 500);
    await regra('giro total: prejuízo só com muitos dias parado (16/12 "se está a muitos dias sem vender, aceite vender com prejuízo") — até 3 dias só lucro, 3–7 dias até 15%, 7+ dias até 30%', () => { const a = R.perdaGiroTotal(24), b = R.perdaGiroTotal(100), c = R.perdaGiroTotal(200); CFG.giroTotalAte = Date.now() + 3600_000; const m = R.minimoDoLivro(1000, 'orb', false, false, 10); return (a === 0 && b > 0 && b <= 0.15 && c > b && c <= 0.3 && m * 0.85 >= 1000) || `perda 24h=${a} 100h=${b} 200h=${c}; mínimo com 10 h ${m}`; });
    await regra('giro total: o anúncio entra com lucro (custo + 5%)', () => { CFG.giroTotalAte = Date.now() + 3600_000; const l = R.liquidoMinimo(123456, 1000, 'orb'); return l >= 1000 || `líquido mínimo ${l} < custo 1000`; });
    await regra('shiny nunca aceita perda no giro total (trava do livro)', () => { CFG.giroTotalAte = Date.now() + 3600_000; const m = R.minimoDoLivro(4800, 'orb', false, true); return m >= Math.ceil(4800 / (1 - R.COMISSAO)) || `mínimo ${m}`; });
    await regra('sem giro total, a trava do livro exige custo + comissão + lucro mínimo', () => { CFG.giroTotalAte = 0; const m = R.minimoDoLivro(1000, 'orb', false, false); return m >= Math.ceil(1000 / (1 - R.COMISSAO)) || `mínimo ${m}`; });
    // 📗 anúncios do app
    await regra('anúncio que o app editou continua do app (6.61)', () => { const ag = Date.now(); (E.anunciosPk ||= {})['999002'] = { pid: 999002, em: ag - 5 * 3600_000 }; (E.editados ||= {})[888002] = ag - 60_000; const ok1 = A.anuncioDoApp({ id: 888002, tipo: 'pokemon', pokemonId: 999002, criadoEm: ag - 50_000, ficha: { id: 999002 } }); delete E.anunciosPk['999002']; delete E.editados[888002]; return ok1; });
    // 👑 boss e drops
    await regra('o app vende todos os drops do boss (16/12 "coloque para ir vendendo o que dropei" — substitui o só-Mega de 07/12)', () => [59194, 40530, 70014, 70015, 70095].every((id) => R.dropAuto(id)) || `dropsAutoVenda = ${JSON.stringify(CFG.dropsAutoVenda)}`);
    await regra('boss antes da caça nos dias de lucro (16/12 "coloque fazer boss assim que possível")', () => CFG.bossPrioridade === true && CFG.mod.boss === true && CFG.bossModo === 'auto' || `bossPrioridade=${CFG.bossPrioridade} mod.boss=${CFG.mod.boss} bossModo=${CFG.bossModo}`);
    await regra('vende outros drops só com menos de 2.000 🔮 (6.57)', () => { const g = M.gemas; M.gemas = 5000; const a = R.faltaGemasToken(); M.gemas = 100; const b = R.faltaGemasToken(); M.gemas = g; return (a === 0 && b > 0) || `com 5000: ${a}, com 100: ${b}`; });
    await regra('teto do token é o do jogador quando ele define', () => { const t0 = CFG.tokenPrecoMax; CFG.tokenPrecoMax = 12345678; const t = R.tetoToken(); CFG.tokenPrecoMax = t0; return t === 12345678 || `teto ${t}`; });
    await regra('giro total da vitrine ligado sem data (09/12 "deixar rodando a loja como estava hoje")', () => CFG.mig677 === true || 'a migração 6.77 (giro total sem data) não rodou');
    await regra('giro total não queima o comprado barato (09/12 Mega Charizard 1.000 🔮, justo 1.784)', () => { CFG.giroTotalAte = Date.now() + 3600_000; const p = R.pisoCompradoBarato({ moeda: 'orb' }, { rapido: Math.round(1607 * (CFG.giroTotalFatorGemas ?? 0.75)) }, 1000); return p >= R.precoParaLiquido(1150, 'orb', 'pokemon') || `piso ${p}`; });
    await regra('giro total ainda aceita perda no que o mercado não paga', () => { CFG.giroTotalAte = Date.now() + 3600_000; return R.pisoCompradoBarato({ moeda: 'orb' }, { rapido: 600 }, 1000) === 0; });
    await regra('teto do token à mão nunca passa do que ele rende (16/12 "sempre lucrando")', () => { const g = CFG.tokenPrecoMaxGemas; CFG.tokenPrecoMaxGemas = 999; const auto = R.tetoTokenGemas(), t = R.tetoDoJogador(70000, 'orb'); CFG.tokenPrecoMaxGemas = g; return !(auto > 0) || t <= auto || `teto ${t} > rende−2 ${auto}`; });
    await regra('casa com pokémon do jogador não segura compra na fila (23/12)', () => { const c = CFG.casas, o = CFG.casasOcupadas, m = CFG.mod.casas, ps = E.postos; CFG.mod.casas = true; CFG.casas = [901, 902]; CFG.casasOcupadas = 'manter'; E.postos = { '901:0': { pokemonId: 1, bot: false }, '902:0': { pokemonId: 2, bot: false } }; const a = R.casasUsaveis(); const v = R.valeUpar('Garchomp', 100, 3.6, 1, 90, false); E.postos['902:0'].bot = true; const b = R.casasUsaveis(); CFG.casas = c; CFG.casasOcupadas = o; CFG.mod.casas = m; E.postos = ps; return (a === 0 && v === false && b === 1) || `sem casa ${a}/${v}, uma casa ${b}`; });
    await regra('anúncio recém-criado não nasce velho (23/12)', () => { (E.vistoEm ||= {}).undefined = Date.now() - 280 * 3600_000; const d = Date.now() - R.desdeQuando({ tipo: 'pokemon', pokemonId: 999777 }); return d < 5000 || `idade ${d}`; });
    await regra('sorteio perdido não conta no disjuntor (23/12)', () => { const g = E.gastosRecentes; E.gastosRecentes = [{ em: Date.now(), total: 300, moeda: 'orb', id: 'x1' }, { em: Date.now(), total: 50, moeda: 'orb', id: 'x2' }]; R.soltarDisjuntor('x1'); const n = E.gastosRecentes.reduce((a, x) => a + x.total, 0); E.gastosRecentes = g; return n === 50 || `sobrou ${n}`; });
    await regra('lucro da revenda vem do livro, não do câmbio do anúncio (23/12 Swampert)', () => { const em = Date.now() - 60_000, L = A.LIVRO, r0 = E.real; L.unshift({ pid: '999555', nome: 'Swampert', nv: 1581, custo: 200e6, moeda: 'gold', em: em - 86400_000, origem: 'sniper', venda: { bruto: 273.2e6, recebe: 232.2e6, moeda: 'gold', em } }); (E.anunciosPk ||= {})['999555'] = { pid: 999555, nome: 'Swampert Nv ~2037', em: em - 3600_000, custo: 60, moeda: 'orb', ficha: { level: 2037 } }; E.real = { ...(r0 || {}), vendas: [{ tipo: 'pokemon', desc: 'Swampert Nv 2037', em, bruto: 273.2e6, liquido: 232.2e6, moeda: 'gold' }] }; const x = R.revendasDoApp(1)[0]; L.shift(); delete E.anunciosPk['999555']; E.real = r0; return (x && Math.round(x.lucroC / 1e6) === 32) || `lucro ${x && x.lucroC}`; });
    await regra('token até 7 🔮 com +0,5 🔮 de lucro, boss ligado (23/12 "pode ir comprando tokens e fazendo os boss… nas 4 contas")', () => (CFG.mig694 === true && CFG.tokenLucroMinGemas === 0.5 && CFG.tokenAutoCompra && CFG.mod.boss) || `teto ${CFG.tokenPrecoMaxGemas}, lucro mín ${CFG.tokenLucroMinGemas}`);
    await regra('drop caindo baixa o teto do token e para de comprar/lutar (23/12 "analisando o mercado para ver se não vai cair o preço")', () => {
      const r0 = M.resumo, e0 = M._estRay, rec0 = M.recentesOrb, b0 = { ...E.boss }, L0 = E.bossLivro, tk = CFG.tokenPrecoMaxGemas, cc = CFG.tokenPrecoMax;
      const it = (p) => Object.fromEntries([[59194, 249], [40530, 360], [70014, 81], [70015, 498]].map(([id, v]) => [id, { tend: { cur: v, pctDia: p } }]));
      M.resumo = { ...r0, 59194: { minOrb: 249 }, 40530: { minOrb: 360 }, 70014: { minOrb: 81 }, 70015: { minOrb: 498 }, 70000: { minOrb: 7, minGold: 0 } }; M.recentesOrb = {}; E.boss.lutas = 0; CFG.tokenPrecoMaxGemas = 7;
      E.bossLivro = { v: 3, ids: {}, dias: {}, lotes: [{ qtd: 50, unitG: 7, em: Date.now() }] };
      const med = (p) => { M._estRay = { em: Date.now(), itens: it(p) }; const l = R.lucroDaLuta('mega', 2, { custoTokenG: 7 }); return { teto: R.tetoDoJogador(70000, 'orb'), luta: l && l.lucro }; };
      const est = med(0), cai = med(-0.1), sobe = med(0.2);
      M.resumo = r0; M._estRay = e0; M.recentesOrb = rec0; Object.assign(E.boss, b0); E.bossLivro = L0; CFG.tokenPrecoMaxGemas = tk;
      return (est.teto === 7 && est.luta >= 0.4 && cai.teto < 6.5 && cai.luta < 0 && sobe.teto === 7 && Math.abs(sobe.luta - est.luta) < 0.01) || JSON.stringify({ est, cai, sobe });
    });
    await regra('drop do boss sai assim que cai, pelo menor anúncio, e acompanha a queda (24/12 "sem segurar mais os itens")', async () => {
      const ag = Date.now(), id = 70015, env = [], g = { meus: M.meus, em: M.meusEm, li: M.listaItem, med: M.medias, itens: M.itens, ws: M.ws, est: M._estRay, sim: CFG.simulacao, real: E.real, cu: E.custosItens, ve: E.vendaItemEm, dt: E.dropTent, rt: M.reajTodosEm, fv: E.favs, fila: E.filaVenda };
      try {
        CFG.simulacao = false; M.ws = { readyState: 1, send: (x) => { try { env.push(JSON.parse(x)); } catch { env.push(x); } } };
        E.filaVenda = []; E.vendaItemEm = {}; E.dropTent = {}; E.custosItens = {};
        E.real = { ...(E.real || {}), vendas: [], compras: [{ tipo: 'item', itemId: 70000, qtd: 500, bruto: 6000, moeda: 'orb', em: ag }] };   // token caro (12 🔮): o piso antigo pediria bem mais
        M.medias = { ...M.medias, [id]: { orb: { media: 600 } } }; M.itens = { [id]: 3 }; M.meus = []; M.meusEm = ag + 60_000;
        M.listaItem = { [id + ':orb']: { em: ag, linhas: [{ id: 'z1', preco: 400, qtd: 1, vendedorId: -5 }, { id: 'z2', preco: 450, qtd: 1, vendedorId: -6 }] } };
        const off = [{ med: 400, n: 50 }, { med: 520, n: 50 }, { med: 560, n: 50 }];
        M._estRay = { em: ag, itens: { [id]: { premio: 'mega', off, tend: { cur: 500, pctDia: 0.2, p75: 560, virou: false } } } };
        await R.venderDropsBoss(); const novo = env.find((x) => x.t === 'market.criar');
        M.itens = {}; env.length = 0; M.reajTodosEm = 0;
        E.custosItens = { [id + ':orb']: { qtd: 0, custoTotal: 0, custoMedio: 0 } };
        M.meus = [{ id: 'm1', tipo: 'item', itemId: id, moeda: 'orb', preco: 405, qtd: 1, criadoEm: ag - 40 * 60_000, favoritos: 3 }]; M.meusEm = Date.now() + 60_000; M.listaItem[id + ':orb'].em = Date.now();
        await R.reajustarAnuncios(); const ed = env.find((x) => x.t === 'market.editar');
        return (novo?.preco === 400 && ed?.preco === 400) || `anunciou a ${novo?.preco}, reajustou para ${ed?.preco} (menor: 400)`;
      } finally { M.meus = g.meus; M.meusEm = g.em; M.listaItem = g.li; M.medias = g.med; M.itens = g.itens; M.ws = g.ws; M._estRay = g.est; CFG.simulacao = g.sim; E.real = g.real; E.custosItens = g.cu; E.vendaItemEm = g.ve; E.dropTent = g.dt; M.reajTodosEm = g.rt; E.favs = g.fv; E.filaVenda = g.fila; }
    });
    await regra('lucro do boss não conta venda de dia sem custo anotado (25/12 "deixe as informações mais claras")', () => { const c = R.contaBoss([{ dia: '2026-12-08', lutas: 0, custoUsados: 0, dropsValor: 0, recebido: 36268 }, { dia: '2026-12-24', lutas: 100, custoUsados: 700, dropsValor: 760, recebido: 900 }]); return (Math.round(c.tudo.lucro) === 60 && c.semCusto === 36268) || JSON.stringify(c); });
    await regra('conta presa no boss sem lutar sai e entra de novo (25/12 HRNF com 71 tokens)', () => {
      const g = [M.emBoss, M.bossAuto, M.tokens, M.ultLutaEm, M.vigiaBossDesde, M.vigiaBossN, M.ws, CFG.simulacao], env = []; try {
        CFG.simulacao = false; M.ws = { readyState: 1, send: (x) => env.push(JSON.parse(x)) }; M.emBoss = true; M.bossAuto = true; M.tokens = 71; M.vigiaBossN = 0;
        M.ultLutaEm = Date.now() - 60_000; M.vigiaBossDesde = Date.now() - 3600_000; const lutando = R.vigiaBoss();
        M.ultLutaEm = 0; const preso = R.vigiaBoss();
        return (!lutando && preso && M.emBoss === false && env.some((x) => x.t === 'boss.auto' && x.ativo === false)) || JSON.stringify({ lutando, preso, env });
      } finally { [M.emBoss, M.bossAuto, M.tokens, M.ultLutaEm, M.vigiaBossDesde, M.vigiaBossN, M.ws, CFG.simulacao] = g; }
    });
    await regra('Torre Eterna todo dia só na HRNF, sem nada tirar a conta de lá (25/12)', () => {
      const K = ['nick', 'ligado', 'torre', 'torreFase', 'torreInfo', 'torreInfoEm', 'torreInfoPed', 'emBoss', 'bossAuto', 'noCentro', 'tokens', 'ws', 'vidaPk', 'torreEsc', 'activeId', 'ultimoErroJogo'], g = K.map((k) => M[k]), eT = E.torre, hs = E.huntSlug, now = Date.now;
      const env = [], tipos = () => env.map((x) => x.t); let ag = now(); { const d = new Date(ag - 3 * 3600_000); d.setUTCHours(19, 0, 0, 0); ag = d.getTime() + 3 * 3600_000; }   // 19:00 de Brasília
      try {
        Date.now = () => ag; const passa = (ms) => { ag += ms; R.cicloTorre(); };
        CFG.simulacao = false; M.ligado = true; M.ws = { readyState: 1, send: (x) => env.push(JSON.parse(x)) }; E.torre = undefined; E.huntSlug = 'hunt_x'; M.torre = null; M.torreFase = null; M.torreInfo = null; M.torreInfoEm = 0; M.torreInfoPed = 0;
        CFG.migTorre = false; CFG.torreDiaria = undefined; M.nick = 'Fernan'; R.cicloTorre(); if (CFG.torreDiaria) return 'ligou na Fernan';
        CFG.migTorre = false; M.nick = 'HRNF'; M.tokens = 71; M.emBoss = true; M.bossAuto = true; M.noCentro = false; M.activeId = 1;
        M.vidaPk = { 1: { hp: 900, maxHp: 1000, slot: 0, level: 7500, nome: 'A' }, 2: { hp: 800, maxHp: 1000, slot: 1, level: 7500, nome: 'B' } };
        R.cicloTorre(); if (!CFG.torreDiaria) return 'não ligou na HRNF';
        if (!tipos().includes('torre.info')) return 'não pediu info'; M.torreInfo = { ligada: true, usadaHoje: false, ativa: false }; M.torreInfoEm = ag;
        passa(2500); passa(2500); if (!env.some((x) => x.t === 'boss.auto' && x.ativo === false)) return 'não parou o boss';
        if (R.enviar({ t: 'hunt.select', slug: 'hunt_x' })) return 'deixou trocar de hunt no caminho';
        M.emBoss = false; M.bossAuto = false; passa(5000); if (!tipos().includes('centro.ir')) return 'não foi ao Centro';
        R.aplicarEstado({ noCentro: true }); passa(2500); passa(3000); const en = env.find((x) => x.t === 'torre.entrar'); if (!tipos().includes('centro.curar') || en?.alvo !== 60 || '_torre' in en) return 'entrada: ' + JSON.stringify(en);
        R.aplicarEstado({ noCentro: false, torre: { andar: 1, alvo: 60 }, huntSlug: 'torre_001' }); R.eventoTorre({ k: 'torreEntrou', andar: 1, alvo: 60 });
        if (E.huntSlug !== 'hunt_x') return 'esqueceu a hunt'; env.length = 0;
        if (R.enviar({ t: 'hunt.select', slug: 'x' }) || R.enviar({ t: 'boss.entrar', key: 'rayquaza' })) return 'saiu da Torre';
        R.aplicarEstado({ torre: { andar: 1, alvo: 60, escolha: { tipo: 'comum', ate: ag + 15000 } } }); passa(2500); passa(2500);
        R.aplicarEstado({ torre: { andar: 10, alvo: 60, escolha: { tipo: 'chefe', ate: ag + 30000 } } }); passa(2500);
        R.aplicarEstado({ pkParcial: [{ id: 1, hp: 300 }, { id: 2, hp: 100 }], torre: { andar: 20, alvo: 60, aoe: [1], escolha: { tipo: 'chefe', ate: ag + 30000 } } }); passa(2500);
        const es = env.filter((x) => x.t === 'torre.escolher').map((x) => x.opcao + (x.pokemonId || '')).join(); if (es !== 'dano,aoe1,cura') return 'escolhas: ' + es;
        R.eventoTorre({ k: 'torreFim', motivo: 'alvo', andarMax: 60, alvo: 60, resumo: { xp: 9e9, tempoMs: 30 * 60_000 } }); if (R.alvoTorre() !== 100) return 'bateu 60 e o próximo é ' + R.alvoTorre();
        env.length = 0; M.torreInfoEm = ag; passa(2500); passa(2500); if (env.some((x) => /^torre/.test(x.t))) return 'tentou entrar duas vezes no dia';
        E.torre.hist = [{ motivo: 'derrota', andarMax: 42, alvo: 60 }]; if (R.alvoTorre() !== 60) return 'caiu no 42 e o próximo é ' + R.alvoTorre(); E.torre.hist = [{ motivo: 'derrota', andarMax: 25, alvo: 60 }]; if (R.alvoTorre() !== 40) return 'caiu no 25 e o próximo é ' + R.alvoTorre();
        return R.nivelAndarTorre(60) === 7440 && R.nivelAndarTorre(99) === 19200 || 'nível do andar';
      } finally { Date.now = now; K.forEach((k, i) => { M[k] = g[i]; }); E.torre = eT; E.huntSlug = hs; }
    });
    await regra('Torre: entra quem tem vantagem de tipo e sai quem está quase caindo (25/12)', () => {
      const g = [M.torre, M.torreTipos, M.vidaPk, M.activeId, M.ws, M.torreTroca], env = []; try {
        M.ws = { readyState: 1, send: (x) => env.push(JSON.parse(x)) }; M.torreTroca = 0; M.torreTipos = { andares: { 38: { 1: [0.33, 0.33], 2: [2.5, 0.33], 3: [1, 1] }, 39: { 1: [2.5, 1], 2: [0.33, 2.5], 3: [1, 1] } } };
        const eq = (a, b) => ({ 1: { hp: a, maxHp: 1000, slot: 0, level: 5600 }, 2: { hp: b, maxHp: 1000, slot: 1, level: 5000 }, 3: { hp: 0, maxHp: 1000, slot: 2, level: 7800 } });
        M.vidaPk = eq(900, 900); M.activeId = 1; M.torre = { andar: 38, alvo: 60 }; R.trocarNaTorre(); const a = env.pop()?.pokemonId;
        M.torreTroca = 0; M.activeId = 1; M.torre = { andar: 39, alvo: 60 }; R.trocarNaTorre(); const b = env.length;
        M.vidaPk = eq(100, 900); R.trocarNaTorre(); const c = env.pop()?.pokemonId;
        M.torreTroca = 0; M.vidaPk = eq(100, 0); R.trocarNaTorre(); return (a === 2 && b === 0 && c === 2 && !env.length) || JSON.stringify({ a, b, c, env });
      } finally { [M.torre, M.torreTipos, M.vidaPk, M.activeId, M.ws, M.torreTroca] = g; }
    });
    await regra('Abastecer: repõe só o marcado, quando está acabando, sem passar da reserva (25/12 "compra automática de poções, pokébola e revives nas 4 contas")', async () => {
      const K = ['automation', 'bolas', 'itens', 'catBolas', 'itensLoja', 'itensNossos', 'gold', 'ws', 'ligado', 'nick', 'torre', 'torreFase'], g = K.map((k) => M[k]), eA = E.abast, gh = E.gastoHoje, env = []; try {
        Object.assign(M, { torre: null, torreFase: null, nick: 'Fernan', ligado: true, automation: { autoBallSemParar: true, autoPotion: true, autoRevive: false, ballIds: [1, 4], potionIds: [204], reviveIds: [205] }, bolas: { 1: 50, 4: 400 }, itens: { 204: 9000, 205: 0 }, catBolas: [{ id: 1, nome: 'Poke Ball', priceGold: 10, compravel: true }, { id: 4, nome: 'Ultra Ball', priceGold: 100, compravel: true }], itensLoja: [{ id: 204, name: 'Ultimate Potion', category: 'heal', npcPrice: 1500 }, { id: 205, name: 'Revive', category: 'revive', npcPrice: 600 }], itensNossos: [] });
        E.abast = undefined; E.gastoHoje = 0; CFG.simulacao = false; CFG.reservaCoins = 1000; M.gold = 1e9; CFG.mig699 = false; CFG.abastecer = undefined;
        M.ws = { readyState: 1, send: (x) => { const m = JSON.parse(x); env.push(m); if (m.t === 'shop.buy' && m.kind === 'ball') M.bolas[m.id] += m.qty; } };
        await R.cicloAbastecer(); const c = env.filter((x) => x.t === 'shop.buy'); if (c.length !== 1 || c[0].id !== 4 || c[0].qty !== 4550) return JSON.stringify(c);
        env.length = 0; M.bolas = { 1: 0, 4: 0 }; E.abast.espera = {}; M.gold = 1050; await R.cicloAbastecer(); return !env.length || 'comprou com os Coins na reserva: ' + JSON.stringify(env);
      } finally { K.forEach((k, i) => { M[k] = g[i]; }); E.abast = eA; E.gastoHoje = gh; }
    });
    await regra('alts: Boss Token sem limite enquanto o preço der lucro; HRNF só XP, sem boss nem token (25/12)', async () => {
      const K = ['nick', 'ws', 'torre', 'torreFase', 'gemas', 'meus', 'emBoss', 'bossAuto', 'nivel'], g = K.map((k) => M[k]), eE = { t: E.tokIlim, p: E.tokenPausaAte, gh: E.gemasHoje, gr: E.gastosRecentes, dj: E.disjuntorAte, pe: E.pendentes, hs: E.huntSlug }, env = []; try {
        Object.assign(M, { torre: null, torreFase: null, gemas: 30000, meus: [], ws: { readyState: 1, send: (x) => env.push(JSON.parse(x)) } }); CFG.simulacao = false; CFG.gemasAtivas = false; CFG.claudeConfere = 'nenhuma'; CFG.tokenPrecoMaxGemas = 7; CFG.tokenSempreLucro = false; CFG.reservaGemasToken = 0; E.gastosRecentes = []; E.disjuntorAte = 0; E.pendentes = {}; E.gemasHoje = 5000; E.tokenPausaAte = Date.now() + 9e6;
        const tk = (id, preco, qtd) => R.comprar({ id, tipo: 'item', itemId: 70000, moeda: 'orb', preco, qtd, compravelEm: 0 }, { tipo: 'item', itemId: 70000, nome: 'Bronze Boss Token', qtd });
        CFG.mig700 = false; M.nick = 'Fernan'; R.migrar700(); const a = await tk('zt1', 7, 60), b = await tk('zt2', 7, 60), c = await tk('zt3', 8, 1); await new Promise((r) => setTimeout(r, 300));
        const n = env.filter((x) => x.t === 'market.comprar').length; if (!a || !b || c || n !== 2) return JSON.stringify({ a, b, c, n });
        env.length = 0; CFG.mig700 = false; M.nick = 'HRNF'; M.bossAuto = true; M.emBoss = true; E.huntSlug = null; R.migrar700(); const d = await tk('zt4', 5, 1); return (!d && !CFG.mod.boss && !CFG.tokenAutoCompra && CFG.metaNivel === 9800 && env.some((x) => x.t === 'boss.auto' && x.ativo === false)) || JSON.stringify({ d, env });
      } finally { K.forEach((k, i) => { M[k] = g[i]; }); E.tokIlim = eE.t; E.tokenPausaAte = eE.p; E.gemasHoje = eE.gh; E.gastosRecentes = eE.gr; E.disjuntorAte = eE.dj; E.pendentes = eE.pe; E.huntSlug = eE.hs; for (const x of ['zt1', 'zt2', 'zt3', 'zt4']) M.agendados.delete(x); }
    });
    await regra('boss: passa pelo Centro antes de entrar, mesmo saindo do combate (25/12, as 3 alts paradas com token)', async () => {
      const K = ['ws', 'noCentro', 'emBoss', 'bossAuto', 'bossEntrouEm', 'ultLutaEm', 'ligado', 'torre', 'torreFase', 'bossTentarEm', 'bossPremioSerie', 'bossKeySerie'], g = K.map((k) => M[k]), env = []; let n = 0; try {
        Object.assign(M, { torre: null, torreFase: null, ligado: true, noCentro: false, emBoss: false, bossAuto: false, bossEntrouEm: 0, ultLutaEm: 0 });
        M.ws = { readyState: 1, send: (x) => { const m = JSON.parse(x); env.push(m.t); if (m.t === 'centro.ir' && ++n >= 3) M.noCentro = true; if (m.t === 'boss.entrar' && M.noCentro) { M.noCentro = false; M.emBoss = true; M.bossEntrouEm = Date.now(); } } };
        const ok = await R.entrarNoBoss('rayquaza'); const v = [E.boss.lutas, E.boss.vitorias]; E.boss.lutas = 100; E.boss.vitorias = 50; const tx = R.taxaVitoria(); [E.boss.lutas, E.boss.vitorias] = v;
        return (ok && n === 3 && env.indexOf('boss.entrar') > env.lastIndexOf('centro.ir') && tx === 1) || JSON.stringify({ ok, n, env, tx });
      } finally { K.forEach((k, i) => { M[k] = g[i]; }); }
    });
    await regra('casas das alts: o que está lá é do app, menos a equipe e o de farm; HRNF guarda os seus (25/12)', async () => {
      const K = ['nick', 'nivel', 'pokemons', 'activeId', 'base', 'meus', 'meusEm', 'ws'], g = K.map((k) => M[k]), c = CFG.casas, ps = E.postos, sim = CFG.simulacao; try {
        const roda = async (nick) => { Object.assign(M, { nick, nivel: 4294, activeId: 9, base: Array(300).fill({}), meus: [], meusEm: Date.now() + 1e6, ws: null, pokemons: [{ id: 1, nome: 'Gabite', level: 2214, xp: 1 }, { id: 2, nome: 'Garchomp', level: 1181, slot: 2, xp: 1 }, { id: 3, nome: 'Snorlax', level: 4080, xp: 1 }] });
          CFG.simulacao = true; CFG.casas = [901, 902, 903]; CFG.casasOcupadas = 'manter'; CFG.mig702 = false; E.postos = Object.fromEntries([1, 2, 3].map((i) => [`90${i}:0`, { pokemonId: i, nome: M.pokemons[i - 1].nome, bot: false, xp: 1 }])); await R.cicloCasas(); return [1, 2, 3].map((i) => (E.postos[`90${i}:0`]?.bot ? 1 : 0)).join(''); };
        const a = await roda('DragonLore'), b = await roda('HRNF'); return (a === '100' && b === '000') || JSON.stringify({ a, b });
      } finally { K.forEach((k, i) => { M[k] = g[i]; }); CFG.casas = c; E.postos = ps; CFG.simulacao = sim; }
    });
    await regra('chave de casa: a conta desconta a comissão e não conta Mítica (25/12 "se valer a pena comprar fragmentos de chave")', () => { const k = R.contaChave({ comum: 449, incomum: 1869, rara: 9400 }, 129); return (k && k.custo === 1290 && Math.round(k.vale) === 1062 && k.pct < -0.15) || JSON.stringify(k); });
    await regra('upar caros: compra o 1º estágio e compara com a última forma no nível alto (25/12 "comprando no primeiro estágio e revendendo level mais alto")', () => {
      const g = [M.base, M.baseOrb, M.evo, E.evoFalha, M._linhasC], em = Date.now() - 86400_000, v = (nome, nv, preco, n) => Array.from({ length: n }, () => ({ nome, nv, preco, em, moeda: 'gold' })); try {
        M._linhasC = null; E.evoFalha = {}; M.baseOrb = []; M.evo = { Bagon: { para: 'Shelgon', nivel: 30, paraId: 372 }, Shelgon: { para: 'Salamence', nivel: 50, paraId: 373 }, Rattata: { para: 'Raticate', nivel: 20, paraId: 20 } };
        M.base = [...v('Bagon', 100, 30e6, 20), ...v('Salamence', 1000, 500e6, 20), ...v('Rattata', 100, 25e6, 20), ...v('Raticate', 1000, 26e6, 20), ...v('Lixo', 100, 1e6, 300)];
        const L = R.linhasCaras(5e9); if (L.length !== 1 || L[0].passos.join('>') !== 'Bagon>Shelgon>Salamence' || !(L[0].lucro > 350e6)) return JSON.stringify(L);
        E.evoFalha = { Shelgon: Date.now() }; return R.linhasCaras(5e9).length === 0 || 'não tirou a linha que não evolui';
      } finally { [M.base, M.baseOrb, M.evo, E.evoFalha, M._linhasC] = g; }
    });
    await regra('casas: o método com mais lucro garantido, inclusive shiny, sem o token gastar o limite do shiny (25/12)', async () => {
      const g = [M.gemas, E.gemasHoje, E.shinyGasto, CFG.gemasAtivas, CFG.shinyCasaSempre, CFG.casaShiny, M.ws, E.gastosRecentes, E.disjuntorAte, E.pendentes, CFG.simulacao, CFG.claudeConfere], env = []; try {
        Object.assign(CFG, { gemasAtivas: false, shinyCasaSempre: true, casaShiny: true, simulacao: false, claudeConfere: 'nenhuma', casaShinyPrecoMax: 5000, gemasMaxPorDia: 2000, reservaGemas: 1000 }); M.gemas = 20000; E.gemasHoje = 5000; E.shinyGasto = null; E.gastosRecentes = []; E.disjuntorAte = 0; E.pendentes = {}; M.ws = { readyState: 1, send: (x) => env.push(JSON.parse(x)) };
        const c = (id, preco, shinyCasa) => R.comprar({ id, tipo: 'pokemon', moeda: 'orb', preco, qtd: 1, compravelEm: 0, ficha: { id: 1, nome: 'Numel', shiny: true, level: 100 } }, { tipo: 'pokemon', nome: 'Numel', shiny: true, shinyCasa });
        const a = await c('zs1', 1500, true), b = await c('zs2', 1500, true), d = await c('zs3', 300, false);
        if (!a || b || d) return JSON.stringify({ a, b, d }); return (R.lucroGarantido(3000, 1500) && !R.lucroGarantido(1800, 1500)) || 'garantia errada';
      } finally { [M.gemas, E.gemasHoje, E.shinyGasto, CFG.gemasAtivas, CFG.shinyCasaSempre, CFG.casaShiny, M.ws, E.gastosRecentes, E.disjuntorAte, E.pendentes, CFG.simulacao, CFG.claudeConfere] = g; for (const x of ['zs1', 'zs2', 'zs3']) M.agendados.delete(x); }
    });
    await regra('Prey: só rola quando se paga, nunca escolhe quem rende menos que a hunt e respeita o limite (25/12)', () => {
      const D = R.decidirPrey, o = (pct, vs) => [{ pokeId: 2, nome: 'B', pct, vsMelhor: vs, hunt: { nome: 'b' } }], k = (x) => (x ? x.cat || x.pk : 'nada'), pcts = Array.from({ length: 200 }, (_, i) => Math.max(0, 1 - i * 0.04)), dist = R.preyDist(pcts), op = { dist, valorPct: 4e6 };
      if (Math.abs(dist.reduce((a, x) => a + x[1], 0) - 1) > 0.02) return 'dist';
      const c = (bonus, est, n = [0, 0, 0]) => ({ bonus, est, n });
      const r = [k(D(c('spawn', 1), o(98, 3), 1e8, op)), k(D(c('spawn', 5), o(98, 24), 1e8, op)), k(D(c('dano', 1, [6, 9, 9]), o(50, -48), 1e8, op)), k(D(c('spawn', 1), o(98, 3), 0, op)), k(D(c('spawn', 1), o(98, 3), 1e8, { dist, valorPct: 1e4 }))].join();
      return r === 'estrelas,2,nada,nada,nada' || r;
    });
    await regra('XP Share: só para revenda — solta de quem terminou ou é da equipe, põe em quem sobe, deixa quem está subindo (25/12)', () => {
      const F = R.planoXpShare, pk = (id, h, slot = null) => ({ id, nome: 'p' + id, level: 100, slot, heldItemId: h ? 70050 : null }), t = (x) => (!x ? '-' : x.livre ? 'livre' : x.nada ? 'nada' : x.t.split('.')[1] + x.p.id);
      const r = [t(F([pk(1, 1), pk(2, 0)], 0, [{ pid: 2 }])), t(F([pk(1, 0), pk(2, 0)], 1, [{ pid: 2 }])), t(F([pk(2, 1), pk(3, 0)], 0, [{ pid: 3 }, { pid: 2 }])), t(F([pk(5, 1, 1)], 0, [])), t(F([pk(5, 0, 1)], 1, [])), t(F([pk(2, 1), pk(3, 0)], 1, [{ pid: 2 }, { pid: 3 }])), t(F([pk(1, 0)], 0, [{ pid: 1 }]))].join();
      return r === 'remover1,equipar2,-,remover5,livre,equipar3,nada' || r;
    });
    await regra('XP Share: nunca escolhe a equipe, a casa, o pokémon do jogador nem shiny solto que o app não comprou (25/12)', () => {
      const g = [M.pokemons, E.pkDoJogador, E.postos, E.filaCasa, E.xpsAlvo, M.nivel]; try {
        const b = { nota: 4, level: 100, slot: null, nome: 'Numel', ivs: {}, potencia: 1 }; M.nivel = 7800; E.pkDoJogador = { 902: 1 }; E.postos = { 'x:0': { pokemonId: 903 } }; E.filaCasa = []; E.xpsAlvo = { 906: { nv: 1000, em: Date.now() } };
        M.pokemons = [{ ...b, id: 901, slot: 1 }, { ...b, id: 902 }, { ...b, id: 903 }, { ...b, id: 904, shiny: true }, { ...b, id: 905 }, { ...b, id: 906, shiny: true }];
        const r = R.candidatosXpShare().map((c) => c.pid).join(); return r === '906,905' || r;
      } finally { [M.pokemons, E.pkDoJogador, E.postos, E.filaCasa, E.xpsAlvo, M.nivel] = g; }
    });
    await regra('HRNF: shiny alto do jogador não vai à venda sozinho; nas alts e nos normais, segue vendendo (25/12)', () => {
      const n = M.nick; try { M.nick = 'HRNF'; const a = R.shinyDoPvp({ id: 'zz1', shiny: true, level: 5000 }), b = R.shinyDoPvp({ id: 'zz1', shiny: false, level: 5000 }), c = R.shinyDoPvp({ id: 'zz1', shiny: true, level: 90 }); M.nick = 'Fernan'; const d = R.shinyDoPvp({ id: 'zz1', shiny: true, level: 5000 }); return (a && !b && !c && !d) || JSON.stringify([a, b, c, d]); } finally { M.nick = n; }
    });
    await regra('HRNF: só a Lilligant shiny fora do time é liberada para venda (25/12 "pode vender a lilli")', () => {
      const g = [M.nick, M.pokemons, E.liberadoVenda, M.activeId]; try {
        M.nick = 'HRNF'; M.activeId = 1; E.liberadoVenda = {}; M.pokemons = [{ id: 71, nome: 'Lilligant', shiny: true, level: 6000, slot: null }, { id: 72, nome: 'Vaporeon', shiny: true, level: 5600, slot: null }, { id: 73, nome: 'Lilligant', shiny: true, level: 6000, slot: 2 }];
        R.liberarLilli(); const r = Object.keys(E.liberadoVenda).join() + M.pokemons.map((p) => (R.shinyDoPvp(p) ? 1 : 0)).join(''); return r === '71011' || r;
      } finally { [M.nick, M.pokemons, E.liberadoVenda, M.activeId] = g; }
    });
    await regra('Coleção: estágio inicial vale pelo que a última forma vende; Depot, equipe e shiny ficam fora (25/12 "tenho muitos pokémons em estágio inicial…")', () => {
      const g = [M.pokemons, M.evo, M.base, M.baseOrb, M.automation, E.postos, E.filaVenda, M._valCol, E.pkDoJogador, M._ixRef]; try {
        const ag = Date.now(), v = (nome, nv, preco) => ({ nome, nv, preco, nota: 3.6, pot: 1, iv: 100, em: ag - 3600e3, shiny: false });
        M.evo = { Zx1: { para: 'Zx2', paraId: 2, nivel: 40 } }; M.base = [...Array.from({ length: 300 }, (_, i) => v('Outro', 100 + i, 30e6)), ...Array.from({ length: 12 }, () => v('Zx1', 100, 20e6)), ...Array.from({ length: 12 }, () => v('Zx2', 1000, 500e6))]; M.baseOrb = [];
        const b = { nome: 'Zx1', level: 60, xp: 0, slot: null, nota: 3.6, quality: 1, potencia: 1, ivs: { a: 50, b: 50 } }; M.pokemons = [{ ...b, id: 81 }, { ...b, id: 82, slot: 1 }, { ...b, id: 83, shiny: true }, { ...b, id: 84 }]; M.automation = { pokemonTravado: [81, 82, 83] }; E.postos = {}; E.filaVenda = []; E.pkDoJogador = {}; M._valCol = null;
        const L = R.planoColecao(5e9), x = L[0]; return (L.length === 1 && x.p.id === 81 && x.fim === 'Zx2' && x.ganho > 200e6 && x.L >= 800 && x.L <= 1250) || JSON.stringify(L.map((y) => [y.p.id, y.fim, y.L, y.ganho]));
      } finally { [M.pokemons, M.evo, M.base, M.baseOrb, M.automation, E.postos, E.filaVenda, M._valCol, E.pkDoJogador, M._ixRef] = g; M._valCol = null; M._ixRef = null; }
    });
    await regra('parado: aceita prejuízo só se a vaga pagar de volta em 3 dias (25/12 "se o prejuízo fizer a curto prazo o dinheiro voltar")', () => {
      const n = M.nick; try { M.nick = 'HRNF'; const F = R.perdaDaVaga, V = { livres: 0, fila: 10, lucro: 60e6, giroDia: 0.5 }, r2 = (x) => Math.round(x * 1000) / 1000;
        const r = [r2(F(100e6, 60, V)), r2(F(1000e6, 60, V)), r2(F(100e6, 200, V)), F(100e6, 30, V), F(100e6, 60, { ...V, livres: 1 }), F(100e6, 60, { ...V, fila: 1 }), F(100e6, 60, { ...V, lucro: -5e6 })]; M.nick = 'Fernan'; r.push(F(100e6, 60, V)); return r.join() === '0.15,0.045,0.3,0,0,0,0,0' || r.join(); } finally { M.nick = n; }
    });
    await regra('Lançar sem Parar sempre ligado, sem mexer no resto da automação (25/12)', () => {
      const F = R.pacoteLancar, a = { autoBallSemParar: false, autoBallAteCapturar: true, ballIds: [4], potionIds: [7], autoPotion: true, hpLimiar: 0.3, prey: { x: 1 } }, p = F(a, { 4: 10 }, true);
      const ok = p && p.t === 'auto.set' && p.autoBallSemParar === true && p.autoBallAteCapturar === false && p.ballIds.join() === '4' && p.potionIds.join() === '7' && p.hpLimiar === 0.3 && !('prey' in p);
      const m = F({ autoBallSemParar: true, ballIds: [] }, { 3: 5, 9: 2 }, true); return (ok && m.ballIds.join() === '3' && F({ ...a, autoBallSemParar: true, autoBallAteCapturar: false }, {}, true) === null && F(a, { 4: 1 }, false) === null && F({ ballIds: [] }, { 9: 3 }, true) === null) || JSON.stringify([p, m]);
    });
    await regra('token: teto automático em Gemas acompanha os drops e deixa o lucro mínimo (25/12)', () => {
      const g = [CFG.tokenPrecoMaxGemas, CFG.tokenAutoCompra]; try { CFG.tokenPrecoMaxGemas = 0; CFG.tokenAutoCompra = true; const e = R.evTokenGemas(), t = R.tetoDoJogador(70000, 'orb'); return !(e?.liq > 0) || t <= Math.max(0.0001, e.liq - (CFG.tokenLucroMinGemas ?? 2)) + 0.11 || `${t} ${e?.liq}`; } finally { [CFG.tokenPrecoMaxGemas, CFG.tokenAutoCompra] = g; }
    });
    await regra('hunt: +137% estimado troca mesmo com golpe em área sem medida; +20% não (25/12 "tem conta farmando no garchomp")', () => {
      const f = (x) => R.escolherHunt({ atual: 'g', atualEst: { xpH: 100 }, top: [{ slug: 'r', xpH: x, riscoPct: 0, lenta: true }, { slug: 'g', xpH: 100, riscoPct: 0 }] }, 30, 0.04)?.slug; return (f(237) === 'r' && f(120) === undefined) || `${f(237)} ${f(120)}`;
    });
    await regra('hunt: trocar de hunt confirma pelo jogo e não deixa a conta presa', async () => {
      const g = [M.huntReal, M.noCentro, M.ligado, M.emBoss, M.bossAuto, M.bossIndo, M.torre, M.torreFase, E.huntSlug]; try { Object.assign(M, { huntReal: 'nova', noCentro: false, ligado: true, emBoss: false, bossAuto: false, bossIndo: false, torre: null, torreFase: null }); const a = await R.irParaHunt('nova', 'Nova', 'velha'); M.emBoss = true; M.huntReal = 'velha'; const b = await R.irParaHunt('nova', 'Nova', 'velha'); return (a === true && b === false && !M.huntIndo) || `${a} ${b}`; } finally { [M.huntReal, M.noCentro, M.ligado, M.emBoss, M.bossAuto, M.bossIndo, M.torre, M.torreFase, E.huntSlug] = g; }
    });
    await regra('hunt em dúvida vai a teste de 10 min; medida e bem melhor não; empate fica com a Prey (25/12)', () => {
      const h = (slug, xpH, med, o = {}) => ({ slug, nome: slug, xpH, xpHMedido: med ? xpH : null, riscoPct: 0, ...o }), at = h('a', 100, true), d = (...t) => R.duvidasHunt({ atual: 'a', atualEst: at, top: [at, ...t] }, 40).map((x) => x.slug).join('');
      const v = (...L) => R.vencedorTeste(L, 'a').slug, r = [d(h('b', 104, true)), d(h('c', 130, true)), d(h('e', 200, false)), d(h('f', 80, false)), d(h('g', 200, false, { riscoPct: 90 })), v({ slug: 'a', xp: 100 }, { slug: 'b', xp: 110 }), v({ slug: 'a', xp: 100 }, { slug: 'b', xp: 102 }), v({ slug: 'a', xp: 102 }, { slug: 'b', xp: 100, prey: true })].join();
      return r === 'b,,e,,,b,a,b' || r;
    });
    await regra('mercado: nota abaixo de 3,5 não vai para a venda nem para as casas; shiny e P5 podem (regra do jogo, 26/12)', () => {
      const A = R.aceitaMercado, r = [A(1.83, 1, false), A(3.5, 1, false), A(3.7, 1, false, 40), A(2, 5, false), A(2, 1, true, 20), A(null, 1, false)].map(Number).join(''); return r === '010111' || r;
    });
    await regra('casas: uma hora de boss não derruba a velocidade medida da casa', () => { const v = R.mediaCasa(1000, 0, 1); return (v > 850 && v < 900 && R.mediaCasa(1000, 0, 24) < 60) || v; });
    await regra('vitrine: um pokémon que espera não segura o resto da fila (26/12 "é dinheiro sendo perdido")', () => { const r = [R.proximoDaFila([{ naoAntes: 99 }, { id: 2 }], 50), R.proximoDaFila([{ naoAntes: 99 }], 50), R.proximoDaFila([], 50)].join(); return r === '1,-1,-1' || r; });
    await regra('sniper em Gemas: só com 5+ vendas reais e lucro mesmo no preço baixo (26/12 "se o lucro for garantido")', () => { const P = R.provaGemas, L = [100, 110, 120, 130, 200], r = [P(L, 60)?.ok, P(L, 90)?.ok, P([100, 110], 10)].join(); return r === 'true,false,' || r; });
    await regra('preços: usa a janela mais recente com vendas suficientes (26/12 "o mercado vai mudando")', () => { const d = (n, dias, preco) => Array.from({ length: n }, () => ({ em: Date.now() - dias * 86400_000, preco })), T = R.recentes, r = [T([...d(6, 1, 50), ...d(30, 10, 100)], 6).length, T([...d(2, 1, 50), ...d(5, 3, 60), ...d(9, 12, 100)], 6).length, T(d(9, 12, 100), 5, [2, 4, 7]).length].join(); return r === '6,7,0' || r; });
    await regra('mercado: lê o motivo da recusa e a espera; compra pendente velha sai da conta (26/12)', () => { const A = R.esperaDoAviso, P = { a: { em: Date.now() - 3600_000 }, b: { em: Date.now() } }, n = R.limparPendentes(P), r = [A('market.travaItemEspera', { min: 12 }), A('ev.outro', {}), n, Object.keys(P).join('')].join(); return r === '740000,,1,b' || r; });
    await regra('compra em Coins nas alts: prova de lucro no preço barato, com 5+ vendas (26/12 "pode ser")', () => { const P = R.provaVenda, L = [80e6, 100e6, 110e6, 120e6, 200e6], r = [P(L, 60e6)?.ok, P(L, 80e6)?.ok, P(L.slice(0, 3), 10e6)].join(); return r === 'true,false,' || r; });
    await regra('casas: app recém-aberto não tira pré-evolução da casa (Eevee, 26/12)', () => { const g = M.evo; try { M.evo = null; return R.vendavelNoFim({ nome: 'Eevee', nota: 2.1, potencia: 1, ivs: {}, quality: 1 }) === true || 'tirou'; } finally { M.evo = g; } });
    await regra('saúde da conta: só avisa o que dura, tenta corrigir e some quando resolve (26/12)', () => { let n = 0; const mem = {}, F = R.saudeFiltrar, i = (ruim) => [{ k: 'x', ruim, min: 10, txt: 't', corrige: () => n++ }], a = F(i(true), mem, 0).length, b = F(i(true), mem, 11 * 60_000), c = F(i(true), mem, 12 * 60_000)[0].corrige, d = F(i(false), mem, 13 * 60_000).length; b[0].corrige(); const r = [a, b.length, c === null, d, Object.keys(mem).length, n].join(); return r === '0,1,true,0,0,1' || r; });
    await regra('patrimônio: pedra, item preso e item sem venda ficam fora; anúncio solto não manda no preço (26/12 "ninguém compra")', () => { const F = R.motivoItemFora, P = R.precoDeVenda, i = (nome, x = {}) => F(1, 5, { nome, aceita: true, lidas: true, vendas: 9, ...x }), r = [i('Fire Stone'), i('Mega Stone'), i('Mega Stone Fragment'), i('TM Disk Piece'), i('Beast Ball', { aceita: false }), i('X', { presos: 5 }), i('Y', { vendas: 0 }), i('AoE TM Disk')].map((x) => (x ? 1 : 0)).join('') + [P(100, 5), P(100, 90), P(100, 900), P(0, 40), P(100, 0)].map(Math.round).join(); return r === '1100111175,90,110,40,100' || r; });
    await regra('patrimônio: soma sem erro, tira o vendido e não dá valor a nota baixa (26/12)', async () => { const g = [M.pokemons, M.foraPk, M.itens]; try { M.pokemons = [{ id: 'pa', nome: 'Rattata', level: 60, nota: 1.5, potencia: 1 }, { id: 'pb', nome: 'Rattata', level: 60, nota: 4, potencia: 1 }]; M.foraPk = new Set(['pb']); M.itens = { 999001: 3 }; const x = await R.patrimonio(), l = await R.valorPokemon({ nome: 'Rattata', nota: 1.5 }, (c) => c); return (Number.isFinite(x.total) && x.pk.fora >= 1 && !x.pk.lista.some((p) => p.nome === 'Rattata' && p.nv === 60) && l.v === 0) || JSON.stringify([x.total, x.pk.n, x.pk.fora]); } finally { [M.pokemons, M.foraPk, M.itens] = g; } });
    await regra('lucro por hora: boss pela hora de luta, o resto pela hora do dia (26/12)', () => { const v = (o, c, l) => ({ compra: { preco: c, moeda: 'orb', origem: o }, venda: { liquido: l, moeda: 'orb' } }), x = R.somarFontes({ rv: [v('casa', 100, 340), v('sniper', 100, 76), v('histórico', 10, 34)], its: [{ lucro: 48, moeda: 'orb', vq: 3 }], boss: { lucro: 120, lutas: 180, horas: 1 }, horas: 24, casas: 5, emG: (q) => q }), r = [x.boss.porH, x.casa.porH, x.casa.porCasa, x.sniper.porH, x.outros.porH, x.itens.porH, x.total.g, x.total.porH].join(), y = R.lucroFontes(7); return (r === '120,10,2,-1,1,2,408,17' && Number.isFinite(y.total.g)) || r + JSON.stringify(y).slice(0, 200); });
    await regra('patrimônio e venda: AoE e Z-Move do pokémon contam (26/12)', () => { const g = [M.medias, M.resumo, M.baseOrb]; try { M.medias = { 40530: { orb: { media: 100, unidades: 9 } }, 59194: { orb: { media: 200, unidades: 9 } } }; M.resumo = {}; M.baseOrb = [10, 20, 30].map((preco) => ({ nome: 'Zzz', shiny: true, preco, em: Date.now() })).concat([{ nome: 'Zzz', shiny: true, preco: 9000, em: Date.now(), tmAoe: true }]); const v = R.valorTm({ tmAoe: true, tmElemental: 'FIRE' }), i = R.valorTm({ tmElemental: 'FIRE', zmoveInicial: true }), a = R.valorPokemon({ nome: 'Zzz', shiny: true, level: 60, nota: 5 }, (c) => c), b = R.valorPokemon({ nome: 'Zzz', shiny: true, level: 60, nota: 5, tmAoe: 1 }, (c) => c), r = [v.aoe, v.z, i.total, Math.round(b.v - a.v), R.tetoDaEspecie('Zzz', true, null, true).n].join(); return r === '1000,2000,0,900,3' || r; } finally { [M.medias, M.resumo, M.baseOrb] = g; } });
    await regra('sacrifício: preço por ponto, só Coins e sem shiny; o comprado fica guardado (26/12)', () => { const r = { id: 'sacT', ativa: true, tipo: 'pokemon', nome: '*', moeda: 'gold', precoMax: 1e6, qtd: 1000, compradas: 0, depois: 'sacrificio' }, a = (nota, preco, m = {}, f = {}) => ({ tipo: 'pokemon', moeda: 'gold', preco, ficha: { id: 77001, nome: 'Zzz', level: 100, nota, ...f }, ...m }), B = R.regraBate;
      const v = [R.pontosSacrificio(3.49), R.pontosSacrificio(3.5), R.pontosSacrificio(4.096), R.pontosSacrificio(6.9), B(r, a(3.733, 28e6)), B(r, a(3.559, 30e6)), B(r, a(4.096, 30e6)), B(r, a(4.2, 1e6, { moeda: 'orb' })), B(r, a(4.2, 1e6, {}, { shiny: true }))].join(); if (v !== '0,20,50,1000,true,false,true,false,false') return v;
      const L = E.regras, D = E.pkDoJogador; try { E.regras = [r]; E.pkDoJogador = {}; const c = R.ctxDaRegra(r, a(4.096, 30e6)); R.aoCompra({ ...c, qtd: 1, preco: 30e6, moeda: 'gold' }); return (r.compradas === 50 && r.gasto === 30e6 && !!E.pkDoJogador['77001']) || JSON.stringify([r, E.pkDoJogador]); } finally { E.regras = L; E.pkDoJogador = D; } });
    await regra('mochila: item que acabou some da conta do app (27/12, 55 drops fantasmas)', () => { const g = [M.itens, M.tokens, M.bolas]; try { R.aplicarEstado({ items: { 70000: 5, 40530: 12 } }); R.aplicarEstado({ gold: M.gold }); const a = M.itens[40530]; R.aplicarEstado({ items: { 1: 2 } }); return (a === 12 && M.itens[40530] === undefined && M.tokens === 0 && M.itens[1] === 2) || JSON.stringify([a, M.itens, M.tokens]); } finally { [M.itens, M.tokens, M.bolas] = g; } });
    await regra('trava das alts: conta só o token comprado, e nunca passa de 2.000 de verdade (27/12)', () => {
      const g = [E.gastosRecentes, E.disjuntorAte, E.gemasHoje, M.gemas, CFG.disjuntorToken, CFG.reservaGemasToken], ag = Date.now(), tk = (id, total, st) => ({ em: ag, total, moeda: 'orb', id, tok: true, ...(st ? { st } : {}) }); try {
        CFG.disjuntorToken = 2000; CFG.reservaGemasToken = 0; M.gemas = 30000; E.disjuntorAte = 0; E.gemasHoje = 6000;
        E.gastosRecentes = [tk('a', 900, 'espera'), tk('b', 900, 'espera'), tk('c', 900, 'espera')]; const r = [R.disjuntor(100, 'orb', null, true)];
        r.push(R.tokenPodeEnviar('a'), R.tokenPodeEnviar('b'), R.tokenPodeEnviar('c')); R.soltarDisjuntor('a'); r.push(E.gemasHoje, R.tokenPodeEnviar('c')); R.gastoPago('b'); R.gastoPago('c'); r.push(R.disjuntor(100, 'orb', null, true), R.disjuntor(300, 'orb', null, true), E.disjuntorAte > ag);
        E.disjuntorAte = 0; M.gemas = 500; E.gastosRecentes = [tk('d', 400, 'espera'), tk('e', 400, 'espera')]; r.push(R.tokenPodeEnviar('d'), R.tokenPodeEnviar('e'));
        return r.join() === 'false,true,true,false,5100,true,false,true,true,true,false' || r.join();
      } finally { [E.gastosRecentes, E.disjuntorAte, E.gemasHoje, M.gemas, CFG.disjuntorToken, CFG.reservaGemasToken] = g; }
    });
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
      const r = [d({}, 31e3), d({}, 10e3), d({ bossAuto: true }, 9e5), d({ torre: {} }, 9e5), d({ tokens: 50 }, 60e3), d({ tokens: 50 }, 121e3), d({ noCentro: false }, 9e5)].map(Number).join('');
      return r === '1000010' || r;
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
    await regra('boss: junta 100 tokens antes de entrar; trocando de boss, segue com o que tem (25/12)', () => {
      const g = [CFG.bossTokensMin, M.bossSeguirEm, M.nick]; try { M.nick = 'Fernan'; CFG.bossTokensMin = 100; M.bossSeguirEm = 0; const a = R.tokensParaEntrar(); M.bossSeguirEm = Date.now(); const b = R.tokensParaEntrar(); return (a >= 100 && b < 20) || `${a} ${b}`; } finally { [CFG.bossTokensMin, M.bossSeguirEm, M.nick] = g; }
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
    await regra('Boss Token em Coins também (08/12 "comprar os boss tokens por coins tá valendo muito mais a pena")', () => CFG.bossTokenMoeda === 'ambas' || CFG.bossTokenMoeda === 'gold' || `bossTokenMoeda = ${CFG.bossTokenMoeda}`);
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
