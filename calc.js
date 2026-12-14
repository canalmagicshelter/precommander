// Refaz as contas da planilha a partir das abas de lançamento.
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const r4 = x => Math.round(x * 10000);
const div = (a, b) => b ? a / b : 0;
const txt = v => v === undefined || v === null ? '' : String(v).trim();
const chave = v => txt(v).toLocaleLowerCase('pt-BR'); // o Excel não diferencia maiúsculas

function montarDados(abas) {
  for (const n of ['Partidas','Escalação','Jogadores','Lista de Decks','Config'])
    if (!abas[n]) throw new Error(`Falta a aba "${n}" na planilha.`);
  const linhas = (aba, ini, cols) => {
    const max = Math.max(0, ...Object.keys(abas[aba]).map(k => +k.replace(/\D/g, '')));
    const out = [];
    for (let r = ini; r <= max; r++) out.push(cols.split('').map(c => abas[aba][c + r]));
    return out;
  };
  const cfg = abas['Config'];
  const num = (v, padrao) => typeof v === 'number' ? v : padrao;
  const regras = { V: num(cfg.B4, 3), E: num(cfg.B5, 1), D: num(cfg.B6, 0), m: num(cfg.B16, 3), bonus: num(cfg.B20, 1) };

  const jogadores = linhas('Jogadores', 3, 'ABCDEF').filter(l => txt(l[0]))
    .map(l => ({ nome: txt(l[0]), ranqueia: chave(l[5]) !== 'não' }));
  const decks = linhas('Lista de Decks', 3, 'ABC').filter(l => txt(l[0]))
    .map(l => ({ nome: txt(l[0]), comandante: txt(l[1]), cores: txt(l[2]) }));
  const nomeJ = new Map(jogadores.map(j => [chave(j.nome), j.nome]));
  const nomeD = new Map(decks.map(d => [chave(d.nome), d.nome]));
  const canon = (mapa, v) => mapa.get(chave(v)) || txt(v);

  const escalacao = linhas('Escalação', 3, 'ABCD').filter(l => txt(l[0]) && txt(l[2]))
    .map(l => ({ dia: +l[0], data: typeof l[1] === 'number' ? new Date(Date.UTC(1899, 11, 30) + l[1] * 864e5) : null,
                 jogador: canon(nomeJ, l[2]), deck: canon(nomeD, l[3]) }));
  const deckDoDia = new Map(), dataDoDia = new Map();
  for (const e of escalacao) {
    const k = e.dia + '|' + chave(e.jogador);
    if (!deckDoDia.has(k)) deckDoDia.set(k, e.deck);
    if (e.data && !dataDoDia.has(e.dia)) dataDoDia.set(e.dia, e.data);
  }
  const periodos = data => {
    if (!data) return { mes: '', tri: '', ano: '' };
    const a = data.getUTCFullYear(), m = data.getUTCMonth() + 1;
    return { mes: `${a}-${String(m).padStart(2, '0')}`, tri: `${a}-T${Math.ceil(m / 3)}`, ano: `${a}` };
  };
  for (const e of escalacao) Object.assign(e, periodos(e.data));

  const mesas = [], historico = [];
  for (const l of linhas('Partidas', 3, 'ABCDEFGHIJKLM')) {
    const [dia, rodada, mesa, a1, a2, b1, b2, venc, , ...res] = l;
    if (!txt(dia)) continue;
    const vagas = [[a1, 'Dupla A', a2], [a2, 'Dupla A', a1], [b1, 'Dupla B', b2], [b2, 'Dupla B', b1]];
    const m = { dia: +dia, rodada, mesa, vencedor: txt(venc), data: dataDoDia.get(+dia) || null, lugares: [] };
    vagas.forEach(([nome, dupla, par], i) => {
      if (!txt(nome)) return;
      let r = txt(res[i]).toUpperCase();
      if (!r && m.vencedor) r = chave(m.vencedor) === 'empate' ? 'E' : chave(m.vencedor) === chave(dupla) ? 'V' : 'D';
      const h = { dia: +dia, jogador: canon(nomeJ, nome), dupla, res: r, pontos: r ? (regras[r] ?? regras.D) : null,
                  parceiro: txt(par) ? canon(nomeJ, par) : '', deck: deckDoDia.get(+dia + '|' + chave(nome)) || '', ...periodos(m.data) };
      historico.push(h);
      m.lugares.push(h);
    });
    mesas.push(m);
  }
  const diaAtual = Math.max(0, ...mesas.map(m => m.dia));
  const campeoes = campeoesPorDia(abas['Campeonatos'] || {}, mesas, regras, jogadores, nomeJ, deckDoDia)
    .map(t => ({ ...t, data: dataDoDia.get(t.dia) || null, ...periodos(dataDoDia.get(t.dia)) }));
  return { regras, jogadores, decks, escalacao, historico, mesas, diaAtual, deckDoDia, dataDoDia, campeoes };
}

