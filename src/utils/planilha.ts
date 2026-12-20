import type { AbaPlanilha, CelulaPlanilha } from './b3Import';

/** Lê um arquivo .xlsx (todas as abas) ou .csv. A biblioteca de Excel é carregada sob demanda. */
export async function lerPlanilha(file: File): Promise<AbaPlanilha[]> {
  const nome = file.name.toLowerCase();
  if (nome.endsWith('.csv')) {
    return [{ sheet: file.name.replace(/\.csv$/i, ''), data: parseCSV(await file.text()) }];
  }
  if (!nome.endsWith('.xlsx')) {
    throw new Error('Formato não suportado. Use o arquivo .xlsx baixado da Área do Investidor da B3.');
  }
  // Variante sem Web Worker: arquivos da B3 são pequenos e isso simplifica o bundle.
  const { default: readXlsxFile } = await import('read-excel-file/web-worker');
  const abas = await readXlsxFile(file);
  return abas.map((a) => ({ sheet: a.sheet, data: a.data as CelulaPlanilha[][] }));
}

/** CSV simples com detecção de separador (";" ou ","), suportando aspas. */
export function parseCSV(texto: string): CelulaPlanilha[][] {
  const limpo = texto.replace(/^\uFEFF/, '');
  const primeiraLinha = limpo.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primeiraLinha.match(/;/g)?.length ?? 0) >= (primeiraLinha.match(/,/g)?.length ?? 0) ? ';' : ',';
  const linhas: CelulaPlanilha[][] = [];
  let linha: string[] = [];
  let campo = '';
  let aspas = false;
  for (let i = 0; i < limpo.length; i++) {
    const ch = limpo[i];
    if (aspas) {
      if (ch === '"' && limpo[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) {
      linha.push(campo);
      campo = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && limpo[i + 1] === '\n') i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = '';
    } else campo += ch;
  }
  if (campo || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}
