import { createSignal, onMount } from "solid-js";
import { bidanApi, type ImportRunDetail } from "@client/api";
import ImportPanel from "@client/features/bidan/import/ImportPanel";
import ImportStepCard from "@client/features/bidan/import/ImportStepCard";
import ImportHistoryCard from "@client/features/bidan/import/ImportHistoryCard";
import ImportHistoryModal from "@client/features/bidan/import/ImportHistoryModal";
import type { ActFn } from "@client/features/bidan/shared/types";

/**
 * Halaman Impor Data (Tahap 1) — SENGAJA terpisah dari Pindaian Agen:
 * impor adalah pekerjaan memasukkan data, pindaian adalah pekerjaan
 * agen atas data yang sudah terkonfirmasi. Satu halaman per urusan
 * supaya bidan non-teknis tidak mencampur keduanya.
 *
 * Layout: kartu unggah di kiri, Alur Impor + Riwayat Impor Terakhir
 * di kanan. Detail impor terakhir dimiliki halaman ini (diisi panel
 * unggah sesudah aksi) supaya kartu kanan selalu sinkron.
 */
export default function ImportPage(props: {
  act: ActFn;
  onValidated: (importRunId: string) => void;
}) {
  const [detail, setDetail] = createSignal<ImportRunDetail | null>(null);
  const [showHistory, setShowHistory] = createSignal(false);

  async function refreshLatest() {
    try {
      const latest = await bidanApi.latestImport();
      setDetail(latest.importRun);
    } catch {
      // Halaman tetap berguna tanpa status awal — unggahan baru akan mengisinya.
    }
  }
  onMount(() => void refreshLatest());

  return (
    <>
      <div class="impor-layout">
        <ImportPanel
          act={props.act}
          onValidated={props.onValidated}
          detail={detail}
          setDetail={setDetail}
        />
        <aside class="impor-side">
          <ImportStepCard detail={detail()} />
          <ImportHistoryCard
            detail={detail()}
            onOpenHistory={() => setShowHistory(true)}
          />
        </aside>
      </div>
      <ImportHistoryModal
        open={showHistory()}
        act={props.act}
        onValidated={(id) => {
          setShowHistory(false);
          props.onValidated(id);
        }}
        onConfirmed={() => void refreshLatest()}
        onClose={() => setShowHistory(false)}
      />
    </>
  );
}
