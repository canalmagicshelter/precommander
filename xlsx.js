// Leitor mínimo de .xlsx: devolve { "Nome da aba": { "A1": valor } }
async function lerXlsx(buffer) {
  const dv = new DataView(buffer), u8 = new Uint8Array(buffer), dec = new TextDecoder();
  let fim = buffer.byteLength - 22;
  while (fim >= 0 && dv.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('O arquivo não é um .xlsx válido.');
  const arquivos = {};
  let p = dv.getUint32(fim + 16, true);
  for (let i = 0, n = dv.getUint16(fim + 10, true); i < n; i++) {
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const loc = dv.getUint32(p + 42, true);
    const ini = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true);
    arquivos[dec.decode(u8.subarray(p + 46, p + 46 + nl))] = { metodo, dados: u8.subarray(ini, ini + tam) };
    p += 46 + nl + el + cl;
  }
  const xml = async nome => {
    const a = arquivos[nome];
    if (!a) return null;
    const bytes = a.metodo === 0 ? a.dados
      : await new Response(new Blob([a.dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    return new DOMParser().parseFromString(dec.decode(bytes), 'application/xml');
  };
  const tags = (no, t) => Array.from(no.getElementsByTagNameNS('*', t));
  const texto = no => tags(no, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const ssXml = await xml('xl/sharedStrings.xml');
  const ss = ssXml ? tags(ssXml, 'si').map(texto) : [];
  const rels = {};
  tags(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').forEach(r => rels[r.getAttribute('Id')] = r.getAttribute('Target'));
  const abas = {};
  for (const s of tags(await xml('xl/workbook.xml'), 'sheet')) {
    let alvo = rels[s.getAttribute('r:id')].replace(/^\//, '');
    if (!alvo.startsWith('xl/')) alvo = 'xl/' + alvo;
    const celulas = {};
    for (const c of tags(await xml(alvo), 'c')) {
      const tipo = c.getAttribute('t'), v = tags(c, 'v')[0];
      let val = null;
      if (tipo === 'inlineStr') val = texto(c);
      else if (v) val = tipo === 's' ? ss[+v.textContent] : (tipo === 'str' || tipo === 'e') ? v.textContent : +v.textContent;
      if (val !== null && val !== '') celulas[c.getAttribute('r')] = val;
    }
    abas[s.getAttribute('name')] = celulas;
  }
  return abas;
}
