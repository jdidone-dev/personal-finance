import type { Ativo, CarteiraSchema, ClasseAtivo, Corretora, Posicao, Provento } from '../types/schema';
import { agregarPorCorretoraBRL } from '../utils/calculations';
import { createEmptyCarteira } from '../utils/carteiraFactory';
import type { NovaTransacao } from '../utils/transactions';
import { aplicarTransacao, estornarTransacao } from '../utils/transactions';

export const LIMITE_DESFAZER = 50;

export interface CarteiraState {
  carteira: CarteiraSchema | null;
  past: CarteiraSchema[];
  future: CarteiraSchema[];
  /** Incrementa a cada alteração; comparado com savedRevision para saber se há mudanças não salvas. */
  revision: number;
  savedRevision: number;
  /** Agrupa ações consecutivas (ex.: atualização de preços em lote) num único passo de desfazer. */
  lastGroup: string | null;
}

export const initialState: CarteiraState = {
  carteira: null,
  past: [],
  future: [],
  revision: 0,
  savedRevision: 0,
  lastGroup: null,
};

export type CarteiraAction =
  | { type: 'LOAD_CARTEIRA'; payload: CarteiraSchema; saved?: boolean }
  | { type: 'NEW_CARTEIRA' }
  | { type: 'CLOSE_CARTEIRA' }
  | { type: 'MARK_SAVED'; revision: number }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'ADD_CORRETORA'; payload: Corretora }
  | { type: 'UPDATE_CORRETORA'; payload: { id: string; nome: string } }
  | { type: 'REMOVE_CORRETORA'; payload: string }
  | { type: 'ADD_CLASSE_ATIVO'; payload: ClasseAtivo }
  | { type: 'UPDATE_CLASSE_ATIVO'; payload: { id: string; updates: Partial<Omit<ClasseAtivo, 'id'>> } }
  | { type: 'REMOVE_CLASSE_ATIVO'; payload: string }
  | { type: 'ADD_ATIVO'; payload: Ativo }
  | { type: 'UPDATE_ATIVO'; payload: { id: string; updates: Partial<Omit<Ativo, 'id'>> } }
  | { type: 'REMOVE_ATIVO'; payload: string }
  | { type: 'UPSERT_POSICAO'; payload: Posicao }
  | {
      type: 'UPDATE_POSICAO';
      payload: { ativo_id: string; corretora_id: string; updates: Partial<Posicao> };
    }
  | { type: 'REMOVE_POSICAO'; payload: { ativo_id: string; corretora_id: string } }
  | {
      type: 'UPDATE_PRECO_CACHE';
      payload: { ativo_id: string; preco: number; atualizadoEm: string };
      group?: string;
    }
  | {
      type: 'CONSOLIDAR';
      payload: { periodo: 'mes' | 'dia'; chave: string; usdBrlRate: number | null };
    }
  | { type: 'ADD_TRANSACAO'; payload: { transacao: NovaTransacao; id: string } }
  | { type: 'ESTORNAR_TRANSACAO'; payload: string }
  | { type: 'ADD_PROVENTO'; payload: Provento }
  | { type: 'REMOVE_PROVENTO'; payload: string }
  | { type: 'REPLACE_CARTEIRA'; payload: CarteiraSchema };

