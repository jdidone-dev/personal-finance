import { describe, expect, it } from 'vitest';
import { CarteiraInvalidaError, inferModoPorNome, validarCarteira } from './validation';
import { VERSAO_SCHEMA } from '../types/schema';

const v10 = {
  versao_schema: '1.0',
  ultima_atualizacao: '2025-01-01T00:00:00.000Z',
  corretoras: [{ id: 'k1', nome: 'XP' }],
  classes_ativos: [
    { id: 'c1', nome: 'Ações' },
    { id: 'c2', nome: 'ETFs' },
    { id: 'c3', nome: 'Renda Fixa' },
    { id: 'c4', nome: 'FIIs' },
    { id: 'c5', nome: 'Criptomoedas' },
    { id: 'c6', nome: 'Fundos de Investimento' },
    { id: 'x', nome: 'Tesouro Direto' },
  ],
  ativos: [{ id: 'a1', ticker: 'BTC', nome: 'Bitcoin', classe_id: 'c5', atualizacao: 'manual' }],
  posicoes: [{ ativo_id: 'a1', corretora_id: 'k1', quantidade: 0.5, preco_medio: 100000, preco_atual_cache: 300000 }],
  historico_patrimonial: [],
};

describe('inferModoPorNome', () => {
  it('não confunde "cri" com Criptomoedas nem "cra" com outras palavras', () => {
    expect(inferModoPorNome('Criptomoedas')).toBe('quantidade');
    expect(inferModoPorNome('Descrição')).toBe('quantidade');
    expect(inferModoPorNome('Democracia')).toBe('quantidade');
  });

  it('reconhece classes de renda fixa e fundos por palavra inteira', () => {
    expect(inferModoPorNome('Renda Fixa')).toBe('valor');
    expect(inferModoPorNome('CRI e CRA')).toBe('valor');
    expect(inferModoPorNome('Tesouro Direto')).toBe('valor');
    expect(inferModoPorNome('Debêntures')).toBe('valor');
    expect(inferModoPorNome('Ações')).toBe('quantidade');
  });
});

describe('validarCarteira', () => {
  it('migra v1.0: modo das classes, arrays novos e versão', () => {
    const { carteira, avisos } = validarCarteira(structuredClone(v10));
    expect(carteira.versao_schema).toBe(VERSAO_SCHEMA);
    const modo = Object.fromEntries(carteira.classes_ativos.map((c) => [c.id, c.modo]));
    expect(modo).toEqual({
      c1: 'quantidade',
      c2: 'quantidade',
      c3: 'valor',
      c4: 'valor',
      c5: 'quantidade', // antes da correção virava 'valor'
      c6: 'valor',
      x: 'valor',
    });
    expect(carteira.historico_diario).toEqual([]);
    expect(carteira.transacoes).toEqual([]);
    expect(carteira.proventos).toEqual([]);
    expect(avisos).toEqual([]);
  });

  it('preserva campos desconhecidos (compatibilidade futura)', () => {
    const { carteira } = validarCarteira({ ...structuredClone(v10), campo_futuro: 42 });
    expect((carteira as unknown as Record<string, unknown>).campo_futuro).toBe(42);
  });

  it('descarta posições órfãs e duplicadas com aviso, sem quebrar', () => {
    const data = structuredClone(v10);
    data.posicoes.push(
      { ativo_id: 'inexistente', corretora_id: 'k1', quantidade: 1, preco_medio: 1, preco_atual_cache: 1 },
      { ativo_id: 'a1', corretora_id: 'k1', quantidade: 2, preco_medio: 1, preco_atual_cache: 1 }
    );
    const { carteira, avisos } = validarCarteira(data);
    expect(carteira.posicoes).toHaveLength(1);
    expect(avisos.join(' ')).toMatch(/1 posição\(ões\) ignorada/);
    expect(avisos.join(' ')).toMatch(/duplicada/);
  });

  it('aponta o campo inválido na mensagem de erro', () => {
    const data = structuredClone(v10) as Record<string, unknown>;
    (data.posicoes as Array<Record<string, unknown>>)[0].quantidade = 'abc';
    expect(() => validarCarteira(data)).toThrow(CarteiraInvalidaError);
    expect(() => validarCarteira(data)).toThrow(/posicoes\[0\]\.quantidade/);
  });

  it('rejeita estruturas que não são carteira', () => {
    expect(() => validarCarteira(null)).toThrow(CarteiraInvalidaError);
    expect(() => validarCarteira({ foo: 1 })).toThrow(/Arquivo inválido/);
  });
});