// Um campeonato por dia de jogo, com o desempate do Companion: pontos, OMW%, GW%, OGW%.
// Cada mesa vale um jogo, então o OGW% é sempre igual ao OMW%.
// Na aba "Campeonatos", os nomes das colunas E e F (linha = dia + 4) valem sobre o cálculo.
function campeoesPorDia(aba, mesas, regras, jogadores, nomeJ, deckDoDia) {
  const coringas = new Set(jogadores.filter(j => !j.ranqueia).map(j => j.nome));
  return [...new Set(mesas.map(m => m.dia))].sort((a, b) => a - b).map(dia => {
    const J = new Map();
    for (const m of mesas.filter(m => m.dia === dia)) {
      for (const h of m.lugares) {
        if (!J.has(h.jogador)) J.set(h.jogador, { pontos: 0, jogos: 0, advs: [] });
        const o = J.get(h.jogador);
        o.pontos += h.pontos || 0; o.jogos++;
        o.advs.push(...m.lugares.filter(x => x.dupla !== h.dupla).map(x => x.jogador));
      }
    }
    const gw = o => div(o.pontos, o.jogos * regras.V);
    const omw = o => div(o.advs.reduce((s, n) => s + Math.max(1 / 3, gw(J.get(n))), 0), o.advs.length);
    const lista = [...J].filter(([n]) => !coringas.has(n)).map(([nome, o]) => ({ nome, k: [o.pontos, r4(omw(o)), r4(gw(o))] }));
    const cmp = (a, b) => b.k[0] - a.k[0] || b.k[1] - a.k[1] || b.k[2] - a.k[2];
    lista.sort(cmp);
    const primeiros = lista.filter(x => !cmp(x, lista[0])).map(x => x.nome);
    const informados = ['E', 'F'].map(col => txt(aba[col + (dia + 4)])).filter(Boolean).map(n => nomeJ.get(chave(n)) || n);
    const nomes = informados.length ? informados : primeiros.length === 1 ? primeiros : [];
    return { dia, pontos: lista[0]?.k[0] ?? 0, empate: nomes.length ? [] : primeiros,
             como: informados.length > 1 ? 'dupla' : informados.length ? 'informado' : nomes.length ? 'desempate' : 'pendente',
             campeoes: nomes.map(nome => ({ nome, deck: deckDoDia.get(dia + '|' + chave(nome)) || '' })) };
  });
}

