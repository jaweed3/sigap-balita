import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { api, unwrap } from "../api";
import { fmtDateOnly } from "../lib/format";
import mascotHello from "../assets/mascot-hello.webp"; // melambai — belum terhubung
import mascotAsking from "../assets/mascot-asking.webp"; // "?" — menunggu pindai QR
import mascotExcited from "../assets/mascot-excited.webp"; // senang — terhubung
import mascotSad from "../assets/mascot-sad.webp"; // sedih — error
import mascotWonder from "../assets/mascot-wonder.webp"; // berpikir — sedang menghubungi

interface WaStatus {
  provider: string;
  status: string;
  phone: string | null;
  qrDataUrl: string | null;
  /** Eden treaty me-revive string ISO dari API menjadi Date — jangan diasumsikan string. */
  connectedAt: string | Date | null;
  lastError: string | null;
}

/**
 * Panel login Baileys di halaman Evaluasi & WA: status koneksi,
 * QR pairing untuk dipindai dari HP, tombol hubungkan/putuskan.
 * Mem-poll status tiap 3 detik supaya QR baru & status terhubung
 * muncul tanpa refresh halaman. Semua error ditampilkan sebagai
 * alert berbahasa manusia + mascot sesuai keadaannya.
 */
export default function WhatsAppConnectionPanel() {
  const [st, setSt] = createSignal<WaStatus | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [err, setErr] = createSignal("");
  let timer: ReturnType<typeof setInterval> | undefined;

  async function refresh() {
    try {
      const d = await unwrap(api.api.whatsapp.status.get() as any);
      setSt(d as WaStatus);
      setErr("");
    } catch (e: any) {
      setErr(e?.message ?? "Tidak bisa membaca status WhatsApp dari server.");
    }
  }

  onMount(() => {
    void refresh();
    timer = setInterval(() => void refresh(), 3000);
  });
  onCleanup(() => {
    if (timer !== undefined) clearInterval(timer);
  });

  async function act(kind: "connect" | "disconnect") {
    setBusy(true);
    setErr("");
    try {
      if (kind === "connect") {
        await unwrap(api.api.whatsapp.connect.post() as any);
      } else {
        await unwrap(api.api.whatsapp.disconnect.post() as any);
      }
      await refresh();
    } catch (e: any) {
      setErr(e?.message ?? "Aksi WhatsApp gagal. Coba lagi ya.");
    } finally {
      setBusy(false);
    }
  }

  const status = () => st()?.status ?? "";
  const mascot = () => {
    switch (status()) {
      case "connected":
        return {
          src: mascotExcited,
          alt: "Maskot senang — WhatsApp terhubung",
        };
      case "qr":
        return {
          src: mascotAsking,
          alt: "Maskot bingung — menunggu QR dipindai",
        };
      case "connecting":
      case "pairing":
        return {
          src: mascotWonder,
          alt: "Maskot berpikir — koneksi sedang diproses",
        };
      case "error":
        return { src: mascotSad, alt: "Maskot sedih — koneksi bermasalah" };
      default:
        return { src: mascotHello, alt: "Maskot melambai — belum terhubung" };
    }
  };
  const chip = () => {
    switch (status()) {
      case "connected":
        return { cls: "chip-green", label: "Terhubung" };
      case "qr":
        return { cls: "chip-amber", label: "Menunggu pindai QR" };
      case "connecting":
        return { cls: "chip-grey", label: "Menghubungi WhatsApp…" };
      case "pairing":
        return { cls: "chip-amber", label: "Terpindai — menyelesaikan…" };
      case "error":
        return { cls: "chip-red", label: "Bermasalah" };
      case "simulated":
        return { cls: "chip-grey", label: "Mode simulasi" };
      default:
        return { cls: "chip-grey", label: "Belum terhubung" };
    }
  };
  const shownError = () =>
    err() || (status() === "error" ? (st()?.lastError ?? "") : "");

  /** Penjelasan satu kalimat per status — loading harus terlihat seperti loading. */
  const statusHint = () => {
    switch (status()) {
      case "qr":
        return "QR siap dipindai dari HP.";
      case "pairing":
        return "QR berhasil dipindai — WhatsApp sedang menyelesaikan koneksi…";
      case "connecting":
        return "Sedang menghubungi server WhatsApp…";
      case "error":
        return "Koneksi bermasalah — lihat pesan di bawah, lalu coba hubungkan lagi.";
      case "simulated":
        return "Mode simulasi — pesan hanya tercatat di server.";
      default:
        return "Login Baileys dengan nomor khusus posyandu/kader.";
    }
  };

  return (
    <div class="panel">
      <h2>Koneksi WhatsApp</h2>

      <Show
        when={st()}
        fallback={
          <p class="muted small" style={{ margin: 0 }}>
            Memuat status koneksi…
          </p>
        }
      >
        <div class="wa-status-head">
          <img
            src={mascot().src}
            alt={mascot().alt}
            class="mascot-img wa-mascot"
            width="76"
            height="76"
          />
          <div>
            <span class={`chip ${chip().cls}`}>{chip().label}</span>
            <div class="small muted" style={{ "margin-top": "6px" }}>
              <Show
                when={status() === "connected"}
                fallback={<span>{statusHint()}</span>}
              >
                Terhubung sebagai <b class="num">{st()?.phone ?? "—"}</b>
                <Show when={fmtDateOnly(st()?.connectedAt)}>
                  {" "}
                  sejak {fmtDateOnly(st()?.connectedAt)}
                </Show>
              </Show>
            </div>
          </div>
        </div>

        <Show when={shownError()}>
          <div class="alert alert-err" role="alert">
            <img
              src={mascotSad}
              alt=""
              class="alert-mascot"
              width="38"
              height="38"
            />
            <span>{shownError()}</span>
          </div>
        </Show>

        <Show when={status() === "simulated"}>
          <p class="small muted" style={{ margin: "0 0 10px" }}>
            Server sedang memakai WA simulasi (pesan hanya tercatat). Untuk
            login Baileys sungguhan, atur <code>WHATSAPP_PROVIDER=baileys</code>{" "}
            di <code>.env</code> server lalu restart.
          </p>
        </Show>

        <Show when={status() === "qr" && st()?.qrDataUrl}>
          <div class="wa-qr-wrap">
            <img
              src={st()!.qrDataUrl!}
              alt="Kode QR WhatsApp — pindai dengan HP kamu"
              class="wa-qr-img"
              width="224"
              height="224"
            />
            <ol class="wa-steps">
              <li>Buka WhatsApp di HP nomor posyandu/kader.</li>
              <li>
                Masuk <b>Setelan → Perangkat Tertaut → Tautkan Perangkat</b>.
              </li>
              <li>Pindai QR di atas. QR berganti otomatis bila kedaluwarsa.</li>
            </ol>
          </div>
        </Show>

        <Show when={status() === "disconnected"}>
          <p class="small muted" style={{ margin: "0 0 10px" }}>
            Tekan <b>Hubungkan</b> lalu pindai QR yang muncul. Pakai nomor
            khusus posyandu/kader — jangan nomor pribadi.
          </p>
        </Show>

        <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
          <Show when={status() === "disconnected" || status() === "error"}>
            <button
              type="button"
              class="btn btn-sm"
              disabled={busy()}
              onClick={() => act("connect")}
            >
              {busy()
                ? "Menghubungkan…"
                : status() === "error"
                  ? "Coba Hubungkan Lagi"
                  : "Hubungkan"}
            </button>
          </Show>
          <Show
            when={
              status() === "connected" ||
              status() === "qr" ||
              status() === "connecting" ||
              status() === "pairing"
            }
          >
            <button
              type="button"
              class="btn btn-outline btn-sm"
              disabled={busy()}
              onClick={() => act("disconnect")}
            >
              {busy() ? "Memutuskan…" : "Putuskan Koneksi"}
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
}
