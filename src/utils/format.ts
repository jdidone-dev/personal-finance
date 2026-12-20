import type { Moeda } from '../types/schema';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const brlCompact = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  compactDisplay: 'short',
  style: 'currency',
  currency: 'BRL',
});
const usdCompact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  compactDisplay: 'short',
  style: 'currency',
  currency: 'USD',
});

export function formatCurrency(value: number): string {
  return brl.format(value);
}

export function formatUSD(value: number): string {
  return usd.format(value);
}

export function formatMoeda(value: number, moeda: Moeda = 'BRL'): string {
  return moeda === 'USD' ? formatUSD(value) : formatCurrency(value);
}

export function formatMoedaCompacta(value: number, moeda: Moeda = 'BRL'): string {
  return moeda === 'USD' ? usdCompact.format(value) : brlCompact.format(value);
}

/** Percentual com sinal, no padrão pt-BR (ex.: "+12,34%"). Recebe o valor já em %. */
export function formatPercent(value: number, decimals = 2): string {
  return `${value >= 0 ? '+' : ''}${formatNumber(value, decimals)}%`;
}

export function formatNumber(value: number, decimals = 2): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Quantidade com até 8 casas, sem zeros à direita (ex.: 0,00012345 BTC; 100 ações). */
export function formatQuantidade(value: number): string {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 8 }).format(value);
}

/** "YYYY-MM-DD" → "DD/MM/YYYY"; "YYYY-MM" → "MM/YYYY". */
export function formatDataISO(data: string): string {
  const [y, m, d] = data.split('-');
  if (d) return `${d}/${m}/${y}`;
  if (m) return `${m}/${y}`;
  return data;
}

export function formatDataHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Tempo relativo curto: "agora", "há 5 min", "há 3 h", "há 2 dias". */
export function formatTempoRelativo(iso: string, agora: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.round((agora.getTime() - t) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/**
 * Converte texto digitado em número aceitando formatos BR e US:
 * "1.234,56" → 1234.56; "1234.56" → 1234.56; "0,5" → 0.5. Retorna NaN se inválido.
 */
export function parseNumero(texto: string): number {
  const s = texto
    .trim()
    .replace(/\s/g, '')
    .replace(/^R\$|^US\$|^\$/i, '');
  if (!s) return NaN;
  let normalizado = s;
  if (s.includes(',') && s.includes('.')) {
    // O separador que aparece por último é o decimal.
    normalizado =
      s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    normalizado = s.replace(',', '.');
  }
  if (!/^-?\d*\.?\d+$/.test(normalizado) && !/^-?\d+\.?$/.test(normalizado)) return NaN;
  return parseFloat(normalizado);
}

/** Valor numérico para preencher um campo de formulário (vírgula decimal; 0/indefinido → vazio). */
export function numeroParaTexto(n: number | undefined | null): string {
  return n ? String(n).replace('.', ',') : '';
}
