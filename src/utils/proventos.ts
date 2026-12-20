import type { CarteiraSchema } from '../types/schema';
import { getMercado } from '../types/schema';
import { getCurrentData, somarMeses } from './dates';

/** Proventos em BRL por mês nos últimos 12 meses (inclui o mês atual), do mais antigo ao mais recente. */
export function proventosPorMes(
  carteira: Pick<CarteiraSchema, 'ativos' | 'proventos'>,
  usdBrlRate: number | null,
  hoje: string = getCurrentData()
): Array<{ data: string; valor: number }> {
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  const meses = Array.from({ length: 12 }, (_, i) => somarMeses(inicioMes, i - 11).slice(0, 7));
  const mercado = new Map(carteira.ativos.map((a) => [a.id, getMercado(a)]));
  const soma = new Map(meses.map((m) => [m, 0]));
  for (const p of carteira.proventos) {
    const m = p.data.slice(0, 7);
    if (!soma.has(m)) continue;
    const cambio = mercado.get(p.ativo_id) === 'US' ? (p.cotacao_usd_brl ?? usdBrlRate ?? 0) : 1;
    soma.set(m, (soma.get(m) ?? 0) + p.valor * cambio);
  }
  return meses.map((m) => ({ data: m, valor: soma.get(m) ?? 0 }));
}
