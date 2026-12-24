import { Note, type HelpSlide } from "@client/features/panduan/topics/shared";

/** Topik 2 (lane Kewenangan Bidan): 5 slide — prinsip, bidan (2), kader, agen. */
export const KEWENANGAN_SLIDES: HelpSlide[] = [
  {
    heading: "Prinsipnya satu kalimat",
    Body: () => (
      <div>
        <p>
          <b>
            Agen menyiapkan, bidan memutuskan, kader melaksanakan dan mencatat.
          </b>{" "}
          Ini bukan soal kepercayaan — soal siapa yang bertanggung jawab secara
          klinis dan administratif atas tiap keputusan.
        </p>
        <ul class="help-list">
          <li>
            <b>Agen (sistem):</b> memindai, mengurutkan prioritas, menyusun
            brief dan draf. Setiap langkah tercatat di Pindaian Agen.
          </li>
          <li>
            <b>Bidan:</b> menyetujui, mengirim, memutuskan rujukan, memeriksa
            pesan — semua keputusan ada di bidan.
          </li>
          <li>
            <b>Kader:</b> berkunjung membawa brief, mencatat hasil apa adanya.
            Tidak menilai klinis.
          </li>
          <li>
            <b>Ibu:</b> hanya menjawab dan memilih (datang / jadwal ulang) —
            tidak ada aplikasi baru untuk ibu.
          </li>
        </ul>
      </div>
    ),
  },
  {
    heading: "Hanya bidan: tugas & pesan",
    Body: () => (
      <ul class="help-list">
        <li>
          <b>Menyetujui atau menunda tugas</b> hasil pindaian, satu per anak.
          Tidak ada tugas yang sampai ke kader tanpa persetujuan bidan;
          penundaan wajib beralasan.
        </li>
        <li>
          <b>Mengirim tugas yang disetujui ke kader</b> sesuai wilayah RT, dan
          memeriksa pesan WhatsApp tindak lanjut sebelum terkirim ke ibu.
        </li>
        <li>
          <b>Mengelola koneksi WhatsApp posyandu</b> dan menutup siklus setelah
          evaluasi.
        </li>
      </ul>
    ),
  },
  {
    heading: "Hanya bidan: klinis & data",
    Body: () => (
      <ul class="help-list">
        <li>
          <b>Memutuskan rujukan</b>: kandidat disetujui atau ditolak, dikirim ke
          puskesmas binaan, dinyatakan selesai. Kandidat manual pun dibuat
          bidan.
        </li>
        <li>
          <b>Memverifikasi penanda gizi dari sumber</b> (misalnya BGM di
          register/KMS) di hari buka. Penanda bukan label sistem — status gizi
          anak selalu verifikasi bidan.
        </li>
        <li>
          <b>Mengubah status imunisasi</b> dan memeriksa data register yang
          masuk lewat WhatsApp ibu — draf data hanya tersimpan sesudah bidan
          memeriksanya.
        </li>
      </ul>
    ),
  },
  {
    heading: "Kader: melaksanakan, tidak memutuskan",
    Body: () => (
      <ul class="help-list">
        <li>
          Berkunjung memakai brief dan SAJI, lalu{" "}
          <b>mencatat hasil apa adanya</b> dengan kode terstruktur.
        </li>
        <li>
          <b>Tidak menyetujui tugasnya sendiri</b>, tidak mengubah alasan
          kunjungan, hanya melihat anak di RT tugasnya.
        </li>
        <li>
          <b>Tidak menilai klinis</b>: tidak memberi label gizi, tidak
          memutuskan rujukan. Ada tanda bahaya → catat (wajib), teruskan ke
          bidan hari itu juga.
        </li>
        <li>
          Pesan ke ibu hanya dari <b>template sistem</b> — bukan teks bebas dari
          ponsel pribadi.
        </li>
      </ul>
    ),
  },
  {
    heading: "Agen tidak pernah melakukan ini",
    Body: () => (
      <div>
        <ul class="help-list">
          <li>
            Menyetujui antrean, mengirim tugas, atau mengirim pesan sendiri.
          </li>
          <li>Memberi label gizi (termasuk BGM) atau memutuskan rujukan.</li>
          <li>
            Membuat atau mengubah record anak — data dari WA ibu berhenti
            sebagai draf sampai diperiksa bidan.
          </li>
        </ul>
        <Note>
          Kalau ada keputusan yang terasa “kok tidak bisa saya klik?”, itu
          biasanya batas wewenang di atas, bukan bug. Jalurnya selalu lewat
          bidan: kader mencatat dan meneruskan, bidan memutuskan.
        </Note>
      </div>
    ),
  },
];
