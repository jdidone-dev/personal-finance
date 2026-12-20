import { z } from 'zod';
import type { CarteiraSchema, ClasseAtivo, ModoClasse } from '../types/schema';
import { VERSAO_SCHEMA } from '../types/schema';

// ─── Schemas (objetos "loose" preservam campos desconhecidos de versões futuras) ──

const numero = z.number().refine(Number.isFinite, 'deve ser um número finito');
const numeroOpcional = numero.optional();
const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data deve estar no formato AAAA-MM-DD');

const corretoraSchema = z.looseObject({ id: z.string().min(1), nome: z.string() });

const classeSchema = z.looseObject({
  id: z.string().min(1),
  nome: z.string(),
  modo: z.enum(['quantidade', 'valor']).optional(),
  meta_percentual: numeroOpcional,
});

const ativoSchema = z.looseObject({
  id: z.string().min(1),
  ticker: z.string(),
  nome: z.string(),
  classe_id: z.string(),
  atualizacao: z.enum(['automatica', 'manual']),
  mercado: z.enum(['BR', 'US']).optional(),
  fonte_cotacao: z.enum(['brapi', 'finnhub', 'coingecko']).optional(),
  codigo_cotacao: z.string().optional(),
});

const posicaoSchema = z.looseObject({
  ativo_id: z.string(),
  corretora_id: z.string(),
  quantidade: numero,
  preco_medio: numero,
  preco_atual_cache: numero,
  preco_atualizado_em: z.string().optional(),
  cotacao_media_usd_brl: numeroOpcional,
});

const historicoMensalSchema = z.looseObject({
  ano_mes: z.string().regex(/^\d{4}-\d{2}$/, 'mês deve estar no formato AAAA-MM'),
  corretora_id: z.string(),
  valor_total: numero,
  cotacao_usd_brl: numeroOpcional,
});

const historicoDiarioSchema = z.looseObject({
  data: dataISO,
  corretora_id: z.string(),
  valor_total: numero,
  cotacao_usd_brl: numeroOpcional,
});

const posicaoAnteriorSchema = z.looseObject({
  quantidade: numero,
  preco_medio: numero,
  preco_atual_cache: numero,
  cotacao_media_usd_brl: numeroOpcional,
});

const transacaoSchema = z.looseObject({
  id: z.string().min(1),
  data: dataISO,
  tipo: z.enum(['compra', 'venda', 'aporte', 'resgate']),
  ativo_id: z.string(),
  corretora_id: z.string(),
  quantidade: numero,
  preco: numero,
  taxas: numero.default(0),
  cotacao_usd_brl: numeroOpcional,
  lucro_realizado: numeroOpcional,
  lucro_realizado_brl: numeroOpcional,
  posicao_anterior: posicaoAnteriorSchema.nullable().default(null),
  observacao: z.string().optional(),
});

const proventoSchema = z.looseObject({
  id: z.string().min(1),
  data: dataISO,
  tipo: z.enum(['dividendo', 'jcp', 'rendimento', 'juros', 'outro']),
  ativo_id: z.string(),
  corretora_id: z.string(),
  valor: numero,
  cotacao_usd_brl: numeroOpcional,
});

const carteiraSchema = z.looseObject({
  versao_schema: z.string(),
  ultima_atualizacao: z.string(),
  corretoras: z.array(corretoraSchema),
  classes_ativos: z.array(classeSchema),
  ativos: z.array(ativoSchema),
  posicoes: z.array(posicaoSchema),
  historico_patrimonial: z.array(historicoMensalSchema),
  // Campos introduzidos depois da v1.0 recebem valor padrão.
  historico_diario: z.array(historicoDiarioSchema).default([]),
  transacoes: z.array(transacaoSchema).default([]),
  proventos: z.array(proventoSchema).default([]),
});

// ─── Migração ─────────────────────────────────────────────────────────────────

// IDs das classes padrão da v1.0 que usam modo 'valor' (Renda Fixa, FIIs, Fundos).
const CLASSES_VALOR_IDS = new Set(['c3', 'c4', 'c6']);

const PALAVRAS_MODO_VALOR = new Set([
  'fii',
  'fiis',
  'fundo',
  'fundos',
  'cdb',
  'cdbs',
  'lca',
  'lcas',
  'lci',
  'lcis',
  'cri',
  'cris',
  'cra',
  'cras',
  'tesouro',
  'debenture',
  'debentures',
  'poupanca',
  'previdencia',
]);

export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Infere o modo de uma classe pelo nome comparando palavras inteiras
 * (evita falsos positivos como "cri" em "Criptomoedas").
 */
