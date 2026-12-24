import AuditTrailList from "@client/features/bidan/settings/AuditTrailList";
import { SettingsSectionHead } from "@client/features/bidan/settings/settingsShared";

export default function OtherSettingsSection(props: {
  agentRunModeIsFallback: boolean;
  sfxOn: boolean;
  onToggleSfx: () => void;
  auditTrail: any[];
  auditTotal?: number;
  showAllAudit: boolean;
  onToggleShowAllAudit: () => void;
}) {
  return (
    <>
      <SettingsSectionHead
        title="Lainnya"
        desc="Mode agen, suara aplikasi, dan riwayat perubahan."
      />
      <div
        class="panel"
        id="settings-account"
        style={{ "scroll-margin-top": "64px" }}
      >
        <h2>Mode agen</h2>
        <p class="small muted" style={{ margin: "0 0 6px" }}>
          Pindaian terakhir berjalan{" "}
          <b>
            {props.agentRunModeIsFallback
              ? "dalam mode cadangan (tanpa AI)"
              : "dengan bantuan AI"}
          </b>
          .
        </p>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          style={{ "margin-top": "10px" }}
          aria-pressed={props.sfxOn}
          onClick={props.onToggleSfx}
        >
          Suara aksi: {props.sfxOn ? "Nyala" : "Mati"}
        </button>
        <div
          style={{
            "border-top": "1px solid var(--line)",
            "margin-top": "12px",
            "padding-top": "10px",
          }}
        >
          <div
            class="small"
            style={{ "font-weight": 700, "margin-bottom": "4px" }}
          >
            Riwayat perubahan
          </div>
          <AuditTrailList
            auditTrail={props.auditTrail}
            totalAudit={props.auditTotal}
            showAllAudit={props.showAllAudit}
            onToggleShowAllAudit={props.onToggleShowAllAudit}
          />
        </div>
      </div>
    </>
  );
}
