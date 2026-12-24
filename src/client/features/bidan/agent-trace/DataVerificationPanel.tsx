import { For, Show } from "solid-js";
import type { DataVerificationItem, ScanTriageSummary } from "@shared/types";
import { displayText } from "@client/lib/agentModeLabel";
import mascotWonder from "@client/assets/mascot-wonder.webp"; // berpikir — tidak ada data perlu verifikasi

/**
 * Jalur verifikasi data (UNIDA-533): terpisah dari antrean kunjungan,
 * dengan alasan spesifik per anak. Tidak ada tombol kunjungan atau
 * persetujuan kunjungan pada jalur ini.
 */
export default function DataVerificationPanel(props: {
  triage:
    (ScanTriageSummary & { verification_items: DataVerificationItem[] }) | null;
}) {
  const items = () => props.triage?.verification_items ?? [];

  return (
    <section
      class="panel agent-verification"
      aria-labelledby="agent-verification-title"
    >
      <div class="agent-demo-head">
        <div>
          <h2 id="agent-verification-title" style={{ "margin-bottom": "4px" }}>
            Daftar verifikasi data
          </h2>
          <p class="small muted" style={{ margin: 0 }}>
            Catatan register yang kosong, basi, atau bertentangan. Anak di jalur
            ini belum masuk antrean kunjungan sampai datanya diperbaiki.
          </p>
        </div>
        <div class="agent-triage-counts small num" role="status">
          <span class="chip chip-teal">
            Perlu kunjungan: {props.triage?.needs_visit ?? 0}
          </span>
          <span class="chip chip-amber">
            Perlu verifikasi data: {props.triage?.needs_verification ?? 0}
          </span>
        </div>
      </div>

      <Show
        when={items().length > 0}
        fallback={
          <div class="agent-empty-mascot">
            <img src={mascotWonder} alt="" aria-hidden="true" />
            <p class="small muted" style={{ margin: 0 }}>
              Tidak ada anak pada jalur verifikasi data dari pindaian terakhir.
            </p>
          </div>
        }
      >
        <ul class="agent-verification-list">
          <For each={items()}>
            {(item) => (
              <li class="agent-verification-row">
                <div class="agent-verification-head">
                  <strong>Anak di {item.rt_rw || "RT"}</strong>
                  <span class="small muted">
                    {item.reasons.length} catatan perlu diperiksa
                  </span>
                </div>
                <ul class="agent-verification-reasons small">
                  <For each={item.reasons}>
                    {(reason) => <li>{displayText(reason)}</li>}
                  </For>
                </ul>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}
