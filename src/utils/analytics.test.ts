import { describe, expect, it } from 'vitest';
import { carteiraExemplo } from '../test/fixtures';
import { calcularRentabilidade } from './performance';
import { sugerirAporte } from './rebalance';
import { acumularCDI, acumularIndice } from './benchmarks';
import { aplicarTransacao } from './transactions';
import { apuracaoVendas, bensEDireitos, categorizarAtivo, posicoesEmData, proventosDoAno } from './ir';
import { formatQuantidade, parseNumero } from './format';

describe('calcularRentabilidade (TWR)', () => {
  it('desconta aportes: valor cresce só pelo aporte → retorno 0', () => {
    const c = carteiraExemplo();
    c.historico_diario = [
      { data: '2026-01-01', corretora_id: 'xp', valor_total: 1000 },
      { data: '2026-01-31', corretora_id: 'xp', valor_total: 2000 },
    ];
    c.transacoes = [
      {
        id: 't',
        data: '2026-01-15',
        tipo: 'compra',
        ativo_id: 'petr',
        corretora_id: 'xp',
        quantidade: 10,
        preco: 100,
        taxas: 0,
        posicao_anterior: null,
      },
    ];
    const r = calcularRentabilidade(c, 'diario', 5);
    expect(r.periodos[0].fluxo).toBe(1000);
    expect(r.acumulado).toBeCloseTo(0);
  });

  it('encadeia períodos e soma proventos como renda', () => {
    const c = carteiraExemplo();
    c.historico_diario = [
      { data: '2026-01-01', corretora_id: 'xp', valor_total: 1000 },
      { data: '2026-02-01', corretora_id: 'xp', valor_total: 1100 },
      { data: '2026-03-01', corretora_id: 'xp', valor_total: 1100 },
    ];
    c.proventos = [{ id: 'p', data: '2026-02-15', tipo: 'dividendo', ativo_id: 'petr', corretora_id: 'xp', valor: 11 }];
    const r = calcularRentabilidade(c, 'diario', 5);
    expect(r.periodos.map((p) => p.retorno)).toEqual([0.1, 0.01]);
    expect(r.acumulado).toBeCloseTo(1.1 * 1.01 - 1);
    expect(r.serie).toHaveLength(3);
  });
});

describe('sugerirAporte', () => {
  const alocacao = [
    { id: 'a', nome: 'Ações', valor: 6000, percentual: 60, meta: 50 },
    { id: 'r', nome: 'RF', valor: 4000, percentual: 40, meta: 50 },
  ];

  it('direciona o aporte para a classe abaixo da meta', () => {
    const s = sugerirAporte(alocacao, 2000);
    expect(s.find((x) => x.id === 'r')!.sugestao).toBeCloseTo(2000);
    expect(s.find((x) => x.id === 'a')!.sugestao).toBeCloseTo(0);
  });

  it('reparte a sobra proporcionalmente às metas', () => {
    const s = sugerirAporte(alocacao, 4000);
    expect(s.find((x) => x.id === 'r')!.sugestao).toBeCloseTo(3000);
    expect(s.find((x) => x.id === 'a')!.sugestao).toBeCloseTo(1000);
  });

  it('sem metas, não sugere nada', () => {
    expect(sugerirAporte([{ id: 'a', nome: 'A', valor: 1, percentual: 100 }], 100)).toEqual([]);
  });
});

describe('benchmarks', () => {
  it('acumula CDI composto a partir da primeira data', () => {
    const taxas = [
      { data: '2026-01-01', taxa: 1 },
      { data: '2026-01-02', taxa: 1 },
      { data: '2026-01-03', taxa: 1 },
    ];
    const acc = acumularCDI(taxas, ['2026-01-01', '2026-01-03']);
    expect(acc[0]).toBe(0);
    expect(acc[1]).toBeCloseTo(1.01 * 1.01 - 1);
  });

  it('acumula índice pelo último fechamento disponível', () => {
    const precos = [
      { data: '2026-01-02', fechamento: 100 },
      { data: '2026-01-05', fechamento: 110 },
    ];
    expect(acumularIndice(precos, ['2026-01-03', '2026-01-06'])).toEqual([0, expect.closeTo(0.1)]);
  });
});

