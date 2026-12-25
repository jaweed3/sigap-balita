import { createSignal, onCleanup, onMount, Show } from "solid-js";
import {
  isWorkReminderDue,
  WORK_SNOOZE_MS,
  workStartLabel,
  workStartStorageKey,
  workSnoozeStorageKey,
} from "@client/lib/workReminder";

const CHECK_INTERVAL_MS = 30_000;

function readMs(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const ms = Number(raw);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  } catch {
    return null;
  }
}

function writeMs(key: string, ms: number): void {
  try {
    localStorage.setItem(key, String(ms));
  } catch {
    // Penyimpanan tidak tersedia (mode privat dsb.) — pengingat cukup tidak muncul.
  }
}

/**
 * Kartu pengingat istirahat non-modal di pojok layar. Mulai dari aplikasi
 * pertama dibuka pada hari itu; setelah 8 jam muncul sekali, bisa ditunda
 * 30 menit atau diulang dari tombol "sudah istirahat". Tidak pernah
 * memblokir pekerjaan klinis yang sedang berjalan.
 */
export default function WorkReminder() {
  const [due, setDue] = createSignal(false);
  const [startMs, setStartMs] = createSignal(0);
  let timer: ReturnType<typeof setInterval> | undefined;

  function check() {
    const now = new Date();
    const startKey = workStartStorageKey(now);
    let start = readMs(startKey);
    if (!start) {
      start = now.getTime();
      writeMs(startKey, start);
    }
    setStartMs(start);
    const snoozeUntil = readMs(workSnoozeStorageKey(now));
    setDue(isWorkReminderDue(start, snoozeUntil, now.getTime()));
  }

  function rested() {
    const now = new Date();
    writeMs(workStartStorageKey(now), now.getTime());
    try {
      localStorage.removeItem(workSnoozeStorageKey(now));
    } catch {
      // abaikan — snooze lama kedaluwarsa sendiri dalam hari yang sama
    }
    check();
  }

  function snooze() {
    writeMs(workSnoozeStorageKey(new Date()), Date.now() + WORK_SNOOZE_MS);
    setDue(false);
  }

  onMount(() => {
    check();
    timer = setInterval(check, CHECK_INTERVAL_MS);
  });
  onCleanup(() => {
    if (timer) clearInterval(timer);
  });

  return (
    <Show when={due()}>
      <div class="work-reminder" role="status">
        <p>
          <strong>Sudah 8 jam.</strong> Aplikasi dibuka sejak{" "}
          {workStartLabel(startMs())} hari ini. Kalau belum istirahat, sempatkan
          jeda sebentar ya — tenaga juga perlu dirawat.
        </p>
        <div class="work-reminder-actions">
          <button type="button" class="btn btn-sm" onClick={rested}>
            Saya sudah istirahat
          </button>
          <button type="button" class="btn btn-outline btn-sm" onClick={snooze}>
            Ingatkan 30 menit lagi
          </button>
        </div>
      </div>
    </Show>
  );
}
