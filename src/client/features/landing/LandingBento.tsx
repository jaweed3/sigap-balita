import mascotCalm from "@client/assets/mascot-calm.webp";
import mascotLetsgoo from "@client/assets/mascot-letsgoo.webp";
import mascotWonder from "@client/assets/mascot-wonder.webp";

/** Section "Apa itu SigapBalita": kartu bento keunggulan + trust strip. */
export default function LandingBento() {
  return (
    <section class="lp-section" id="tentang">
      <div class="lp-container">
        <div class="lp-split-header lp-reveal">
          <div>
            <h2 class="lp-section-title">Apa itu SigapBalita?</h2>
            <a href="#alur" class="lp-btn-pill">
              Jelajahi Alur
            </a>
          </div>
          <p class="lp-section-desc">
            Alat bantu bidan dan kader untuk mengubah catatan timbang bulanan
            menjadi jadwal kunjungan rumah yang jelas, terarah, dan tetap di
            bawah keputusan bidan.
          </p>
        </div>

        <div class="lp-bento-grid" id="bento">
          <div class="lp-bento-card lp-bento-card--soft lp-reveal">
            <div>
              <h3 class="lp-bento-card__title">Deteksi Dini Anak Berisiko</h3>
            </div>
            <p class="lp-bento-card__body">
              Menandai balita yang absen timbang, berat tidak naik, atau
              imunisasi tertinggal beserta alasannya.
            </p>
            <img
              src={mascotWonder}
              alt="Maskot berpikir"
              class="lp-bento-mascot-wide"
            />
          </div>

          <div class="lp-bento-card lp-bento-card--dark lp-reveal">
            <h3 class="lp-bento-card__title">
              Keputusan di
              <br />
              Tangan Bidan
            </h3>
            <p class="lp-bento-card__body">
              Sistem hanya mengusulkan prioritas. Bidan tetap menyetujui,
              menunda, atau menentukan rujukan.
            </p>
            <img
              src={mascotCalm}
              alt="Maskot tenang"
              class="lp-bento-mascot-corner"
            />
          </div>

          <div class="lp-bento-card lp-bento-card--dark lp-reveal">
            <h3 class="lp-bento-card__title">
              Praktis untuk
              <br />
              Kader RT
            </h3>
            <p class="lp-bento-card__body">
              Kader mendapat daftar kunjungan per RT dengan panduan SAJI dan
              pencatatan tiga ketukan.
            </p>
            <img
              src={mascotLetsgoo}
              alt="Maskot berlari"
              class="lp-bento-mascot-corner"
            />
          </div>
        </div>

        <div class="lp-trust-strip lp-reveal">
          <p class="lp-trust-label">
            Selaras dengan alur Posyandu & Puskesmas.
          </p>
          <div class="lp-trust-logos">
            <span class="lp-trust-pill">
              <span class="lp-trust-dot" />
              Register SKDN
            </span>
            <span class="lp-trust-pill">
              <span class="lp-trust-dot" />
              e-PPGBM
            </span>
            <span class="lp-trust-pill">
              <span class="lp-trust-dot" />
              ASIK
            </span>
            <span class="lp-trust-pill">
              <span class="lp-trust-dot" />
              Panduan SAJI
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
