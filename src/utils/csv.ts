import { baixarArquivo } from './fileHandler';

export type CelulaCSV = string | number | null | undefined;

function formatarCelula(v: CelulaCSV): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') {
    // Excel em pt-BR espera vírgula decimal.
    return Number.isFinite(v) ? String(Math.round(v * 1e8) / 1e8).replace('.', ',') : '';
  }
  // Evita que o Excel interprete texto como fórmula (=, +, -, @).
  const texto = /^[=+\-@\t\r]/.test(String(v)) ? `'${String(v)}` : String(v);
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Gera CSV com separador ";" (padrão do Excel em português). */
export function gerarCSV(cabecalho: string[], linhas: CelulaCSV[][]): string {
  return [cabecalho, ...linhas].map((l) => l.map(formatarCelula).join(';')).join('\r\n');
}

export function baixarCSV(nome: string, cabecalho: string[], linhas: CelulaCSV[][]): void {
  // BOM para o Excel reconhecer UTF-8 (acentos).
  baixarArquivo('\uFEFF' + gerarCSV(cabecalho, linhas), nome, 'text/csv;charset=utf-8');
}
