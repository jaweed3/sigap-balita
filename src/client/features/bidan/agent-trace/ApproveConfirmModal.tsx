import { createEffect, createSignal, For, on, Show } from "solid-js";
import { bidanApi } from "@client/api";
import { FlagIcon } from "@client/components/Icons";
import {
  ageLabel,
  childDisplayName,
  motherLabel,
  parseJson,
} from "@client/lib/format";
import type { ActFn } from "@client/features/bidan/shared/types";

export interface KaderOption {
  id: string;
  label: string;
  rt_rw: string[];
}

interface ApproveConfirmModalProps {
  task: any;
  kaders: KaderOption[];
  busy: boolean;
  act: ActFn;
  onClose: () => void;
}

/**
 * Konfirmasi persetujuan bidan: satu paket — tugas disetujui, dikirim ke
 * kader penerima (default penugasan wilayah RT, bisa di-override lewat
 * dropdown), WA tugas ke kader dan pengingat WA ke ibu. Hasil sukses/gagal
 * tampil lewat FeedbackPopup dari `act` seperti aksi lain.
 */
export default function ApproveConfirmModal(props: ApproveConfirmModalProps) {
  const t = () => props.task;
  const [selectedKaderId, setSelectedKaderId] = createSignal(
    (props.task?.assigned_kader_id ?? "") as string,
  );

  createEffect(
    on(
      () => props.task?.id as string | undefined,
      () => setSelectedKaderId(props.task?.assigned_kader_id ?? ""),
    ),
  );

  const selectedKader = () =>
    props.kaders.find((k) => k.id === selectedKaderId()) ?? null;
  const overridden = () =>
    selectedKaderId() !== "" &&
    selectedKaderId() !== (t()?.assigned_kader_id ?? "");

  async function confirm() {
    const kaderId = selectedKaderId() || undefined;
    const kaderLabel = selectedKader()?.label ?? t()?.kader_label ?? "kader";
    let succeeded = false;
    await props.act(
      async () => {
        const result = await bidanApi.approveAndDispatch(t().id, kaderId);
        succeeded = true;
        return result;
      },
      `${childDisplayName(t())} disetujui — tugas terkirim ke ${kaderLabel}, pengingat ibu via WhatsApp/outbox.`,
    );
    if (succeeded) props.onClose();
  }

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi persetujuan kunjungan"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="modal-card">
        <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
          {motherLabel(t())} · {t().rt_rw}
        </div>
        <h2 style={{ margin: "0 0 4px" }}>Setujui &amp; kirim ke kader?</h2>
        <div class="small muted" style={{ "margin-bottom": "14px" }}>
          {childDisplayName(t())} · usia {ageLabel(t().date_of_birth)}. Tugas
          langsung dikirim setelah disetujui — tidak perlu kirim terpisah.
        </div>

        <div class="monitor-box" style={{ "margin-bottom": "14px" }}>
          <div class="monitor-section-title" style={{ "margin-bottom": "6px" }}>
            Alasan kunjungan
          </div>
          <ul
            style={{
              margin: 0,
              "padding-left": "18px",
              color: "var(--ink-soft)",
            }}
          >
            <For each={parseJson(t().reason_flags)}>
              {(f: any) => (
                <li
                  style={{
                    "margin-bottom": "5px",
                    display: "flex",
                    gap: "8px",
                    "align-items": "flex-start",
                  }}
                >
                  <FlagIcon code={f.code} size={16} />
                  <span>{f.detail}</span>
                </li>
              )}
            </For>
          </ul>
        </div>

        <div class="field" style={{ "margin-bottom": "16px" }}>
          <label for="approve-kader">Kirim ke kader</label>
          <Show
            when={props.kaders.length > 0}
            fallback={
              <div class="small muted">
                Penerima tugas: <b>{t()?.kader_label ?? "Kader wilayah"}</b>
              </div>
            }
          >
            <select
              id="approve-kader"
              value={selectedKaderId()}
              onChange={(e) => setSelectedKaderId(e.currentTarget.value)}
            >
              <For each={props.kaders}>
                {(k) => (
                  <option value={k.id}>
                    {k.label}
                    {k.rt_rw.length > 0
                      ? ` — wilayah ${k.rt_rw.join(", ")}`
                      : ""}
                  </option>
                )}
              </For>
            </select>
          </Show>
          <Show when={overridden()}>
            <div class="small muted" style={{ "margin-top": "6px" }}>
              Penugasan awal wilayah RT ini:{" "}
              <b>{t()?.kader_label ?? "Kader wilayah"}</b> — penerima diganti
              sesuai pilihan di atas.
            </div>
          </Show>
        </div>

        <div
          style={{
            display: "flex",
            "justify-content": "flex-end",
            gap: "8px",
            "flex-wrap": "wrap",
          }}
        >
          <span class="small muted" style={{ "margin-right": "auto" }}>
            Tekan <b>Esc</b> untuk menutup
          </span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.busy}
            onClick={() => props.onClose()}
          >
            Batal
          </button>
          <button
            type="button"
            class="btn btn-sm"
            disabled={props.busy}
            onClick={confirm}
          >
            Setujui &amp; Kirim
          </button>
        </div>
      </div>
    </div>
  );
}
