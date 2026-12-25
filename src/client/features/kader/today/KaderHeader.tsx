import { Show } from "solid-js";
import { fmtDateTimeId } from "@client/lib/format";
import type { KaderDataSource } from "@client/features/kader/today/useKaderToday";
import {
  PAGE_TITLES,
  type KaderPage,
} from "@client/features/kader/today/pageTitles";

export interface KaderHeaderProps {
  page: KaderPage;
  cycleLabel: string | null;
  dataSource: KaderDataSource;
  lastSync: string | null;
  offlineStale: boolean;
  queueCount: number;
  busy: boolean;
  doneCount: number;
  totalCount: number;
  onRetryToday: () => void;
  onSyncNow: () => void;
}

/** Kepala halaman kader + banner status luring/antrean offline. */
export default function KaderHeader(props: KaderHeaderProps) {
  return (
    <>
      <div class="page-header">
        <h1>
          {PAGE_TITLES[props.page]}
          {props.cycleLabel ? (
            <span class="muted"> · {props.cycleLabel}</span>
          ) : null}
        </h1>
        <div class="header-actions">
          <Show when={props.dataSource === "cache"}>
            <span class="offline-chip" role="status">
              Luring · data{" "}
              {props.lastSync ? fmtDateTimeId(props.lastSync) : "tersimpan"}
            </span>
          </Show>
          <span class="muted num" style={{ "font-weight": 600 }}>
            {props.doneCount} / {props.totalCount} selesai
          </span>
        </div>
      </div>

      <Show when={props.dataSource === "cache"}>
        <div class="alert kader-offline-banner is-cache" role="status">
          <span>
            <strong>Mode luring.</strong>{" "}
            {props.offlineStale
              ? "Data tersimpan sudah lama — sambungkan internet untuk memperbarui."
              : `Data terakhir ${fmtDateTimeId(props.lastSync)}. Hasil kunjungan tetap bisa disimpan dan dikirim saat online.`}
          </span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.busy}
            onClick={props.onRetryToday}
          >
            Coba sambungkan
          </button>
        </div>
      </Show>

      <Show when={props.queueCount > 0}>
        <div class="alert kader-offline-banner" role="status">
          <span>
            {props.queueCount} data kunjungan belum terkirim (offline). Data
            tersimpan aman di perangkat ini.
          </span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.busy}
            onClick={props.onSyncNow}
          >
            Sinkronkan sekarang
          </button>
        </div>
      </Show>
    </>
  );
}
