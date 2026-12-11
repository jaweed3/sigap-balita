import { For, Show } from "solid-js";

/**
 * Pagination daftar: "Menampilkan 1–10 dari 48" + Sebelumnya/1..N/Berikutnya.
 * Halaman yang dirender dibatasi jendela di sekitar halaman aktif agar
 * daftar panjang tidak menghasilkan ratusan tombol.
 */
export default function Pagination(props: {
  page: number;
  totalPages: number;
  from: number;
  to: number;
  total: number;
  onPage: (page: number) => void;
  noun?: string;
}) {
  const windowPages = () => {
    const cur = props.page;
    const total = props.totalPages;
    const pages: number[] = [];
    for (let p = 1; p <= total; p++) {
      if (total <= 7 || p === 1 || p === total || Math.abs(p - cur) <= 1)
        pages.push(p);
    }
    return pages;
  };

  return (
    <Show when={props.total > 0}>
      <nav class="pagination" aria-label="Pagination">
        <span class="small muted num">
          Menampilkan {props.from}–{props.to} dari {props.total}
          {props.noun ? ` ${props.noun}` : ""}
        </span>
        <div class="pagination-btns">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.page <= 1}
            onClick={() => props.onPage(props.page - 1)}
          >
            ← Sebelumnya
          </button>
          <For each={windowPages()}>
            {(p, i) => (
              <>
                <Show
                  when={
                    i() > 0 && windowPages()[i()] - windowPages()[i() - 1] > 1
                  }
                >
                  <span class="muted">…</span>
                </Show>
                <button
                  type="button"
                  class={`btn btn-sm num pagination-num ${p === props.page ? "" : "btn-outline"}`}
                  aria-current={p === props.page ? "page" : undefined}
                  onClick={() => props.onPage(p)}
                >
                  {p}
                </button>
              </>
            )}
          </For>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.page >= props.totalPages}
            onClick={() => props.onPage(props.page + 1)}
          >
            Berikutnya →
          </button>
        </div>
      </nav>
    </Show>
  );
}
