import { describe, expect, it } from 'vitest';
import { carteiraExemplo } from '../test/fixtures';
import {
  agregarPorCorretoraBRL,
  enrichPosicoes,
  getSerieGeral,
  getSeriePorCorretora,
  resumirCarteira,
} from './calculations';

describe('enrichPosicoes', () => {
  it('ignora posições órfãs em vez de quebrar', () => {
    const c = carteiraExemplo();
    c.posicoes.push({ ativo_id: 'x', corretora_id: 'xp', quantidade: 1, preco_medio: 1, preco_atual_cache: 1 });
    expect(enrichPosicoes(c)).toHaveLength(3);
  });

  it('calcula modo valor usando preco_medio como valor aplicado', () => {
    const cdb = enrichPosicoes(carteiraExemplo()).find((p) => p.ativo.id === 'cdb')!;
    expect(cdb.isValorMode).toBe(true);
    expect(cdb.valorTotal).toBe(10800);
    expect(cdb.custoTotal).toBe(10000);
    expect(cdb.lucroAbsoluto).toBe(800);
    expect(cdb.lucroPct).toBeCloseTo(8);
  });

  it('trata preço médio 0 como custo desconhecido (sem L/P)', () => {
    const c = carteiraExemplo();
    c.posicoes[0].preco_medio = 0;
    const petr = enrichPosicoes(c).find((p) => p.ativo.id === 'petr')!;
    expect(petr.custoConhecido).toBe(false);
    expect(petr.lucroAbsoluto).toBeNull();
  });

  it('calcula L/P em BRL de ativo US com câmbio médio de compra', () => {
    const voo = enrichPosicoes(carteiraExemplo(), 5.5).find((p) => p.ativo.id === 'voo')!;
    expect(voo.moeda).toBe('USD');
    expect(voo.valorBRL).toBe(1000 * 5.5);
    expect(voo.lucroAbsoluto).toBe(200); // USD
    expect(voo.lucroBRL).toBe(1000 * 5.5 - 800 * 5); // 5500 − 4000
  });
});

describe('resumirCarteira', () => {
  it('converte USD quando há cotação', () => {
    const r = resumirCarteira(carteiraExemplo(), 5);
    expect(r.patrimonioBRL).toBe(3600 + 1000 * 5 + 10800);
    expect(r.valorUSDNaoConvertido).toBe(0);
    expect(r.porCorretora.get('av')!.totalBRL).toBe(5000);
  });

  it('sem cotação, não soma dólar como real', () => {
    const r = resumirCarteira(carteiraExemplo(), null);
    expect(r.patrimonioBRL).toBe(3600 + 10800);
    expect(r.valorUSDNaoConvertido).toBe(1000);
    expect(r.porCorretora.get('av')!.totalBRL).toBeNull();
  });

  it('separa L/P BR e US', () => {
    const r = resumirCarteira(carteiraExemplo(), 5);
    expect(r.lucroBR.absoluto).toBe(600 + 800);
    expect(r.lucroBR.custo).toBe(3000 + 10000);
    expect(r.lucroUS!.absoluto).toBe(200);
    expect(r.lucroUS!.absolutoBRL).toBe(5000 - 4000);
  });

  it('inclui classes com meta mesmo sem posição', () => {
    const c = carteiraExemplo();
    c.classes_ativos = c.classes_ativos.map((cl) => (cl.id === 'c4' ? { ...cl, meta_percentual: 10 } : cl));
    const fii = resumirCarteira(c, 5).alocacao.find((a) => a.id === 'c4')!;
    expect(fii.valor).toBe(0);
    expect(fii.meta).toBe(10);
  });
});

describe('agregarPorCorretoraBRL', () => {
  it('exige cotação quando há posições em dólar', () => {
    expect(() => agregarPorCorretoraBRL(carteiraExemplo(), null)).toThrow(/Cotação/);
    expect(agregarPorCorretoraBRL(carteiraExemplo(), 5)).toEqual({ xp: 14400, av: 5000 });
  });
});

describe('séries históricas', () => {
  const c = carteiraExemplo();
  c.historico_patrimonial = [
    { ano_mes: '2026-02', corretora_id: 'xp', valor_total: 200 },
    { ano_mes: '2026-01', corretora_id: 'xp', valor_total: 100 },
    { ano_mes: '2026-01', corretora_id: 'av', valor_total: 50 },
  ];

  it('soma corretoras por data e ordena', () => {
    expect(getSerieGeral(c, 'mensal')).toEqual([
      { data: '2026-01', valor: 150 },
      { data: '2026-02', valor: 200 },
    ]);
  });

  it('gera série larga por corretora', () => {
    expect(getSeriePorCorretora(c, 'mensal')).toEqual([
      { data: '2026-01', xp: 100, av: 50 },
      { data: '2026-02', xp: 200 },
    ]);
  });
});