/** Aplica uma ação que altera a carteira. Retorna a mesma referência quando nada muda. */
export function aplicarAcao(c: CarteiraSchema, action: CarteiraAction): CarteiraSchema {
  switch (action.type) {
    case 'ADD_CORRETORA':
      return { ...c, corretoras: [...c.corretoras, action.payload] };

    case 'UPDATE_CORRETORA':
      return {
        ...c,
        corretoras: c.corretoras.map((cr) => (cr.id === action.payload.id ? { ...cr, nome: action.payload.nome } : cr)),
      };

    case 'REMOVE_CORRETORA': {
      const id = action.payload;
      // O histórico é preservado (patrimônio passado); lançamentos da corretora são removidos.
      return {
        ...c,
        corretoras: c.corretoras.filter((cr) => cr.id !== id),
        posicoes: c.posicoes.filter((p) => p.corretora_id !== id),
        transacoes: c.transacoes.filter((t) => t.corretora_id !== id),
        proventos: c.proventos.filter((p) => p.corretora_id !== id),
      };
    }

    case 'ADD_CLASSE_ATIVO':
      return { ...c, classes_ativos: [...c.classes_ativos, action.payload] };

    case 'UPDATE_CLASSE_ATIVO': {
      const { id, updates } = action.payload;
      return {
        ...c,
        classes_ativos: c.classes_ativos.map((cl) => {
          if (cl.id !== id) return cl;
          const atualizada = { ...cl, ...updates };
          if (updates.meta_percentual === undefined && 'meta_percentual' in updates) {
            delete atualizada.meta_percentual;
          }
          return atualizada;
        }),
      };
    }

    case 'REMOVE_CLASSE_ATIVO':
      if (c.ativos.some((a) => a.classe_id === action.payload)) return c; // protegido na UI
      return { ...c, classes_ativos: c.classes_ativos.filter((cl) => cl.id !== action.payload) };

    case 'ADD_ATIVO':
      return { ...c, ativos: [...c.ativos, action.payload] };

    case 'UPDATE_ATIVO': {
      const { id, updates } = action.payload;
      return {
        ...c,
        ativos: c.ativos.map((a) => {
          if (a.id !== id) return a;
          const atualizado: Ativo = { ...a, ...updates };
          for (const k of ['mercado', 'fonte_cotacao', 'codigo_cotacao'] as const) {
            if (k in updates && updates[k] === undefined) delete atualizado[k];
          }
          return atualizado;
        }),
      };
    }

    case 'REMOVE_ATIVO': {
      const id = action.payload;
      return {
        ...c,
        ativos: c.ativos.filter((a) => a.id !== id),
        posicoes: c.posicoes.filter((p) => p.ativo_id !== id),
        transacoes: c.transacoes.filter((t) => t.ativo_id !== id),
        proventos: c.proventos.filter((p) => p.ativo_id !== id),
      };
    }

    case 'UPSERT_POSICAO': {
      const { ativo_id, corretora_id } = action.payload;
      const idx = c.posicoes.findIndex((p) => p.ativo_id === ativo_id && p.corretora_id === corretora_id);
      const posicoes =
        idx >= 0 ? c.posicoes.map((p, i) => (i === idx ? action.payload : p)) : [...c.posicoes, action.payload];
      return { ...c, posicoes };
    }

    case 'UPDATE_POSICAO': {
      const { ativo_id, corretora_id, updates } = action.payload;
      return {
        ...c,
        posicoes: c.posicoes.map((p) =>
          p.ativo_id === ativo_id && p.corretora_id === corretora_id ? { ...p, ...updates } : p
        ),
      };
    }

    case 'REMOVE_POSICAO': {
      const { ativo_id, corretora_id } = action.payload;
      return {
        ...c,
        posicoes: c.posicoes.filter((p) => !(p.ativo_id === ativo_id && p.corretora_id === corretora_id)),
      };
    }

    case 'UPDATE_PRECO_CACHE': {
      const { ativo_id, preco, atualizadoEm } = action.payload;
      return {
        ...c,
        posicoes: c.posicoes.map((p) =>
          p.ativo_id === ativo_id ? { ...p, preco_atual_cache: preco, preco_atualizado_em: atualizadoEm } : p
        ),
      };
    }

    case 'CONSOLIDAR': {
      const { periodo, chave, usdBrlRate } = action.payload;
      const porCorretora = agregarPorCorretoraBRL(c, usdBrlRate);
      const temUS = c.posicoes.some((p) => c.ativos.find((a) => a.id === p.ativo_id)?.mercado === 'US');
      const extra = temUS && usdBrlRate !== null ? { cotacao_usd_brl: usdBrlRate } : {};

      if (periodo === 'mes') {
        const novas = Object.entries(porCorretora).map(([corretora_id, valor_total]) => ({
          ano_mes: chave,
          corretora_id,
          valor_total,
          ...extra,
        }));
        return {
          ...c,
          historico_patrimonial: [...c.historico_patrimonial.filter((h) => h.ano_mes !== chave), ...novas].sort(
            (a, b) => a.ano_mes.localeCompare(b.ano_mes)
          ),
        };
      }
      const novas = Object.entries(porCorretora).map(([corretora_id, valor_total]) => ({
        data: chave,
        corretora_id,
        valor_total,
        ...extra,
      }));
      return {
        ...c,
        historico_diario: [...c.historico_diario.filter((h) => h.data !== chave), ...novas].sort((a, b) =>
          a.data.localeCompare(b.data)
        ),
      };
    }

    case 'ADD_TRANSACAO':
      return aplicarTransacao(c, action.payload.transacao, action.payload.id);

    case 'ESTORNAR_TRANSACAO':
      return estornarTransacao(c, action.payload);

    case 'ADD_PROVENTO':
      return { ...c, proventos: [...c.proventos, action.payload] };

    case 'REMOVE_PROVENTO':
      return { ...c, proventos: c.proventos.filter((p) => p.id !== action.payload) };

    case 'REPLACE_CARTEIRA':
      return action.payload;

    default:
      return c;
  }
}

