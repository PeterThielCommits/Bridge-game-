/** Human-readable numbers for the game: masses from grams to kilotonnes, money from dollars to billions. */
const nf = (v: number, d = 1) => v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 });

export interface MassUnits {
  g: string;
  kg: string;
  t: string;
  kt: string;
}

export function fmtMass(kg: number, u: MassUnits): string {
  if (kg < 1) return `${nf(kg * 1000, kg < 0.1 ? 1 : 0)} ${u.g}`;
  if (kg < 1000) return `${nf(kg, kg < 10 ? 1 : 0)} ${u.kg}`;
  if (kg < 1e6) return `${nf(kg / 1000, kg < 1e4 ? 1 : 0)} ${u.t}`;
  return `${nf(kg / 1e6, 1)} ${u.kt}`;
}

export function fmtMoney(usd: number): string {
  if (usd < 1000) return `$${nf(usd, usd < 10 ? 2 : 0)}`;
  if (usd < 1e6) return `$${nf(usd / 1000, 0)}k`;
  if (usd < 1e9) return `$${nf(usd / 1e6, usd < 1e7 ? 1 : 0)}M`;
  return `$${nf(usd / 1e9, 1)}B`;
}
