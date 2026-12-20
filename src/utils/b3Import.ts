import type { Ativo, CarteiraSchema, ClasseAtivo, ModoClasse, Posicao } from '../types/schema';
import { getModoClasse } from '../types/schema';
import { parseNumero } from './format';
import { normalizarTexto } from './validation';

/**
 * Importação da planilha de posição da Área do Investidor da B3 (Extratos → Posição → Download).
 * Cada aba (Ações, BDR, ETF, Fundo de Investimento, Tesouro Direto, Renda Fixa…) tem uma linha de
 * cabeçalho com colunas como "Produto", "Instituição", "Código de Negociação", "Quantidade",
 * "Preço de Fechamento" e "Valor Atualizado". O leitor localiza as colunas pelo nome,
 * então tolera variações de ordem e colunas extras.
 */

export type CelulaPlanilha = string | number | boolean | Date | null | undefined;

export interface AbaPlanilha {
  sheet: string;
  data: CelulaPlanilha[][];
}

export type CategoriaB3 = 'acoes' | 'bdr' | 'etf' | 'fii' | 'fundo' | 'tesouro' | 'renda_fixa';

export interface LinhaB3 {
  aba: string;
  categoria: CategoriaB3;
  ticker: string;
  nome: string;
  instituicao: string;
  quantidade: number;
  preco: number | null;
  valor: number;
  valorAplicado: number | null;
}

// ─── Leitura das abas ────────────────────────────────────────────────────────

function categoriaDaAba(nomeAba: string): CategoriaB3 | null {
  const n = normalizarTexto(nomeAba);
  if (n.includes('acao') || n.includes('acoes')) return 'acoes';
  if (n.includes('bdr')) return 'bdr';
  if (n.includes('etf')) return 'etf';
  if (n.includes('imobiliario') || /\bfii/.test(n)) return 'fii';
  if (n.includes('fundo')) return 'fundo';
  if (n.includes('tesouro')) return 'tesouro';
  if (n.includes('renda fixa')) return 'renda_fixa';
  return null;
}

const COLUNAS = {
  produto: ['produto'],
  instituicao: ['instituicao', 'corretora', 'participante'],
  codigo: ['codigo de negociacao', 'codigo de negociacao do ativo', 'ticker'],
  codigoAlternativo: ['codigo', 'codigo isin', 'codigo isin / distribuicao'],
  quantidade: ['quantidade'],
  preco: [
    'preco de fechamento',
    'preco atualizado',
    'preco atualizado curva',
    'preco atualizado mtm',
    'preco unitario',
    'preco',
  ],
  valor: ['valor atualizado', 'valor atualizado curva', 'valor atualizado mtm', 'valor liquido', 'valor bruto'],
  valorAplicado: ['valor aplicado'],
  vencimento: ['vencimento', 'data de vencimento'],
} as const;

type ChaveColuna = keyof typeof COLUNAS;

function textoCelula(v: CelulaPlanilha): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    return `${String(v.getDate()).padStart(2, '0')}/${String(v.getMonth() + 1).padStart(2, '0')}/${v.getFullYear()}`;
  }
  return String(v).trim();
}

function numeroCelula(v: CelulaPlanilha): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = textoCelula(v);
  if (!t || t === '-' || t === '—') return null;
  const n = parseNumero(t);
  return Number.isFinite(n) ? n : null;
}

function mapearColunas(cabecalho: CelulaPlanilha[]): Partial<Record<ChaveColuna, number>> {
  const normalizados = cabecalho.map((c) => normalizarTexto(textoCelula(c)));
  const mapa: Partial<Record<ChaveColuna, number>> = {};
  for (const chave of Object.keys(COLUNAS) as ChaveColuna[]) {
    // Prioriza correspondência exata na ordem dos sinônimos; depois prefixo.
    for (const sinonimo of COLUNAS[chave]) {
      const idx = normalizados.indexOf(sinonimo);
      if (idx >= 0) {
        mapa[chave] = idx;
        break;
      }
    }
    if (mapa[chave] === undefined) {
      const idx = normalizados.findIndex((h) => COLUNAS[chave].some((s) => h.startsWith(s)));
      if (idx >= 0) mapa[chave] = idx;
    }
  }
  return mapa;
}

const REGEX_TICKER = /^[A-Z]{4}\d{1,2}[A-Z]?$/;

