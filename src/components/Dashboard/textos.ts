import type { Periodicidade } from '../../utils/calculations';

/** Mensagem de gráfico vazio coerente com a periodicidade escolhida. */
export function mensagemSemHistorico(periodicidade: Periodicidade): string {
  return periodicidade === 'diario'
    ? 'Sem snapshots diários. Use Ações → "Snapshot do dia" para registrar o patrimônio de hoje.'
    : 'Sem histórico mensal. Use Ações → "Consolidar mês" para registrar o mês atual.';
}
