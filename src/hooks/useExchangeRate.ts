import { useCallback, useEffect, useState } from 'react';
import { fetchUsdBrlRate } from '../utils/exchangeRate';

export interface ExchangeRateState {
  rate: number | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

interface Resultado {
  tentativa: number;
  rate: number | null;
  error: string | null;
}

/** Busca a cotação USD/BRL apenas quando `enabled` (há ativos US na carteira). */
export function useExchangeRate(enabled = true): ExchangeRateState {
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelado = false;
    fetchUsdBrlRate()
      .then((rate) => {
        if (!cancelado) setResultado({ tentativa, rate, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelado)
          setResultado((anterior) => ({
            tentativa,
            rate: anterior?.rate ?? null, // mantém a última cotação conhecida
            error: e instanceof Error ? e.message : 'Falha ao buscar cotação',
          }));
      });
    return () => {
      cancelado = true;
    };
  }, [tentativa, enabled]);

  const refetch = useCallback(() => setTentativa((t) => t + 1), []);

  // Carregando = habilitado e ainda sem resposta para a tentativa atual.
  const loading = enabled && resultado?.tentativa !== tentativa;
  return {
    rate: resultado?.rate ?? null,
    loading,
    error: loading ? null : (resultado?.error ?? null),
    refetch,
  };
}
