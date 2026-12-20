import type { CarteiraSchema } from '../types/schema';

// ─── IndexedDB (dados da carteira e handle do arquivo) ───────────────────────

const DB_NAME = 'personal-finance';
const STORE = 'kv';
const CHAVE_AUTOSAVE = 'autosave';
const CHAVE_HANDLE = 'arquivo-handle';

let dbPromise: Promise<IDBDatabase> | null = null;

function abrirDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB.'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function transacao<T>(modo: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return abrirDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, modo);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result as T);
        tx.onerror = () => reject(tx.error ?? new Error('Falha no IndexedDB.'));
        tx.onabort = () => reject(tx.error ?? new Error('Transação do IndexedDB abortada.'));
      })
  );
}

export function idbGet<T>(chave: string): Promise<T | undefined> {
  return transacao<T | undefined>('readonly', (s) => s.get(chave));
}

export function idbSet(chave: string, valor: unknown): Promise<void> {
  return transacao<void>('readwrite', (s) => s.put(valor, chave)).then(() => undefined);
}

export function idbDel(chave: string): Promise<void> {
  return transacao<void>('readwrite', (s) => s.delete(chave)).then(() => undefined);
}

export interface AutosaveRegistro {
  carteira: CarteiraSchema;
  salvoEm: string; // ISO
  /** Há alterações que ainda não foram salvas/exportadas para um arquivo. */
  naoExportado: boolean;
  nomeArquivo?: string;
}

export function lerAutosave(): Promise<AutosaveRegistro | undefined> {
  return idbGet<AutosaveRegistro>(CHAVE_AUTOSAVE);
}

export function gravarAutosave(registro: AutosaveRegistro): Promise<void> {
  return idbSet(CHAVE_AUTOSAVE, registro);
}

export async function limparDadosLocais(): Promise<void> {
  await Promise.allSettled([idbDel(CHAVE_AUTOSAVE), idbDel(CHAVE_HANDLE)]);
  try {
    localStorage.removeItem(CHAVE_TOKENS);
  } catch {
    /* localStorage indisponível */
  }
}

export function lerHandleArquivo(): Promise<FileSystemFileHandle | undefined> {
  return idbGet<FileSystemFileHandle>(CHAVE_HANDLE).catch(() => undefined);
}

export function gravarHandleArquivo(handle: FileSystemFileHandle | null): Promise<void> {
  return (handle ? idbSet(CHAVE_HANDLE, handle) : idbDel(CHAVE_HANDLE)).catch(() => undefined);
}

// ─── localStorage (preferências e tokens opcionais) ──────────────────────────

const CHAVE_CONFIG = 'pf:config';
const CHAVE_TOKENS = 'pf:tokens';

export interface Preferencias {
  autosave: boolean;
  lembrarTokens: boolean;
  privacidade: boolean;
}

export const PREFERENCIAS_PADRAO: Preferencias = {
  autosave: true,
  lembrarTokens: false,
  privacidade: false,
};

export interface ApiTokens {
  brapi?: string;
  finnhub?: string;
  coingecko?: string;
}

const CHAVES_TOKENS = ['brapi', 'finnhub', 'coingecko'] as const;

/** Remove espaços e descarta tokens vazios. */
export function limparTokens(t: ApiTokens): ApiTokens {
  const limpo: ApiTokens = {};
  for (const k of CHAVES_TOKENS) {
    const v = t[k]?.trim();
    if (v) limpo[k] = v;
  }
  return limpo;
}

/** Tokens em uso: os informados pelo usuário têm prioridade sobre os embutidos no build. */
export function combinarTokens(build: ApiTokens, usuario: ApiTokens): ApiTokens {
  return { ...limparTokens(build), ...limparTokens(usuario) };
}

function lerJSON<T>(chave: string): T | undefined {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : undefined;
  } catch {
    return undefined;
  }
}

function gravarJSON(chave: string, valor: unknown): void {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* cota excedida ou localStorage indisponível */
  }
}

export function lerPreferencias(): Preferencias {
  return { ...PREFERENCIAS_PADRAO, ...lerJSON<Partial<Preferencias>>(CHAVE_CONFIG) };
}

export function gravarPreferencias(p: Preferencias): void {
  gravarJSON(CHAVE_CONFIG, p);
}

export function lerTokensSalvos(): ApiTokens {
  return lerJSON<ApiTokens>(CHAVE_TOKENS) ?? {};
}

export function gravarTokens(tokens: ApiTokens | null): void {
  if (tokens === null) {
    try {
      localStorage.removeItem(CHAVE_TOKENS);
    } catch {
      /* ignore */
    }
    return;
  }
  gravarJSON(CHAVE_TOKENS, tokens);
}
