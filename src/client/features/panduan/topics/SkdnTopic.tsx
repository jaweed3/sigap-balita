import { For, Show } from "solid-js";
import { Note, type HelpSlide } from "@client/features/panduan/topics/shared";

const LETTER_LINES: Array<{ letter: string; name: string; line: string }> = [
  {
    letter: "S",
    name: "Seluruh balita",
    line: "semua balita sasaran di wilayah",
  },
  {
    letter: "K",
    name: "Punya Buku KIA",
    line: "balita yang tercatat memiliki Buku KIA",
  },
  {
    letter: "D",
    name: "Ditimbang",
    line: "balita yang datang ditimbang bulan ini",
  },
  {
    letter: "N",
    name: "Berat naik",
    line: "dari yang ditimbang, yang beratnya naik",
  },
];

const DETAIL: Record<string, { name: string; desc: string }> = {
  S: {
    name: "Seluruh balita",
    desc: "Semua balita sasaran yang terdaftar di wilayah posyandu pada periode ini — tidak peduli datang atau tidak. Ini penyebut (pembagi) paling besar.",
  },
  K: {
    name: "Punya Buku KIA",
    desc: "Balita yang tercatat memiliki Buku KIA di register. Buku KIA adalah catatan kesehatan anak yang disimpan di rumah dan dibawa setiap ke posyandu.",
  },
  D: {
    name: "Ditimbang",
    desc: "Balita yang benar-benar datang dan ditimbang pada hari buka posyandu bulan ini.",
  },
  N: {
    name: "Berat naik",
    desc: "Dari anak yang ditimbang (D), yang berat badannya naik dibanding penimbangan sebelumnya. Penimbangan pertama belum dihitung “naik” karena belum ada pembanding.",
  },
};

const RATIOS: Array<{
  ratio: string;
  name: string;
  formula: string;
  desc: string;
  lowMeans: string;
}> = [
  {
    ratio: "D/S",
    name: "Partisipasi penimbangan",
    formula: "D ÷ S × 100%",
    desc: "Dari semua balita, berapa persen yang datang ditimbang bulan ini.",
    lowMeans:
      "Rendah = banyak anak tidak datang — inilah yang menjadi daftar kunjungan (alasan absen).",
  },
  {
    ratio: "D/K",
    name: "Kesinambungan",
    formula: "D ÷ K × 100%",
    desc: "Dari yang punya Buku KIA, berapa persen yang datang ditimbang bulan ini.",
    lowMeans:
      "Rendah = buku ada di rumah, anak tidak dibawa — kunjungan kader mengingatkan membawa Buku KIA.",
  },
  {
    ratio: "N/D",
    name: "Kenaikan berat badan",
    formula: "N ÷ D × 100%",
    desc: "Dari yang ditimbang, berapa persen yang beratnya naik dari bulan sebelumnya.",
    lowMeans:
      "Rendah = banyak BB tidak naik — ditelusuri per anak lewat daftar kunjungan, bukan dari angka saja.",
  },
];

function LetterCards(props: { letters: string[] }) {
  return (
    <div class="help-letter-grid">
      <For each={props.letters}>
        {(letter) => (
          <div class="help-letter">
            <div class="help-letter-badge num">{letter}</div>
            <div>
              <b>{DETAIL[letter].name}</b>
              <div class="small muted">{DETAIL[letter].desc}</div>
            </div>
          </div>
        )}
      </For>
    </div>
  );
}

/** Topik 1 (lane SKDN): 5 slide — pengantar, S/K, D/N, rasio, contoh hitung. */
export const SKDN_SLIDES: HelpSlide[] = [
  {
    heading: "SKDN itu ringkasan satu bulan",
    Body: () => (
      <div>
        <p>
          SKDN adalah ringkasan penimbangan anak di satu posyandu dalam satu
          bulan, ditulis <b>S, K, D, N</b>. Dibaca di level wilayah — bukan
          nilai rapor satu anak. Dari angka yang bolong inilah agen menyusun
          daftar nama yang perlu dikunjungi.
        </p>
        <div class="help-letter-grid">
          <For each={LETTER_LINES}>
            {(l) => (
              <div class="help-letter">
                <div class="help-letter-badge num">{l.letter}</div>
                <div>
                  <b>{l.name}</b>
                  <div class="small muted">{l.line}</div>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
    ),
  },
  {
    heading: "S dan K: siapa saja, siapa punya buku",
    Body: () => <LetterCards letters={["S", "K"]} />,
  },
  {
    heading: "D dan N: ditimbang, lalu naik",
    Body: () => <LetterCards letters={["D", "N"]} />,
  },
  {
    heading: "Tiga rasio yang dibaca dari SKDN",
    Body: () => (
      <div class="help-ratio-grid">
        <For each={RATIOS}>
          {(r) => (
            <div class="help-ratio">
              <div class="help-ratio-head">
                <span class="help-ratio-name num">{r.ratio}</span>
                <span class="small muted">{r.formula}</span>
              </div>
              <b>{r.name}</b>
              <p class="small">{r.desc}</p>
              <p class="small muted">{r.lowMeans}</p>
            </div>
          )}
        </For>
      </div>
    ),
  },
  {
    heading: "Contoh hitung",
    Body: (props) => (
      <div>
        <table class="help-table">
          <thead>
            <tr>
              <th>Huruf</th>
              <th>Jumlah</th>
              <th>Cara baca</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="num">S</td>
              <td class="num">120</td>
              <td>120 balita sasaran di wilayah.</td>
            </tr>
            <tr>
              <td class="num">K</td>
              <td class="num">110</td>
              <td>110 anak tercatat punya Buku KIA.</td>
            </tr>
            <tr>
              <td class="num">D</td>
              <td class="num">84</td>
              <td>84 anak datang dan ditimbang bulan ini.</td>
            </tr>
            <tr>
              <td class="num">N</td>
              <td class="num">58</td>
              <td>58 dari 84 anak itu beratnya naik.</td>
            </tr>
          </tbody>
        </table>
        <ul class="help-list">
          <li>
            <b class="num">D/S = 70%</b> — 36 anak tidak datang dan masuk
            kandidat kunjungan.
          </li>
          <li>
            <b class="num">D/K = 76,4%</b> — dari yang punya Buku KIA, sekitar
            tiga per empat datang.
          </li>
          <li>
            <b class="num">N/D = 69%</b> — sisanya perlu dilihat alasannya satu
            per satu.
          </li>
        </ul>
        <Show
          when={props.role === "KADER"}
          fallback={
            <Note>
              Di aplikasi: S/K/D/N tampil di panel SKDN <b>Pindaian Agen</b>,
              D/S di <b>Ringkasan siklus ini</b>. SKDN konteksnya bidan —
              keputusan per anak tetap di Data Anak Perlu Kunjungan.
            </Note>
          }
        >
          <Note>
            Kader tidak perlu menghitung SKDN — tugas kader datang dari pindaian
            per anak, alasannya tertulis di kartu tugas Hari Ini.
          </Note>
        </Show>
      </div>
    ),
  },
];
