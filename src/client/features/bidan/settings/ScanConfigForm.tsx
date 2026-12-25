import { createSignal, For, Show } from "solid-js";
import { bidanApi, type BidanSettings, type ScanWeights } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";
import FieldError, {
  FieldHelper,
  RequiredMark,
} from "@client/components/FieldError";
import {
  describedBy,
  focusFirstError,
  isDirtySnapshot,
  parseIntInRange,
  snapshotOf,
  type FieldErrors,
} from "@client/lib/formValidation";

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

/**
 * Form aturan pindaian bidan: ambang absen, kapasitas kader, jadwal, bobot
 * skor. Angka kosong/luar rentang ditolak per field (UNIDA-505), tidak
 * ada lagi Number("") yang diam-diam jadi 0.
 */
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
  const [errors, setErrors] = createSignal<FieldErrors>({});

  const currentValues = () => ({
    trigger: trigger(),
    capacity: capacity(),
    schedule: schedule(),
    ruleKind: ruleKind(),
    ruleDay: ruleDay(),
    ruleWeekday: ruleWeekday(),
    ruleNth: ruleNth(),
    weights: weights(),
  });
  const [savedSnapshot, setSavedSnapshot] = createSignal(
    snapshotOf(currentValues()),
  );
  const dirty = () => isDirtySnapshot(savedSnapshot(), currentValues());

  function clearError(id: string) {
    if (errors()[id]) setErrors({ ...errors(), [id]: "" });
  }

  function save() {
    const nextErrors: FieldErrors = {};
    const t = parseIntInRange(trigger(), "Ambang absen beruntun", 1, 6);
    if (!t.ok) nextErrors["scan-trigger"] = t.error;
    const c = parseIntInRange(
      capacity(),
      "Kapasitas kunjungan per kader per minggu",
      1,
      50,
    );
    if (!c.ok) nextErrors["scan-capacity"] = c.error;
    let day = 10;
    if (ruleKind() === "day_of_month") {
      const d = parseIntInRange(ruleDay(), "Tanggal hari buka", 1, 28);
      if (!d.ok) nextErrors["scan-rule-day"] = d.error;
      else day = d.value;
    }
    const w: Partial<ScanWeights> = {};
    for (const f of WEIGHT_FIELDS) {
      const v = parseIntInRange(weights()[f.key], `Bobot "${f.label}"`, 0, 100);
      if (!v.ok) nextErrors[`scan-weight-${f.key}`] = v.error;
      else w[f.key] = v.value;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !t.ok || !c.ok) {
      focusFirstError(nextErrors, [
        "scan-trigger",
        "scan-capacity",
        "scan-rule-day",
        ...WEIGHT_FIELDS.map((f) => `scan-weight-${f.key}`),
      ]);
      return;
    }
    const rule =
      ruleKind() === "day_of_month"
        ? ({ kind: "day_of_month", day } as const)
        : ruleKind() === "nth_weekday"
          ? ({
              kind: "nth_weekday",
              weekday: Number(ruleWeekday()),
              nth: Number(ruleNth()),
            } as const)
          : null;
    void props.act(async () => {
      const next = await bidanApi.updateScanConfig({
        absent_months_trigger: t.value,
        weekly_visit_capacity_per_kader: c.value,
        posyandu_schedule: schedule().trim() || null,
        posyandu_schedule_rule: rule,
        weights: w,
      });
      setSavedSnapshot(snapshotOf(currentValues()));
      props.onSaved(next);
      return next;
    }, "Aturan pindaian disimpan, run agen berikutnya memakai skor baru.");
  }

  const errorFor = (id: string) => errors()[id] || undefined;

  return (
    <form
      class="panel"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2>Aturan pindaian</h2>
      <div
        style={{
          display: "grid",
          "grid-template-columns": "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "0 16px",
        }}
      >
        <div class="field">
          <label for="scan-trigger">
            Ambang absen beruntun (bulan)
            <RequiredMark />
          </label>
          <input
            id="scan-trigger"
            type="number"
            min="1"
            max="6"
            required
            aria-invalid={errorFor("scan-trigger") ? "true" : undefined}
            aria-describedby={describedBy(
              "scan-trigger",
              errorFor("scan-trigger"),
              true,
            )}
            style={{ "max-width": "180px" }}
            value={trigger()}
            onInput={(e) => {
              setTrigger(e.currentTarget.value);
              clearError("scan-trigger");
            }}
          />
          <FieldHelper id="scan-trigger">
            Anak yang absen berturut-turut sebanyak ini bulan mulai
            diprioritaskan untuk dikunjungi. Rentang 1-6 bulan.
          </FieldHelper>
          <FieldError id="scan-trigger" error={errorFor("scan-trigger")} />
        </div>
        <div class="field">
          <label for="scan-capacity">
            Kapasitas kunjungan per kader per minggu
            <RequiredMark />
          </label>
          <input
            id="scan-capacity"
            type="number"
            min="1"
            max="50"
            required
            aria-invalid={errorFor("scan-capacity") ? "true" : undefined}
            aria-describedby={describedBy(
              "scan-capacity",
              errorFor("scan-capacity"),
              true,
            )}
            style={{ "max-width": "180px" }}
            value={capacity()}
            onInput={(e) => {
              setCapacity(e.currentTarget.value);
              clearError("scan-capacity");
            }}
          />
          <FieldHelper id="scan-capacity">
            Batas tugas kunjungan yang dibagikan ke tiap kader dalam seminggu.
            Rentang 1-50 kunjungan.
          </FieldHelper>
          <FieldError id="scan-capacity" error={errorFor("scan-capacity")} />
        </div>
      </div>
      <div class="field">
        <label for="scan-schedule">Jadwal hari buka posyandu</label>
        <input
          id="scan-schedule"
          type="text"
          placeholder="Sabtu pertama tiap bulan pukul 08.00-11.00"
          aria-describedby={describedBy("scan-schedule", undefined, true)}
          value={schedule()}
          onInput={(e) => setSchedule(e.currentTarget.value)}
        />
        <FieldHelper id="scan-schedule">
          Teks bebas yang ditampilkan ke ibu; boleh dikosongkan.
        </FieldHelper>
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
          <label for="scan-rule-day">
            Tanggal hari buka (1-28)
            <RequiredMark />
          </label>
          <input
            id="scan-rule-day"
            type="number"
            min="1"
            max="28"
            required
            aria-invalid={errorFor("scan-rule-day") ? "true" : undefined}
            aria-describedby={describedBy(
              "scan-rule-day",
              errorFor("scan-rule-day"),
              true,
            )}
            style={{ "max-width": "180px" }}
            value={ruleDay()}
            onInput={(e) => {
              setRuleDay(e.currentTarget.value);
              clearError("scan-rule-day");
            }}
          />
          <FieldHelper id="scan-rule-day">
            Tanggal yang sama tiap bulan; dibatasi 28 agar selalu ada di semua
            bulan.
          </FieldHelper>
          <FieldError id="scan-rule-day" error={errorFor("scan-rule-day")} />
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
      <p
        class="field-helper"
        style={{ "margin-top": 0, "margin-bottom": "10px" }}
      >
        Makin besar bobot, makin tinggi prioritas anak dengan alasan itu. Bobot
        0 berarti alasan tersebut tidak menambah skor. Rentang 0-100.
      </p>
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
              <label for={`scan-weight-${f.key}`}>
                {f.label}
                <RequiredMark />
              </label>
              <input
                id={`scan-weight-${f.key}`}
                type="number"
                min="0"
                max="100"
                required
                aria-invalid={
                  errorFor(`scan-weight-${f.key}`) ? "true" : undefined
                }
                aria-describedby={describedBy(
                  `scan-weight-${f.key}`,
                  errorFor(`scan-weight-${f.key}`),
                )}
                style={{ "max-width": "160px" }}
                value={weights()[f.key]}
                onInput={(e) => {
                  setWeights({
                    ...weights(),
                    [f.key]: e.currentTarget.value,
                  });
                  clearError(`scan-weight-${f.key}`);
                }}
              />
              <FieldError
                id={`scan-weight-${f.key}`}
                error={errorFor(`scan-weight-${f.key}`)}
              />
            </div>
          )}
        </For>
      </div>
      <div class="form-actions">
        <button
          type="submit"
          class="btn btn-sm"
          disabled={props.busy || !dirty()}
        >
          Simpan aturan pindaian
        </button>
        <Show when={dirty()}>
          <span class="dirty-indicator" role="status">
            Ada perubahan belum disimpan
          </span>
        </Show>
      </div>
    </form>
  );
}
