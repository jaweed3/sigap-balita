import ImportPanel from "./ImportPanel";
import type { ActFn } from "./types";

/**
 * Halaman Impor Data (Tahap 1) — SENGAJA terpisah dari Pindaian Agen:
 * impor adalah pekerjaan memasukkan data, pindaian adalah pekerjaan
 * agen atas data yang sudah terkonfirmasi. Satu halaman per urusan
 * supaya bidan non-teknis tidak mencampur keduanya.
 */
export default function ImportPage(props: {
  act: ActFn;
  onValidated: (importRunId: string) => void;
}) {
  return (
    <>
      <div class="panel">
        <h2>Cara data masuk ke aplikasi</h2>
        <ol
          class="small"
          style={{
            margin: "0 0 10px",
            "padding-left": "20px",
            display: "grid",
            gap: "4px",
          }}
        >
          <li>
            Tarik &amp; letakkan file CSV/XLSX ke kotak unggah — satu file
            register lengkap (template Format 2), atau tiga file ekspor
            sekaligus; sistem mengenali isinya dan membaca periodenya sendiri.
          </li>
          <li>
            Sistem memeriksa setiap baris, lalu Bidan diarahkan ke halaman{" "}
            <b>Validasi Impor</b> dengan tabel verdict per baris: diterima atau
            ditolak, beserta alasannya.
          </li>
          <li>
            Di halaman validasi itu, tekan <b>Konfirmasi impor</b> bila hasilnya
            dapat diterima. Setelah itu agen boleh memindai data ini di halaman
            Pindaian Agen.
          </li>
        </ol>
        <p class="small muted" style={{ margin: 0 }}>
          Mengunggah file yang sama dua kali tidak menggandakan data — baris
          yang sudah ada ditandai sebagai duplikat di laporan.
        </p>
      </div>
      <ImportPanel act={props.act} onValidated={props.onValidated} />
    </>
  );
}
