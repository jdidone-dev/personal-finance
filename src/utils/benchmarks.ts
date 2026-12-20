import { parseISODate, toISODate } from './dates';

/**
 * Benchmarks para comparar a rentabilidade da carteira.
 * - CDI: API SGS do Banco Central (série 12, taxa diária em %).
 * - Ibovespa: BRAPI (histórico do índice ^BVSP); pode exigir token conforme o plano.
 * Ambas são chamadas diretamente do navegador e falham de forma isolada.
 */

export interface TaxaDiaria {
  data: string; // ISO
  taxa: number; // % ao dia
}

function paraDataBCB(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function deDataBCB(br: string): string {
  const [d, m, y] = br.split('/');
  return `${y}-${m}-${d}`;
}

export async function fetchCDI(inicio: string, fim: string): Promise<TaxaDiaria[]> {
  const url = new URL('https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados');
  url.searchParams.set('formato', 'json');
  url.searchParams.set('dataInicial', paraDataBCB(inicio));
  url.searchParams.set('dataFinal', paraDataBCB(fim));
  const response = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Banco Central: HTTP ${response.status}`);
  const dados = (await response.json()) as Array<{ data: string; valor: string }>;
  if (!Array.isArray(dados)) throw new Error('Banco Central: resposta inesperada');
  return dados
    .map((d) => ({ data: deDataBCB(d.data), taxa: parseFloat(d.valor) }))
    .filter((d) => Number.isFinite(d.taxa));
}

/** Acumulado do CDI (fração) em cada data de `datas`, a partir da primeira. */
export function acumularCDI(taxas: TaxaDiaria[], datas: string[]): number[] {
  if (datas.length === 0) return [];
  const ordenadas = [...taxas].sort((a, b) => a.data.localeCompare(b.data));
  const resultado: number[] = [];
  let fator = 1;
  let j = 0;
  // A taxa do dia d remunera de d para d+1; considera dias em (datas[0], data].
  while (j < ordenadas.length && ordenadas[j].data <= datas[0]) j++;
  for (const data of datas) {
    while (j < ordenadas.length && ordenadas[j].data <= data) {
      fator *= 1 + ordenadas[j].taxa / 100;
      j++;
    }
    resultado.push(fator - 1);
  }
  resultado[0] = 0;
  return resultado;
}

export interface PrecoHistorico {
  data: string;
  fechamento: number;
}

function rangeBrapi(inicio: string): string {
  const dias = (Date.now() - parseISODate(inicio).getTime()) / 86400000;
  if (dias <= 30) return '1mo';
  if (dias <= 90) return '3mo';
  if (dias <= 180) return '6mo';
  if (dias <= 365) return '1y';
  if (dias <= 730) return '2y';
  if (dias <= 1825) return '5y';
  return '10y';
}

export async function fetchIbovespa(inicio: string, token?: string): Promise<PrecoHistorico[]> {
  const url = new URL('https://brapi.dev/api/quote/%5EBVSP');
  url.searchParams.set('range', rangeBrapi(inicio));
  url.searchParams.set('interval', '1d');
  if (token) url.searchParams.set('token', token);
  const response = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`BRAPI (Ibovespa): HTTP ${response.status}`);
  const json = (await response.json()) as {
    results?: Array<{ historicalDataPrice?: Array<{ date: number; close: number | null }> }>;
  };
  const historico = json.results?.[0]?.historicalDataPrice;
  if (!Array.isArray(historico) || historico.length === 0) {
    throw new Error('BRAPI (Ibovespa): histórico indisponível no seu plano');
  }
  return historico
    .filter((h) => typeof h.close === 'number')
    .map((h) => ({ data: toISODate(new Date(h.date * 1000)), fechamento: h.close as number }));
}

/** Variação acumulada (fração) do índice em cada data, usando o último fechamento disponível. */
export function acumularIndice(precos: PrecoHistorico[], datas: string[]): Array<number | null> {
  const ordenados = [...precos].sort((a, b) => a.data.localeCompare(b.data));
  const fechamentoEm = (data: string): number | null => {
    let valor: number | null = null;
    for (const p of ordenados) {
      if (p.data > data) break;
      valor = p.fechamento;
    }
    return valor;
  };
  const base = datas.length > 0 ? fechamentoEm(datas[0]) : null;
  return datas.map((d) => {
    const f = fechamentoEm(d);
    return base && f ? f / base - 1 : null;
  });
}
