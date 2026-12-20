import type { CarteiraSchema, Mercado } from '../types/schema';
import { getMercado } from '../types/schema';
import type { Periodicidade, PontoSerie } from './calculations';
import { getSerieGeral } from './calculations';
import { fimDoMes } from './dates';
import { fluxoTransacao } from './transactions';

export interface PeriodoRetorno {
  inicio: string; // data ISO do snapshot inicial
  fim: string; // data ISO do snapshot final
  valorInicial: number;
  valorFinal: number;
  fluxo: number; // aportes líquidos (compras/aportes − vendas/resgates), BRL
  proventos: number; // BRL
  retorno: number | null; // fração (0.01 = 1%); null quando não calculável
}

export interface ResultadoRentabilidade {
  periodos: PeriodoRetorno[];
  /** Rentabilidade acumulada ponderada pelo tempo (TWR), fração. */
  acumulado: number;
  /** Série acumulada por data (fração), começando em 0 no primeiro snapshot. */
  serie: Array<{ data: string; acumulado: number }>;
}

/** Converte a chave do histórico em data ISO (mensal → último dia do mês). */
export function dataDoPonto(ponto: PontoSerie, periodicidade: Periodicidade): string {
  return periodicidade === 'mensal' ? fimDoMes(ponto.data) : ponto.data;
}

function paraBRL(
  valor: number,
  mercado: Mercado,
  cotacaoOperacao: number | undefined,
  cotacaoReferencia: number | null
): number {
  if (mercado !== 'US') return valor;
  const cotacao = cotacaoOperacao ?? cotacaoReferencia;
  return cotacao ? valor * cotacao : 0;
}

/**
 * Rentabilidade pelo método de Dietz modificado em cada intervalo entre snapshots,
 * encadeada (time-weighted return). Fluxos vêm das transações; proventos contam como renda.
 * Edições manuais de posição não são fluxos e aparecem como ganho/perda.
 */
export function calcularRentabilidade(
  carteira: CarteiraSchema,
  periodicidade: Periodicidade,
  usdBrlRate: number | null
): ResultadoRentabilidade {
  const pontos = getSerieGeral(carteira, periodicidade);
  const mercadoPorAtivo = new Map(carteira.ativos.map((a) => [a.id, getMercado(a)]));
  const periodos: PeriodoRetorno[] = [];
  const serie: ResultadoRentabilidade['serie'] = [];
  let fator = 1;

  if (pontos.length > 0) serie.push({ data: dataDoPonto(pontos[0], periodicidade), acumulado: 0 });

  for (let i = 1; i < pontos.length; i++) {
    const inicio = dataDoPonto(pontos[i - 1], periodicidade);
    const fim = dataDoPonto(pontos[i], periodicidade);
    const dentro = (data: string) => data > inicio && data <= fim;

    const fluxo = carteira.transacoes
      .filter((t) => dentro(t.data))
      .reduce(
        (acc, t) =>
          acc + paraBRL(fluxoTransacao(t), mercadoPorAtivo.get(t.ativo_id) ?? 'BR', t.cotacao_usd_brl, usdBrlRate),
        0
      );
    const proventos = carteira.proventos
      .filter((p) => dentro(p.data))
      .reduce(
        (acc, p) => acc + paraBRL(p.valor, mercadoPorAtivo.get(p.ativo_id) ?? 'BR', p.cotacao_usd_brl, usdBrlRate),
        0
      );

    const v0 = pontos[i - 1].valor;
    const v1 = pontos[i].valor;
    const denominador = v0 + fluxo / 2;
    const retorno = denominador > 0 ? (v1 - v0 - fluxo + proventos) / denominador : null;
    if (retorno !== null) fator *= 1 + retorno;

    periodos.push({ inicio, fim, valorInicial: v0, valorFinal: v1, fluxo, proventos, retorno });
    serie.push({ data: fim, acumulado: fator - 1 });
  }

  return { periodos, acumulado: fator - 1, serie };
}
