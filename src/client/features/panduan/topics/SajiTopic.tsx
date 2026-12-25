import { For, Show } from "solid-js";
import { OUTCOME_LABELS, type OutcomeCode } from "@shared/types";
import { NOTES_REQUIRED_OUTCOMES } from "@shared/kaderSummary";
import { Note, type HelpSlide } from "@client/features/panduan/topics/shared";

const STEPS: Record<string, { label: string; desc: string }> = {
  S: {
    label: "Salam",
    desc: "Sapa ibu dan anak, perkenalkan diri sebagai kader posyandu setempat. Kader datang sebagai tetangga yang dikenal, bukan petugas yang menghakimi.",
  },
  A: {
    label: "Ajak bicara",
    desc: "Tanyakan kabar anak dan kendala yang membuat ibu tidak hadir di hari buka — jam kerja? tidak ada yang mengantar? anak sakit? lupa? Dengarkan dulu, jangan langsung menasihati.",
  },
  J: {
    label: "Jelaskan & bantu",
    desc: "Sampaikan alasan kunjungan dari brief dengan bahasa polos (misalnya berat tidak naik, imunisasi tertinggal), lalu bantu ibu menjadwalkan ke posyandu atau pustu.",
  },
  I: {
    label: "Ingatkan KIA",
    desc: "Tutup dengan satu jadwal konkret: bawa Buku KIA, jadwal imunisasi kejar, dan kapan posyandu berikutnya — supaya niat ibu tidak berhenti di obrolan.",
  },
};

const FOLLOWUP: Record<OutcomeCode, string> = {
  VISITED_BRING_CHILD: "Selesai — ibu menyanggupi membawa anak ke posyandu.",
  VISITED_IMMUNIZATION_SCHEDULE: "Selesai — imunisasi dijadwalkan ke pustu.",
  MOVED: "Tercatat pindah domisili agar tidak terus dicari.",
  DANGER_SIGN:
    "Eskalasi ke bidan hari itu juga; tercatat sebagai kandidat rujukan.",
  HOUSE_EMPTY: "Tugas terjadwal ulang, muncul lagi untuk kunjungan ulang.",
  CHILD_SICK: "Tugas terjadwal ulang — kesehatan anak didahulukan.",
  REFUSED: "Keputusan ibu dihormati; tugas terjadwal ulang.",
  RESCHEDULE_PARENT_CHOICE: "Jadwal lain disepakati bersama orang tua.",
};

function StepCards(props: { letters: string[] }) {
  return (
    <div class="help-letter-grid">
      <For each={props.letters}>
        {(letter) => (
          <div class="help-letter">
            <div class="help-letter-badge num">{letter}</div>
            <div>
              <b>{STEPS[letter].label}</b>
              <div class="small muted">{STEPS[letter].desc}</div>
            </div>
          </div>
        )}
      </For>
    </div>
  );
}

function OutcomeRows(props: { codes: OutcomeCode[] }) {
  return (
    <table class="help-table">
      <thead>
        <tr>
          <th>Hasil yang dicatat</th>
          <th>Sesudahnya</th>
        </tr>
      </thead>
      <tbody>
        <For each={props.codes}>
          {(code) => (
            <tr>
              <td>
                {OUTCOME_LABELS[code]}
                <Show when={NOTES_REQUIRED_OUTCOMES.includes(code)}>
                  <span class="help-required-badge">catatan wajib</span>
                </Show>
              </td>
              <td>{FOLLOWUP[code]}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}

/** Topik 3 (lane SAJI): 5 slide — pengantar, S/A, J/I, hasil selesai, hasil lanjut. */
export const SAJI_SLIDES: HelpSlide[] = [
  {
    heading: "SAJI: cara bicara 4 langkah",
    Body: () => (
      <div>
        <p>
          <b>SAJI</b> adalah format kunjungan kader yang diajarkan Kemenkes —{" "}
          <b>S</b>alam, <b>A</b>jak bicara, <b>J</b>elaskan dan bantu, <b>I</b>
          ngatkan. Checklist-nya ada di panel tugas kader. Urutannya sengaja:
          dengarkan dulu kendalanya, baru bantu menjadwalkan. Saat berkunjung
          kader juga memeriksa Buku KIA untuk menemukan layanan yang terlewat
          dan tanda bahaya.
        </p>
        <StepCards letters={["S", "A", "J", "I"]} />
      </div>
    ),
  },
  {
    heading: "S & A: mulai dengan mendengar",
    Body: () => <StepCards letters={["S", "A"]} />,
  },
  {
    heading: "J & I: bantu, lalu kunci jadwal",
    Body: () => <StepCards letters={["J", "I"]} />,
  },
  {
    heading: "Hasil dicatat: kunjungan selesai",
    Body: () => (
      <div>
        <p class="small muted" style={{ "margin-top": "0" }}>
          Sesudah bicara, kader memilih satu hasil. Tiga hasil ini menutup
          tugas:
        </p>
        <OutcomeRows
          codes={[
            "VISITED_BRING_CHILD",
            "VISITED_IMMUNIZATION_SCHEDULE",
            "MOVED",
          ]}
        />
      </div>
    ),
  },
  {
    heading: "Hasil dicatat: lanjut lagi / eskalasi",
    Body: () => (
      <div>
        <OutcomeRows
          codes={[
            "DANGER_SIGN",
            "HOUSE_EMPTY",
            "CHILD_SICK",
            "REFUSED",
            "RESCHEDULE_PARENT_CHOICE",
          ]}
        />
        <Note>
          Hasil bertanda <b>catatan wajib</b> tidak bisa disimpan tanpa catatan
          — bidan membacanya untuk tindak lanjut. Tulis singkat dan faktual: apa
          yang dilihat dan disepakati, bukan kesimpulan kesehatan anak.
        </Note>
      </div>
    ),
  },
];