export function inferModoPorNome(nome: string): ModoClasse {
  const normalizado = normalizarTexto(nome);
  if (normalizado.includes('renda fixa')) return 'valor';
  const palavras = normalizado.split(/[^a-z0-9]+/).filter(Boolean);
  return palavras.some((p) => PALAVRAS_MODO_VALOR.has(p)) ? 'valor' : 'quantidade';
}

function migrarClasse(cl: ClasseAtivo): ClasseAtivo {
  if (cl.modo !== undefined) return cl;
  const modo: ModoClasse = CLASSES_VALOR_IDS.has(cl.id) ? 'valor' : inferModoPorNome(cl.nome);
  return { ...cl, modo };
}

// ─── Integridade referencial ─────────────────────────────────────────────────

function verificarIntegridade(c: CarteiraSchema): { carteira: CarteiraSchema; avisos: string[] } {
  const avisos: string[] = [];
  const ativoIds = new Set(c.ativos.map((a) => a.id));
  const corretoraIds = new Set(c.corretoras.map((cr) => cr.id));
  const classeIds = new Set(c.classes_ativos.map((cl) => cl.id));

  const ativosSemClasse = c.ativos.filter((a) => !classeIds.has(a.classe_id));
  if (ativosSemClasse.length > 0) {
    avisos.push(
      `${ativosSemClasse.length} ativo(s) apontam para uma classe inexistente: ${ativosSemClasse
        .map((a) => a.ticker)
        .join(', ')}.`
    );
  }

  const vistos = new Set<string>();
  let orfas = 0;
  let duplicadas = 0;
  const posicoes = c.posicoes.filter((p) => {
    if (!ativoIds.has(p.ativo_id) || !corretoraIds.has(p.corretora_id)) {
      orfas++;
      return false;
    }
    const chave = `${p.ativo_id}|${p.corretora_id}`;
    if (vistos.has(chave)) {
      duplicadas++;
      return false;
    }
    vistos.add(chave);
    return true;
  });
  if (orfas > 0) {
    avisos.push(`${orfas} posição(ões) ignorada(s) por apontarem para ativo ou corretora inexistente.`);
  }
  if (duplicadas > 0) {
    avisos.push(`${duplicadas} posição(ões) duplicada(s) ignorada(s) (mesmo ativo e corretora).`);
  }

  const referenciaValida = (r: { ativo_id: string; corretora_id: string }) =>
    ativoIds.has(r.ativo_id) && corretoraIds.has(r.corretora_id);

  const transacoes = c.transacoes.filter(referenciaValida);
  if (transacoes.length < c.transacoes.length) {
    avisos.push(`${c.transacoes.length - transacoes.length} transação(ões) ignorada(s) por referência inválida.`);
  }
  const proventos = c.proventos.filter(referenciaValida);
  if (proventos.length < c.proventos.length) {
    avisos.push(`${c.proventos.length - proventos.length} provento(s) ignorado(s) por referência inválida.`);
  }

  return { carteira: { ...c, posicoes, transacoes, proventos }, avisos };
}

// ─── API pública ──────────────────────────────────────────────────────────────

export class CarteiraInvalidaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CarteiraInvalidaError';
  }
}

function formatarCaminho(path: PropertyKey[]): string {
  return path.reduce<string>((acc, parte) => {
    if (typeof parte === 'number') return `${acc}[${parte}]`;
    return acc ? `${acc}.${String(parte)}` : String(parte);
  }, '');
}

export interface ResultadoValidacao {
  carteira: CarteiraSchema;
  avisos: string[];
}

/**
 * Valida, migra para a versão atual do schema e verifica a integridade de um objeto de carteira.
 * Lança CarteiraInvalidaError com mensagem legível quando a estrutura é inválida.
 */
export function validarCarteira(data: unknown): ResultadoValidacao {
  const resultado = carteiraSchema.safeParse(data);
  if (!resultado.success) {
    const issue = resultado.error.issues[0];
    const caminho = formatarCaminho(issue.path);
    throw new CarteiraInvalidaError(`Arquivo inválido: ${caminho ? `campo "${caminho}" — ` : ''}${issue.message}.`);
  }

  const migrada: CarteiraSchema = {
    ...(resultado.data as CarteiraSchema),
    classes_ativos: resultado.data.classes_ativos.map(migrarClasse),
    versao_schema: VERSAO_SCHEMA,
  };

  return verificarIntegridade(migrada);
}

/** Verificação rápida (sem lançar) se um valor parece uma carteira. */
export function isCarteira(data: unknown): data is CarteiraSchema {
  return carteiraSchema.safeParse(data).success;
}
