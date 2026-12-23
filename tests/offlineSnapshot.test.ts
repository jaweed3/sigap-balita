import { describe, expect, test } from "bun:test";
import {
  clearAllSnapshots,
  isSnapshotStale,
  patchSnapshotTask,
  readBriefSnapshot,
  readSnapshot,
  removeSnapshot,
  saveBriefSnapshot,
  saveTodaySnapshot,
  snapshotKey,
  SNAPSHOT_MAX_AGE_MS,
  type SnapshotStorage,
} from "../src/client/lib/offline/snapshot";
import {
  NETWORK_DEADLINE_MS,
  withDeadline,
} from "../src/client/lib/offline/deadline";
import {
  clearCachedUser,
  isCachedSessionUsable,
  readCachedUser,
  saveCachedUser,
  type SessionStorage,
} from "../src/client/lib/offline/session";
import type { PublicUser } from "../src/shared/types";

class FakeStorage implements SnapshotStorage, SessionStorage {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

const NOW_ISO = new Date().toISOString();
const LATER_ISO = new Date(Date.now() + 3600_000).toISOString();

const summary = {
  posyandu: null,
  cycle: null,
  summary: null,
  assignments: [],
  assignment_rts: ["RT 01/RW 05"],
} as any;

const task = (id: string, status = "ASSIGNED") =>
  ({
    id,
    status,
    rt_rw: "RT 01/RW 05",
    child_name: `Anak ${id}`,
  }) as any;

const user: PublicUser = {
  id: "u-kader-1",
  posyandu_id: "p-1",
  role: "KADER",
  display_name: "Kader Sari",
  username: "kader1",
  email: null,
  is_demo: false,
  must_change_password: false,
  posyandu_name: "Posyandu Uji",
};

describe("snapshot luring kader", () => {
  test("disimpan per pengguna dan tidak terbaca oleh pengguna lain", () => {
    const storage = new FakeStorage();
    saveTodaySnapshot(
      {
        user_id: user.id,
        posyandu_id: user.posyandu_id,
        summary,
        tasks: [task("t1")],
        saved_at: NOW_ISO,
      },
      storage,
    );
    expect(readSnapshot(user.id, storage)?.tasks).toHaveLength(1);
    expect(readSnapshot("u-lain", storage)).toBeNull();
    expect(storage.getItem(snapshotKey(user.id))).not.toBeNull();
  });

  test("brief bertahan saat daftar disegarkan, dan dipangkas bila tugas hilang", () => {
    const storage = new FakeStorage();
    const base = {
      user_id: user.id,
      posyandu_id: user.posyandu_id,
      summary,
      saved_at: NOW_ISO,
    };
    saveTodaySnapshot({ ...base, tasks: [task("t1"), task("t2")] }, storage);
    saveBriefSnapshot(
      user.id,
      "t1",
      { child: { child_name: "Ani" } },
      NOW_ISO,
      storage,
    );
    saveBriefSnapshot(
      user.id,
      "t2",
      { child: { child_name: "Budi" } },
      NOW_ISO,
      storage,
    );

    saveTodaySnapshot({ ...base, tasks: [task("t1")] }, storage);
    expect(readBriefSnapshot(user.id, "t1", storage)?.data).toMatchObject({
      child: { child_name: "Ani" },
    });
    expect(readBriefSnapshot(user.id, "t2", storage)).toBeNull();
  });

  test("patch optimistis mengubah status tugas dan waktu snapshot", () => {
    const storage = new FakeStorage();
    saveTodaySnapshot(
      {
        user_id: user.id,
        posyandu_id: user.posyandu_id,
        summary,
        tasks: [task("t1")],
        saved_at: NOW_ISO,
      },
      storage,
    );
    patchSnapshotTask(
      user.id,
      "t1",
      { status: "COMPLETED", outcome_code: "VISITED_BRING_CHILD" },
      LATER_ISO,
      storage,
    );
    const snapshot = readSnapshot(user.id, storage);
    expect(snapshot?.tasks[0]).toMatchObject({
      status: "COMPLETED",
      outcome_code: "VISITED_BRING_CHILD",
    });
    expect(snapshot?.saved_at).toBe(LATER_ISO);
  });

  test("removeSnapshot dan clearAllSnapshots tidak menyisakan data", () => {
    const storage = new FakeStorage();
    const base = {
      posyandu_id: user.posyandu_id,
      summary,
      tasks: [],
      saved_at: NOW_ISO,
    };
    saveTodaySnapshot({ ...base, user_id: user.id }, storage);
    saveTodaySnapshot({ ...base, user_id: "u-kader-2" }, storage);
    removeSnapshot(user.id, storage);
    expect(readSnapshot(user.id, storage)).toBeNull();
    expect(readSnapshot("u-kader-2", storage)).not.toBeNull();
    clearAllSnapshots(storage);
    expect(storage.length).toBe(0);
  });

  test("snapshot rusak/versi lain dianggap tidak ada, bukan crash", () => {
    const storage = new FakeStorage();
    storage.setItem(snapshotKey(user.id), "{bukan json");
    expect(readSnapshot(user.id, storage)).toBeNull();
    storage.setItem(
      snapshotKey(user.id),
      JSON.stringify({ version: 99, user_id: user.id, tasks: [] }),
    );
    expect(readSnapshot(user.id, storage)).toBeNull();
  });

  test("snapshot basi >7 hari dipurge otomatis dari storage (UNIDA-513)", () => {
    const storage = new FakeStorage();
    saveTodaySnapshot(
      {
        user_id: user.id,
        posyandu_id: user.posyandu_id,
        summary,
        tasks: [task("t1")],
        saved_at: new Date(Date.now() - 8 * 24 * 3600_000).toISOString(),
      },
      storage,
    );
    expect(storage.getItem(snapshotKey(user.id))).not.toBeNull();
    expect(readSnapshot(user.id, storage)).toBeNull();
    expect(storage.getItem(snapshotKey(user.id))).toBeNull();
  });

  test("field sensitif tidak ikut snapshot daftar tugas (UNIDA-513)", () => {
    const storage = new FakeStorage();
    saveTodaySnapshot(
      {
        user_id: user.id,
        posyandu_id: user.posyandu_id,
        summary,
        tasks: [
          {
            ...task("t1"),
            mother_phone: "6281200000000",
            health_history: "riwayat",
            allergies: "kacang",
            blood_type: "O",
          } as never,
        ],
        saved_at: NOW_ISO,
      },
      storage,
    );
    const raw = storage.getItem(snapshotKey(user.id)) ?? "";
    expect(raw).not.toContain("6281200000000");
    expect(raw).not.toContain("riwayat");
    expect(raw).not.toContain("kacang");
    expect(readSnapshot(user.id, storage)?.tasks).toHaveLength(1);
  });

  test("snapshot lama ditandai stale setelah batas usia", () => {
    const saved = "2026-12-10T00:00:00.000Z";
    const now = new Date("2026-12-14T00:00:00.000Z").getTime();
    expect(isSnapshotStale(saved, now, SNAPSHOT_MAX_AGE_MS)).toBe(false);
    expect(
      isSnapshotStale(
        saved,
        now,
        3 * 24 * 60 * 60 * 1000, // batas 3 hari < selisih 4 hari
      ),
    ).toBe(true);
    expect(isSnapshotStale(null, now)).toBe(true);
    expect(isSnapshotStale("bukan tanggal", now)).toBe(true);
  });
});

describe("cache sesi luring", () => {
  test("identitas publik tersimpan dan bisa dipakai dalam batas usia", () => {
    const storage = new FakeStorage();
    saveCachedUser(user, NOW_ISO, storage);
    const cached = readCachedUser(storage);
    expect(cached?.user).toEqual(user);
    expect(
      isCachedSessionUsable(
        cached,
        new Date("2026-12-20T00:00:00.000Z").getTime(),
      ),
    ).toBe(true);
    expect(
      isCachedSessionUsable(
        cached,
        new Date("2027-02-01T00:00:00.000Z").getTime(),
      ),
    ).toBe(false);
  });

  test("cache rusak/tidak lengkap diabaikan; logout menghapusnya", () => {
    const storage = new FakeStorage();
    storage.setItem("sigap_session_user_v1", JSON.stringify({ user: {} }));
    expect(readCachedUser(storage)).toBeNull();
    saveCachedUser(user, NOW_ISO, storage);
    clearCachedUser(storage);
    expect(readCachedUser(storage)).toBeNull();
  });
});

describe("batas tunggu jaringan", () => {
  test("respons cepat diteruskan apa adanya", async () => {
    await expect(withDeadline(Promise.resolve("ok"), 50)).resolves.toBe("ok");
  });

  test("request menggantung ditolak sebagai TypeError (boleh jatuh ke cache)", async () => {
    const pending = new Promise<string>(() => {});
    const caught = await withDeadline(pending, 5).then(
      () => null,
      (e: unknown) => e,
    );
    expect(caught).toBeInstanceOf(TypeError);
    expect((caught as Error).message.includes("batas waktu")).toBe(true);
    expect(NETWORK_DEADLINE_MS).toBeGreaterThan(0);
  });
});
