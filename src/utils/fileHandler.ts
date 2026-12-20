import type { CarteiraSchema } from '../types/schema';
import type { ResultadoValidacao } from './validation';
import { CarteiraInvalidaError, validarCarteira } from './validation';

export const NOME_ARQUIVO_PADRAO = 'carteira_investimentos.json';

const TIPOS_JSON: FilePickerAcceptType[] = [
  { description: 'Carteira de investimentos (JSON)', accept: { 'application/json': ['.json'] } },
];

export function suportaFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';
}

/** Converte o texto de um arquivo em carteira validada e migrada. */
export function parseCarteiraTexto(texto: string): ResultadoValidacao {
  let data: unknown;
  try {
    data = JSON.parse(texto);
  } catch {
    throw new CarteiraInvalidaError('Arquivo inválido: não foi possível interpretar o JSON.');
  }
  return validarCarteira(data);
}

export async function lerArquivoCarteira(file: File): Promise<ResultadoValidacao> {
  return parseCarteiraTexto(await file.text());
}

export interface ArquivoAberto extends ResultadoValidacao {
  handle: FileSystemFileHandle | null;
  nome: string;
}

/** Abre o seletor nativo (File System Access) e mantém o handle para salvar no mesmo arquivo. */
export async function abrirComSeletorNativo(): Promise<ArquivoAberto | null> {
  if (!window.showOpenFilePicker) return null;
  let handles: FileSystemFileHandle[];
  try {
    handles = await window.showOpenFilePicker({ types: TIPOS_JSON, multiple: false });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
  const handle = handles[0];
  const file = await handle.getFile();
  return { ...(await lerArquivoCarteira(file)), handle, nome: file.name };
}

export function serializarCarteira(carteira: CarteiraSchema): string {
  return JSON.stringify({ ...carteira, ultima_atualizacao: new Date().toISOString() }, null, 2);
}

async function garantirPermissaoEscrita(handle: FileSystemFileHandle): Promise<boolean> {
  const opts = { mode: 'readwrite' as const };
  if (!handle.queryPermission || !handle.requestPermission) return true;
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  return (await handle.requestPermission(opts)) === 'granted';
}

/** Grava a carteira no arquivo já aberto. Retorna false se a permissão foi negada. */
export async function salvarNoArquivo(handle: FileSystemFileHandle, carteira: CarteiraSchema): Promise<boolean> {
  if (!(await garantirPermissaoEscrita(handle))) return false;
  const writable = await handle.createWritable();
  await writable.write(serializarCarteira(carteira));
  await writable.close();
  return true;
}

/** "Salvar como…" com seletor nativo. Retorna o novo handle, ou null se cancelado. */
export async function salvarComoArquivo(
  carteira: CarteiraSchema,
  nomeSugerido = NOME_ARQUIVO_PADRAO
): Promise<FileSystemFileHandle | null> {
  if (!window.showSaveFilePicker) return null;
  let handle: FileSystemFileHandle;
  try {
    handle = await window.showSaveFilePicker({ suggestedName: nomeSugerido, types: TIPOS_JSON });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
  await salvarNoArquivo(handle, carteira);
  return handle;
}

/** Download tradicional (fallback para navegadores sem File System Access). */
export function baixarArquivo(conteudo: string, nome: string, tipo: string): void {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function baixarCarteira(carteira: CarteiraSchema, nome = NOME_ARQUIVO_PADRAO): void {
  baixarArquivo(serializarCarteira(carteira), nome, 'application/json;charset=utf-8');
}