function extrairTicker(produto: string): string | null {
  const primeiro = produto.split(/\s+-\s+|\s+/)[0]?.toUpperCase() ?? '';
  return REGEX_TICKER.test(primeiro) ? primeiro : null;
}

function nomeDoProduto(produto: string, ticker: string): string {
  const partes = produto.split(/\s+-\s+/);
  if (partes.length > 1 && partes[0].toUpperCase() === ticker) return partes.slice(1).join(' - ');
  return produto;
}

export interface ResultadoLeitura {
  linhas: LinhaB3[];
  avisos: string[];
}

export function extrairLinhasB3(abas: AbaPlanilha[]): ResultadoLeitura {
  const linhas: LinhaB3[] = [];
  const avisos: string[] = [];

  for (const aba of abas) {
    const categoriaAba = categoriaDaAba(aba.sheet);
    const idxCabecalho = aba.data
      .slice(0, 15)
      .findIndex((linha) => linha.some((c) => normalizarTexto(textoCelula(c)) === 'produto'));
    if (idxCabecalho < 0) {
      if (aba.data.length > 0) avisos.push(`Aba "${aba.sheet}" ignorada: cabeçalho não encontrado.`);
      continue;
    }
    if (!categoriaAba) {
      avisos.push(`Aba "${aba.sheet}" ignorada: tipo de investimento não suportado.`);
      continue;
    }
    const col = mapearColunas(aba.data[idxCabecalho]);
    if (col.produto === undefined || (col.quantidade === undefined && col.valor === undefined)) {
      avisos.push(`Aba "${aba.sheet}" ignorada: colunas de produto/quantidade/valor ausentes.`);
      continue;
    }

    for (const bruta of aba.data.slice(idxCabecalho + 1)) {
      const celula = (k: ChaveColuna) => (col[k] === undefined ? undefined : bruta[col[k]!]);
      const produto = textoCelula(celula('produto'));
      if (!produto || normalizarTexto(produto).startsWith('total')) continue;

      const quantidade = numeroCelula(celula('quantidade')) ?? 0;
      const preco = numeroCelula(celula('preco'));
      let valor = numeroCelula(celula('valor'));
      if (valor === null && preco !== null) valor = preco * quantidade;
      if (valor === null || (quantidade <= 0 && valor <= 0)) continue;

      const codigo = textoCelula(celula('codigo')).toUpperCase();
      let ticker = REGEX_TICKER.test(codigo) ? codigo : extrairTicker(produto);
      const categoria: CategoriaB3 =
        categoriaAba === 'fundo' && ticker && /11[A-Z]?$/.test(ticker) && /imobili|fii/i.test(produto)
          ? 'fii'
          : categoriaAba;
      if (!ticker) {
        // Tesouro/renda fixa: identifica pelo produto (+ vencimento, se houver).
        const alternativo = textoCelula(celula('codigoAlternativo'));
        const vencimento = textoCelula(celula('vencimento'));
        ticker = (alternativo || [produto, vencimento].filter(Boolean).join(' ')).toUpperCase();
      }

      linhas.push({
        aba: aba.sheet,
        categoria,
        ticker,
        nome: REGEX_TICKER.test(ticker) ? nomeDoProduto(produto, ticker) : produto,
        instituicao: textoCelula(celula('instituicao')) || 'Instituição não informada',
        quantidade,
        preco,
        valor,
        valorAplicado: numeroCelula(celula('valorAplicado')),
      });
    }
  }

  if (linhas.length === 0 && avisos.length === 0) {
    avisos.push('Nenhuma posição encontrada. Use a planilha de Posição da Área do Investidor da B3.');
  }
  return { linhas, avisos };
}

// ─── Correspondência com a carteira ──────────────────────────────────────────

const STOPWORDS_CORRETORA = new Set([
  's',
  'a',
  'sa',
  'ltda',
  'cctvm',
  'ctvm',
  'dtvm',
  'corretora',
  'distribuidora',
  'de',
  'do',
  'da',
  'e',
  'valores',
  'mobiliarios',
  'titulos',
  'cambio',
  'investimentos',
  'invest',
  'banco',
  'bco',
]);

export function chaveCorretora(nome: string): string {
  const tokens = normalizarTexto(nome)
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !STOPWORDS_CORRETORA.has(t));
  return tokens[0] ?? normalizarTexto(nome);
}

export function sugerirCorretora(instituicao: string, carteira: Pick<CarteiraSchema, 'corretoras'>): string | null {
  const chave = chaveCorretora(instituicao);
  return carteira.corretoras.find((c) => chaveCorretora(c.nome) === chave)?.id ?? null;
}

