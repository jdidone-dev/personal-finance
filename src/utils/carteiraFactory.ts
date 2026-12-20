import type { CarteiraSchema } from '../types/schema';
import { VERSAO_SCHEMA } from '../types/schema';

export function createEmptyCarteira(): CarteiraSchema {
  return {
    versao_schema: VERSAO_SCHEMA,
    ultima_atualizacao: new Date().toISOString(),
    corretoras: [],
    classes_ativos: [
      { id: 'c1', nome: 'Ações', modo: 'quantidade' },
      { id: 'c2', nome: 'ETFs', modo: 'quantidade' },
      { id: 'c3', nome: 'Renda Fixa', modo: 'valor' },
      // FIIs têm ticker e cotação na B3/BRAPI, por isso são registrados por quantidade.
      { id: 'c4', nome: 'FIIs', modo: 'quantidade' },
      { id: 'c5', nome: 'Criptomoedas', modo: 'quantidade' },
      { id: 'c6', nome: 'Fundos de Investimento', modo: 'valor' },
    ],
    ativos: [],
    posicoes: [],
    historico_patrimonial: [],
    historico_diario: [],
    transacoes: [],
    proventos: [],
  };
}
