import { describe, expect, it } from 'vitest';
import { combinarTokens, limparTokens } from './storage';

describe('limparTokens', () => {
  it('remove espaços e descarta tokens vazios', () => {
    expect(limparTokens({ brapi: '  abc ', finnhub: '   ', coingecko: undefined })).toEqual({ brapi: 'abc' });
  });
});

describe('combinarTokens', () => {
  it('usa os tokens do build quando o usuário não informou nenhum', () => {
    expect(combinarTokens({ finnhub: 'f-build', brapi: 'b-build' }, {})).toEqual({
      finnhub: 'f-build',
      brapi: 'b-build',
    });
  });

  it('dá prioridade ao token informado pelo usuário', () => {
    expect(combinarTokens({ finnhub: 'f-build', brapi: 'b-build' }, { finnhub: 'f-usuario' })).toEqual({
      finnhub: 'f-usuario',
      brapi: 'b-build',
    });
  });

  it('ignora campo do usuário em branco e mantém o do build', () => {
    expect(combinarTokens({ finnhub: 'f-build' }, { finnhub: '  ' })).toEqual({ finnhub: 'f-build' });
  });
});