// tipo: 'mes' | 'tri' | 'ano' | null (geral)
function calcular(d, tipo, periodo) {
  const no = x => !tipo || x[tipo] === periodo;
  const hist = d.historico.filter(no), esc = d.escalacao.filter(no);
  const comRes = hist.filter(h => h.pontos !== null);
  const media = div(comRes.reduce((s, h) => s + h.pontos, 0), comRes.length);
  const ajust = (pts, j) => (pts + d.regras.m * media) / (j + d.regras.m);
  const soma = lista => {
    const o = { V: 0, E: 0, D: 0, pontos: 0 };
    for (const h of lista) { if (h.res in o) o[h.res]++; o.pontos += h.pontos || 0; }
    o.J = o.V + o.E + o.D;
    o.pct = div(o.V, o.J);
    o.aprov = div(o.pontos, o.J * d.regras.V);
    o.ppj = div(o.pontos, o.J);
    o.media = o.J ? ajust(o.pontos, o.J) : null;
    return o;
  };
  const agrupar = (lista, campo) => {
    const g = new Map();
    for (const x of lista) { if (!g.has(x[campo])) g.set(x[campo], []); g.get(x[campo]).push(x); }
    return g;
  };
  const titulos = d.campeoes.filter(no).flatMap(t => t.campeoes);
  const contar = (campo, nome) => titulos.filter(t => t[campo] === nome).length;
  const hj = agrupar(hist, 'jogador'), ej = agrupar(esc, 'jogador'), hd = agrupar(hist, 'deck'), ed = agrupar(esc, 'deck');

  const jogadores = d.jogadores.map((j, i) => {
    if (!j.ranqueia) return null;
    const e = ej.get(j.nome) || [], o = soma(hj.get(j.nome) || []);
    o.nome = j.nome; o.ordem = i;
    o.titulos = contar('nome', j.nome);
    o.dias = e.length;
    o.decks = new Set(e.map(x => x.deck).filter(Boolean)).size;
    o.variedade = div(o.decks, o.dias);
    o.bonus = Math.max(o.decks - 1, 0) * d.regras.bonus;
    o.total = o.pontos + o.bonus;
    o.deckAtual = d.deckDoDia.get(d.diaAtual + '|' + chave(j.nome)) || '—';
    return o;
  }).filter(o => o && (!tipo || o.J > 0));

  const decks = d.decks.map((k, i) => {
    const e = ed.get(k.nome) || [], o = soma(hd.get(k.nome) || []);
    Object.assign(o, k, { ordem: i, titulos: contar('deck', k.nome), escalado: e.length, jogadores: new Set(e.map(x => x.jogador)).size });
    return o;
  }).filter(o => !tipo || o.J > 0);

  const ordenar = (l, ...chaves) => [...l].sort((a, b) => {
    for (const f of chaves) { const x = f(b) - f(a); if (x) return x; }
    return a.ordem - b.ordem;
  });
  const rankJ = ordenar(jogadores, o => o.titulos, o => o.total, o => r4(o.pct));
  const rankJM = ordenar(jogadores.filter(o => o.J), o => r4(o.media), o => r4(o.pct));
  const rankD = ordenar(decks, o => o.titulos, o => r4(o.pct), o => o.pontos);
  const rankDM = ordenar(decks.filter(o => o.J), o => r4(o.media), o => r4(o.pct));
  rankJ.forEach((o, i) => o.pos = i + 1);
  rankJM.forEach((o, i) => o.posMedia = i + 1);
  rankD.forEach((o, i) => o.pos = i + 1);
  rankDM.forEach((o, i) => o.posMedia = i + 1);
  return { media, rankJ, rankJM, rankD, rankDM, mesas: d.mesas.filter(m => !tipo || m.lugares.some(no)).length,
           dias: new Set(esc.map(e => e.dia)).size };
}

function listaPeriodos(d, tipo) {
  return [...new Set(d.historico.map(h => h[tipo]).filter(Boolean))].sort().reverse();
}
function rotulo(tipo, p) {
  if (tipo === 'mes') { const [a, m] = p.split('-'); return `${MESES[m - 1]}/${a}`; }
  if (tipo === 'tri') { const [a, t] = p.split('-T'); return `${t}º Trimestre/${a}`; }
  return p;
}

function analisarJogador(d, geral, nome) {
  const eu = d.historico.filter(h => h.jogador === nome);
  const parceiros = geral.rankJ.map(o => ({ nome: o.nome, ordem: o.ordem, J: 0, V: 0, E: 0, D: 0 }));
  const porNome = new Map(parceiros.map(p => [p.nome, p]));
  const decks = new Map();
  for (const h of eu) {
    const p = porNome.get(h.parceiro);
    if (p) { p.J++; if (h.res in p) p[h.res]++; }
    if (h.deck) {
      if (!decks.has(h.deck)) decks.set(h.deck, { nome: h.deck, ordem: d.decks.findIndex(x => x.nome === h.deck), J: 0, V: 0, E: 0, D: 0, pontos: 0 });
      const k = decks.get(h.deck);
      k.J++; if (h.res in k) k[h.res]++; k.pontos += h.pontos || 0;
    }
  }
  const top = (campo) => parceiros.filter(p => p[campo] > 0)
    .sort((a, b) => b[campo] - a[campo] || r4(b[campo] / b.J) - r4(a[campo] / a.J) || a.ordem - b.ordem).slice(0, 3);
  const listaD = [...decks.values()].filter(k => k.ordem >= 0).map(k => ({ ...k, pct: div(k.V, k.J) }))
    .sort((a, b) => r4(b.pct) - r4(a.pct) || b.pontos - a.pontos || a.ordem - b.ordem);
  return { melhores: top('V'), piores: top('D'), melhoresDecks: listaD.slice(0, 3), pioresDecks: [...listaD].reverse().slice(0, 3),
           nParceiros: parceiros.filter(p => p.J > 0).length };
}
