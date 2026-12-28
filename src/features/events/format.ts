// O produto usa o horário de Brasília, UTC−3 fixo (sem horário de verão desde 2019).
const OFFSET = '-03:00';
const OFFSET_MS = 3 * 60 * 60 * 1000;

/** Data local com fuso: 2026-12-05T21:00:00-03:00 */
export function toLocalIso(date: Date): string {
  return new Date(date.getTime() - OFFSET_MS).toISOString().slice(0, 19) + OFFSET;
}

/** Valor de <input type="datetime-local"> */
export function toInputDate(date: Date): string {
  return toLocalIso(date).slice(0, 16);
}

export function parseInputDate(text: string): Date | null {
  const match = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?$/.exec(text.trim());
  if (!match) return null;
  const local = `${match[1]}T${match[2]}`;
  const date = new Date(`${local}:00${OFFSET}`);
  // Datas inexistentes (30/02) são recusadas em vez de roladas para o mês seguinte.
  return Number.isNaN(date.getTime()) || toInputDate(date) !== local ? null : date;
}

export function formatDate(date: Date): string {
  const [day, time] = toInputDate(date).split('T') as [string, string];
  return `${day.split('-').reverse().join('/')} às ${time}`;
}

/** Aceita 100 | 100,5 | 100.50 | 1.234,56 e devolve centavos. */
export function parsePrice(text: string): number | null {
  const clean = text.trim().replace(/^R\$\s*/, '');
  let plain: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(clean)) plain = clean.replaceAll('.', '').replace(',', '.');
  else if (/^\d+([.,]\d{1,2})?$/.test(clean)) plain = clean.replace(',', '.');
  else return null;
  const [reais, cents = ''] = plain.split('.') as [string, string?];
  return Number(reais) * 100 + Number(cents.padEnd(2, '0'));
}

/** 1234,50 */
export function formatAmount(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

/** R$ 1.234,50 */
export function formatMoney(cents: number): string {
  const [reais, rest] = formatAmount(cents).split(',') as [string, string];
  return `R$ ${reais.replace(/\B(?=(\d{3})+$)/g, '.')},${rest}`;
}
