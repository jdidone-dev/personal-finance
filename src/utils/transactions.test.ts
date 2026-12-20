import { describe, expect, it } from 'vitest';
import { carteiraExemplo } from '../test/fixtures';
import type { NovaTransacao } from './transactions';
import {
  TransacaoInvalidaError,
  aplicarTransacao,
  estornarTransacao,
  fluxoTransacao,
  podeEstornar,
} from './transactions';

const base = (t: Partial<NovaTransacao>): NovaTransacao => ({
  data: '2026-03-10',
  tipo: 'compra',
  ativo_id: 'petr',
  corretora_id: 'xp',
  quantidade: 100,
  preco: 40,
  taxas: 0,
  ...t,
});

const pos = (c: ReturnType<typeof carteiraExemplo>, ativo: string, corretora: string) =>
  c.posicoes.find((p) => p.ativo_id === ativo && p.corretora_id === corretora);

describe('compra', () => {
  it('recalcula o preço médio ponderado incluindo taxas', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ taxas: 10 }), 't1');
    const p = pos(c, 'petr', 'xp')!;
    expect(p.quantidade).toBe(200);
    expect(p.preco_medio).toBeCloseTo((100 * 30 + 100 * 40 + 10) / 200);
    expect(c.transacoes[0].posicao_anterior).toMatchObject({ quantidade: 100, preco_medio: 30 });
  });

  it('cria posição nova usando o preço da compra como cotação inicial', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ corretora_id: 'av', preco: 38 }), 't1');
    expect(pos(c, 'petr', 'av')).toMatchObject({ quantidade: 100, preco_medio: 38, preco_atual_cache: 38 });
    expect(c.transacoes[0].posicao_anterior).toBeNull();
  });

  it('calcula câmbio médio ponderado em ativos US', () => {
    const c = aplicarTransacao(
      carteiraExemplo(),
      base({ ativo_id: 'voo', corretora_id: 'av', quantidade: 2, preco: 600, cotacao_usd_brl: 6 }),
      't1'
    );
    const p = pos(c, 'voo', 'av')!;
    expect(p.quantidade).toBe(4);
    expect(p.preco_medio).toBe(500);
    expect(p.cotacao_media_usd_brl).toBeCloseTo((800 * 5 + 1200 * 6) / 2000);
  });
});

describe('venda', () => {
  it('reduz quantidade, mantém preço médio e registra lucro realizado', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ tipo: 'venda', quantidade: 40, preco: 50, taxas: 5 }), 't1');
    expect(pos(c, 'petr', 'xp')).toMatchObject({ quantidade: 60, preco_medio: 30 });
    expect(c.transacoes[0].lucro_realizado).toBe(40 * (50 - 30) - 5);
  });

  it('remove a posição quando zerada', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ tipo: 'venda', quantidade: 100 }), 't1');
    expect(pos(c, 'petr', 'xp')).toBeUndefined();
  });

  it('não permite vender mais do que a posição', () => {
    expect(() => aplicarTransacao(carteiraExemplo(), base({ tipo: 'venda', quantidade: 101 }), 't1')).toThrow(
      TransacaoInvalidaError
    );
  });

  it('calcula lucro em BRL de ativo US pelos câmbios da venda e médio', () => {
    const c = aplicarTransacao(
      carteiraExemplo(),
      base({ tipo: 'venda', ativo_id: 'voo', corretora_id: 'av', quantidade: 1, preco: 500, cotacao_usd_brl: 6 }),
      't1'
    );
    expect(c.transacoes[0].lucro_realizado).toBe(100);
    expect(c.transacoes[0].lucro_realizado_brl).toBe(500 * 6 - 400 * 5);
  });
});

describe('aporte e resgate (modo valor)', () => {
  it('aporte soma ao saldo e ao valor aplicado', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ tipo: 'aporte', ativo_id: 'cdb', preco: 1000 }), 't1');
    expect(pos(c, 'cdb', 'xp')).toMatchObject({ quantidade: 1, preco_atual_cache: 11800, preco_medio: 11000 });
  });

  it('resgate reduz o aplicado proporcionalmente e apura o rendimento', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ tipo: 'resgate', ativo_id: 'cdb', preco: 5400 }), 't1');
    const p = pos(c, 'cdb', 'xp')!;
    expect(p.preco_atual_cache).toBe(5400);
    expect(p.preco_medio).toBeCloseTo(5000);
    expect(c.transacoes[0].lucro_realizado).toBeCloseTo(400);
  });

  it('rejeita compra em ativo por valor', () => {
    expect(() => aplicarTransacao(carteiraExemplo(), base({ ativo_id: 'cdb' }), 't1')).toThrow(/aportes e resgates/);
  });
});

describe('estorno', () => {
  it('restaura a posição anterior e só permite a última transação do par', () => {
    let c = aplicarTransacao(carteiraExemplo(), base({}), 't1');
    c = aplicarTransacao(c, base({ tipo: 'venda', quantidade: 50 }), 't2');
    expect(podeEstornar(c, 't1')).toBe(false);
    expect(podeEstornar(c, 't2')).toBe(true);
    c = estornarTransacao(c, 't2');
    expect(pos(c, 'petr', 'xp')!.quantidade).toBe(200);
    c = estornarTransacao(c, 't1');
    expect(pos(c, 'petr', 'xp')).toMatchObject({ quantidade: 100, preco_medio: 30 });
    expect(c.transacoes).toHaveLength(0);
  });

  it('remove a posição criada pela transação estornada', () => {
    let c = aplicarTransacao(carteiraExemplo(), base({ corretora_id: 'av' }), 't1');
    c = estornarTransacao(c, 't1');
    expect(pos(c, 'petr', 'av')).toBeUndefined();
  });

  it('recria a posição zerada por uma venda', () => {
    let c = aplicarTransacao(carteiraExemplo(), base({ tipo: 'venda', quantidade: 100 }), 't1');
    c = estornarTransacao(c, 't1');
    expect(pos(c, 'petr', 'xp')).toMatchObject({ quantidade: 100, preco_medio: 30, preco_atual_cache: 36 });
  });
});

describe('fluxoTransacao', () => {
  it('compra é entrada de dinheiro (com taxas); venda é saída (sem taxas)', () => {
    const c = aplicarTransacao(carteiraExemplo(), base({ quantidade: 10, preco: 10, taxas: 1 }), 't1');
    expect(fluxoTransacao(c.transacoes[0])).toBe(101);
    const v = aplicarTransacao(carteiraExemplo(), base({ tipo: 'venda', quantidade: 10, preco: 10, taxas: 1 }), 't2');
    expect(fluxoTransacao(v.transacoes[0])).toBe(-99);
  });
});
