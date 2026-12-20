import { describe, expect, it } from 'vitest';
import { carteiraExemplo } from '../test/fixtures';
import type { AbaPlanilha } from './b3Import';
import { aplicarImportacaoB3, chaveCorretora, extrairLinhasB3, sugerirCorretora } from './b3Import';
import { parseCSV } from './planilha';

// Estrutura baseada na planilha de Posição da Área do Investidor (colunas localizadas pelo nome).
const abas: AbaPlanilha[] = [
  {
    sheet: 'Acoes',
    data: [
      [
        'Produto',
        'Instituição',
        'Conta',
        'Código de Negociação',
        'CNPJ da Empresa',
        'Código ISIN / Distribuição',
        'Tipo',
        'Escriturador',
        'Quantidade',
        'Quantidade Disponível',
        'Quantidade Indisponível',
        'Motivo',
        'Preço de Fechamento',
        'Valor Atualizado',
      ],
      [
        'PETR4 - PETROLEO BRASILEIRO S.A. PETROBRAS',
        'XP INVESTIMENTOS CCTVM S/A',
        '123',
        'PETR4',
        '',
        '',
        'PN',
        '',
        150,
        150,
        0,
        '-',
        37.5,
        5625,
      ],
      [
        'VALE3 - VALE S.A.',
        'NU INVEST CORRETORA DE VALORES S.A.',
        '9',
        'VALE3',
        '',
        '',
        'ON',
        '',
        10,
        10,
        0,
        '-',
        60,
        600,
      ],
      [
        'VALE3 - VALE S.A.',
        'NU INVEST CORRETORA DE VALORES S.A.',
        '10',
        'VALE3',
        '',
        '',
        'ON',
        '',
        5,
        5,
        0,
        '-',
        60,
        300,
      ],
      [null, null, null, null, null, null, null, null, null, null, null, null, 'Total', 6525],
    ],
  },
  {
    sheet: 'Fundo de Investimento',
    data: [
      [
        'Produto',
        'Instituição',
        'Conta',
        'Código de Negociação',
        'CNPJ do Fundo',
        'Quantidade',
        'Preço de Fechamento',
        'Valor Atualizado',
      ],
      [
        'HGLG11 - CSHG LOGISTICA FUNDO DE INVESTIMENTO IMOBILIARIO',
        'XP INVESTIMENTOS CCTVM S/A',
        '123',
        'HGLG11',
        '',
        10,
        160,
        1600,
      ],
    ],
  },
  {
    sheet: 'Tesouro Direto',
    data: [
      [
        'Produto',
        'Instituição',
        'Código ISIN',
        'Indexador',
        'Vencimento',
        'Quantidade',
        'Valor Aplicado',
        'Valor bruto',
        'Valor líquido',
        'Valor Atualizado',
      ],
      [
        'Tesouro IPCA+ 2029',
        'XP INVESTIMENTOS CCTVM S/A',
        'BRSTNCNTB4W2',
        'IPCA',
        '15/05/2029',
        1.5,
        '4.000,00',
        '4.500,00',
        '4.400,00',
        '4.500,00',
      ],
    ],
  },
  {
    sheet: 'Empréstimo de Ativos',
    data: [
      ['Produto', 'Instituição'],
      ['X', 'Y'],
    ],
  },
];

describe('extrairLinhasB3', () => {
  it('lê abas suportadas localizando colunas pelo nome', () => {
    const { linhas, avisos } = extrairLinhasB3(abas);
    expect(linhas).toHaveLength(5);
    expect(linhas[0]).toMatchObject({ ticker: 'PETR4', categoria: 'acoes', quantidade: 150, preco: 37.5, valor: 5625 });
    expect(linhas[0].nome).toBe('PETROLEO BRASILEIRO S.A. PETROBRAS');
    expect(linhas.find((l) => l.ticker === 'HGLG11')!.categoria).toBe('fii');
    const tesouro = linhas.find((l) => l.categoria === 'tesouro')!;
    expect(tesouro).toMatchObject({ valor: 4500, valorAplicado: 4000 });
    expect(avisos.join(' ')).toMatch(/Empréstimo de Ativos/);
  });
});

