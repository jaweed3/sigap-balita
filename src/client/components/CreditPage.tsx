import { For, onMount } from "solid-js";
import { DEVELOPER } from "@client/lib/developer";
import developerPhoto from "@client/assets/developer-photo.webp";
import "@client/features/landing/styles/landing.css";

/**
 * Halaman kredit profil pengembang (/kredit) — publik, tanpa login.
 * Mengikuti pola MaintenancePage: halaman penuh di luar shell aplikasi,
 * dipilih langsung dari pathname di App.tsx.
 */
export default function CreditPage() {
  onMount(() => {
    document.title = `Kredit Pengembang — SigapBalita`;
  });

  return (
    <main class="credit-page">
      <div class="credit-wrap">
        <a href="/" class="credit-back">
          ← Kembali ke Beranda
        </a>

        <div class="credit-card">
          <div class="credit-bubble">Halo, ini pengembangnya!</div>

          <img
            class="credit-avatar"
            src={developerPhoto}
            alt={`Foto profil ${DEVELOPER.name}`}
            width="128"
            height="128"
          />

          <h1 class="credit-name">{DEVELOPER.name}</h1>
          <p class="credit-role">{DEVELOPER.role}</p>

          <p class="credit-bio">{DEVELOPER.bio}</p>

          <ul class="credit-stack" aria-label="Teknologi yang dipakai">
            <For each={DEVELOPER.stack}>
              {(tech) => <li class="credit-chip">{tech}</li>}
            </For>
          </ul>

          <div class="credit-links">
            <For each={DEVELOPER.links}>
              {(link, index) => (
                <a
                  class={`credit-link-btn${index() === 0 ? " is-primary" : ""}`}
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noopener noreferrer" : undefined}
                >
                  {link.label}
                </a>
              )}
            </For>
          </div>

          <p class="credit-footnote">
            SigapBalita — dari angka SKDN menjadi daftar nama.
          </p>
        </div>

        <div class="credit-watermark" aria-hidden="true">
          SigapBalita
        </div>
      </div>
    </main>
  );
}
