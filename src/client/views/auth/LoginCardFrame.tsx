import type { JSX } from "solid-js";

/**
 * Bingkai kartu login bersama (production & demo): maskot Melati sengaja
 * dirender DI BELAKANG kartu sehingga hanya bagian atas badannya terlihat
 * ngintip dari tepi atas kartu. Variant `tall` untuk mascot-hello yang
 * potrait tinggi — offsetnya lebih besar agar setengah badan terlihat.
 */
export default function LoginCardFrame(props: {
  mascotSrc: string;
  ariaLabel: string;
  tall?: boolean;
  children: JSX.Element;
}) {
  return (
    <main class="login-wrap">
      <div
        class={
          props.tall
            ? "login-card-frame login-card-frame--tall"
            : "login-card-frame"
        }
      >
        <img
          class={
            props.tall
              ? "login-mascot-peek login-mascot-peek--hello"
              : "login-mascot-peek"
          }
          src={props.mascotSrc}
          alt=""
          aria-hidden="true"
          width="112"
        />
        <section class="login-box" aria-label={props.ariaLabel}>
          {props.children}
        </section>
      </div>
    </main>
  );
}
