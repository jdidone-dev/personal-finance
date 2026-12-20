import type { Ativo, CarteiraSchema, ClasseAtivo, Corretora, Mercado, PosicaoEnriquecida } from '../types/schema';
import { getMercado, getModoClasse } from '../types/schema';

// ─── Conversão de moeda ─────────────────────────────────────────────────────

/** Converte um valor na moeda do mercado para BRL; null quando é USD e não há cotação. */
export function converterParaBRL(valor: number, mercado: Mercado, usdBrlRate: number | null): number | null {
  if (mercado !== 'US') return valor;
  return usdBrlRate === null ? null : valor * usdBrlRate;
}

// ─── Enriquecimento ──────────────────────────────────────────────────────────

export interface IndiceCarteira {
  ativos: Map<string, Ativo>;
  corretoras: Map<string, Corretora>;
  classes: Map<string, ClasseAtivo>;
}

export function indexarCarteira(carteira: CarteiraSchema): IndiceCarteira {
  return {
    ativos: new Map(carteira.ativos.map((a) => [a.id, a])),
    corretoras: new Map(carteira.corretoras.map((c) => [c.id, c])),
    classes: new Map(carteira.classes_ativos.map((cl) => [cl.id, cl])),
  };
}

/**
 * Junta cada posição com ativo, corretora e classe e calcula valores.
 * Posições que apontam para ativo/corretora inexistentes são ignoradas (nunca quebram a UI).
 */
export function enrichPosicoes(carteira: CarteiraSchema, usdBrlRate: number | null = null): PosicaoEnriquecida[] {
  const indice = indexarCarteira(carteira);
  const resultado: PosicaoEnriquecida[] = [];

  for (const posicao of carteira.posicoes) {
    const ativo = indice.ativos.get(posicao.ativo_id);
    const corretora = indice.corretoras.get(posicao.corretora_id);
    if (!ativo || !corretora) continue;

    const classeAtivo = indice.classes.get(ativo.classe_id);
    const isValorMode = getModoClasse(classeAtivo) === 'valor';
    const mercado = getMercado(ativo);

    // Modo 'valor': preco_atual_cache = saldo; preco_medio = valor aplicado.
    const valorTotal = isValorMode ? posicao.preco_atual_cache : posicao.quantidade * posicao.preco_atual_cache;
    const custoTotal = isValorMode ? posicao.preco_medio : posicao.quantidade * posicao.preco_medio;
    const custoConhecido = custoTotal > 0;
    const lucroAbsoluto = custoConhecido ? valorTotal - custoTotal : null;
    const lucroPct = custoConhecido && lucroAbsoluto !== null ? (lucroAbsoluto / custoTotal) * 100 : null;

    let lucroBRL: number | null = null;
    if (lucroAbsoluto !== null) {
      if (mercado !== 'US') {
        lucroBRL = lucroAbsoluto;
      } else if (usdBrlRate !== null) {
        const cambioCusto = posicao.cotacao_media_usd_brl ?? usdBrlRate;
        lucroBRL = valorTotal * usdBrlRate - custoTotal * cambioCusto;
      }
    }

    resultado.push({
      posicao,
      ativo,
      corretora,
      classeAtivo,
      mercado,
      moeda: mercado === 'US' ? 'USD' : 'BRL',
      isValorMode,
      valorTotal,
      valorBRL: converterParaBRL(valorTotal, mercado, usdBrlRate),
      custoTotal,
      custoConhecido,
      lucroAbsoluto,
      lucroPct,
      lucroBRL,
    });
  }

  return resultado;
}

// ─── Resumo da carteira (calculado uma vez por render) ───────────────────────

export interface ResumoCorretora {
  corretoraId: string;
  valorUSD: number; // soma de posições US em dólar
  valorBRL: number; // soma de posições BR em real
  totalBRL: number | null; // valorBRL + valorUSD convertido; null se há USD sem cotação
  hasUSAssets: boolean;
}

export interface AlocacaoClasse {
  id: string;
  nome: string;
  valor: number; // BRL
  percentual: number;
  meta?: number;
}

export interface LucroResumo {
  absoluto: number;
  percentual: number;
  custo: number;
}

export interface ResumoCarteira {
  posicoes: PosicaoEnriquecida[];
  hasUSAssets: boolean;
  /** Patrimônio em BRL. Sem cotação, inclui só posições BR (ver valorUSDNaoConvertido). */
  patrimonioBRL: number;
  /** Soma das posições US quando não há cotação para convertê-las. */
  valorUSDNaoConvertido: number;
  lucroBR: LucroResumo;
  lucroUS: (LucroResumo & { absolutoBRL: number | null }) | null;
  alocacao: AlocacaoClasse[];
  porCorretora: Map<string, ResumoCorretora>;
  posicoesSemCusto: number;
}

function resumirLucro(posicoes: PosicaoEnriquecida[]): LucroResumo {
  const comCusto = posicoes.filter((p) => p.custoConhecido);
  const custo = comCusto.reduce((acc, p) => acc + p.custoTotal, 0);
  const valor = comCusto.reduce((acc, p) => acc + p.valorTotal, 0);
  const absoluto = valor - custo;
  return { absoluto, custo, percentual: custo !== 0 ? (absoluto / custo) * 100 : 0 };
}

