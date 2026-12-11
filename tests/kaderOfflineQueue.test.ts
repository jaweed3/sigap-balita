import { describe, expect, test } from "bun:test";
import {
  enqueueQueued,
  isNetworkError,
  loadQueue,
  removeQueued,
  type QueueStorage,
} from "../src/client/lib/kaderOfflineQueue";

class FakeStorage implements QueueStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

const outcomeItem = (key: string) => ({
  key,
  kind: "outcome" as const,
  label: "Hasil kunjungan Anak",
  payload: {
    taskId: "t1",
    outcome_code: "HOUSE_EMPTY",
    notes: "kosong",
    client_mutation_id: key,
  },
  queuedAt: "2026-12-11T00:00:00.000Z",
});

describe("antrian offline kader", () => {
  test("enqueue tidak menduplikat key yang sama (mutation id stabil)", () => {
    const s = new FakeStorage();
    enqueueQueued(outcomeItem("mut-1"), s);
    const again = enqueueQueued(outcomeItem("mut-1"), s);
    expect(again.length).toBe(1);
    enqueueQueued(outcomeItem("mut-2"), s);
    expect(loadQueue(s).map((i) => i.key)).toEqual(["mut-1", "mut-2"]);
  });

  test("removeQueued membuang tepat satu item dan bertahan setelah reload (storage sama)", () => {
    const s = new FakeStorage();
    enqueueQueued(outcomeItem("mut-1"), s);
    enqueueQueued(
      {
        key: "start:t9",
        kind: "start",
        label: "Mulai",
        payload: { taskId: "t9" },
        queuedAt: "2026-12-11T00:00:00.000Z",
      },
      s,
    );
    removeQueued("mut-1", s);
    expect(loadQueue(s).map((i) => i.key)).toEqual(["start:t9"]);
    removeQueued("start:t9", s);
    expect(loadQueue(s)).toEqual([]);
    expect(s.getItem("sigap_kader_queue_v1")).toBeNull();
  });

  test("storage rusak menghasilkan daftar kosong, bukan crash", () => {
    const s = new FakeStorage();
    s.setItem("sigap_kader_queue_v1", "{bukan json");
    expect(loadQueue(s)).toEqual([]);
  });

  test("isNetworkError membedakan gagal jaringan dari penolakan server", () => {
    expect(isNetworkError(new TypeError("fetch failed"))).toBe(true);
    expect(isNetworkError(new Error("Network request failed"))).toBe(true);
    expect(isNetworkError(new Error("Catatan wajib diisi untuk hasil"))).toBe(
      false,
    );
    expect(isNetworkError(new Error("Tugas bukan milik Anda"))).toBe(false);
  });
});
