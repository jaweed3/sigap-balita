import { Note, type HelpSlide } from "@client/features/panduan/topics/shared";

/** Topik 4 (lane Kenapa proyek ini ada): 5 slide — rumusan, anatomi, aktor, bukti, titik potong. */
export const FUNDAMENTAL_SLIDES: HelpSlide[] = [
  {
    heading: "Rumusan masalahnya",
    Body: () => (
      <div>
        <div class="help-note small" style={{ "margin-top": "0" }}>
          Data pencatatan balita sudah ada (register/KMS, Buku KIA, ASIK,
          e-PPGBM), tetapi tidak berubah menjadi daftar kerja kunjungan rumah
          yang terprioritas. Bidan dan kader harus menyusun sendiri siapa yang
          belum datang, beratnya tidak naik, dan imunisasinya tertinggal — dari
          data yang tersebar.
        </div>
        <p>
          Pelanggan utamanya <b>bidan penanggung jawab posyandu/pustu</b>;
          pengguna lapangannya <b>kader</b> yang berkunjung. SigapBalita adalah
          lapisan tindak lanjut di atas pencatatan yang sudah ada — bukan
          aplikasi pencatatan kedua, dan ibu tidak perlu aplikasi baru.
        </p>
      </div>
    ),
  },
  {
    heading: "Dua ganjalan utama",
    Body: () => (
      <div class="help-ratio-grid">
        <div class="help-ratio">
          <b>Angka agregat ada, daftar nama tidak ada</b>
          <p class="small">
            SKDN menunjukkan masalah di level posyandu (misalnya D/S turun),
            tetapi tidak menyebut anak mana, alasan apa, dan rumah mana yang
            harus dikunjungi minggu ini.
          </p>
        </div>
        <div class="help-ratio">
          <b>Kunjungan rumah wajib, perencanaannya manual</b>
          <p class="small">
            Kerangka kerja puskesmas menempatkan kunjungan rumah kader sebagai
            mekanisme resmi — tetapi pedoman tidak menyediakan alat penyusunnya
            dari data. Daftar bergantung pada ingatan kader, dan kader yang
            paling mudah ditemui yang dikunjungi, bukan yang paling membutuhkan.
          </p>
        </div>
      </div>
    ),
  },
  {
    heading: "Kenapa alurnya terputus di mana-mana",
    Body: () => (
      <ul class="help-list">
        <li>
          <b>Ibu tidak datang itu rasional, bukan malas.</b> Biaya kehadiran
          bersifat segera (jam posyandu bertabrakan dengan kerja, jarak, anak
          sakit/tidur, lupa jadwal), manfaatnya jauh. Sebagian besar alasannya
          soal informasi dan penjadwalan.
        </li>
        <li>
          <b>Kader tidak menindaklanjuti</b> karena tugas pasca-hari-buka —
          menilai hasil, merencanakan bulan berikutnya, berkunjung — adalah
          pekerjaan tambahan tak terlihat sistem mana pun, di luar pencatatan
          ganda kertas–digital.
        </li>
        <li>
          <b>Bidan terlambat tahu</b> karena menerima laporan agregat bulanan:
          ketika D/S terlihat turun, laporan itu sudah tidak menyebut anak mana
          yang harus dicari.
        </li>
      </ul>
    ),
  },
  {
    heading: "Buktinya masalah ini nyata",
    Body: () => (
      <ul class="help-list">
        <li>
          Rata-rata bulanan 2024, sekitar <b class="num">19%</b> sasaran balita
          tidak tercatat ditimbang (Profil Kesehatan Indonesia 2024), dengan
          sebaran antarprovinsi yang sangat timpang.
        </li>
        <li>
          Stunting balita <b class="num">19,8%</b>, wasting 7,4%, underweight
          16,8% (SSGI 2024) — deteksi dini lewat penimbangan rutin adalah jalur
          resmi menemukannya sebelum memburuk.
        </li>
        <li>
          Imunisasi dasar lengkap menurut survei BPS baru{" "}
          <b class="num">63,69%</b> (anak 12–23 bulan), jauh dari target 90% —
          data imunisasi berjalan terpisah dari data posyandu.
        </li>
      </ul>
    ),
  },
  {
    heading: "Di titik mana proyek ini memotong masalah",
    Body: () => (
      <div>
        <ol class="help-steps">
          <li>
            <b>Sebelum tenggat:</b> pengingat ke ibu dengan pilihan nyata
            (datang hari-H atau dibantu jadwal ulang).
          </li>
          <li>
            <b>Hari-H lewat:</b> anak absen terflag dari data, bukan menunggu
            rekap bulanan.
          </li>
          <li>
            <b>Absen beruntun / BB tidak naik / imunisasi terlewat:</b> masuk
            antrean kunjungan terprioritas untuk diputuskan bidan.
          </li>
          <li>
            <b>Masalah menetap:</b> eskalasi ke bidan — diputuskan manusia.
          </li>
          <li>
            <b>Tanda bahaya:</b> jalur cepat langsung ke bidan, tidak menunggu
            giliran.
          </li>
        </ol>
        <Note>
          Batas klaim yang jujur: proyek ini{" "}
          <b>tidak mengklaim menurunkan stunting dari software</b>. Yang
          dibuktikan hasil prosesnya — daftar terlewat yang lengkap, kunjungan
          selesai, status anak tertangani/terjadwal ulang. Kader tetap manusia
          lapangannya; aplikasi mengubah angka SKDN menjadi daftar nama.
        </Note>
      </div>
    ),
  },
];
