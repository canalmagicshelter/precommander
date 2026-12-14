let D, G; // dados e cálculo geral
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = x => Math.round(x * 100) + '%';
const dec = x => x === null ? '—' : x.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const data = d => d ? d.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '';
const linkJ = n => D.jogadores.some(j => j.nome === n && j.ranqueia) ? `<a href="#jogador/${encodeURIComponent(n)}">${esc(n)}</a>` : esc(n);

// col = [título, função, classe]  ("x" = some no celular)
function tabela(cols, linhas, vazio = 'Nada por aqui ainda.') {
  if (!linhas.length) return `<p class="vazio">${vazio}</p>`;
  return `<div class="rolar"><table><thead><tr>${cols.map(c => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${
    linhas.map((l, i) => `<tr>${cols.map(c => `<td class="${c[2] || ''}">${c[1](l, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const POS = ['#', (o, i) => ['🥇', '🥈', '🥉'][i] || i + 1, 'pos'];
const VED = [['J', o => o.J], ['V', o => o.V, 'x'], ['E', o => o.E, 'x'], ['D', o => o.D, 'x']];
const NOME = ['Jogador', o => linkJ(o.nome), 'nome'];
const TIT = ['🏆', o => o.titulos ? `<b class="tit">${o.titulos}</b>` : '<span class="zero">0</span>', 'trofeu'];
const nomesCampeoes = t => t.campeoes.map(c => `<p>${linkJ(c.nome)}<small>${esc(c.deck || 'sem deck')}</small></p>`).join('')
  || `<p>A definir<small>${t.empate.map(esc).join(' e ')}</small></p>`;
const COMO = { desempate: 'desempate', informado: 'informado', dupla: 'duplas', pendente: 'empate' };
const DECK = ['Deck', o => esc(o.nome) + (o.comandante ? `<small>${esc(o.comandante)}</small>` : ''), 'nome'];

const colsClass = [POS, NOME, TIT, ['Total', o => `<b>${o.total}</b>`], ...VED, ['Pontos', o => o.pontos, 'x'], ['Bônus', o => '+' + o.bonus, 'x'],
  ['% Vit.', o => pct(o.pct)], ['Aprov.', o => pct(o.aprov), 'x'], ['Dias', o => o.dias, 'x'], ['Decks', o => o.decks, 'x']];
const variacao = o => { const v = o.pos - o.posMedia; return v > 0 ? `<span class="sobe">▲ ${v}</span>` : v < 0 ? `<span class="desce">▼ ${-v}</span>` : '='; };
const colsMedia = primeira => [POS, primeira, ['Média', o => `<b>${dec(o.media)}</b>`], ...VED, ['Pontos', o => o.pontos, 'x'],
  ['Pts/jogo', o => dec(o.ppj), 'x'], ['% Vit.', o => pct(o.pct)], ['Var.', variacao, 'x']];
const colsDeck = [POS, DECK, TIT, ['% Vit.', o => `<b>${pct(o.pct)}</b>`], ...VED, ['Pontos', o => o.pontos], ['Aprov.', o => pct(o.aprov), 'x'],
  ['Escalado', o => o.escalado, 'x'], ['Jogadores', o => o.jogadores, 'x']];

const busca = () => `<input type="search" id="busca" placeholder="Buscar nome…">`;
const chips = (itens, atual, base) => `<div class="chips">${itens.map(([id, nome]) => `<a class="${id === atual ? 'on' : ''}" href="#${base}${id}">${nome}</a>`).join('')}</div>`;

const paginas = {
  classificacao() {
    return `<h2>Classificação geral</h2><p class="nota">Ordem: campeonatos vencidos (🏆), depois total e % de vitória. Total = pontos das partidas + bônus de variedade.</p>${busca()}${tabela(colsClass, G.rankJ)}`;
  },
  media(sub = 'jogadores') {
    return `<h2>Ranking por média</h2><p class="nota">Média ajustada = (pontos + ${D.regras.m} × média da liga) ÷ (jogos + ${D.regras.m}). Média da liga: ${dec(G.media)} pts/jogo.</p>
      ${chips([['jogadores', 'Jogadores'], ['decks', 'Decks']], sub, 'media/')}${busca()}${tabela(colsMedia(sub === 'decks' ? DECK : NOME), sub === 'decks' ? G.rankDM : G.rankJM)}`;
  },
  decks() {
    return `<h2>Ranking de decks</h2><p class="nota">Ordem: campeonatos vencidos (🏆), depois % de vitória e pontos. Poucos jogos = amostra pequena: olhe a coluna J.</p>${busca()}${tabela(colsDeck, G.rankD)}`;
  },
  periodos(tipo = 'mes', periodo) {
    const lista = listaPeriodos(D, tipo);
    if (!lista.includes(periodo)) periodo = lista[0];
    const c = calcular(D, tipo, periodo);
    return `<h2>Rankings por período</h2>${chips([['mes', 'Mensal'], ['tri', 'Trimestral'], ['ano', 'Anual']], tipo, 'periodos/')}
      <select id="sel" data-base="periodos/${tipo}/">${lista.map(p => `<option value="${p}"${p === periodo ? ' selected' : ''}>${rotulo(tipo, p)}</option>`).join('')}</select>
      <p class="nota">${c.dias} dias de jogo · ${c.mesas} mesas · média da liga ${dec(c.media)}</p>
      <h3>Jogadores</h3>${tabela(colsClass, c.rankJ)}<h3>Decks</h3>${tabela(colsDeck, c.rankD)}`;
  },
  campeoes() {
    const bloco = (tipo, titulo) => `<h3>${titulo}</h3><div class="cards">${listaPeriodos(D, tipo).map(p => {
      const top = calcular(D, tipo, p).rankJ.slice(0, 3);
      return `<article><h4>${rotulo(tipo, p)}</h4><ol>${top.map((o, i) => `<li><span>${['🥇', '🥈', '🥉'][i]} ${linkJ(o.nome)}</span><b>${o.titulos ? `<em>🏆 ${o.titulos}</em> ` : ''}${o.total}</b></li>`).join('')}</ol></article>`;
    }).join('')}</div>`;
    const dias = `<h3>Campeonatos (um por dia de jogo)</h3><div class="cards dias">${[...D.campeoes].reverse().map(t =>
      `<article><h4><a href="#partidas/${t.dia}">Dia ${t.dia}${t.data ? ' · ' + data(t.data) : ''}</a><span>${COMO[t.como]}</span></h4>${nomesCampeoes(t)}</article>`).join('')}</div>`;
    return `<h2>Quadro de campeões</h2><p class="nota">Campeão de cada dia e pódio de cada período (🏆 campeonatos, depois total). Períodos em andamento mostram a parcial.</p>${dias}${bloco('mes', 'Mensal')}${bloco('tri', 'Trimestral')}${bloco('ano', 'Anual')}`;
  },
  jogador(nome) {
    const ordem = [...G.rankJ].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const o = G.rankJ.find(x => x.nome === nome) || G.rankJ[0];
    if (!o) return '<p class="vazio">Nenhum jogador cadastrado.</p>';
    const a = analisarJogador(D, G, o.nome);
    const card = (t, v) => `<div><small>${t}</small><strong>${v}</strong></div>`;
    const par = [['Parceiro', p => linkJ(p.nome), 'nome'], ['Jogos', p => p.J], ['V', p => p.V], ['E', p => p.E], ['D', p => p.D], ['% Vit.', p => pct(p.V / p.J)]];
    const dk = [['Deck', k => esc(k.nome), 'nome'], ['J', k => k.J], ['V', k => k.V], ['E', k => k.E], ['D', k => k.D], ['% Vit.', k => pct(k.pct)]];
    return `<h2>Análise por jogador</h2>
      <select id="sel" data-base="jogador/">${ordem.map(x => `<option value="${encodeURIComponent(x.nome)}"${x === o ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
      <div class="stats">${card('Posição', `${o.pos}º <em>de ${G.rankJ.length}</em>`)}${card('Campeonatos', o.titulos)}${card('Total', o.total)}${card('Jogos · V/E/D', `${o.J} <em>· ${o.V}/${o.E}/${o.D}</em>`)}
      ${card('% vitória', pct(o.pct))}${card('Média ajustada', dec(o.media))}${card('Posição na média', o.posMedia ? o.posMedia + 'º' : '—')}
      ${card('Decks diferentes', o.decks)}${card('Bônus', '+' + o.bonus)}${card('Variedade', pct(o.variedade))}${card('Dias jogados', o.dias)}
      ${card('Parceiros diferentes', a.nParceiros)}${card('Deck do dia atual', `<span>${esc(o.deckAtual)}</span>`)}</div>
      ${o.titulos ? `<h3>Campeonatos vencidos</h3>${tabela([['Dia', t => t.dia], ['Data', t => data(t.data)], ['Deck', t => esc(t.campeoes.find(c => c.nome === o.nome).deck || 'sem deck'), 'nome']],
        D.campeoes.filter(t => t.campeoes.some(c => c.nome === o.nome)))}` : ''}
      <div class="duas"><section><h3>Mais venceu junto</h3>${tabela(par, a.melhores)}</section><section><h3>Mais perdeu junto</h3>${tabela(par, a.piores)}</section>
      <section><h3>Melhores decks</h3>${tabela(dk, a.melhoresDecks)}</section><section><h3>Piores decks</h3>${tabela(dk, a.pioresDecks)}</section></div>`;
  },
  partidas(diaTxt) {
    const dias = [...new Set(D.mesas.map(m => m.dia))].sort((a, b) => b - a);
    const dia = dias.includes(+diaTxt) ? +diaTxt : dias[0];
    const lado = (m, d) => {
      const l = m.lugares.filter(h => h.dupla === d);
      return `<div class="lado">${l.map(h => `<p class="r${h.res}">${linkJ(h.jogador)}<small>${esc(h.deck || 'sem deck')}</small></p>`).join('')}</div>`;
    };
    return `<h2>Partidas</h2><select id="sel" data-base="partidas/">${dias.map(n => `<option value="${n}"${n === dia ? ' selected' : ''}>Dia ${n}${D.dataDoDia.has(n) ? ' · ' + data(D.dataDoDia.get(n)) : ''}</option>`).join('')}</select>
      ${D.campeoes.filter(t => t.dia === dia).map(t => `<p class="campeao">🏆 <b>${t.campeoes.map(c => `${linkJ(c.nome)} <small>(${esc(c.deck || 'sem deck')})</small>`).join(' e ') || 'Campeão a definir'}</b></p>`).join('')}
      <p class="nota"><span class="leg rV">vitória</span> <span class="leg rE">empate</span> <span class="leg rD">derrota</span></p>
      <div class="cards mesas">${D.mesas.filter(m => m.dia === dia).map(m => `<article><h4>Rodada ${esc(m.rodada ?? '—')} · Mesa ${esc(m.mesa ?? '—')}</h4>${lado(m, 'Dupla A')}<i>×</i>${lado(m, 'Dupla B')}</article>`).join('')}</div>`;
  },
  regras() {
    const r = D.regras;
    return `<h2>Como funciona</h2><div class="texto">
      <p><b>Formato:</b> duplas 2x2 cruzadas com vida individual (e mesas 1x1 quando preciso).</p>
      <p><b>Pontos:</b> vitória ${r.V}, empate ${r.E}, derrota ${r.D}.</p>
      <p><b>Campeonato:</b> cada dia de jogo tem um campeão. Desempate como no Companion: pontos, OMW% (média de vitória dos adversários, mínimo de 33% cada), GW% (seu % de vitória nos jogos) e OGW%. Como cada mesa vale um jogo, o OGW% é igual ao OMW%. Em dia de duplas, os dois vencem.</p>
      <p><b>Classificação:</b> quem tem mais campeonatos fica na frente; depois vêm o total e o % de vitória. O mesmo vale nos decks (depois dos títulos: % de vitória e pontos) e em cada período.</p>
      <p><b>Total:</b> pontos das partidas + ${r.bonus} por cada deck diferente além do primeiro.</p>
      <p><b>% de vitória:</b> vitórias ÷ jogos. <b>Aproveitamento:</b> pontos ÷ pontos possíveis.</p>
      <p><b>Média ajustada:</b> todo mundo começa com ${r.m} jogos "na média da liga". Quem jogou pouco fica perto da média; quanto mais joga, mais o resultado é próprio.</p>
      <p><b>Variedade:</b> decks diferentes ÷ dias jogados.</p>
      <p><b>Períodos:</b> no mês, trimestre e ano o bônus e a média da liga recomeçam do zero.</p></div>`;
  }
};
const MENU = [['classificacao', 'Classificação'], ['media', 'Médias'], ['decks', 'Decks'], ['periodos', 'Períodos'], ['campeoes', 'Campeões'], ['jogador', 'Jogador'], ['partidas', 'Partidas'], ['regras', 'Regras']];

function render() {
  let [pag, ...args] = location.hash.slice(1).split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  if (!Object.hasOwn(paginas, pag)) pag = 'classificacao';
  $('#nav').innerHTML = MENU.map(([id, n]) => `<a class="${id === pag ? 'on' : ''}" href="#${id}">${n}</a>`).join('');
  $('#conteudo').innerHTML = paginas[pag](...args);
  $('#nav .on').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const s = $('#sel');
  if (s) s.onchange = () => location.hash = s.dataset.base + s.value;
  const b = $('#busca');
  if (b) b.oninput = () => {
    const semAcento = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    document.querySelectorAll('tbody tr').forEach(tr => tr.hidden = !semAcento(tr.querySelector('.nome').textContent).includes(semAcento(b.value)));
  };
}

(async () => {
  try {
    const resp = await fetch('dados/precommander.xlsx', { cache: 'no-cache' });
    if (!resp.ok) throw new Error('Não encontrei o arquivo dados/precommander.xlsx.');
    D = montarDados(await lerXlsx(await resp.arrayBuffer()));
    G = calcular(D);
    const ult = D.dataDoDia.get(D.diaAtual);
    $('#resumo').textContent = `Atualizado até o dia ${D.diaAtual}${ult ? ' (' + data(ult) + ')' : ''} · ${G.rankJ.length} jogadores · ${D.mesas.length} mesas`;
    addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
    render();
  } catch (e) {
    console.error(e);
    $('#resumo').textContent = '';
    $('#conteudo').innerHTML = `<p class="vazio">Não foi possível carregar os dados. ${esc(e.message)}</p>`;
  }
})();