export function carteiraReducer(state: CarteiraState, action: CarteiraAction): CarteiraState {
  switch (action.type) {
    case 'LOAD_CARTEIRA': {
      const revision = state.revision + 1;
      return {
        ...initialState,
        carteira: action.payload,
        revision,
        savedRevision: action.saved === false ? state.savedRevision : revision,
      };
    }

    case 'NEW_CARTEIRA':
      return {
        ...initialState,
        carteira: createEmptyCarteira(),
        revision: state.revision + 1,
        savedRevision: state.revision, // carteira nova ainda não foi salva em arquivo
      };

    case 'CLOSE_CARTEIRA':
      return { ...initialState, revision: state.revision + 1, savedRevision: state.revision + 1 };

    case 'MARK_SAVED':
      return { ...state, savedRevision: action.revision };

    case 'UNDO': {
      if (!state.carteira || state.past.length === 0) return state;
      const anterior = state.past[state.past.length - 1];
      return {
        ...state,
        carteira: anterior,
        past: state.past.slice(0, -1),
        future: [state.carteira, ...state.future],
        revision: state.revision + 1,
        lastGroup: null,
      };
    }

    case 'REDO': {
      if (!state.carteira || state.future.length === 0) return state;
      const [proxima, ...resto] = state.future;
      return {
        ...state,
        carteira: proxima,
        past: [...state.past, state.carteira].slice(-LIMITE_DESFAZER),
        future: resto,
        revision: state.revision + 1,
        lastGroup: null,
      };
    }

    default: {
      if (!state.carteira) return state;
      let nova: CarteiraSchema;
      try {
        nova = aplicarAcao(state.carteira, action);
      } catch (err) {
        // As ações são validadas antes do dispatch; isto só protege a UI de um estado inesperado.
        console.error('Ação rejeitada pelo reducer:', action.type, err);
        return state;
      }
      if (nova === state.carteira) return state;

      const group = 'group' in action ? (action.group ?? null) : null;
      const agrupar = group !== null && group === state.lastGroup;
      return {
        ...state,
        carteira: nova,
        past: agrupar ? state.past : [...state.past, state.carteira].slice(-LIMITE_DESFAZER),
        future: [],
        revision: state.revision + 1,
        lastGroup: group,
      };
    }
  }
}

export function podeDesfazer(state: CarteiraState): boolean {
  return state.past.length > 0;
}

export function podeRefazer(state: CarteiraState): boolean {
  return state.future.length > 0;
}
