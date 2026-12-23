export const graders = ['PSA', 'CGC', 'BGS', 'SGC'] as const;
export function gradedPrinting(grader: unknown, grade: unknown) {
  if (!graders.includes(grader as (typeof graders)[number])) return null;
  const value = Number(grade);
  if (
    !Number.isFinite(value) ||
    value < 1 ||
    value > 10 ||
    (value * 2) % 1 !== 0
  )
    return null;
  return `${grader} ${value}`;
}
export function gradedKey(printing: string) {
  const [grader, grade] = printing.split(' ');
  return gradedPrinting(grader, grade) === printing
    ? `${grader.toLowerCase()}${String(Number(grade)).replace('.', '_')}`
    : null;
}
export type GradedEstimate = {
  price: number | null;
  salesCount: number;
  sourceUpdatedAt: string | null;
  lastSaleAt: string | null;
};
export function selectGradedEstimate(
  payload: unknown,
  printing: string,
): GradedEstimate {
  const root = payload as {
    data?: {
      ebay?: {
        updatedAt?: unknown;
        salesByGrade?: Record<
          string,
          { averagePrice?: unknown; count?: unknown; lastSaleDate?: unknown }
        >;
      };
    };
  };
  const ebay = root?.data?.ebay;
  const key = gradedKey(printing);
  const stats = key ? ebay?.salesByGrade?.[key] : undefined;
  const count =
    typeof stats?.count === 'number' &&
    Number.isInteger(stats.count) &&
    stats.count > 0
      ? stats.count
      : 0;
  const price =
    count &&
    typeof stats?.averagePrice === 'number' &&
    Number.isFinite(stats.averagePrice) &&
    stats.averagePrice > 0
      ? stats.averagePrice
      : null;
  const date = (value: unknown) =>
    typeof value === 'string' && Number.isFinite(Date.parse(value))
      ? value
      : null;
  return {
    price,
    salesCount: count,
    sourceUpdatedAt: date(ebay?.updatedAt),
    lastSaleAt: date(stats?.lastSaleDate),
  };
}
