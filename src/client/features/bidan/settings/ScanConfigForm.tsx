import { createSignal, For, Show } from "solid-js";
import { bidanApi, type BidanSettings, type ScanWeights } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";

const WEIGHT_FIELDS: { key: keyof ScanWeights; label: string }[] = [
  { key: "absentCurrent", label: "Belum ditimbang bulan berjalan" },
  { key: "absentStreak", label: "Absen beruntun (bonus)" },
  { key: "weightNotUp", label: "Berat tidak naik/turun" },
  { key: "immunizationMissed", label: "Imunisasi terlewat menurut sumber" },
  { key: "immunizationDue", label: "Imunisasi jatuh tempo" },
  { key: "heightNotMeasured", label: "Tinggi badan belum diukur" },
  { key: "ageUnder12", label: "Usia di bawah 12 bulan" },
];

interface ScanConfigFormProps {
  initial: BidanSettings["scan_config"];
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}

/** Form aturan pindaian bidan: ambang absen, kapasitas kader, jadwal, bobot skor. */
export default function ScanConfigForm(props: ScanConfigFormProps) {
  const [trigger, setTrigger] = createSignal(
    String(props.initial.absent_months_trigger),
  );
  const [capacity, setCapacity] = createSignal(
    String(props.initial.weekly_visit_capacity_per_kader),
  );
  const [schedule, setSchedule] = createSignal(
    props.initial.posyandu_schedule ?? "",
  );
  const initialRule = props.initial.posyandu_schedule_rule;
  const [ruleKind, setRuleKind] = createSignal(
    initialRule ? initialRule.kind : "none",
  );
  const [ruleDay, setRuleDay] = createSignal(
    String(initialRule?.kind === "day_of_month" ? initialRule.day : 10),
  );
  const [ruleWeekday, setRuleWeekday] = createSignal(
    String(initialRule?.kind === "nth_weekday" ? initialRule.weekday : 6),
  );
  const [ruleNth, setRuleNth] = createSignal(
    String(initialRule?.kind === "nth_weekday" ? initialRule.nth : 1),
  );
  const [weights, setWeights] = createSignal<Record<string, string>>({
    absentCurrent: String(props.initial.weights.absentCurrent),
    absentStreak: String(props.initial.weights.absentStreak),
    weightNotUp: String(props.initial.weights.weightNotUp),
    immunizationMissed: String(props.initial.weights.immunizationMissed),
    immunizationDue: String(props.initial.weights.immunizationDue),
    heightNotMeasured: String(props.initial.weights.heightNotMeasured),
    ageUnder12: String(props.initial.weights.ageUnder12),
  });
  const [localError, setLocalError] = createSignal("");

  function save() {
    setLocalError("");
    const t = Number(trigger());
    const c = Number(capacity());
    const w: Partial<ScanWeights> = {};
    for (const f of WEIGHT_FIELDS) {
      const v = Number(weights()[f.key]);
      if (!Number.isInteger(v)) {
        setLocalError(`Bobot "${f.label}" harus bilangan bulat.`);
        return;
      }
      w[f.key] = v;
    }
    if (!Number.isInteger(t) || !Number.isInteger(c)) {
      setLocalError("Ambang absen dan kapasitas harus bilangan bulat.");
      return;
    }
    const rule =
      ruleKind() === "day_of_month"
        ? ({ kind: "day_of_month", day: Number(ruleDay()) } as const)
        : ruleKind() === "nth_weekday"
          ? ({
              kind: "nth_weekday",
              weekday: Number(ruleWeekday()),
              nth: Number(ruleNth()),
            } as const)
          : null;
    void props.act(async () => {
      const next = await bidanApi.updateScanConfig({
        absent_months_trigger: t,
        weekly_visit_capacity_per_kader: c,
        posyandu_schedule: schedule().trim() || null,
        posyandu_schedule_rule: rule,
        weights: w,
      });
      props.onSaved(next);
      return next;
    }, "Aturan pindaian disimpan — run agen berikutnya memakai skor baru.");
  }

  return (
    <div class="panel">
      <h2>Aturan pindaian</h2>
      <div
        style={{
          display: "grid",
          "grid-template-columns": "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "0 16px",
        }}
      >
        <div class="field">
          <label for="scan-trigger">Ambang absen beruntun (bulan)</label>
          <input
            id="scan-trigger"
            type="number"
            min="1"
            max="6"
            style={{ "max-width": "180px" }}
            value={trigger()}
            onInput={(e) => setTrigger(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="scan-capacity">
            Kapasitas kunjungan per kader per minggu
          </label>
          <input
            id="scan-capacity"
            type="number"
            min="1"
            max="50"
            style={{ "max-width": "180px" }}
            value={capacity()}
            onInput={(e) => setCapacity(e.currentTarget.value)}
          />
        </div>
      </div>
      <div class="field">
        <label for="scan-schedule">Jadwal hari buka posyandu</label>
        <input
          id="scan-schedule"
          type="text"
          placeholder="Sabtu pertama tiap bulan pukul 08.00–11.00"
          value={schedule()}
          onInput={(e) => setSchedule(e.currentTarget.value)}
        />
      </div>
      <div class="field">
        <label for="scan-rule-kind">
          Aturan jadwal untuk pengingat H-2/H-1/hari-H
        </label>
        <select
          id="scan-rule-kind"
          value={ruleKind()}
          onChange={(e) => setRuleKind(e.currentTarget.value)}
        >
          <option value="none">Belum diatur</option>
          <option value="day_of_month">Tanggal tetap tiap bulan</option>
          <option value="nth_weekday">Minggu ke-n pada hari tertentu</option>
        </select>
      </div>
      <Show when={ruleKind() === "day_of_month"}>
        <div class="field">
          <label for="scan-rule-day">Tanggal hari buka (1–28)</label>
          <input
            id="scan-rule-day"
            type="number"
            min="1"
            max="28"
            style={{ "max-width": "180px" }}
            value={ruleDay()}
            onInput={(e) => setRuleDay(e.currentTarget.value)}
          />
        </div>
      </Show>
      <Show when={ruleKind() === "nth_weekday"}>
        <div
          style={{
            display: "grid",
            "grid-template-columns": "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "0 16px",
          }}
        >
          <div class="field">
            <label for="scan-rule-nth">Minggu ke-</label>
            <select
              id="scan-rule-nth"
              value={ruleNth()}
              onChange={(e) => setRuleNth(e.currentTarget.value)}
            >
              <option value="1">Pertama</option>
              <option value="2">Kedua</option>
              <option value="3">Ketiga</option>
              <option value="4">Keempat</option>
              <option value="5">Kelima</option>
            </select>
          </div>
          <div class="field">
            <label for="scan-rule-weekday">Hari</label>
            <select
              id="scan-rule-weekday"
              value={ruleWeekday()}
              onChange={(e) => setRuleWeekday(e.currentTarget.value)}
            >
              <option value="1">Senin</option>
              <option value="2">Selasa</option>
              <option value="3">Rabu</option>
              <option value="4">Kamis</option>
              <option value="5">Jumat</option>
              <option value="6">Sabtu</option>
              <option value="0">Minggu</option>
            </select>
          </div>
        </div>
      </Show>
      <div class="small" style={{ "font-weight": 700, "margin-bottom": "6px" }}>
        Bobot skor per alasan
      </div>
      <div
        style={{
          display: "grid",
          "grid-template-columns": "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "0 16px",
        }}
      >
        <For each={WEIGHT_FIELDS}>
          {(f) => (
            <div class="field">
              <label for={`scan-weight-${f.key}`}>{f.label}</label>
              <input
                id={`scan-weight-${f.key}`}
                type="number"
                min="0"
                max="100"
                style={{ "max-width": "160px" }}
                value={weights()[f.key]}
                onInput={(e) =>
                  setWeights({ ...weights(), [f.key]: e.currentTarget.value })
                }
              />
            </div>
          )}
        </For>
      </div>
      <Show when={localError()}>
        <p class="small" style={{ color: "var(--rose, #b91c1c)" }}>
          {localError()}
        </p>
      </Show>
      <button
        type="button"
        class="btn btn-sm"
        disabled={props.busy}
        onClick={save}
      >
        Simpan aturan pindaian
      </button>
    </div>
  );
}
