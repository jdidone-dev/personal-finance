import { useCallback, useRef, useState } from 'react';
import type { Ativo } from '../types/schema';
import { useCarteira } from '../context/CarteiraContext';
import { useConfig } from '../context/ConfigContext';
import { gerarId } from '../utils/id';
import { buscarPreco, verificarCotavel } from '../utils/priceService';

export type PriceUpdateStatus = 'idle' | 'loading' | 'success' | 'error';

interface Estado {
  status: Record<string, PriceUpdateStatus>;
  erros: Record<string, string>;
}

export interface ProgressoLote {
  total: number;
  concluidos: number;
  falhas: number;
}

// Intervalo entre requisições do lote, para respeitar limites gratuitos (ex.: BRAPI 15 req/min sem token).
const INTERVALO_LOTE_MS = 400;

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function usePriceUpdater() {
  const { updatePrecoCache } = useCarteira();
  const { tokens } = useConfig();
  const [estado, setEstado] = useState<Estado>({ status: {}, erros: {} });
  const [lote, setLote] = useState<ProgressoLote | null>(null);
  const cancelarLote = useRef(false);

  const definir = useCallback((ativoId: string, status: PriceUpdateStatus, erro?: string) => {
    setEstado((prev) => {
      const erros = { ...prev.erros };
      if (erro) erros[ativoId] = erro;
      else delete erros[ativoId];
      return { status: { ...prev.status, [ativoId]: status }, erros };
    });
  }, []);

  const atualizarUm = useCallback(
    async (ativo: Ativo, grupo?: string): Promise<boolean> => {
      definir(ativo.id, 'loading');
      try {
        const preco = await buscarPreco(ativo, tokens);
        updatePrecoCache(ativo.id, preco, grupo);
        definir(ativo.id, 'success');
        return true;
      } catch (err) {
        definir(ativo.id, 'error', err instanceof Error ? err.message : 'Falha ao buscar preço');
        return false;
      }
    },
    [definir, tokens, updatePrecoCache]
  );

  /** Atualiza em sequência todos os ativos cotáveis; um único passo de "Desfazer". */
  const atualizarTodos = useCallback(
    async (ativos: Ativo[]): Promise<ProgressoLote> => {
      const cotaveis = ativos.filter((a) => verificarCotavel(a, tokens).ok);
      if (cotaveis.length === 0) return { total: 0, concluidos: 0, falhas: 0 };
      const grupo = `lote-${gerarId()}`;
      cancelarLote.current = false;
      let falhas = 0;
      let concluidos = 0;
      setLote({ total: cotaveis.length, concluidos: 0, falhas: 0 });
      for (let i = 0; i < cotaveis.length; i++) {
        if (cancelarLote.current) break;
        const ok = await atualizarUm(cotaveis[i], grupo);
        if (!ok) falhas++;
        concluidos = i + 1;
        setLote({ total: cotaveis.length, concluidos, falhas });
        if (i < cotaveis.length - 1) await esperar(INTERVALO_LOTE_MS);
      }
      setLote(null);
      return { total: cotaveis.length, concluidos, falhas };
    },
    [atualizarUm, tokens]
  );

  const cancelar = useCallback(() => {
    cancelarLote.current = true;
  }, []);

  const getStatus = useCallback(
    (ativoId: string): PriceUpdateStatus => estado.status[ativoId] ?? 'idle',
    [estado.status]
  );
  const getError = useCallback((ativoId: string) => estado.erros[ativoId], [estado.erros]);

  return { atualizarUm, atualizarTodos, cancelar, lote, getStatus, getError };
}
