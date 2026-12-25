import { createSignal, For, Show } from "solid-js";
import {
  bidanApi,
  type BidanSettings,
  type KaderAssignment,
} from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import {
  describedBy,
  focusFirstError,
  type FieldErrors,
} from "@client/lib/formValidation";

interface KaderAssignmentsFormProps {
  initial: KaderAssignment[];
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}

/** Nama kader untuk UI: penanda data demo “(sintetis)” tidak ditampilkan ke user. */
function cleanLabel(label: string | null | undefined): string {
  return (label ?? "Kader").replace(/\s*\(sintetis\)\s*$/i, "");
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

  const [errors, setErrors] = createSignal<FieldErrors>({});
  const [saved, setSaved] = createSignal<
    Record<string, { rt_rw: string; dasawisma: string }>
  >(
    Object.fromEntries(
      props.initial.map((a) => [
        a.id,
        { rt_rw: a.rt_rw, dasawisma: a.dasawisma ?? "" },
      ]),
    ),
  );
  const isDirty = (a: KaderAssignment) => {
    const d = drafts()[a.id];
    const base = saved()[a.id];
    return (
      !!d &&
      !!base &&
      (d.rt_rw !== base.rt_rw || d.dasawisma !== base.dasawisma)
    );
  };

  function save(a: KaderAssignment) {
    const d = drafts()[a.id];
    if (!d) return;
    const id = `assign-rt-${a.id}`;
    if (!d.rt_rw.trim()) {
      const errs = { [id]: "RT/RW wajib diisi." };
      setErrors(errs);
      focusFirstError(errs, [id]);
      return;
    }
    setErrors({});
    void props.act(
      async () => {
        const next = await bidanApi.updateKaderAssignment(a.id, {
          rt_rw: d.rt_rw.trim(),
          dasawisma: d.dasawisma.trim() || null,
        });
        setSaved({ ...saved(), [a.id]: { ...d } });
        props.onSaved(next);
        return next;
      },
      `Penugasan ${cleanLabel(a.kader_label)} disimpan — run agen berikutnya memakai wilayah baru.`,
    );
  }

  return (
    <div class="panel">
      <h2>Penugasan kader &amp; wilayah</h2>
      <Show
        when={props.initial.length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada penugasan kader.
          </p>
        }
      >
        <For each={props.initial}>
          {(a) => (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                save(a);
              }}
              style={{
                "border-bottom": "1px solid var(--line)",
                padding: "10px 0",
              }}
            >
              <strong>{cleanLabel(a.kader_label)}</strong>
              <div class="field" style={{ "margin-top": "8px" }}>
                <label for={`assign-rt-${a.id}`}>
                  RT/RW
                  <RequiredMark />
                </label>
                <input
                  id={`assign-rt-${a.id}`}
                  type="text"
                  required
                  aria-invalid={
                    errors()[`assign-rt-${a.id}`] ? "true" : undefined
                  }
                  aria-describedby={describedBy(
                    `assign-rt-${a.id}`,
                    errors()[`assign-rt-${a.id}`] || undefined,
                  )}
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
                <FieldError
                  id={`assign-rt-${a.id}`}
                  error={errors()[`assign-rt-${a.id}`] || undefined}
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
              <div class="form-actions">
                <button
                  type="submit"
                  class="btn btn-sm"
                  disabled={props.busy || !isDirty(a)}
                >
                  Simpan penugasan
                </button>
                <Show when={isDirty(a)}>
                  <span class="dirty-indicator" role="status">
                    Ada perubahan belum disimpan
                  </span>
                </Show>
              </div>
            </form>
          )}
        </For>
      </Show>
    </div>
  );
}
