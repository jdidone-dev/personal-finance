import type { Ativo, CarteiraSchema, ClasseAtivo, Posicao, TipoProvento } from '../types/schema';
import { getMercado, getModoClasse } from '../types/schema';
import { indexarCarteira } from './calculations';
import { normalizarTexto } from './validation';
import { valorTransacao } from './transactions';

/**
 * Relatórios de apoio à declaração de IR. São estimativas simplificadas:
 * não compensam prejuízos, não separam day trade e assumem que os lançamentos estão completos.
 */

export type CategoriaIR = 'acoes' | 'fii' | 'etf' | 'bdr' | 'cripto' | 'exterior' | 'renda_fixa' | 'outros';

export const NOMES_CATEGORIA: Record<CategoriaIR, string> = {
  acoes: 'Ações (B3)',
  fii: 'FIIs',
  etf: 'ETFs (B3)',
  bdr: 'BDRs',
  cripto: 'Criptomoedas',
  exterior: 'Exterior',
  renda_fixa: 'Renda fixa / fundos',
  outros: 'Outros',
};

/** Limites mensais de vendas com isenção de IR sobre ganho de capital. */
export const LIMITE_ISENCAO: Partial<Record<CategoriaIR, number>> = {
  acoes: 20000,
  cripto: 35000,
};

/** Alíquotas de referência para operações comuns (swing trade). */
export const ALIQUOTA: Record<CategoriaIR, number> = {
  acoes: 0.15,
  fii: 0.2,
  etf: 0.15,
  bdr: 0.15,
  cripto: 0.15,
  exterior: 0.15, // apuração anual (Lei 14.754/2023)
  renda_fixa: 0, // tributada na fonte
  outros: 0.15,
};

export function categorizarAtivo(ativo: Ativo, classe: ClasseAtivo | undefined): CategoriaIR {
  if (getMercado(ativo) === 'US') return 'exterior';
  const nome = normalizarTexto(classe?.nome ?? '');
  const palavras = new Set(nome.split(/[^a-z0-9]+/).filter(Boolean));
  if (palavras.has('fii') || palavras.has('fiis') || nome.includes('imobiliario')) return 'fii';
  if (palavras.has('etf') || palavras.has('etfs')) return 'etf';
  if (palavras.has('bdr') || palavras.has('bdrs')) return 'bdr';
  if (nome.includes('cripto') || nome.includes('crypto')) return 'cripto';
  if (palavras.has('acao') || palavras.has('acoes')) return 'acoes';
  if (getModoClasse(classe) === 'valor' || nome.includes('renda fixa') || nome.includes('tesouro')) {
    return 'renda_fixa';
  }
  return 'outros';
}

// ─── Posição em uma data (desfaz transações posteriores) ─────────────────────

export interface PosicoesEmData {
  posicoes: Posicao[];
  avisos: string[];
}

/**
 * Reconstrói as posições em `dataCorte` desfazendo, do mais recente para o mais antigo,
 * as transações com data posterior. Edições manuais feitas depois da data não são revertidas.
 */
export function posicoesEmData(carteira: CarteiraSchema, dataCorte: string): PosicoesEmData {
  const avisos: string[] = [];
  const mapa = new Map<string, Posicao>(carteira.posicoes.map((p) => [`${p.ativo_id}|${p.corretora_id}`, { ...p }]));

  // Lançamentos fora de ordem cronológica tornam a reconstrução aproximada.
  const ultimaDataPorPar = new Map<string, string>();
  let foraDeOrdem = false;
  for (const t of carteira.transacoes) {
    const chave = `${t.ativo_id}|${t.corretora_id}`;
    const ultima = ultimaDataPorPar.get(chave);
    if (ultima && t.data < ultima) foraDeOrdem = true;
    ultimaDataPorPar.set(chave, t.data);
  }
  if (foraDeOrdem) {
    avisos.push('Há transações lançadas fora de ordem cronológica; a posição na data é aproximada.');
  }

  for (let i = carteira.transacoes.length - 1; i >= 0; i--) {
    const t = carteira.transacoes[i];
    if (t.data <= dataCorte) continue;
    const chave = `${t.ativo_id}|${t.corretora_id}`;
    if (t.posicao_anterior === null) mapa.delete(chave);
    else {
      const atual = mapa.get(chave);
      mapa.set(chave, {
        ...(atual ?? { ativo_id: t.ativo_id, corretora_id: t.corretora_id }),
        ...t.posicao_anterior,
      });
    }
  }

  return { posicoes: Array.from(mapa.values()), avisos };
}

