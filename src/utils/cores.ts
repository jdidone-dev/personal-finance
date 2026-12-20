/**
 * Paleta categórica para fundo escuro (validada para daltonismo no fundo #1e293b).
 * A ordem é o mecanismo de segurança: atribuir sempre na ordem, nunca reciclar cores.
 * Acima de 8 séries, agrupar em "Outros" (OUTROS).
 */
export const SERIES: readonly string[] = [
  '#338ced', // azul
  '#e76624', // laranja
  '#00a888', // água
  '#d28e05', // amarelo
  '#e24d8b', // magenta
  '#0aac23', // verde
  '#9887ef', // violeta
  '#eb6263', // vermelho
];

export const OUTROS = '#64748b';

export const CHART = {
  superficie: '#1e293b',
  grade: '#334155',
  eixo: '#475569',
  textoSecundario: '#94a3b8',
  textoPrimario: '#e2e8f0',
};

/** Cor estável por posição da entidade na lista de origem (ex.: ordem das classes). */
export function corPorIndice(indice: number): string {
  return indice >= 0 && indice < SERIES.length ? SERIES[indice] : OUTROS;
}

/** Cor de cada classe pela sua posição na lista de classes da carteira. */
export function mapaCoresClasses(classes: Array<{ id: string }>): Map<string, string> {
  return new Map(classes.map((cl, i) => [cl.id, corPorIndice(i)]));
}
