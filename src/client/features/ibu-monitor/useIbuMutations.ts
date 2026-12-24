import type { Setter } from "solid-js";
import { api, unwrap } from "@client/api";
import type { Feedback } from "@client/components/FeedbackPopup";
import type { ChildProfileInput } from "@client/components/ChildDetailModal";
import type { NewMotherInput } from "@client/components/AddMotherModal";
import { childDisplayName } from "@client/lib/format";

export interface IbuMutationsDeps {
  setBusyRef: Setter<boolean>;
  setFeedback: Setter<Feedback | null>;
  setShowAdd: Setter<boolean>;
  load: () => Promise<void>;
  /** Beri tahu container bidan untuk memuat ulang summary (badge sidebar). */
  onDataChanged?: () => void;
}

/** Mutasi detail/tambah ibu & balita dari monitor data ibu. */
export function useIbuMutations(deps: IbuMutationsDeps) {
  const { setBusyRef, setFeedback, setShowAdd, load, onDataChanged } = deps;

  async function createReferral(child: any, reason: string) {
    if (!reason) return;
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any).referrals.post({ child_id: child.id, reason }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Kandidat rujukan ${childDisplayName(child)} dibuat — lanjutkan keputusan & pengirimannya di menu Rujukan.`,
        key: Date.now(),
      });
      await load();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal membuat kandidat rujukan.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function saveProfile(
    child: any,
    input: ChildProfileInput,
  ): Promise<boolean> {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          .profile.post(input) as any,
      );
      setFeedback({
        kind: "success",
        message: `Profil ${childDisplayName(child)} diperbarui.`,
        key: Date.now(),
      });
      await load();
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan profil.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyRef(false);
    }
  }

  async function saveMotherPhone(child: any, phone: string) {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          .phone.post({ phone }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Nomor WA ibu ${childDisplayName(child)} tersimpan.`,
        key: Date.now(),
      });
      await load();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan nomor WA ibu.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function sendRegisterInvite(child: any) {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          ["register-invite"].post() as any,
      );
      setFeedback({
        kind: "success",
        message: `Undangan isi data terkirim ke WhatsApp ibu ${childDisplayName(child)}.`,
        key: Date.now(),
      });
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mengirim undangan isi data.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function decideRegisterUpdate(
    child: any,
    decision: "APPROVE" | "REJECT",
  ) {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          ["register-update"].decide.post({ decision }) as any,
      );
      setFeedback({
        kind: "success",
        message:
          decision === "APPROVE"
            ? `Perubahan data WA untuk ${childDisplayName(child)} disetujui dan diterapkan.`
            : `Perubahan data WA untuk ${childDisplayName(child)} ditolak.`,
        key: Date.now(),
      });
      await load();
      onDataChanged?.();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal memutuskan perubahan data WA.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function createChild(data: NewMotherInput): Promise<boolean> {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any).children.post({
          mother_name: data.mother_name,
          mother_phone: data.mother_phone,
          child_name: data.child_name,
          date_of_birth: data.date_of_birth,
          sex: data.sex,
          rt_rw: data.rt_rw,
          source: data.source,
          health_history: data.health_history ?? null,
          allergies: data.allergies ?? null,
          blood_type: data.blood_type ?? null,
        }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Data Ibu ${data.mother_name} & balita ${data.child_name} tersimpan.`,
        key: Date.now(),
      });
      setShowAdd(false);
      await load();
      onDataChanged?.();
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan data ibu & balita.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyRef(false);
    }
  }

  async function sendNewWaInvite(phone: string): Promise<boolean> {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any).children["register-invite-by-phone"].post({
          phone,
        }) as any,
      );
      setFeedback({
        kind: "success",
        message:
          "Undangan isi data terkirim ke WhatsApp ibu. Tunggu balasan ibu — kolom akan terisi otomatis setelah ia mengonfirmasi ke bot.",
        key: Date.now(),
      });
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mengirim undangan WhatsApp.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyRef(false);
    }
  }

  async function fetchWaDraft(phone: string) {
    try {
      return await unwrap(
        (api.api as any).children["register-draft"].get({
          query: { phone },
        }) as any,
      );
    } catch {
      return { status: "none", draft: null };
    }
  }

  return {
    createReferral,
    saveProfile,
    saveMotherPhone,
    sendRegisterInvite,
    decideRegisterUpdate,
    createChild,
    sendNewWaInvite,
    fetchWaDraft,
  };
}
