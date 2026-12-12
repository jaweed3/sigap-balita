import { describe, expect, test } from "bun:test";
import {
  emitRegisterDraft,
  subscribeRegisterDraft,
} from "../src/server/infrastructure/registerDraftEvents";

describe("registerDraftEvents emitter", () => {
  test("listener menerima nomor yang diubah; unsubscribe menghentikan", () => {
    const seen: string[] = [];
    const unsubscribe = subscribeRegisterDraft((phone) => seen.push(phone));
    emitRegisterDraft("628123");
    emitRegisterDraft("628999");
    unsubscribe();
    emitRegisterDraft("628123");
    expect(seen).toEqual(["628123", "628999"]);
  });
});
