import { For, Show } from "solid-js";

/**
 * SKDN ringkas: grid S/K/D/N + satu kalimat gloss manusia dari hitungan
 * nyata (bukan deretan rasio jargon). Periode hanya disebut sekali di
 * baris status halaman — tidak diulang di judul panel ini.
 */
export default function SkdnPanel(props: { summary: any }) {
  return (
    <div class="panel">
      <h2>SKDN</h2>
      <Show when={props.summary} fallback={<div class="muted small">—</div>}>
        {(s) => (
          <>
            <div class="skdn-grid">
              <For
                each={
                  [
                    ["Sasaran", s().S],
                    ["Buku KIA", s().K],
                    ["Ditimbang", s().D],
                    ["Naik", s().N],
                  ] as const
                }
              >
                {([label, value]) => (
                  <div>
                    <div class="num skdn-value">{value}</div>
                    <div class="small muted">{label}</div>
                  </div>
                )}
              </For>
            </div>
            <p class="small skdn-gloss">
              {s().D} dari {s().S} anak terdaftar datang ditimbang bulan ini,
              dan {s().N} di antaranya naik beratnya.{" "}
              <a href="#/panduan">Artinya di Panduan → SKDN</a>
            </p>
          </>
        )}
      </Show>
    </div>
  );
}
