import type { CarteiraSchema } from '../types/schema';
import { createEmptyCarteira } from '../utils/carteiraFactory';

/** Carteira de exemplo: 2 corretoras, ações BR, ETF US, renda fixa (valor). */
export function carteiraExemplo(): CarteiraSchema {
  const c = createEmptyCarteira();
  return {
    ...c,
    corretoras: [
      { id: 'xp', nome: 'XP Investimentos' },
      { id: 'av', nome: 'Avenue' },
    ],
    ativos: [
      { id: 'petr', ticker: 'PETR4', nome: 'Petrobras PN', classe_id: 'c1', atualizacao: 'automatica' },
      { id: 'voo', ticker: 'VOO', nome: 'Vanguard S&P 500', classe_id: 'c2', atualizacao: 'automatica', mercado: 'US' },
      { id: 'cdb', ticker: 'CDB XYZ', nome: 'CDB Banco XYZ', classe_id: 'c3', atualizacao: 'manual' },
    ],
    posicoes: [
      { ativo_id: 'petr', corretora_id: 'xp', quantidade: 100, preco_medio: 30, preco_atual_cache: 36 },
      {
        ativo_id: 'voo',
        corretora_id: 'av',
        quantidade: 2,
        preco_medio: 400,
        preco_atual_cache: 500,
        cotacao_media_usd_brl: 5,
      },
      { ativo_id: 'cdb', corretora_id: 'xp', quantidade: 1, preco_medio: 10000, preco_atual_cache: 10800 },
    ],
  };
}
