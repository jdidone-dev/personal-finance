function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Data local no formato "YYYY-MM-DD". */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getCurrentData(now: Date = new Date()): string {
  return toISODate(now);
}

export function getCurrentAnoMes(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/** "YYYY-MM-DD" → Date local (meia-noite). */
export function parseISODate(data: string): Date {
  const [y, m, d] = data.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Último dia do mês de "YYYY-MM" como "YYYY-MM-DD". */
export function fimDoMes(anoMes: string): string {
  const [y, m] = anoMes.split('-').map(Number);
  return toISODate(new Date(y, m, 0));
}

/** Soma meses a uma data ISO, retornando "YYYY-MM-DD". */
export function somarMeses(data: string, meses: number): string {
  const d = parseISODate(data);
  d.setMonth(d.getMonth() + meses);
  return toISODate(d);
}
