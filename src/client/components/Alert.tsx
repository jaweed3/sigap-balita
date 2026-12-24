import type { JSX } from "solid-js";

/**
 * Alert bersama (UNIDA-516): peran pembaca layar selalu benar, error
 * diumumkan (role=alert), kabar baik/netral sopan (role=status).
 */
export default function Alert(props: {
  kind?: "err" | "ok" | "info";
  children: JSX.Element;
  style?: JSX.CSSProperties;
}) {
  const kind = () => props.kind ?? "err";
  return (
    <div
      class={`alert ${kind() === "info" ? "" : `alert-${kind()}`}`}
      role={kind() === "err" ? "alert" : "status"}
      style={props.style}
    >
      {props.children}
    </div>
  );
}

/**
 * Indikator sibuk per panel (UNIDA-516): aksi kecil tidak menutup layar
 * penuh. Overlay layar penuh hanya untuk muat awal aplikasi.
 */
export function PanelLoading(props: { show: boolean; message?: string }) {
  return (
    <>
      {props.show ? (
        <p class="panel-loading" role="status" aria-busy="true">
          <span class="panel-loading-spinner" aria-hidden="true" />
          {props.message ?? "Sebentar ya, lagi diproses…"}
        </p>
      ) : null}
    </>
  );
}
