/**
 * Pagination query (domain backend — murni).
 * Dipakai service untuk memotong hasil query sebelum dikirim ke client,
 * sehingga client tidak perlu memfilter/memotong daftar mentah sendiri.
 */
export interface PageResult<T> {
  items: T[];
  page: number;
  perPage: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
}

export function paginate<T>(
  items: T[],
  page: number,
  perPage: number,
): PageResult<T> {
  const safePerPage = Math.max(1, Math.floor(perPage) || 1);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safePerPage));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (p - 1) * safePerPage;
  return {
    items: items.slice(start, start + safePerPage),
    page: p,
    perPage: safePerPage,
    totalPages,
    total,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(total, start + safePerPage),
  };
}
