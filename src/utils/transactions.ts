import type { CarteiraSchema, Posicao, PosicaoAnterior, TipoTransacao, Transacao } from '../types/schema';
import { getMercado, getModoClasse } from '../types/schema';

const EPS = 1e-9;

export interface NovaTransacao {
  data: string;
  tipo: TipoTransacao;
  ativo_id: string;
  corretora_id: string;
  quantidade: number; // aporte/resgate: ignorado (usa 1)
  preco: number; // aporte/resgate: valor movimentado
  taxas: number;
  cotacao_usd_brl?: number;
  observacao?: string;
}

export class TransacaoInvalidaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransacaoInvalidaError';
  }
}

export interface ResultadoSimulacao {
  posicaoNova: Posicao | null; // null = posição zerada (removida)
  lucroRealizado?: number;
  lucroRealizadoBRL?: number;
  avisos: string[];
}

function snapshot(p: Posicao): PosicaoAnterior {
  return {
    quantidade: p.quantidade,
    preco_medio: p.preco_medio,
    preco_atual_cache: p.preco_atual_cache,
    ...(p.cotacao_media_usd_brl !== undefined && { cotacao_media_usd_brl: p.cotacao_media_usd_brl }),
  };
}

export function tiposPermitidos(isValorMode: boolean): TipoTransacao[] {
  return isValorMode ? ['aporte', 'resgate'] : ['compra', 'venda'];
}

