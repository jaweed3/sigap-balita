import { render } from "solid-js/web";
import { ErrorBoundary } from "solid-js";
import App from "./App";
import ErrorPage from "./components/ErrorPage";
import "./styles.css";

// Jaring pengaman terakhir: crash saat render (di App sendiri) tetap
// menampilkan halaman error bermascot, bukan layar kosong.
render(
  () => (
    <ErrorBoundary
      fallback={(err) => (
        <ErrorPage
          detail={err?.message ?? String(err)}
          onRetry={() => window.location.reload()}
          retryLabel="Muat Ulang"
        />
      )}
    >
      <App />
    </ErrorBoundary>
  ),
  document.getElementById("root")!,
);
