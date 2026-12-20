import type { Ativo } from '../types/schema';
import { getFonteCotacao, getMercado } from '../types/schema';
import type { ApiTokens } from './storage';

export class PriceFetchError extends Error {
  constructor(
    public readonly ticker: string,
    message: string
  ) {
    super(message);
    this.name = 'PriceFetchError';
  }
}

const TIMEOUT_MS = 8000;

async function buscarJSON<T>(url: string, ticker: string, fonte: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const timeout = err instanceof DOMException && err.name === 'TimeoutError';
    throw new PriceFetchError(
      ticker,
      timeout ? `${fonte}: tempo esgotado ao buscar ${ticker}.` : `${fonte}: falha de rede ao buscar ${ticker}.`
    );
  }
  if (response.status === 401 || response.status === 403) {
    throw new PriceFetchError(ticker, `${fonte}: token inválido ou sem permissão (HTTP ${response.status}).`);
  }
  if (response.status === 429) {
    throw new PriceFetchError(ticker, `${fonte}: limite de requisições atingido. Tente em instantes.`);
  }
  if (!response.ok) {
    throw new PriceFetchError(ticker, `${fonte}: HTTP ${response.status} para ${ticker}.`);
  }
  return (await response.json()) as T;
}

// ─── BRAPI (mercado BR, BRL) ─────────────────────────────────────────────────

const BRAPI_BASE = 'https://brapi.dev/api/quote';

interface BrapiResponse {
  results?: Array<{ symbol: string; regularMarketPrice?: number }>;
}

export async function fetchBrapiQuote(ticker: string, token?: string): Promise<number> {
  const url = new URL(`${BRAPI_BASE}/${encodeURIComponent(ticker)}`);
  if (token) url.searchParams.set('token', token);
  const data = await buscarJSON<BrapiResponse>(url.toString(), ticker, 'BRAPI');
  const preco = data?.results?.[0]?.regularMarketPrice;
  if (typeof preco !== 'number' || !(preco > 0)) {
    throw new PriceFetchError(ticker, `BRAPI: cotação indisponível para ${ticker}.`);
  }
  return preco;
}

// ─── Finnhub (mercado US, USD) ───────────────────────────────────────────────

const FINNHUB_BASE = 'https://finnhub.io/api/v1/quote';

interface FinnhubRawQuote {
  c?: number; // preço atual
}

export async function fetchFinnhubQuote(symbol: string, token?: string): Promise<number> {
  if (!token) {
    throw new PriceFetchError(symbol, 'Configure o token Finnhub em ⚙ Configurações para cotar ativos dos EUA.');
  }
  const url = new URL(FINNHUB_BASE);
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('token', token);
  const data = await buscarJSON<FinnhubRawQuote>(url.toString(), symbol, 'Finnhub');
  // Finnhub retorna c=0 quando o símbolo não existe.
  if (typeof data?.c !== 'number' || !(data.c > 0)) {
    throw new PriceFetchError(symbol, `Finnhub: símbolo "${symbol}" não encontrado (ex.: AAPL, VOO).`);
  }
  return data.c;
}

// ─── CoinGecko (cripto, BRL ou USD) ──────────────────────────────────────────

const COINGECKO_BASE = 'https://api.coingecko.com/api/v3/simple/price';

export async function fetchCoinGeckoQuote(id: string, moeda: 'brl' | 'usd', demoKey?: string): Promise<number> {
  const url = new URL(COINGECKO_BASE);
  url.searchParams.set('ids', id.toLowerCase());
  url.searchParams.set('vs_currencies', moeda);
  if (demoKey) url.searchParams.set('x_cg_demo_api_key', demoKey);
  const data = await buscarJSON<Record<string, Record<string, number>>>(url.toString(), id, 'CoinGecko');
  const preco = data?.[id.toLowerCase()]?.[moeda];
  if (typeof preco !== 'number' || !(preco > 0)) {
    throw new PriceFetchError(
      id,
      `CoinGecko: moeda "${id}" não encontrada. Use o id da CoinGecko (ex.: bitcoin, ethereum).`
    );
  }
  return preco;
}

// ─── Roteamento por ativo ────────────────────────────────────────────────────

export const NOMES_FONTE: Record<ReturnType<typeof getFonteCotacao>, string> = {
  brapi: 'BRAPI',
  finnhub: 'Finnhub',
  coingecko: 'CoinGecko',
};

/** Indica se é possível cotar o ativo com os tokens atuais (e por quê não). */
export function verificarCotavel(ativo: Ativo, tokens: ApiTokens): { ok: boolean; motivo?: string } {
  if (ativo.atualizacao !== 'automatica') return { ok: false, motivo: 'Atualização manual' };
  if (getFonteCotacao(ativo) === 'finnhub' && !tokens.finnhub) {
    return { ok: false, motivo: 'Configure o token Finnhub em ⚙ Configurações' };
  }
  return { ok: true };
}

/** Busca o preço atual do ativo na moeda do seu mercado. */
export async function buscarPreco(ativo: Ativo, tokens: ApiTokens): Promise<number> {
  const codigo = (ativo.codigo_cotacao || ativo.ticker).trim();
  switch (getFonteCotacao(ativo)) {
    case 'finnhub':
      return fetchFinnhubQuote(codigo, tokens.finnhub);
    case 'coingecko':
      return fetchCoinGeckoQuote(codigo, getMercado(ativo) === 'US' ? 'usd' : 'brl', tokens.coingecko);
    case 'brapi':
    default:
      return fetchBrapiQuote(codigo, tokens.brapi);
  }
}
