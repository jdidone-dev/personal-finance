import { describe, expect, it } from 'vitest';
import { gerarCSV } from './csv';
import { formatDataISO, formatPercent, formatTempoRelativo, numeroParaTexto, parseNumero } from './format';
import { proventosPorMes } from './proventos';

describe('parseNumero', () => {
  it('aceita formatos brasileiro e americano', () => {
    expect(parseNumero('1.234,56')).toBe(1234.56);
    expect(parseNumero('1,234.56')).toBe(1234.56);
    expect(parseNumero('0,5')).toBe(0.5);
    expect(parseNumero('R$ 10,00')).toBe(10);
    expect(parseNumero('0,00012345')).toBeCloseTo(0.00012345, 10);
  });

  it('retorna NaN para texto inválido ou vazio', () => {
    expect(parseNumero('')).toBeNaN();
    expect(parseNumero('abc')).toBeNaN();
  });

  it('faz ida e volta com numeroParaTexto', () => {
    expect(parseNumero(numeroParaTexto(1234.5))).toBe(1234.5);
    expect(numeroParaTexto(0)).toBe('');
  });
});

describe('formatação', () => {
  it('percentual usa vírgula e sinal', () => {
    expect(formatPercent(12.345)).toBe('+12,35%');
    expect(formatPercent(-3)).toBe('-3,00%');
  });

  it('datas ISO de dia e de mês', () => {
    expect(formatDataISO('2026-03-09')).toBe('09/03/2026');
    expect(formatDataISO('2026-03')).toBe('03/2026');
  });

  it('tempo relativo', () => {
    const agora = new Date('2026-12-20T12:00:00Z');
    expect(formatTempoRelativo('2026-12-20T11:59:40Z', agora)).toBe('agora');
    expect(formatTempoRelativo('2026-12-20T11:30:00Z', agora)).toBe('há 30 min');
    expect(formatTempoRelativo('2026-12-18T12:00:00Z', agora)).toBe('há 2 dias');
  });
});

describe('CSV', () => {
  it('usa ponto e vírgula, vírgula decimal e escapa aspas', () => {
    expect(
      gerarCSV(
        ['a', 'b'],
        [
          ['x;y', 1.5],
          ['diz "oi"', null],
        ]
      )
    ).toBe('a;b\r\n"x;y";1,5\r\n"diz ""oi""";');
  });

  it('neutraliza texto que o Excel leria como fórmula', () => {
    expect(gerarCSV(['t'], [['=HYPERLINK("x")']])).toBe('t\r\n"\'=HYPERLINK(""x"")"');
    expect(gerarCSV(['n'], [[-5]])).toBe('n\r\n-5');
  });
});

describe('proventosPorMes', () => {
  it('soma os últimos 12 meses em BRL, convertendo ativos US', () => {
    const meses = proventosPorMes(
      {
        ativos: [
          { id: 'br', ticker: 'BR', nome: 'BR', classe_id: 'c', atualizacao: 'manual' },
          { id: 'us', ticker: 'US', nome: 'US', classe_id: 'c', atualizacao: 'manual', mercado: 'US' },
        ],
        proventos: [
          { id: '1', data: '2026-12-05', tipo: 'dividendo', ativo_id: 'br', corretora_id: 'x', valor: 100 },
          {
            id: '2',
            data: '2026-01-10',
            tipo: 'dividendo',
            ativo_id: 'us',
            corretora_id: 'x',
            valor: 10,
            cotacao_usd_brl: 5,
          },
          { id: '3', data: '2025-12-31', tipo: 'dividendo', ativo_id: 'br', corretora_id: 'x', valor: 999 }, // fora da janela
          { id: '4', data: '2026-06-01', tipo: 'jcp', ativo_id: 'us', corretora_id: 'x', valor: 2 }, // usa câmbio atual
        ],
      },
      6,
      '2026-12-20'
    );
    expect(meses).toHaveLength(12);
    expect(meses[0]).toEqual({ data: '2026-01', valor: 50 });
    expect(meses[5]).toEqual({ data: '2026-06', valor: 12 });
    expect(meses[11]).toEqual({ data: '2026-12', valor: 100 });
    expect(meses.reduce((a, m) => a + m.valor, 0)).toBe(162);
  });
});