interface ClassePadrao {
  nome: string;
  modo: ModoClasse;
  palavras: string[];
}

const CLASSE_PADRAO: Record<CategoriaB3, ClassePadrao> = {
  acoes: { nome: 'Ações', modo: 'quantidade', palavras: ['acoes', 'acao'] },
  bdr: { nome: 'BDRs', modo: 'quantidade', palavras: ['bdr', 'bdrs'] },
  etf: { nome: 'ETFs', modo: 'quantidade', palavras: ['etf', 'etfs'] },
  fii: { nome: 'FIIs', modo: 'quantidade', palavras: ['fii', 'fiis'] },
  fundo: { nome: 'Fundos de Investimento', modo: 'valor', palavras: ['fundo', 'fundos'] },
  tesouro: { nome: 'Renda Fixa', modo: 'valor', palavras: ['tesouro', 'renda fixa'] },
  renda_fixa: { nome: 'Renda Fixa', modo: 'valor', palavras: ['renda fixa'] },
};

function encontrarClasse(classes: ClasseAtivo[], categoria: CategoriaB3): ClasseAtivo | undefined {
  const { palavras } = CLASSE_PADRAO[categoria];
  return classes.find((cl) => {
    const nome = normalizarTexto(cl.nome);
    const tokens = new Set(nome.split(/[^a-z0-9]+/));
    return palavras.some((p) => (p.includes(' ') ? nome.includes(p) : tokens.has(p)));
  });
}

// ─── Aplicação ──────────────────────────────────────────────────────────────

/** Destino de cada instituição da planilha: id de corretora existente ou null para criar nova. */
export type MapaInstituicoes = Record<string, string | null>;

export interface OpcoesImportacao {
  mapaInstituicoes: MapaInstituicoes;
  /** Remove posições BR das corretoras importadas que não aparecem na planilha. */
  removerAusentes: boolean;
  gerarId: () => string;
}

export interface ItemImportado {
  ticker: string;
  nome: string;
  corretora: string;
  acao: 'criada' | 'atualizada' | 'removida';
  quantidadeAnterior: number | null;
  quantidade: number | null; // null para ativos por valor
  valor: number;
}

export interface ResumoImportacao {
  corretorasCriadas: string[];
  classesCriadas: string[];
  ativosCriados: string[];
  itens: ItemImportado[];
  avisos: string[];
}

export function instituicoesDaPlanilha(linhas: LinhaB3[]): string[] {
  return Array.from(new Set(linhas.map((l) => l.instituicao))).sort();
}