/** Calcula o efeito de uma transação sobre a posição, sem alterar a carteira. */
export function simularTransacao(carteira: CarteiraSchema, t: NovaTransacao): ResultadoSimulacao {
  const ativo = carteira.ativos.find((a) => a.id === t.ativo_id);
  if (!ativo) throw new TransacaoInvalidaError('Ativo não encontrado.');
  if (!carteira.corretoras.some((c) => c.id === t.corretora_id)) {
    throw new TransacaoInvalidaError('Corretora não encontrada.');
  }
  const classe = carteira.classes_ativos.find((cl) => cl.id === ativo.classe_id);
  const isValorMode = getModoClasse(classe) === 'valor';
  const isUS = getMercado(ativo) === 'US';

  if (!tiposPermitidos(isValorMode).includes(t.tipo)) {
    throw new TransacaoInvalidaError(
      isValorMode
        ? 'Ativos registrados por valor aceitam apenas aportes e resgates.'
        : 'Ativos registrados por quantidade aceitam apenas compras e vendas.'
    );
  }
  if (!(t.preco > 0)) throw new TransacaoInvalidaError('Informe um preço/valor maior que zero.');
  if (t.taxas < 0) throw new TransacaoInvalidaError('Taxas não podem ser negativas.');
  if (!isValorMode && !(t.quantidade > 0)) {
    throw new TransacaoInvalidaError('Informe uma quantidade maior que zero.');
  }
  if (isUS && t.cotacao_usd_brl !== undefined && !(t.cotacao_usd_brl > 0)) {
    throw new TransacaoInvalidaError('Cotação USD/BRL inválida.');
  }

  const atual = carteira.posicoes.find((p) => p.ativo_id === t.ativo_id && p.corretora_id === t.corretora_id);
  const avisos: string[] = [];
  const base: Posicao = atual ?? {
    ativo_id: t.ativo_id,
    corretora_id: t.corretora_id,
    quantidade: isValorMode ? 1 : 0,
    preco_medio: 0,
    preco_atual_cache: 0,
  };

  // ── Modo valor: aporte / resgate ──
  if (isValorMode) {
    const valor = t.preco;
    const saldo = atual ? base.preco_atual_cache : 0;
    const aplicadoConhecido = !atual || base.preco_medio > 0 || saldo === 0;
    if (t.tipo === 'aporte') {
      if (!aplicadoConhecido) {
        avisos.push('Valor aplicado anterior desconhecido; edite a posição para informá-lo.');
      }
      return {
        posicaoNova: {
          ...base,
          quantidade: 1,
          preco_atual_cache: saldo + valor,
          preco_medio: aplicadoConhecido ? base.preco_medio + valor + t.taxas : 0,
        },
        avisos,
      };
    }
    // resgate
    if (!atual || valor > saldo + EPS) {
      throw new TransacaoInvalidaError('Resgate maior que o saldo da posição.');
    }
    const fracao = saldo > 0 ? valor / saldo : 1;
    const aplicadoResgatado = base.preco_medio * fracao;
    const lucroRealizado = base.preco_medio > 0 ? valor - aplicadoResgatado - t.taxas : undefined;
    const novoSaldo = saldo - valor;
    return {
      posicaoNova:
        novoSaldo <= EPS
          ? null
          : { ...base, preco_atual_cache: novoSaldo, preco_medio: base.preco_medio - aplicadoResgatado },
      lucroRealizado,
      lucroRealizadoBRL:
        isUS && lucroRealizado !== undefined && t.cotacao_usd_brl && base.cotacao_media_usd_brl
          ? valor * t.cotacao_usd_brl - aplicadoResgatado * base.cotacao_media_usd_brl - t.taxas * t.cotacao_usd_brl
          : undefined,
      avisos,
    };
  }

  // ── Modo quantidade: compra / venda ──
  const qtdAnterior = atual ? base.quantidade : 0;
  const pmAnterior = base.preco_medio;
  const custoAnteriorConhecido = qtdAnterior <= EPS || pmAnterior > 0;

  if (t.tipo === 'compra') {
    const custoCompra = t.quantidade * t.preco + t.taxas;
    const novaQtd = qtdAnterior + t.quantidade;
    let novoPM = 0;
    if (custoAnteriorConhecido) {
      novoPM = (qtdAnterior * pmAnterior + custoCompra) / novaQtd;
    } else {
      avisos.push('Preço médio anterior desconhecido; edite a posição para informá-lo.');
    }

    let cambioMedio = base.cotacao_media_usd_brl;
    if (isUS) {
      if (t.cotacao_usd_brl) {
        const custoUSDAnterior = qtdAnterior * pmAnterior;
        if (qtdAnterior <= EPS) cambioMedio = t.cotacao_usd_brl;
        else if (cambioMedio !== undefined && custoUSDAnterior > 0) {
          cambioMedio =
            (custoUSDAnterior * cambioMedio + custoCompra * t.cotacao_usd_brl) / (custoUSDAnterior + custoCompra);
        } else {
          cambioMedio = undefined;
        }
      } else if (qtdAnterior > EPS) {
        cambioMedio = undefined;
      }
    }

    const nova: Posicao = {
      ...base,
      quantidade: novaQtd,
      preco_medio: novoPM,
      preco_atual_cache: base.preco_atual_cache > 0 ? base.preco_atual_cache : t.preco,
    };
    if (cambioMedio !== undefined) nova.cotacao_media_usd_brl = cambioMedio;
    else delete nova.cotacao_media_usd_brl;
    return { posicaoNova: nova, avisos };
  }

  // venda
  if (t.quantidade > qtdAnterior + EPS) {
    throw new TransacaoInvalidaError(
      `Quantidade vendida maior que a posição (${qtdAnterior.toLocaleString('pt-BR')}).`
    );
  }
  const lucroRealizado = pmAnterior > 0 ? t.quantidade * (t.preco - pmAnterior) - t.taxas : undefined;
  if (lucroRealizado === undefined) {
    avisos.push('Preço médio desconhecido: o lucro desta venda não será calculado.');
  }
  const lucroRealizadoBRL =
    isUS && pmAnterior > 0 && t.cotacao_usd_brl && base.cotacao_media_usd_brl
      ? t.quantidade * t.preco * t.cotacao_usd_brl -
        t.quantidade * pmAnterior * base.cotacao_media_usd_brl -
        t.taxas * t.cotacao_usd_brl
      : undefined;
  const novaQtd = qtdAnterior - t.quantidade;
  return {
    posicaoNova: novaQtd <= EPS ? null : { ...base, quantidade: novaQtd },
    lucroRealizado,
    lucroRealizadoBRL,
    avisos,
  };
}

