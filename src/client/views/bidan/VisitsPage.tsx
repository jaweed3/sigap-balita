import { createMemo, createSignal } from "solid-js";
import { bidanApi } from "../../api";
import {
  nextPosyanduDate,
  type PosyanduScheduleRule,
} from "../../../shared/posyanduSchedule";
import { topPriorityIds } from "./selectors";
import type { ActFn, QueueFilter, TaskCounts } from "./types";
import PreReminderPanel from "./visitsPage/PreReminderPanel";
import VisitsFilterBar from "./visitsPage/VisitsFilterBar";
import VisitsTaskList from "./visitsPage/VisitsTaskList";

interface VisitsPageProps {
  data: any;
  counts: TaskCounts;
  tasks: any[];
  filter: QueueFilter;
  query: string;
  busy: boolean;
  act: ActFn;
  onFilterChange: (filter: QueueFilter) => void;
  onQueryChange: (query: string) => void;
  onOpenTask: (taskId: string) => void;
  onPostponeRequest: (task: any) => void;
  onApproveRequest: (task: any) => void;
  onOpenSettings: () => void;
}

/**
 * Halaman Perlu Kunjungan: SATU pekerjaan — menyetujui/menunda antrean.
 * Search + filter pills satu baris, lalu daftar tugas (sudah terurut skor
 * prioritas dari server; tiga teratas berstatus Menunggu diberi aksen).
 * Semua urusan agen tinggal di Pindaian Agen — halaman ini tidak memuat
 * ringkasan agen, tidak menjalankan agen, tidak menghitung prioritas.
 */
export default function VisitsPage(props: VisitsPageProps) {
  const counts = () => props.counts;
  const filteredTasks = () => props.tasks;
  const filter = () => props.filter;
  const query = () => props.query;
  const busy = () => props.busy;
  const act = props.act;
  const topIds = createMemo(() => topPriorityIds(props.tasks));
  const scheduleRule = () =>
    (props.data?.posyandu?.scan_config?.posyanduScheduleRule ??
      null) as PosyanduScheduleRule | null;
  const capacity = () =>
    Number(props.data?.posyandu?.scan_config?.weeklyVisitCapacityPerKader ?? 6);
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const initialRule = (props.data?.posyandu?.scan_config
    ?.posyanduScheduleRule ?? null) as PosyanduScheduleRule | null;
  const [preDate, setPreDate] = createSignal(
    (initialRule
      ? nextPosyanduDate(initialRule, new Date().toISOString().slice(0, 10))
      : null) ?? new Date().toISOString().slice(0, 10),
  );
  const [preOffset, setPreOffset] = createSignal("2");
  const [preResult, setPreResult] = createSignal("");
  // Kirim manual hanya tampil bila posyandu belum punya aturan jadwal
  // (pengingat otomatis nonaktif) atau dibuka eksplisit bidan.
  const [showManual, setShowManual] = createSignal(!initialRule);

  const nextPosyanduLabel = () => {
    const r = scheduleRule();
    if (!r) return null;
    const iso = nextPosyanduDate(r, todayIso());
    if (!iso) return null;
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));
  };

  /** Beban per kader dari tugas yang belum selesai — peringatan bila melewati kapasitas mingguan. */
  const overloads = createMemo(() => {
    const byKader = new Map<string, { label: string; n: number }>();
    for (const t of props.tasks) {
      if (!["PENDING_MIDWIFE_APPROVAL", "APPROVED"].includes(t.status))
        continue;
      const key = t.assigned_kader_id ?? "—";
      const row = byKader.get(key) ?? { label: t.kader_label ?? "Kader", n: 0 };
      row.n += 1;
      byKader.set(key, row);
    }
    return [...byKader.values()].filter((r) => r.n > capacity());
  });

  function sendPreReminder() {
    void act(async () => {
      const r = await bidanApi.sendPreReminders({
        posyandu_date: preDate(),
        offset_days: Number(preOffset()),
      });
      setPreResult(
        `Terkirim ${r.delivered + r.queued} pesan ke ibu (eligible ${r.eligible}; ${r.duplicates} sudah pernah dikirim; ${r.skipped_no_phone} tanpa nomor WA).`,
      );
      return r;
    }, "Pengingat hari posyandu dikirim ke ibu.");
  }

  return (
    <>
      <PreReminderPanel
        scheduleRule={scheduleRule()}
        nextPosyanduLabel={nextPosyanduLabel()}
        onOpenSettings={() => props.onOpenSettings()}
        showManual={showManual()}
        onToggleManual={() => setShowManual(!showManual())}
        preDate={preDate()}
        todayIso={todayIso()}
        onPreDateChange={setPreDate}
        preOffset={preOffset()}
        onPreOffsetChange={setPreOffset}
        busy={props.busy}
        onSendPreReminder={sendPreReminder}
        preResult={preResult()}
        overloads={overloads()}
        capacity={capacity()}
      />

      <VisitsFilterBar
        query={query()}
        onQueryChange={props.onQueryChange}
        filter={filter()}
        counts={counts()}
        onFilterChange={props.onFilterChange}
      />

      <VisitsTaskList
        tasks={filteredTasks()}
        topIds={topIds()}
        busy={busy()}
        onOpenTask={props.onOpenTask}
        onApproveRequest={props.onApproveRequest}
        onPostponeRequest={props.onPostponeRequest}
      />
    </>
  );
}