describe('IR', () => {
  it('categoriza por classe e mercado', () => {
    const c = carteiraExemplo();
    const cl = (id: string) => c.classes_ativos.find((x) => x.id === id);
    expect(categorizarAtivo(c.ativos[0], cl('c1'))).toBe('acoes');
    expect(categorizarAtivo(c.ativos[1], cl('c2'))).toBe('exterior');
    expect(categorizarAtivo(c.ativos[2], cl('c3'))).toBe('renda_fixa');
    expect(categorizarAtivo({ ...c.ativos[0], classe_id: 'c4' }, cl('c4'))).toBe('fii');
    expect(categorizarAtivo({ ...c.ativos[0], classe_id: 'c5' }, cl('c5'))).toBe('cripto');
  });

  it('reconstrói a posição em 31/12 desfazendo transações posteriores', () => {
    const c = aplicarTransacao(
      carteiraExemplo(),
      { data: '2027-01-10', tipo: 'compra', ativo_id: 'petr', corretora_id: 'xp', quantidade: 50, preco: 40, taxas: 0 },
      't1'
    );
    const { posicoes } = posicoesEmData(c, '2026-12-31');
    expect(posicoes.find((p) => p.ativo_id === 'petr')!.quantidade).toBe(100);
  });

  it('bens e direitos usam custo de aquisição em BRL (US pelo câmbio médio)', () => {
    const { linhas } = bensEDireitos(carteiraExemplo(), 2026);
    const voo = linhas.find((l) => l.ticker === 'VOO')!;
    expect(voo.custoBRL).toBe(800 * 5);
    expect(linhas.find((l) => l.ticker === 'PETR4')!.custoBRL).toBe(3000);
    expect(linhas.find((l) => l.ticker === 'CDB XYZ')!.quantidade).toBeNull();
  });

  it('aplica isenção de R$ 20 mil em vendas de ações no mês', () => {
    let c = carteiraExemplo();
    c.posicoes[0].quantidade = 1000;
    c = aplicarTransacao(
      c,
      { data: '2026-05-02', tipo: 'venda', ativo_id: 'petr', corretora_id: 'xp', quantidade: 100, preco: 50, taxas: 0 },
      't1'
    );
    c = aplicarTransacao(
      c,
      { data: '2026-06-02', tipo: 'venda', ativo_id: 'petr', corretora_id: 'xp', quantidade: 500, preco: 50, taxas: 0 },
      't2'
    );
    const [maio, junho] = apuracaoVendas(c, 2026, 5);
    expect(maio).toMatchObject({ mes: '2026-05', totalVendido: 5000, lucro: 2000, isento: true, impostoEstimado: 0 });
    expect(junho).toMatchObject({ totalVendido: 25000, lucro: 10000, isento: false });
    expect(junho.impostoEstimado).toBeCloseTo(1500);
  });

  it('agrupa proventos do ano convertendo os do exterior', () => {
    const c = carteiraExemplo();
    c.proventos = [
      { id: '1', data: '2026-03-01', tipo: 'dividendo', ativo_id: 'petr', corretora_id: 'xp', valor: 10 },
      { id: '2', data: '2026-04-01', tipo: 'dividendo', ativo_id: 'petr', corretora_id: 'xp', valor: 5 },
      {
        id: '3',
        data: '2026-04-01',
        tipo: 'dividendo',
        ativo_id: 'voo',
        corretora_id: 'av',
        valor: 2,
        cotacao_usd_brl: 6,
      },
      { id: '4', data: '2025-04-01', tipo: 'jcp', ativo_id: 'petr', corretora_id: 'xp', valor: 99 },
    ];
    const r = proventosDoAno(c, 2026, 5);
    expect(r.find((p) => p.ticker === 'PETR4')!.totalBRL).toBe(15);
    expect(r.find((p) => p.ticker === 'VOO')!.totalBRL).toBe(12);
    expect(r).toHaveLength(2);
  });
});

describe('format', () => {
  it('interpreta números em formato BR e US', () => {
    expect(parseNumero('1.234,56')).toBe(1234.56);
    expect(parseNumero('1,234.56')).toBe(1234.56);
    expect(parseNumero('0,5')).toBe(0.5);
    expect(parseNumero('R$ 10')).toBe(10);
    expect(parseNumero('abc')).toBeNaN();
  });

  it('formata quantidades com até 8 casas', () => {
    expect(formatQuantidade(0.00012345)).toBe('0,00012345');
    expect(formatQuantidade(100)).toBe('100');
  });
});