/** Aplica a transação: atualiza a posição e registra o lançamento (com o estado anterior). */
export function aplicarTransacao(carteira: CarteiraSchema, t: NovaTransacao, id: string): CarteiraSchema {
  const sim = simularTransacao(carteira, t);
  const atual = carteira.posicoes.find((p) => p.ativo_id === t.ativo_id && p.corretora_id === t.corretora_id);

  const transacao: Transacao = {
    id,
    data: t.data,
    tipo: t.tipo,
    ativo_id: t.ativo_id,
    corretora_id: t.corretora_id,
    quantidade: t.tipo === 'aporte' || t.tipo === 'resgate' ? 1 : t.quantidade,
    preco: t.preco,
    taxas: t.taxas,
    posicao_anterior: atual ? snapshot(atual) : null,
  };
  if (t.cotacao_usd_brl !== undefined) transacao.cotacao_usd_brl = t.cotacao_usd_brl;
  if (sim.lucroRealizado !== undefined) transacao.lucro_realizado = sim.lucroRealizado;
  if (sim.lucroRealizadoBRL !== undefined) transacao.lucro_realizado_brl = sim.lucroRealizadoBRL;
  if (t.observacao?.trim()) transacao.observacao = t.observacao.trim();

  let posicoes: Posicao[];
  if (sim.posicaoNova === null) {
    posicoes = carteira.posicoes.filter((p) => p !== atual);
  } else if (atual) {
    posicoes = carteira.posicoes.map((p) => (p === atual ? sim.posicaoNova! : p));
  } else {
    posicoes = [...carteira.posicoes, sim.posicaoNova];
  }

  return { ...carteira, posicoes, transacoes: [...carteira.transacoes, transacao] };
}

/** Só a transação lançada por último em cada par ativo/corretora pode ser estornada. */
export function podeEstornar(carteira: CarteiraSchema, transacaoId: string): boolean {
  const t = carteira.transacoes.find((x) => x.id === transacaoId);
  if (!t) return false;
  for (let i = carteira.transacoes.length - 1; i >= 0; i--) {
    const x = carteira.transacoes[i];
    if (x.ativo_id === t.ativo_id && x.corretora_id === t.corretora_id) return x.id === t.id;
  }
  return false;
}

/** Remove a transação e restaura a posição ao estado anterior ao lançamento. */
export function estornarTransacao(carteira: CarteiraSchema, transacaoId: string): CarteiraSchema {
  if (!podeEstornar(carteira, transacaoId)) {
    throw new TransacaoInvalidaError(
      'Apenas a última transação lançada para este ativo nesta corretora pode ser estornada.'
    );
  }
  const t = carteira.transacoes.find((x) => x.id === transacaoId)!;
  const atual = carteira.posicoes.find((p) => p.ativo_id === t.ativo_id && p.corretora_id === t.corretora_id);

  let posicoes = carteira.posicoes.filter((p) => p !== atual);
  if (t.posicao_anterior) {
    const restaurada: Posicao = {
      ...(atual ?? { ativo_id: t.ativo_id, corretora_id: t.corretora_id }),
      quantidade: t.posicao_anterior.quantidade,
      preco_medio: t.posicao_anterior.preco_medio,
      preco_atual_cache: atual?.preco_atual_cache ?? t.posicao_anterior.preco_atual_cache,
    };
    // Modo valor: o saldo faz parte do estado da transação, então é restaurado também.
    const ativo = carteira.ativos.find((a) => a.id === t.ativo_id);
    const classe = carteira.classes_ativos.find((cl) => cl.id === ativo?.classe_id);
    if (getModoClasse(classe) === 'valor') restaurada.preco_atual_cache = t.posicao_anterior.preco_atual_cache;
    if (t.posicao_anterior.cotacao_media_usd_brl !== undefined) {
      restaurada.cotacao_media_usd_brl = t.posicao_anterior.cotacao_media_usd_brl;
    } else {
      delete restaurada.cotacao_media_usd_brl;
    }
    posicoes = atual ? carteira.posicoes.map((p) => (p === atual ? restaurada : p)) : [...posicoes, restaurada];
  }

  return {
    ...carteira,
    posicoes,
    transacoes: carteira.transacoes.filter((x) => x.id !== transacaoId),
  };
}

/** Valor financeiro bruto da transação (moeda do ativo). */
export function valorTransacao(t: Pick<Transacao, 'quantidade' | 'preco'>): number {
  return t.quantidade * t.preco;
}

/**
 * Fluxo de caixa líquido para a carteira (moeda do ativo): positivo = dinheiro entrando
 * (compra/aporte, incluindo taxas), negativo = saindo (venda/resgate, descontadas taxas).
 */
export function fluxoTransacao(t: Transacao): number {
  const bruto = valorTransacao(t);
  return t.tipo === 'compra' || t.tipo === 'aporte' ? bruto + t.taxas : -(bruto - t.taxas);
}
