import { createSignal, For, Show } from "solid-js";
import { bidanApi, type BidanSettings, type ScanWeights } from "../../api";
import type { ActFn } from "./types";

const WEIGHT_FIELDS: { key: keyof ScanWeights; label: string }[] = [
  { key: "absentCurrent", label: "Belum ditimbang bulan berjalan" },
  { key: "absentStreak", label: "Absen beruntun (bonus)" },
  { key: "weightNotUp", label: "Berat tidak naik/turun" },
  { key: "immunizationMissed", label: "Imunisasi terlewat menurut sumber" },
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
  const [weights, setWeights] = createSignal<Record<string, string>>({
    absentCurrent: String(props.initial.weights.absentCurrent),
    absentStreak: String(props.initial.weights.absentStreak),
    weightNotUp: String(props.initial.weights.weightNotUp),
    immunizationMissed: String(props.initial.weights.immunizationMissed),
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
    void props.act(async () => {
      const next = await bidanApi.updateScanConfig({
        absent_months_trigger: t,
        weekly_visit_capacity_per_kader: c,
        posyandu_schedule: schedule().trim() || null,
        weights: w,
      });
      props.onSaved(next);
      return next;
    }, "Aturan pindaian disimpan — run agen berikutnya memakai skor baru.");
  }

  return (
    <div class="panel">
      <h2>Aturan pindaian</h2>
      <p class="small muted" style={{ margin: "0 0 12px" }}>
        Ambang dan bobot ini dipakai scanner pada run agen berikutnya. Rentang
        divalidasi server (ambang 1–6, kapasitas 1–50, bobot 0–100).
      </p>
      <div class="field">
        <label for="scan-trigger">
          Ambang absen beruntun (bulan) pemicu flag
        </label>
        <input
          id="scan-trigger"
          type="number"
          min="1"
          max="6"
          value={trigger()}
          onInput={(e) => setTrigger(e.currentTarget.value)}
        />
        <div class="small muted" style={{ "margin-top": "4px" }}>
          1 = absen bulan berjalan langsung terflag; bonus absen beruntun mulai
          satu bulan sesudahnya.
        </div>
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
          value={capacity()}
          onInput={(e) => setCapacity(e.currentTarget.value)}
        />
        <div class="small muted" style={{ "margin-top": "4px" }}>
          Panduan beban kerja yang tampil di ringkasan agen — antrean tetap
          disetujui bidan per anak.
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
        <div class="small muted" style={{ "margin-top": "4px" }}>
          Disebutkan bot WA saat ibu bertanya jadwal. Kosongkan untuk bawaan.
        </div>
      </div>
      <div class="small" style={{ "font-weight": 700, "margin-bottom": "6px" }}>
        Bobot skor per alasan
      </div>
      <For each={WEIGHT_FIELDS}>
        {(f) => (
          <div class="field">
            <label for={`scan-weight-${f.key}`}>{f.label}</label>
            <input
              id={`scan-weight-${f.key}`}
              type="number"
              min="0"
              max="100"
              value={weights()[f.key]}
              onInput={(e) =>
                setWeights({ ...weights(), [f.key]: e.currentTarget.value })
              }
            />
          </div>
        )}
      </For>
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
