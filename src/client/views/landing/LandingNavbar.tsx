import mascotHello from "../../assets/mascot-hello.webp";

interface LandingNavbarProps {
  onTryDemo: () => void;
}

/** Navbar atas landing. */
export default function LandingNavbar(props: LandingNavbarProps) {
  return (
    <header class="lp-navbar">
      <div class="lp-container lp-navbar-inner">
        <a href="#" class="lp-brand">
          <span class="lp-brand-mark" aria-hidden="true">
            <img src={mascotHello} alt="" class="lp-brand-mark-img" />
          </span>
          SigapBalita
        </a>

        <ul class="lp-nav-links">
          <li>
            <a href="#tentang">Tentang</a>
          </li>
          <li>
            <a href="#bento">Keunggulan</a>
          </li>
          <li>
            <a href="#alur">Alur Siklus</a>
          </li>
        </ul>

        <button type="button" class="lp-btn-pill" onClick={props.onTryDemo}>
          Coba Dulu
        </button>
      </div>
    </header>
  );
}
