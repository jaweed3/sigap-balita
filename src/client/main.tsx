import { render } from "solid-js/web";
import { ErrorBoundary } from "solid-js";
import App from "./App";
import ErrorPage from "./components/ErrorPage";
import { registerOfflineShell } from "./lib/offline/swRegister";
import "./styles.css";

// Jaring pengaman terakhir: crash saat render (di App sendiri) tetap
// menampilkan halaman error bermascot, bukan layar kosong.
const rootElement = document.getElementById("root")!;
// Hapus fallback statis index.html secara eksplisit — render() Solid
// menambah aplikasi tanpa membersihkan isi root yang sudah ada. Bila
// bundle gagal dimuat, baris ini tidak pernah jalan dan fallback tetap tampil.
rootElement.replaceChildren();
render(
  () => (
    <ErrorBoundary
      fallback={(err) => (
        /* Tanpa onRetry: tombol tunggal "Muat Ulang" sudah reload penuh. */
        <ErrorPage
          detail={err?.message ?? String(err)}
          retryLabel="Muat Ulang"
        />
      )}
    >
      <App />
    </ErrorBoundary>
  ),
  rootElement,
);

registerOfflineShell();
