/**
 * Batas tunggu request lapangan. Sinyal buruk bisa membuat fetch menggantung
 * puluhan detik; kader harus segera mendapat snapshot terakhir, bukan layar
 * tunggu. Timeout dilempar sebagai TypeError agar `isNetworkError` mengenalinya
 * sebagai kegagalan jaringan yang boleh jatuh ke cache/antrean.
 */
export const NETWORK_DEADLINE_MS = 6000;

export function withDeadline<T>(
  promise: Promise<T>,
  ms: number = NETWORK_DEADLINE_MS,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new TypeError("Koneksi melewati batas waktu")),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
