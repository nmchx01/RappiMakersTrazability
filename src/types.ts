export type Bounds = { first: string | null; last: string | null; count: number };
export type Bucket = { time: string; average: number; minimum: number; maximum: number; samples: number };
export type Dashboard = {
  stats: Omit<Bucket, 'time'>;
  latest: { time: string; value: number } | null;
  series: Bucket[];
};
export type Source = { id: string; period_start: string; content: string };
export const number = (n: number | null | undefined) => n == null ? '—' : new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(n);
export const date = (s: string | null | undefined, options: Intl.DateTimeFormatOptions = {}) => s
  ? new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', ...options }).format(new Date(s)) : '—';
export const shortDate = (s: string) => date(s, { day: '2-digit', month: 'short' });
export const clockTime = (s: string) => date(s, { hour: '2-digit', minute: '2-digit', hour12: false });

export function rangeFor(last: string, hours: number) {
  const end = new Date(Date.parse(last) + 1000);
  return { from: new Date(end.getTime() - hours * 3600000).toISOString(), to: end.toISOString() };
}
export function bucketFor(hours: number): 'minute' | 'hour' | 'day' {
  return hours <= 1 ? 'minute' : hours <= 24 * 7 ? 'hour' : 'day';
}