// ─── Bens e direitos ─────────────────────────────────────────────────────────

export interface LinhaBensDireitos {
  ticker: string;
  nome: string;
  classe: string;
  corretora: string;
  categoria: CategoriaIR;
  quantidade: number | null; // null para ativos registrados por valor
  custoOriginal: number | null; // moeda do ativo
  moeda: 'BRL' | 'USD';
  custoBRL: number | null; // null quando desconhecido
  observacao?: string;
}

export function bensEDireitos(
  carteira: CarteiraSchema,
  ano: number
): {
  linhas: LinhaBensDireitos[];
  avisos: string[];
} {
  const { posicoes, avisos } = posicoesEmData(carteira, `${ano}-12-31`);
  const indice = indexarCarteira(carteira);
  const linhas: LinhaBensDireitos[] = [];

  for (const p of posicoes) {
    const ativo = indice.ativos.get(p.ativo_id);
    const corretora = indice.corretoras.get(p.corretora_id);
    if (!ativo || !corretora) continue;
    const classe = indice.classes.get(ativo.classe_id);
    const isValor = getModoClasse(classe) === 'valor';
    const isUS = getMercado(ativo) === 'US';
    const custo = isValor ? p.preco_medio : p.quantidade * p.preco_medio;
    const custoConhecido = custo > 0;

    let custoBRL: number | null = null;
    let observacao: string | undefined;
    if (!custoConhecido) {
      observacao = isValor ? 'Valor aplicado não informado' : 'Preço médio não informado';
    } else if (!isUS) {
      custoBRL = custo;
    } else if (p.cotacao_media_usd_brl) {
      custoBRL = custo * p.cotacao_media_usd_brl;
    } else {
      observacao = 'Câmbio médio de compra não informado';
    }

    linhas.push({
      ticker: ativo.ticker,
      nome: ativo.nome,
      classe: classe?.nome ?? '—',
      corretora: corretora.nome,
      categoria: categorizarAtivo(ativo, classe),
      quantidade: isValor ? null : p.quantidade,
      custoOriginal: custoConhecido ? custo : null,
      moeda: isUS ? 'USD' : 'BRL',
      custoBRL,
      observacao,
    });
  }

  linhas.sort((a, b) => a.classe.localeCompare(b.classe) || a.ticker.localeCompare(b.ticker));
  return { linhas, avisos };
}

// ─── Vendas e ganho de capital por mês ───────────────────────────────────────

export interface ApuracaoMensal {
  mes: string; // "YYYY-MM"
  categoria: CategoriaIR;
  totalVendido: number; // BRL
  lucro: number; // BRL (pode ser negativo)
  lucroDesconhecido: number; // nº de vendas sem preço médio
  isento: boolean;
  impostoEstimado: number;
}

