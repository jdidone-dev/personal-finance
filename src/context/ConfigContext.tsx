import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { ApiTokens, Preferencias } from '../utils/storage';
import {
  combinarTokens,
  gravarPreferencias,
  gravarTokens,
  lerPreferencias,
  lerTokensSalvos,
  limparTokens,
} from '../utils/storage';

interface ConfigContextType {
  preferencias: Preferencias;
  setPreferencia: <K extends keyof Preferencias>(chave: K, valor: Preferencias[K]) => void;
  /** Tokens em uso: os informados pelo usuário têm prioridade sobre os do build. */
  tokens: ApiTokens;
  /** Tokens informados pelo usuário em ⚙ Configurações. */
  tokensUsuario: ApiTokens;
  /** Tokens embutidos no build (secrets do deploy ou .env.local). */
  tokensBuild: ApiTokens;
  setTokens: (tokens: ApiTokens) => void;
}

const ConfigContext = createContext<ConfigContextType | null>(null);

/**
 * Tokens embutidos no build: no deploy vêm dos secrets VITE_* do GitHub; localmente, do .env.local.
 * Ficam no JavaScript gerado, visíveis para quem abrir o site.
 */
const TOKENS_BUILD: ApiTokens = limparTokens({
  finnhub: import.meta.env.VITE_FINNHUB_TOKEN,
  brapi: import.meta.env.VITE_BRAPI_TOKEN,
});

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [preferencias, setPreferencias] = useState<Preferencias>(lerPreferencias);
  // Só os tokens do usuário vão para o estado (e para o localStorage): assim um secret trocado
  // no deploy passa a valer sem ficar escondido atrás de uma cópia antiga salva no navegador.
  const [tokensUsuario, setTokensUsuario] = useState<ApiTokens>(lerTokensSalvos);
  const tokens = useMemo(() => combinarTokens(TOKENS_BUILD, tokensUsuario), [tokensUsuario]);

  const setPreferencia = useCallback(<K extends keyof Preferencias>(chave: K, valor: Preferencias[K]) => {
    setPreferencias((prev) => {
      const nova = { ...prev, [chave]: valor };
      gravarPreferencias(nova);
      return nova;
    });
  }, []);

  const setTokens = useCallback((t: ApiTokens) => setTokensUsuario(limparTokens(t)), []);

  // Persiste tokens apenas se o usuário optar por lembrá-los neste navegador.
  useEffect(() => {
    gravarTokens(preferencias.lembrarTokens ? tokensUsuario : null);
  }, [tokensUsuario, preferencias.lembrarTokens]);

  useEffect(() => {
    document.documentElement.classList.toggle('privacidade', preferencias.privacidade);
  }, [preferencias.privacidade]);

  const value = useMemo(
    () => ({ preferencias, setPreferencia, tokens, tokensUsuario, tokensBuild: TOKENS_BUILD, setTokens }),
    [preferencias, setPreferencia, tokens, tokensUsuario, setTokens]
  );

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfig(): ConfigContextType {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error('useConfig deve ser usado dentro de ConfigProvider');
  return ctx;
}