describe('correspondência de corretoras', () => {
  it('ignora sufixos jurídicos', () => {
    expect(chaveCorretora('XP INVESTIMENTOS CCTVM S/A')).toBe(chaveCorretora('XP Investimentos'));
    expect(sugerirCorretora('XP INVESTIMENTOS CCTVM S/A', carteiraExemplo())).toBe('xp');
    expect(sugerirCorretora('NU INVEST CORRETORA DE VALORES S.A.', carteiraExemplo())).toBeNull();
  });
});

describe('aplicarImportacaoB3', () => {
  let n = 0;
  const gerarId = () => `id${++n}`;

  it('atualiza posições existentes, cria novas e agrega contas da mesma instituição', () => {
    const { linhas } = extrairLinhasB3(abas);
    const { carteira, resumo } = aplicarImportacaoB3(carteiraExemplo(), linhas, {
      mapaInstituicoes: {
        'XP INVESTIMENTOS CCTVM S/A': 'xp',
        'NU INVEST CORRETORA DE VALORES S.A.': null,
      },
      removerAusentes: false,
      gerarId,
    });

    const petr = carteira.posicoes.find((p) => p.ativo_id === 'petr' && p.corretora_id === 'xp')!;
    expect(petr).toMatchObject({ quantidade: 150, preco_medio: 30, preco_atual_cache: 37.5 });

    expect(resumo.corretorasCriadas).toEqual(['NU INVEST CORRETORA DE VALORES S.A.']);
    const vale = carteira.ativos.find((a) => a.ticker === 'VALE3')!;
    expect(vale).toMatchObject({ classe_id: 'c1', atualizacao: 'automatica' });
    const posVale = carteira.posicoes.find((p) => p.ativo_id === vale.id)!;
    expect(posVale).toMatchObject({ quantidade: 15, preco_medio: 0 });

    const hglg = carteira.ativos.find((a) => a.ticker === 'HGLG11')!;
    expect(hglg.classe_id).toBe('c4'); // FIIs (modo quantidade na carteira nova)

    const tesouro = carteira.ativos.find((a) => a.ticker.startsWith('BRSTN'))!;
    expect(tesouro.classe_id).toBe('c3');
    expect(carteira.posicoes.find((p) => p.ativo_id === tesouro.id)).toMatchObject({
      quantidade: 1,
      preco_atual_cache: 4500,
      preco_medio: 4000,
    });
    expect(resumo.avisos.join(' ')).toMatch(/quantidade mudou/);
  });

  it('opcionalmente remove posições BR ausentes da planilha, preservando ativos US', () => {
    const { linhas } = extrairLinhasB3(abas);
    const { carteira, resumo } = aplicarImportacaoB3(carteiraExemplo(), linhas, {
      mapaInstituicoes: { 'XP INVESTIMENTOS CCTVM S/A': 'xp', 'NU INVEST CORRETORA DE VALORES S.A.': null },
      removerAusentes: true,
      gerarId,
    });
    expect(carteira.posicoes.some((p) => p.ativo_id === 'cdb')).toBe(false);
    expect(carteira.posicoes.some((p) => p.ativo_id === 'voo')).toBe(true);
    expect(resumo.itens.filter((i) => i.acao === 'removida').map((i) => i.ticker)).toEqual(['CDB XYZ']);
  });
});

describe('parseCSV', () => {
  it('detecta separador e respeita aspas', () => {
    expect(parseCSV('a;b\r\n"x;1";2\n')).toEqual([
      ['a', 'b'],
      ['x;1', '2'],
    ]);
    expect(parseCSV('a,b\n1,"2,5"')).toEqual([
      ['a', 'b'],
      ['1', '2,5'],
    ]);
  });
});
