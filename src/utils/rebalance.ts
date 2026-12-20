import type { AlocacaoClasse } from './calculations';

export interface SugestaoAporte {
  id: string;
  nome: string;
  valorAtual: number;
  percentualAtual: number;
  meta: number;
  valorAlvo: number;
  sugestao: number;
  percentualFinal: number;
}

export function somaMetas(alocacao: Pick<AlocacaoClasse, 'meta'>[]): number {
  return alocacao.reduce((acc, a) => acc + (a.meta ?? 0), 0);
}

/**
 * Distribui um aporte entre as classes com meta, priorizando as que estão abaixo do alvo.
 * Se o aporte cobre todas as defasagens, o excedente é repartido proporcionalmente às metas.
 * Nunca sugere vendas.
 */
export function sugerirAporte(alocacao: AlocacaoClasse[], aporte: number): SugestaoAporte[] {
  const comMeta = alocacao.filter((a) => (a.meta ?? 0) > 0);
  const totalMetas = somaMetas(comMeta);
  if (comMeta.length === 0 || totalMetas <= 0) return [];

  const totalAtual = alocacao.reduce((acc, a) => acc + a.valor, 0);
  const totalFinal = totalAtual + Math.max(aporte, 0);

  const linhas = comMeta.map((a) => {
    const metaNormalizada = ((a.meta ?? 0) / totalMetas) * 100;
    const valorAlvo = (totalFinal * metaNormalizada) / 100;
    return { a, metaNormalizada, valorAlvo, deficit: Math.max(0, valorAlvo - a.valor) };
  });

  const somaDeficits = linhas.reduce((acc, l) => acc + l.deficit, 0);
  const valorAporte = Math.max(aporte, 0);

  return linhas.map(({ a, metaNormalizada, valorAlvo, deficit }) => {
    let sugestao: number;
    if (somaDeficits === 0) sugestao = (valorAporte * metaNormalizada) / 100;
    else if (somaDeficits <= valorAporte) {
      const sobra = valorAporte - somaDeficits;
      sugestao = deficit + (sobra * metaNormalizada) / 100;
    } else sugestao = (valorAporte * deficit) / somaDeficits;

    return {
      id: a.id,
      nome: a.nome,
      valorAtual: a.valor,
      percentualAtual: a.percentual,
      meta: metaNormalizada,
      valorAlvo,
      sugestao,
      percentualFinal: totalFinal > 0 ? ((a.valor + sugestao) / totalFinal) * 100 : 0,
    };
  });
}
