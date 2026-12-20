import { describe, expect, it, vi } from 'vitest';
import { carteiraExemplo } from '../test/fixtures';
import type { CarteiraState } from './carteiraReducer';
import { LIMITE_DESFAZER, carteiraReducer, initialState } from './carteiraReducer';

function carregado(): CarteiraState {
  return carteiraReducer(initialState, { type: 'LOAD_CARTEIRA', payload: carteiraExemplo() });
}

describe('carteiraReducer', () => {
  it('carregar arquivo marca como salvo; editar marca alterações pendentes', () => {
    let s = carregado();
    expect(s.revision).toBe(s.savedRevision);
    s = carteiraReducer(s, { type: 'UPDATE_CORRETORA', payload: { id: 'xp', nome: 'XP' } });
    expect(s.revision).not.toBe(s.savedRevision);
    s = carteiraReducer(s, { type: 'MARK_SAVED', revision: s.revision });
    expect(s.revision).toBe(s.savedRevision);
  });

  it('desfaz e refaz alterações', () => {
    let s = carregado();
    s = carteiraReducer(s, { type: 'REMOVE_POSICAO', payload: { ativo_id: 'petr', corretora_id: 'xp' } });
    expect(s.carteira!.posicoes).toHaveLength(2);
    s = carteiraReducer(s, { type: 'UNDO' });
    expect(s.carteira!.posicoes).toHaveLength(3);
    s = carteiraReducer(s, { type: 'REDO' });
    expect(s.carteira!.posicoes).toHaveLength(2);
  });

  it('agrupa atualizações de preço do mesmo lote num único passo de desfazer', () => {
    let s = carregado();
    for (const [id, preco] of [
      ['petr', 37],
      ['voo', 510],
    ] as const) {
      s = carteiraReducer(s, {
        type: 'UPDATE_PRECO_CACHE',
        payload: { ativo_id: id, preco, atualizadoEm: '2026-12-20T10:00:00Z' },
        group: 'lote-1',
      });
    }
    expect(s.past).toHaveLength(1);
    s = carteiraReducer(s, { type: 'UNDO' });
    expect(s.carteira!.posicoes[0].preco_atual_cache).toBe(36);
    expect(s.carteira!.posicoes[1].preco_atual_cache).toBe(500);
  });

  it('limita o histórico de desfazer', () => {
    let s = carregado();
    for (let i = 0; i < LIMITE_DESFAZER + 10; i++) {
      s = carteiraReducer(s, { type: 'UPDATE_CORRETORA', payload: { id: 'xp', nome: `XP ${i}` } });
    }
    expect(s.past).toHaveLength(LIMITE_DESFAZER);
  });

  it('remover ativo remove posições, transações e proventos ligados a ele', () => {
    let s = carregado();
    s = carteiraReducer(s, {
      type: 'ADD_PROVENTO',
      payload: { id: 'p1', data: '2026-01-01', tipo: 'dividendo', ativo_id: 'petr', corretora_id: 'xp', valor: 10 },
    });
    s = carteiraReducer(s, { type: 'REMOVE_ATIVO', payload: 'petr' });
    expect(s.carteira!.ativos.some((a) => a.id === 'petr')).toBe(false);
    expect(s.carteira!.posicoes.some((p) => p.ativo_id === 'petr')).toBe(false);
    expect(s.carteira!.proventos).toHaveLength(0);
  });

  it('não remove classe que ainda tem ativos', () => {
    const s = carregado();
    const depois = carteiraReducer(s, { type: 'REMOVE_CLASSE_ATIVO', payload: 'c1' });
    expect(depois).toBe(s);
  });

  it('consolida histórico em BRL, de forma idempotente, gravando o câmbio', () => {
    let s = carregado();
    const acao = { type: 'CONSOLIDAR', payload: { periodo: 'mes', chave: '2026-12', usdBrlRate: 5 } } as const;
    s = carteiraReducer(s, acao);
    s = carteiraReducer(s, acao);
    expect(s.carteira!.historico_patrimonial).toEqual([
      { ano_mes: '2026-12', corretora_id: 'xp', valor_total: 14400, cotacao_usd_brl: 5 },
      { ano_mes: '2026-12', corretora_id: 'av', valor_total: 5000, cotacao_usd_brl: 5 },
    ]);
  });

  it('rejeita consolidação sem câmbio quando há ativos US (estado inalterado)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = carregado();
    const depois = carteiraReducer(s, {
      type: 'CONSOLIDAR',
      payload: { periodo: 'dia', chave: '2026-12-20', usdBrlRate: null },
    });
    expect(depois).toBe(s);
  });
});
