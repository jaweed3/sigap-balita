import { describe, expect, test } from "bun:test";
import { NetworkError, unwrap } from "../src/client/api";
import {
  countQueueFor,
  enqueueQueued,
  isNetworkError,
  loadQueue,
  loadQueueFor,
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

  test("antrean difilter per pemilik agar tidak terkirim sebagai kader lain", () => {
    const s = new FakeStorage();
    enqueueQueued({ ...outcomeItem("mut-sari"), user_id: "kader-sari" }, s);
    enqueueQueued({ ...outcomeItem("mut-rina"), user_id: "kader-rina" }, s);
    // Item lama (sebelum ada user_id) tetap dianggap milik perangkat ini.
    enqueueQueued(outcomeItem("mut-lama"), s);

    expect(loadQueueFor("kader-sari", s).map((i) => i.key)).toEqual([
      "mut-sari",
      "mut-lama",
    ]);
    expect(countQueueFor("kader-rina", s)).toBe(2);
    expect(countQueueFor("kader-lain", s)).toBe(1);
  });

  test("isNetworkError membedakan gagal jaringan dari penolakan server", () => {
    expect(isNetworkError(new TypeError("fetch failed"))).toBe(true);
    expect(isNetworkError(new Error("Network request failed"))).toBe(true);
    expect(isNetworkError(new Error("Catatan wajib diisi untuk hasil"))).toBe(
      false,
    );
    expect(isNetworkError(new Error("Tugas bukan milik Anda"))).toBe(false);
  });

  // UJI-03: kegagalan jaringan treaty tidak boleh hilang identitasnya di
  // unwrap — dulu dilempar Error generik sehingga mutasi tidak pernah antre.
  test("unwrap mengubah kegagalan jaringan treaty menjadi NetworkError yang boleh antre", async () => {
    const treatyNetwork = Promise.resolve({
      data: null,
      error: { status: 503, value: { code: "ECONNREFUSED" } },
    });
    const caught = await unwrap(treatyNetwork as any).then(
      () => null,
      (e: unknown) => e,
    );
    expect(caught).toBeInstanceOf(NetworkError);
    expect(caught).toBeInstanceOf(TypeError);
    expect(isNetworkError(caught)).toBe(true);
  });

  test("unwrap mengubah fetch yang melempar TypeError menjadi NetworkError", async () => {
    const caught = await unwrap(
      Promise.reject(new TypeError("Failed to fetch")) as any,
    ).then(
      () => null,
      (e: unknown) => e,
    );
    expect(caught).toBeInstanceOf(NetworkError);
    expect(isNetworkError(caught)).toBe(true);
  });

  test("unwrap mempertahankan penolakan server sebagai Error biasa (tidak antre)", async () => {
    const treatyServerError = Promise.resolve({
      data: null,
      error: {
        status: 400,
        value: { error: "Catatan wajib diisi untuk hasil." },
      },
    });
    const caught = await unwrap(treatyServerError as any).then(
      () => null,
      (e: unknown) => e,
    );
    expect(caught).toBeInstanceOf(Error);
    expect(caught).not.toBeInstanceOf(NetworkError);
    expect((caught as Error).message).toBe("Catatan wajib diisi untuk hasil.");
    expect(isNetworkError(caught)).toBe(false);
  });
});