export function resumirCarteira(carteira: CarteiraSchema, usdBrlRate: number | null): ResumoCarteira {
  const posicoes = enrichPosicoes(carteira, usdBrlRate);
  const hasUSAssets = posicoes.some((p) => p.mercado === 'US');

  let patrimonioBRL = 0;
  let valorUSDNaoConvertido = 0;
  const porClasse = new Map<string, number>();
  const porCorretora = new Map<string, ResumoCorretora>();

  for (const p of posicoes) {
    if (p.valorBRL === null) valorUSDNaoConvertido += p.valorTotal;
    else {
      patrimonioBRL += p.valorBRL;
      porClasse.set(p.ativo.classe_id, (porClasse.get(p.ativo.classe_id) ?? 0) + p.valorBRL);
    }

    const id = p.corretora.id;
    const entry = porCorretora.get(id) ?? {
      corretoraId: id,
      valorUSD: 0,
      valorBRL: 0,
      totalBRL: 0,
      hasUSAssets: false,
    };
    if (p.mercado === 'US') {
      entry.valorUSD += p.valorTotal;
      entry.hasUSAssets = true;
    } else {
      entry.valorBRL += p.valorTotal;
    }
    entry.totalBRL =
      entry.valorUSD === 0 ? entry.valorBRL : usdBrlRate === null ? null : entry.valorBRL + entry.valorUSD * usdBrlRate;
    porCorretora.set(id, entry);
  }

  const totalClasses = Array.from(porClasse.values()).reduce((a, b) => a + b, 0);
  const alocacao: AlocacaoClasse[] = carteira.classes_ativos
    .filter((cl) => porClasse.has(cl.id) || (cl.meta_percentual ?? 0) > 0)
    .map((cl) => {
      const valor = porClasse.get(cl.id) ?? 0;
      return {
        id: cl.id,
        nome: cl.nome,
        valor,
        percentual: totalClasses !== 0 ? (valor / totalClasses) * 100 : 0,
        meta: cl.meta_percentual,
      };
    });

  const posicoesBR = posicoes.filter((p) => p.mercado !== 'US');
  const posicoesUS = posicoes.filter((p) => p.mercado === 'US');
  const lucroBR = resumirLucro(posicoesBR);

  let lucroUS: ResumoCarteira['lucroUS'] = null;
  if (posicoesUS.length > 0) {
    const base = resumirLucro(posicoesUS);
    const comCusto = posicoesUS.filter((p) => p.custoConhecido);
    const absolutoBRL = usdBrlRate === null ? null : comCusto.reduce((acc, p) => acc + (p.lucroBRL ?? 0), 0);
    lucroUS = { ...base, absolutoBRL };
  }

  return {
    posicoes,
    hasUSAssets,
    patrimonioBRL,
    valorUSDNaoConvertido,
    lucroBR,
    lucroUS,
    alocacao,
    porCorretora,
    posicoesSemCusto: posicoes.filter((p) => !p.custoConhecido).length,
  };
}

/** Patrimônio em BRL por corretora — base dos snapshots de histórico. */
export function agregarPorCorretoraBRL(carteira: CarteiraSchema, usdBrlRate: number | null): Record<string, number> {
  const resultado: Record<string, number> = {};
  for (const p of enrichPosicoes(carteira, usdBrlRate)) {
    if (p.valorBRL === null) {
      throw new Error('Cotação USD/BRL necessária para consolidar posições em dólar.');
    }
    resultado[p.corretora.id] = (resultado[p.corretora.id] ?? 0) + p.valorBRL;
  }
  return resultado;
}

// ─── Séries históricas ───────────────────────────────────────────────────────

export interface PontoSerie {
  data: string; // "YYYY-MM" ou "YYYY-MM-DD"
  valor: number;
}

export type Periodicidade = 'mensal' | 'diario';

function chaveData(h: { ano_mes: string } | { data: string }): string {
  return 'ano_mes' in h ? h.ano_mes : h.data;
}

function registrosHistorico(carteira: CarteiraSchema, periodicidade: Periodicidade) {
  return periodicidade === 'mensal' ? carteira.historico_patrimonial : carteira.historico_diario;
}

/** Série do patrimônio total (soma de todas as corretoras) por data. */
export function getSerieGeral(carteira: CarteiraSchema, periodicidade: Periodicidade): PontoSerie[] {
  const porData = new Map<string, number>();
  for (const h of registrosHistorico(carteira, periodicidade)) {
    const k = chaveData(h);
    porData.set(k, (porData.get(k) ?? 0) + h.valor_total);
  }
  return Array.from(porData.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([data, valor]) => ({ data, valor }));
}

export function getSerieCorretora(
  carteira: CarteiraSchema,
  corretoraId: string,
  periodicidade: Periodicidade
): PontoSerie[] {
  return registrosHistorico(carteira, periodicidade)
    .filter((h) => h.corretora_id === corretoraId)
    .map((h) => ({ data: chaveData(h), valor: h.valor_total }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Série "larga" para gráfico de área empilhada: uma linha por data com o valor de cada corretora.
 */
export function getSeriePorCorretora(
  carteira: CarteiraSchema,
  periodicidade: Periodicidade
): Array<Record<string, number | string>> {
  const porData = new Map<string, Record<string, number | string>>();
  for (const h of registrosHistorico(carteira, periodicidade)) {
    const k = chaveData(h);
    const linha = porData.get(k) ?? { data: k };
    linha[h.corretora_id] = ((linha[h.corretora_id] as number | undefined) ?? 0) + h.valor_total;
    porData.set(k, linha);
  }
  return Array.from(porData.values()).sort((a, b) => String(a.data).localeCompare(String(b.data)));
}