export function apuracaoVendas(carteira: CarteiraSchema, ano: number, usdBrlRate: number | null): ApuracaoMensal[] {
  const indice = indexarCarteira(carteira);
  const grupos = new Map<string, ApuracaoMensal>();

  for (const t of carteira.transacoes) {
    if ((t.tipo !== 'venda' && t.tipo !== 'resgate') || !t.data.startsWith(`${ano}-`)) continue;
    const ativo = indice.ativos.get(t.ativo_id);
    if (!ativo) continue;
    const categoria = categorizarAtivo(ativo, indice.classes.get(ativo.classe_id));
    const isUS = getMercado(ativo) === 'US';
    const cambio = isUS ? (t.cotacao_usd_brl ?? usdBrlRate ?? 0) : 1;
    const mes = t.data.slice(0, 7);
    const chave = `${mes}|${categoria}`;
    const g = grupos.get(chave) ?? {
      mes,
      categoria,
      totalVendido: 0,
      lucro: 0,
      lucroDesconhecido: 0,
      isento: false,
      impostoEstimado: 0,
    };
    g.totalVendido += valorTransacao(t) * cambio;
    if (isUS && t.lucro_realizado_brl !== undefined) g.lucro += t.lucro_realizado_brl;
    else if (t.lucro_realizado !== undefined) g.lucro += t.lucro_realizado * cambio;
    else g.lucroDesconhecido++;
    grupos.set(chave, g);
  }

  const resultado = Array.from(grupos.values());
  for (const g of resultado) {
    const limite = LIMITE_ISENCAO[g.categoria];
    g.isento = g.categoria === 'renda_fixa' || (limite !== undefined && g.totalVendido <= limite);
    // Exterior é apurado no ajuste anual; aqui fica só informativo.
    const tributavel = !g.isento && g.categoria !== 'exterior' && g.lucro > 0;
    g.impostoEstimado = tributavel ? g.lucro * ALIQUOTA[g.categoria] : 0;
  }
  return resultado.sort((a, b) => a.mes.localeCompare(b.mes) || a.categoria.localeCompare(b.categoria));
}

/** Ganho líquido anual com ativos no exterior (base para o ajuste anual). */
export function resumoExterior(apuracao: ApuracaoMensal[]): { lucro: number; imposto: number } {
  const lucro = apuracao.filter((g) => g.categoria === 'exterior').reduce((acc, g) => acc + g.lucro, 0);
  return { lucro, imposto: lucro > 0 ? lucro * ALIQUOTA.exterior : 0 };
}

// ─── Proventos ──────────────────────────────────────────────────────────────

export const NOMES_PROVENTO: Record<TipoProvento, string> = {
  dividendo: 'Dividendos',
  jcp: 'Juros sobre capital próprio',
  rendimento: 'Rendimentos (FIIs)',
  juros: 'Juros / cupons',
  outro: 'Outros',
};

export const LINHA_IR_PROVENTO: Record<TipoProvento, string> = {
  dividendo: 'Rendimentos isentos — 09',
  jcp: 'Tributação exclusiva — 10',
  rendimento: 'Rendimentos isentos — 99 (FII)',
  juros: 'Conforme informe da instituição',
  outro: 'Conforme informe da instituição',
};

export interface ProventoAgrupado {
  tipo: TipoProvento;
  ticker: string;
  nome: string;
  corretora: string;
  totalBRL: number;
  exterior: boolean;
}

export function proventosDoAno(carteira: CarteiraSchema, ano: number, usdBrlRate: number | null): ProventoAgrupado[] {
  const indice = indexarCarteira(carteira);
  const grupos = new Map<string, ProventoAgrupado>();
  for (const p of carteira.proventos) {
    if (!p.data.startsWith(`${ano}-`)) continue;
    const ativo = indice.ativos.get(p.ativo_id);
    const corretora = indice.corretoras.get(p.corretora_id);
    if (!ativo || !corretora) continue;
    const isUS = getMercado(ativo) === 'US';
    const cambio = isUS ? (p.cotacao_usd_brl ?? usdBrlRate ?? 0) : 1;
    const chave = `${p.tipo}|${p.ativo_id}|${p.corretora_id}`;
    const g = grupos.get(chave) ?? {
      tipo: p.tipo,
      ticker: ativo.ticker,
      nome: ativo.nome,
      corretora: corretora.nome,
      totalBRL: 0,
      exterior: isUS,
    };
    g.totalBRL += p.valor * cambio;
    grupos.set(chave, g);
  }
  return Array.from(grupos.values()).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.ticker.localeCompare(b.ticker));
}
