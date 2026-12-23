import { Show } from "solid-js";
import type { PublicUser } from "../../../shared/types";
import HelpPage from "../panduan/HelpPage";
import IbuMonitorView from "../IbuMonitorView";
import VaksinView from "../VaksinView";
import AgentTracePage from "../bidan/AgentTracePage";
import ImportPage from "../bidan/ImportPage";
import ImportValidationPage from "../bidan/ImportValidationPage";
import EvalPage from "../bidan/EvalPage";
import ReferralsSection from "../bidan/ReferralsSection";
import SettingsPage from "../bidan/SettingsPage";
import type { ActFn, PageTab } from "../bidan/types";

export default function BidanPages(props: {
  page: PageTab;
  data: any;
  evalData: any;
  busy: boolean;
  act: ActFn;
  referrals: any[];
  puskesmasName: string;
  confirmClose: boolean;
  confirmReset: boolean;
  onConfirmCloseChange: (value: boolean) => void;
  onConfirmResetChange: (value: boolean) => void;
  onOpenTask: (taskId: string) => void;
  onOpenReferrals: () => void;
  onDataChanged: () => void;
  onOpenVaccines: () => void;
  importRunId: string | undefined;
  onValidated: (id: string) => void;
  onBackImport: () => void;
  onOpenAgent: () => void;
  onReplayTour: () => void;
  user: PublicUser;
  onLogout: () => void;
}) {
  return (
    <>
      <Show when={props.page === "ibu"}>
        <IbuMonitorView
          puskesmasName={props.puskesmasName}
          onOpenReferrals={props.onOpenReferrals}
          onOpenVaccines={props.onOpenVaccines}
          onDataChanged={props.onDataChanged}
        />
      </Show>

      <Show when={props.page === "vaksin"}>
        <VaksinView />
      </Show>

      {/* PAGE 2: RUJUKAN — alur & transisi dihitung backend (domain/referral.ts) */}
      <Show when={props.page === "referrals"}>
        <ReferralsSection
          data={props.data}
          referrals={props.referrals}
          busy={props.busy}
          act={props.act}
          puskesmasName={props.puskesmasName}
        />
      </Show>

      <Show when={props.page === "eval"}>
        <EvalPage
          data={props.data}
          evalData={props.evalData}
          busy={props.busy}
          act={props.act}
          confirmClose={props.confirmClose}
          confirmReset={props.confirmReset}
          onConfirmCloseChange={props.onConfirmCloseChange}
          onConfirmResetChange={props.onConfirmResetChange}
          onOpenTask={props.onOpenTask}
          isDemo={props.user.is_demo}
        />
      </Show>

      {/* Halaman IMPOR DATA — terpisah dari pindaian agen (satu urusan per halaman) */}
      <Show when={props.page === "import"}>
        <ImportPage act={props.act} onValidated={props.onValidated} />
      </Show>

      {/* Halaman VALIDASI IMPOR — verdict per baris + keputusan threshold, sebelum konfirmasi */}
      <Show when={props.page === "import-validation"}>
        <ImportValidationPage
          importRunId={props.importRunId}
          act={props.act}
          onBackImport={props.onBackImport}
          onOpenAgent={props.onOpenAgent}
        />
      </Show>

      {/* PAGE 4: PINDAIAN AGEN — ringkasan di atas, langkah diterjemahkan backend (domain/agentTrace.ts) */}
      <Show when={props.page === "agent"}>
        <AgentTracePage data={props.data} busy={props.busy} act={props.act} />
      </Show>

      {/* SECTION KHUSUS: PANDUAN — hub bantuan per topik (SKDN di urutan pertama) */}
      <Show when={props.page === "panduan"}>
        <HelpPage role="BIDAN" onReplayTour={props.onReplayTour} />
      </Show>

      {/* PAGE 5: PENGATURAN — koneksi WhatsApp (Baileys) + akun */}
      <Show when={props.page === "settings"}>
        <SettingsPage
          data={props.data}
          user={props.user}
          onLogout={props.onLogout}
          act={props.act}
          busy={props.busy}
        />
      </Show>
    </>
  );
}
