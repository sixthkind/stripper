/** All internal lengths are millimetres. Units only affect display and input. */
export type Unit = 'mm' | 'in';

export const MM_PER_INCH = 25.4;

export const toMM = (v: number, u: Unit): number => (u === 'in' ? v * MM_PER_INCH : v);
export const fromMM = (v: number, u: Unit): number => (u === 'in' ? v / MM_PER_INCH : v);
export const unitLabel = (u: Unit): string => (u === 'in' ? 'in' : 'mm');

export function formatNumber(v: number, u: Unit): string {
  if (!Number.isFinite(v)) return '0';
  const decimals = u === 'in' ? 3 : 1;
  return String(parseFloat(v.toFixed(decimals)));
}

export function fmt(mm: number, u: Unit): string {
  return `${formatNumber(fromMM(mm, u), u)} ${unitLabel(u)}`;
}
