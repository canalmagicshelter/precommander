// Reescreve o .xlsx sem o caminho das pastas locais e sem o nome do autor.
async function limparXlsx(buffer) {
  const dv = new DataView(buffer), u8 = new Uint8Array(buffer), dec = new TextDecoder(), enc = new TextEncoder();
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const registro = (tam, campos) => {
    const b = new Uint8Array(tam), v = new DataView(b.buffer);
    for (const [pos, bytes, valor] of campos) bytes === 4 ? v.setUint32(pos, valor, true) : v.setUint16(pos, valor, true);
    return b;
  };
  let fim = buffer.byteLength - 22;
  while (fim >= 0 && dv.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('O arquivo não é um .xlsx válido.');
  const partes = [], indice = [];
  let p = dv.getUint32(fim + 16, true), pos = 0;
  for (let i = 0, n = dv.getUint16(fim + 10, true); i < n; i++) {
    let metodo = dv.getUint16(p + 10, true), soma = dv.getUint32(p + 16, true),
        tam = dv.getUint32(p + 20, true), real = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), loc = dv.getUint32(p + 42, true);
    const nomeB = u8.slice(p + 46, p + 46 + nl), nome = dec.decode(nomeB);
    const ini = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true);
    let dados = u8.subarray(ini, ini + tam);
    p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    if (nome === 'xl/workbook.xml' || nome === 'docProps/core.xml') {
      let t = dec.decode(metodo === 0 ? dados
        : await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      t = t.replace(/<x15ac:absPath\b[^>]*\/>/g, '')
           .replace(/<(dc:creator|cp:lastModifiedBy)>[^<]*<\/\1>/g, '');
      dados = enc.encode(t); metodo = 0; tam = real = dados.length; soma = crc(dados);
    }
    const local = registro(30, [[0,4,0x04034b50],[4,2,20],[6,2,0x800],[8,2,metodo],[12,2,33],[14,4,soma],[18,4,tam],[22,4,real],[26,2,nl]]);
    indice.push(registro(46, [[0,4,0x02014b50],[4,2,20],[6,2,20],[8,2,0x800],[10,2,metodo],[14,2,33],[16,4,soma],[20,4,tam],[24,4,real],[28,2,nl],[42,4,pos]]), nomeB);
    partes.push(local, nomeB, dados);
    pos += 30 + nl + tam;
  }
  const n = indice.length / 2, tamIndice = indice.reduce((s, b) => s + b.length, 0);
  const final = registro(22, [[0,4,0x06054b50],[8,2,n],[10,2,n],[12,4,tamIndice],[16,4,pos]]);
  return new Blob([...partes, ...indice, final], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
