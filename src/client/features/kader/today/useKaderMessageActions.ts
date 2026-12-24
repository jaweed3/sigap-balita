import type { Accessor, Setter } from "solid-js";
import { kaderApi } from "@client/api";
import type { Feedback } from "@client/components/FeedbackPopup";
import { childDisplayName } from "@client/lib/format";

export interface KaderMessageActionsDeps {
  selected: Accessor<any>;
  offline: Accessor<boolean>;
  setFeedback: Setter<Feedback | null>;
  loadBrief: (id: string) => Promise<any>;
  refreshKeepingSelection: () => Promise<any[]>;
  run: (...args: any[]) => Promise<boolean>;
  runQueued: (...args: any[]) => Promise<"ok" | "queued" | "error">;
}

/** Aksi komunikasi kader: nomor WA ibu + kirim WA ke ibu (template server). */
export function useKaderMessageActions(deps: KaderMessageActionsDeps) {
  const {
    selected,
    offline,
    setFeedback,
    loadBrief,
    refreshKeepingSelection,
    run,
    runQueued,
  } = deps;

  async function saveMotherPhone(phone: string) {
    const t = selected();
    if (!t) return;
    const result = await runQueued(
      async () => {
        await kaderApi.updateMotherPhone(t.child_id, phone);
      },
      `Nomor WA ibu ${childDisplayName(t)} tersimpan.`,
      {
        key: `phone:${t.child_id}:${phone}`,
        kind: "phone",
        label: `Nomor WA ibu ${childDisplayName(t)}`,
        payload: { childId: t.child_id, phone },
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "ok") refreshKeepingSelection();
  }

  async function sendParentMessage(kind: "reminder" | "followup") {
    const t = selected();
    if (!t) return;
    if (offline()) {
      setFeedback({
        kind: "error",
        message:
          "Kirim WhatsApp butuh koneksi internet. Hasil kunjungan tetap bisa disimpan luring.",
        key: Date.now(),
      });
      return;
    }
    const sentInfo: {
      value: { delivered?: boolean; queued?: boolean } | null;
    } = { value: null };
    const ok = await run(
      async () => {
        sentInfo.value = await kaderApi.parentMessage(t.id, kind);
      },
      kind === "reminder"
        ? "Pengingat WA diproses."
        : "Tindak lanjut WA (template) diproses.",
    );
    if (ok) {
      if (sentInfo.value?.queued && !sentInfo.value?.delivered) {
        setFeedback({
          kind: "success",
          message:
            kind === "reminder"
              ? "Pengingat tercatat di outbox simulasi — belum terkirim via WhatsApp."
              : "Tindak lanjut tercatat di outbox simulasi — belum terkirim via WhatsApp.",
          key: Date.now(),
        });
      }
      loadBrief(t.id);
    }
  }

  return { saveMotherPhone, sendParentMessage };
}
