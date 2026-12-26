const nf2 = new Intl.NumberFormat('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('en-GH', { maximumFractionDigits: 0 });

export const cedi = (x: number) => `GHS ${nf2.format(x)}`;
export const cedi0 = (x: number) => `GHS ${nf0.format(x)}`;
export const num = (x: number) => nf0.format(x);
export const num2 = (x: number) => nf2.format(x);
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "2026-03" -> "Mar 2026" */
export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** "2026-03" -> "Mar" (short, for axes) */
export function monthShort(ym: string): string {
  return MONTHS[Number(ym.slice(5, 7)) - 1];
}

export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** Monday = 0 … Sunday = 6 */
export function weekdayIndex(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}
