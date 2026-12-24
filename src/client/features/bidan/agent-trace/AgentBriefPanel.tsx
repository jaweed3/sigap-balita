import { Show } from "solid-js";
import { IconCheckCircle } from "@client/components/icons/status";
import { percentId, periodLabelHuman } from "@client/lib/format";
import mascotHello from "@client/assets/mascot-hello.webp";
import type { AgentBrief } from "@client/features/bidan/shared/types";

const STAT_DOTS = [
  "var(--emerald-bright)",
  "var(--amber)",
  "var(--emerald-bright)",
];

/**
 * Hero hasil pindaian gaya referensi: kartu hijau "Hasil pindai
 * terbaru" + maskot Melati, dengan tiga statistik tumpang-tindih di
 * bawahnya. Aksi pindah ke kartu aksi di kolom kanan halaman.
 */
export default function AgentBriefPanel(props: {
  brief?: AgentBrief;
  periodLabel: string;
}) {
  const brief = () => props.brief;
  const periodHuman = () =>
    periodLabelHuman(brief()?.period ?? props.periodLabel);
  const stats = () => [
    {
      value: brief() ? String(brief()!.tasks_total) : "—",
      label: "perlu kunjungan",
    },
    {
      value: brief() ? String(brief()!.pending) : "—",
      label: "menunggu keputusan",
    },
    {
      value:
        brief()?.summary?.dPerS != null
          ? `${percentId(brief()!.summary!.dPerS)}%`
          : "—",
      label: "SKDN D/S",
    },
  ];

  return (
    <div>
      <div class="agent-hero-card">
        <div class="agent-hero-head-row">
          <span class="agent-hero-check" aria-hidden="true">
            <IconCheckCircle />
          </span>
          <div>
            <p class="agent-hero-label">Hasil pindai terbaru</p>
            <h2 class="agent-hero-title">{periodHuman()}</h2>
          </div>
        </div>
        <p class="agent-hero-desc">
          <Show
            when={brief()}
            fallback="Data terakhir siap dipindai. Jalankan pindaian untuk menyusun daftar anak yang perlu dikunjungi."
          >
            Data terbaru sudah dipindai. Temukan ringkasan dan tindak lanjut di
            bawah ini.
          </Show>
        </p>
        <img
          class="agent-hero-mascot mascot-bob"
          src={mascotHello}
          alt=""
          aria-hidden="true"
        />
      </div>
      <div class="agent-ref-stats">
        {stats().map((s, i) => (
          <div class="agent-stat-card">
            <span
              class="agent-stat-dot"
              style={{ background: STAT_DOTS[i] }}
              aria-hidden="true"
            />
            <div>
              <div class="brief-value num">{s.value}</div>
              <div class="small muted">{s.label}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
