import mascotCook from "@client/assets/mascot-cook.webp";
import mascotExcited from "@client/assets/mascot-excited.webp";
import mascotHello from "@client/assets/mascot-hello.webp";

interface LandingFooterProps {
  onTryDemo: () => void;
}

/** Banner CTA penutup + footer editorial landing. */
export default function LandingFooter(props: LandingFooterProps) {
  return (
    <>
      {/* PRE-FOOTER CTA BANNER */}
      <section class="lp-cta-section">
        <div class="lp-container">
          <div class="lp-cta-banner lp-reveal">
            <div>
              <h2 class="lp-cta-banner__title">
                Siap membantu Posyandu menjangkau <em>setiap balita</em>?
              </h2>
              <p class="lp-cta-banner__desc">
                Dampingi bidan dan kader mengubah data penimbangan bulanan
                menjadi kunjungan rumah yang tepat sasaran.
              </p>
              <button
                type="button"
                class="lp-btn-cream"
                onClick={props.onTryDemo}
              >
                Coba Dulu
              </button>
            </div>

            <div class="lp-cta-banner__visual">
              <div class="lp-cta-orb" />
              <img
                src={mascotExcited}
                alt="Maskot SigapBalita bersemangat"
                class="lp-cta-mascot-main"
              />
              <img
                src={mascotCook}
                alt="Maskot SigapBalita edukasi gizi"
                class="lp-cta-mascot-side"
              />
            </div>
          </div>
        </div>
      </section>

      {/* EDITORIAL FOOTER */}
      <footer class="lp-footer">
        <div class="lp-container">
          <div class="lp-footer-grid">
            <div>
              <a href="#" class="lp-brand">
                <span class="lp-brand-mark" aria-hidden="true">
                  <img src={mascotHello} alt="" class="lp-brand-mark-img" />
                </span>
                SigapBalita
              </a>
              <p class="lp-footer-brand-desc">
                Co-pilot kunjungan rumah Posyandu. Dari angka SKDN menjadi
                daftar nama.
              </p>
            </div>

            <div>
              <div class="lp-footer-col__title">Navigasi</div>
              <ul class="lp-footer-links">
                <li>
                  <a href="#heroStage">Beranda</a>
                </li>
                <li>
                  <a href="#tentang">Tentang</a>
                </li>
                <li>
                  <a href="#bento">Keunggulan</a>
                </li>
                <li>
                  <a href="#alur">Alur Siklus</a>
                </li>
                <li>
                  <a href="/kredit">Kredit Pengembang</a>
                </li>
              </ul>
            </div>

            <div>
              <div class="lp-footer-col__title">Peran</div>
              <ul class="lp-footer-links">
                <li>
                  <a href="#alur">Bidan</a>
                </li>
                <li>
                  <a href="#alur">Kader RT</a>
                </li>
                <li>
                  <a href="#bento">Persetujuan</a>
                </li>
                <li>
                  <a href="#alur">Evaluasi</a>
                </li>
              </ul>
            </div>

            <div>
              <div class="lp-footer-col__title">Kontak</div>
              <ul class="lp-footer-links">
                <li>
                  <a
                    href="https://github.com/jaweed3"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    GitHub: jaweed3
                  </a>
                </li>
                <li>
                  <a href="mailto:wedjaw22@gmail.com">wedjaw22@gmail.com</a>
                </li>
              </ul>
            </div>
          </div>

          <div class="lp-footer-bottom">
            <span>
              © 2026 SigapBalita · oleh <a href="/kredit">Fatih Mumtaz</a>
            </span>
            <a href="#" class="lp-back-top">
              ↑ Kembali ke atas
            </a>
          </div>

          <div class="lp-footer-watermark" aria-hidden="true">
            SigapBalita
          </div>
        </div>
      </footer>
    </>
  );
}
