export default function ModeSwitcher(props: {
  mode: "manual" | "whatsapp";
  onSwitch: (next: "manual" | "whatsapp") => void;
}) {
  return (
    <div class="filter-row" role="tablist" aria-label="Cara pengisian">
      <button
        type="button"
        aria-pressed={props.mode === "manual"}
        class={`pill-btn ${props.mode === "manual" ? "active" : ""}`}
        onClick={() => props.onSwitch("manual")}
      >
        Isi manual di sini
      </button>
      <button
        type="button"
        aria-pressed={props.mode === "whatsapp"}
        class={`pill-btn ${props.mode === "whatsapp" ? "active" : ""}`}
        onClick={() => props.onSwitch("whatsapp")}
      >
        Via WhatsApp ibu
      </button>
    </div>
  );
}
