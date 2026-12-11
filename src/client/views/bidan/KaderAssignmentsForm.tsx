import { createSignal, For, Show } from "solid-js";
import { bidanApi, type BidanSettings, type KaderAssignment } from "../../api";
import type { ActFn } from "./types";

interface KaderAssignmentsFormProps {
  initial: KaderAssignment[];
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}

/** Penugasan kader ↔ RT/dasawisma: dilihat dan diubah bidan; dipakai run agen berikutnya. */
export default function KaderAssignmentsForm(props: KaderAssignmentsFormProps) {
  const [drafts, setDrafts] = createSignal<
    Record<string, { rt_rw: string; dasawisma: string }>
  >(
    Object.fromEntries(
      props.initial.map((a) => [
        a.id,
        { rt_rw: a.rt_rw, dasawisma: a.dasawisma ?? "" },
      ]),
    ),
  );

  function save(a: KaderAssignment) {
    const d = drafts()[a.id];
    if (!d) return;
    void props.act(
      async () => {
        const next = await bidanApi.updateKaderAssignment(a.id, {
          rt_rw: d.rt_rw.trim(),
          dasawisma: d.dasawisma.trim() || null,
        });
        props.onSaved(next);
        return next;
      },
      `Penugasan ${a.kader_label ?? "kader"} disimpan — run agen berikutnya memakai wilayah baru.`,
    );
  }

  return (
    <div class="panel">
      <h2>Penugasan kader &amp; wilayah</h2>
      <p class="small muted" style={{ margin: "0 0 12px" }}>
        Anak di RT ini akan ditugaskan ke kader bersangkutan pada pindaian
        berikutnya.
      </p>
      <Show
        when={props.initial.length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada penugasan kader. Kader baru didaftarkan lewat seed/demo
            reset pada scope ini.
          </p>
        }
      >
        <For each={props.initial}>
          {(a) => (
            <div
              style={{
                "border-bottom": "1px solid var(--line)",
                padding: "10px 0",
              }}
            >
              <strong>{a.kader_label ?? "Kader"}</strong>
              <div class="field" style={{ "margin-top": "8px" }}>
                <label for={`assign-rt-${a.id}`}>RT/RW</label>
                <input
                  id={`assign-rt-${a.id}`}
                  type="text"
                  value={drafts()[a.id]?.rt_rw ?? ""}
                  onInput={(e) =>
                    setDrafts({
                      ...drafts(),
                      [a.id]: {
                        rt_rw: e.currentTarget.value,
                        dasawisma: drafts()[a.id]?.dasawisma ?? "",
                      },
                    })
                  }
                />
              </div>
              <div class="field">
                <label for={`assign-dasa-${a.id}`}>Dasawisma (opsional)</label>
                <input
                  id={`assign-dasa-${a.id}`}
                  type="text"
                  value={drafts()[a.id]?.dasawisma ?? ""}
                  onInput={(e) =>
                    setDrafts({
                      ...drafts(),
                      [a.id]: {
                        rt_rw: drafts()[a.id]?.rt_rw ?? "",
                        dasawisma: e.currentTarget.value,
                      },
                    })
                  }
                />
              </div>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={props.busy}
                onClick={() => save(a)}
              >
                Simpan penugasan
              </button>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
}
