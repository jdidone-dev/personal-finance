export type TipoAtualizacao = 'automatica' | 'manual';

/** Mercado define a moeda do ativo: BR = BRL, US = USD. Independe da fonte de cotação. */
export type Mercado = 'BR' | 'US';

/** Fonte usada na atualização automática de preço. */
export type FonteCotacao = 'brapi' | 'finnhub' | 'coingecko';

export type ModoClasse = 'quantidade' | 'valor';

export type Moeda = 'BRL' | 'USD';

export interface Corretora {
  id: string;
  nome: string;
}

export interface ClasseAtivo {
  id: string;
  nome: string;
  modo?: ModoClasse; // ausente = 'quantidade' (compatibilidade com JSONs antigos)
  meta_percentual?: number; // meta de alocação (0–100)
}

export interface Ativo {
  id: string;
  ticker: string;
  nome: string;
  classe_id: string;
  atualizacao: TipoAtualizacao;
  mercado?: Mercado; // ausente = 'BR' (retrocompatibilidade)
  fonte_cotacao?: FonteCotacao; // ausente = padrão do mercado (BR → brapi, US → finnhub)
  codigo_cotacao?: string; // código na fonte, quando difere do ticker (ex.: id CoinGecko "bitcoin")
}

/**
 * Posição de um ativo numa corretora.
 * - Modo 'quantidade': quantidade × preço; preco_medio = custo unitário (0 = desconhecido).
 * - Modo 'valor': quantidade = 1, preco_atual_cache = saldo atual, preco_medio = valor aplicado (0 = desconhecido).
 * Valores na moeda do ativo (USD para mercado US).
 */
export interface Posicao {
  ativo_id: string;
  corretora_id: string;
  quantidade: number;
  preco_medio: number;
  preco_atual_cache: number;
  preco_atualizado_em?: string; // ISO 8601 da última cotação automática
  cotacao_media_usd_brl?: number; // câmbio médio das compras (apenas ativos US)
}

export interface HistoricoPatrimonial {
  ano_mes: string; // "YYYY-MM"
  corretora_id: string;
  valor_total: number; // em BRL
  cotacao_usd_brl?: number; // câmbio usado na conversão, quando havia ativos US
}

export interface HistoricoDiario {
  data: string; // "YYYY-MM-DD"
  corretora_id: string;
  valor_total: number; // em BRL
  cotacao_usd_brl?: number;
}

export type TipoTransacao = 'compra' | 'venda' | 'aporte' | 'resgate';

export interface PosicaoAnterior {
  quantidade: number;
  preco_medio: number;
  preco_atual_cache: number;
  cotacao_media_usd_brl?: number;
}

/**
 * Lançamento que altera uma posição.
 * compra/venda (modo quantidade): quantidade × preco.
 * aporte/resgate (modo valor): quantidade = 1, preco = valor movimentado.
 */
export interface Transacao {
  id: string;
  data: string; // "YYYY-MM-DD"
  tipo: TipoTransacao;
  ativo_id: string;
  corretora_id: string;
  quantidade: number;
  preco: number; // moeda do ativo
  taxas: number; // moeda do ativo
  cotacao_usd_brl?: number; // ativos US
  lucro_realizado?: number; // vendas/resgates, moeda do ativo
  lucro_realizado_brl?: number; // vendas/resgates de ativos US, convertido pelo câmbio da operação e médio
  posicao_anterior: PosicaoAnterior | null; // estado antes do lançamento (permite estornar)
  observacao?: string;
}

export type TipoProvento = 'dividendo' | 'jcp' | 'rendimento' | 'juros' | 'outro';

export interface Provento {
  id: string;
  data: string; // "YYYY-MM-DD"
  tipo: TipoProvento;
  ativo_id: string;
  corretora_id: string;
  valor: number; // líquido, moeda do ativo
  cotacao_usd_brl?: number;
}

export const VERSAO_SCHEMA = '1.2' as const;

export interface CarteiraSchema {
  versao_schema: string;
  ultima_atualizacao: string;
  corretoras: Corretora[];
  classes_ativos: ClasseAtivo[];
  ativos: Ativo[];
  posicoes: Posicao[];
  historico_patrimonial: HistoricoPatrimonial[];
  historico_diario: HistoricoDiario[];
  transacoes: Transacao[];
  proventos: Provento[];
}

export interface PosicaoEnriquecida {
  posicao: Posicao;
  ativo: Ativo;
  corretora: Corretora;
  classeAtivo: ClasseAtivo | undefined;
  mercado: Mercado;
  moeda: Moeda;
  isValorMode: boolean;
  /** Valor atual na moeda do ativo. */
  valorTotal: number;
  /** Valor atual em BRL; null quando o ativo é US e não há cotação. */
  valorBRL: number | null;
  /** Custo total na moeda do ativo (0 quando desconhecido). */
  custoTotal: number;
  custoConhecido: boolean;
  /** L/P na moeda do ativo; null quando o custo é desconhecido. */
  lucroAbsoluto: number | null;
  lucroPct: number | null;
  /** L/P em BRL (US: usa câmbio médio de compra quando disponível); null se não calculável. */
  lucroBRL: number | null;
}

export function getModoClasse(classe?: ClasseAtivo): ModoClasse {
  return classe?.modo ?? 'quantidade';
}

export function getMercado(ativo?: Pick<Ativo, 'mercado'>): Mercado {
  return ativo?.mercado ?? 'BR';
}

export function getMoeda(ativo?: Pick<Ativo, 'mercado'>): Moeda {
  return getMercado(ativo) === 'US' ? 'USD' : 'BRL';
}

export function getFonteCotacao(ativo: Pick<Ativo, 'mercado' | 'fonte_cotacao'>): FonteCotacao {
  if (ativo.fonte_cotacao) return ativo.fonte_cotacao;
  return getMercado(ativo) === 'US' ? 'finnhub' : 'brapi';
}

export interface FiltrosTabela {
  classeId: string | null;
  corretoraId: string | null;
  busca: string;
}
