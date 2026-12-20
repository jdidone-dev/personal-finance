import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { ApiTokens, Preferencias } from '../utils/storage';
import { gravarPreferencias, gravarTokens, lerPreferencias, lerTokensSalvos } from '../utils/storage';

interface ConfigContextType {
  preferencias: Preferencias;
  setPreferencia: <K extends keyof Preferencias>(chave: K, valor: Preferencias[K]) => void;
  tokens: ApiTokens;
  setTokens: (tokens: ApiTokens) => void;
}

const ConfigContext = createContext<ConfigContextType | null>(null);

/**
 * Tokens de desenvolvimento (.env.local) só são lidos em `npm run dev`.
 * Em builds de produção o ramo é eliminado e nenhum token é embutido no JavaScript publicado.
 */
function tokensDeDesenvolvimento(): ApiTokens {
  if (!import.meta.env.DEV) return {};
  return {
    finnhub: import.meta.env.VITE_FINNHUB_TOKEN || undefined,
    brapi: import.meta.env.VITE_BRAPI_TOKEN || undefined,
  };
}

function limparTokens(t: ApiTokens): ApiTokens {
  const limpo: ApiTokens = {};
  for (const k of ['brapi', 'finnhub', 'coingecko'] as const) {
    const v = t[k]?.trim();
    if (v) limpo[k] = v;
  }
  return limpo;
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [preferencias, setPreferencias] = useState<Preferencias>(lerPreferencias);
  const [tokens, setTokensState] = useState<ApiTokens>(() => ({
    ...tokensDeDesenvolvimento(),
    ...lerTokensSalvos(),
  }));

  const setPreferencia = useCallback(<K extends keyof Preferencias>(chave: K, valor: Preferencias[K]) => {
    setPreferencias((prev) => {
      const nova = { ...prev, [chave]: valor };
      gravarPreferencias(nova);
      return nova;
    });
  }, []);

  const setTokens = useCallback((t: ApiTokens) => setTokensState(limparTokens(t)), []);

  // Persiste tokens apenas se o usuário optar por lembrá-los neste navegador.
  useEffect(() => {
    gravarTokens(preferencias.lembrarTokens ? tokens : null);
  }, [tokens, preferencias.lembrarTokens]);

  useEffect(() => {
    document.documentElement.classList.toggle('privacidade', preferencias.privacidade);
  }, [preferencias.privacidade]);

  const value = useMemo(
    () => ({ preferencias, setPreferencia, tokens, setTokens }),
    [preferencias, setPreferencia, tokens, setTokens]
  );

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfig(): ConfigContextType {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error('useConfig deve ser usado dentro de ConfigProvider');
  return ctx;
}