export function aplicarImportacaoB3(
  carteira: CarteiraSchema,
  linhas: LinhaB3[],
  opcoes: OpcoesImportacao
): { carteira: CarteiraSchema; resumo: ResumoImportacao } {
  const corretoras = [...carteira.corretoras];
  const classes = [...carteira.classes_ativos];
  const ativos = [...carteira.ativos];
  const posicoes: Posicao[] = carteira.posicoes.map((p) => ({ ...p }));
  const resumo: ResumoImportacao = {
    corretorasCriadas: [],
    classesCriadas: [],
    ativosCriados: [],
    itens: [],
    avisos: [],
  };

  // Corretoras
  const corretoraPorInstituicao = new Map<string, string>();
  for (const inst of instituicoesDaPlanilha(linhas)) {
    const destino = opcoes.mapaInstituicoes[inst];
    if (destino && corretoras.some((c) => c.id === destino)) {
      corretoraPorInstituicao.set(inst, destino);
    } else {
      const id = opcoes.gerarId();
      corretoras.push({ id, nome: inst });
      resumo.corretorasCriadas.push(inst);
      corretoraPorInstituicao.set(inst, id);
    }
  }

  // Agrega linhas repetidas (mesmo ativo e instituição em contas diferentes).
  const agregadas = new Map<string, LinhaB3>();
  for (const l of linhas) {
    const chave = `${l.ticker}|${l.instituicao}`;
    const existente = agregadas.get(chave);
    if (existente) {
      existente.quantidade += l.quantidade;
      existente.valor += l.valor;
      if (l.valorAplicado !== null) existente.valorAplicado = (existente.valorAplicado ?? 0) + l.valorAplicado;
    } else agregadas.set(chave, { ...l });
  }

  const nomeCorretora = (id: string) => corretoras.find((c) => c.id === id)?.nome ?? id;
  const tocadas = new Set<string>();

  for (const l of agregadas.values()) {
    const corretoraId = corretoraPorInstituicao.get(l.instituicao)!;

    // Ativo (por ticker) e classe
    let ativo = ativos.find((a) => a.ticker.toUpperCase() === l.ticker.toUpperCase());
    if (!ativo) {
      let classe = encontrarClasse(classes, l.categoria);
      if (!classe) {
        const padrao = CLASSE_PADRAO[l.categoria];
        classe = { id: opcoes.gerarId(), nome: padrao.nome, modo: padrao.modo };
        classes.push(classe);
        resumo.classesCriadas.push(padrao.nome);
      }
      const automatica =
        getModoClasse(classe) === 'quantidade' && REGEX_TICKER.test(l.ticker) && l.categoria !== 'fundo';
      const novo: Ativo = {
        id: opcoes.gerarId(),
        ticker: l.ticker,
        nome: l.nome,
        classe_id: classe.id,
        atualizacao: automatica ? 'automatica' : 'manual',
      };
      ativos.push(novo);
      resumo.ativosCriados.push(l.ticker);
      ativo = novo;
    }
    if (ativo.mercado === 'US') {
      resumo.avisos.push(`${l.ticker}: ativo cadastrado como EUA; posição da B3 não importada.`);
      continue;
    }

    const classeAtivo = classes.find((cl) => cl.id === ativo!.classe_id);
    const isValor = getModoClasse(classeAtivo) === 'valor';
    const idx = posicoes.findIndex((p) => p.ativo_id === ativo!.id && p.corretora_id === corretoraId);
    const anterior = idx >= 0 ? posicoes[idx] : null;
    tocadas.add(`${ativo.id}|${corretoraId}`);

    let nova: Posicao;
    if (isValor) {
      nova = {
        ...(anterior ?? { ativo_id: ativo.id, corretora_id: corretoraId, preco_medio: 0 }),
        quantidade: 1,
        preco_atual_cache: l.valor,
      } as Posicao;
      if (!(nova.preco_medio > 0) && l.valorAplicado) nova.preco_medio = l.valorAplicado;
    } else {
      const preco = l.preco ?? (l.quantidade > 0 ? l.valor / l.quantidade : 0);
      nova = {
        ...(anterior ?? { ativo_id: ativo.id, corretora_id: corretoraId, preco_medio: 0 }),
        quantidade: l.quantidade,
        preco_atual_cache: preco,
      } as Posicao;
      if (anterior && anterior.quantidade !== l.quantidade && anterior.preco_medio > 0) {
        resumo.avisos.push(`${l.ticker} (${nomeCorretora(corretoraId)}): quantidade mudou; confira o preço médio.`);
      }
    }

    if (anterior) posicoes[idx] = nova;
    else posicoes.push(nova);

    resumo.itens.push({
      ticker: ativo.ticker,
      nome: ativo.nome,
      corretora: nomeCorretora(corretoraId),
      acao: anterior ? 'atualizada' : 'criada',
      quantidadeAnterior: anterior ? (isValor ? null : anterior.quantidade) : null,
      quantidade: isValor ? null : nova.quantidade,
      valor: l.valor,
    });
  }

  let posicoesFinais = posicoes;
  if (opcoes.removerAusentes) {
    const corretorasImportadas = new Set(corretoraPorInstituicao.values());
    posicoesFinais = posicoes.filter((p) => {
      if (!corretorasImportadas.has(p.corretora_id) || tocadas.has(`${p.ativo_id}|${p.corretora_id}`)) {
        return true;
      }
      const ativo = ativos.find((a) => a.id === p.ativo_id);
      if (!ativo || ativo.mercado === 'US') return true;
      resumo.itens.push({
        ticker: ativo.ticker,
        nome: ativo.nome,
        corretora: nomeCorretora(p.corretora_id),
        acao: 'removida',
        quantidadeAnterior: p.quantidade,
        quantidade: 0,
        valor: 0,
      });
      return false;
    });
  }

  const novosSemCusto = resumo.itens.filter((i) => i.acao === 'criada').length;
  if (novosSemCusto > 0) {
    resumo.avisos.push(
      `${novosSemCusto} posição(ões) nova(s) sem preço médio (a B3 não informa). Edite-as para ver o L/P.`
    );
  }

  return {
    carteira: { ...carteira, corretoras, classes_ativos: classes, ativos, posicoes: posicoesFinais },
    resumo,
  };
}
