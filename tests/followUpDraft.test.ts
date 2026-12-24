import { describe, expect, test } from "bun:test";
import {
  FOLLOWUP_MESSAGE_MAX,
  validateFollowUpMessage,
} from "../src/shared/followUp";

/** UNIDA-504: validasi draf tindak lanjut di form = aturan server. */
describe("validateFollowUpMessage (UNIDA-504)", () => {
  test("kosong / hanya spasi ditolak wajib isi", () => {
    expect(validateFollowUpMessage("")).toContain("wajib diisi");
    expect(validateFollowUpMessage("   \n  ")).toContain("wajib diisi");
  });

  test("tepat di batas 1000 karakter lolos, 1001 ditolak", () => {
    expect(
      validateFollowUpMessage("a".repeat(FOLLOWUP_MESSAGE_MAX)),
    ).toBeNull();
    expect(
      validateFollowUpMessage("a".repeat(FOLLOWUP_MESSAGE_MAX + 1)),
    ).toContain("1000");
  });

  test("panjang dihitung setelah trim seperti server", () => {
    const padded = `  ${"a".repeat(FOLLOWUP_MESSAGE_MAX)}  `;
    expect(validateFollowUpMessage(padded)).toBeNull();
  });

  test("pesan normal lolos", () => {
    expect(
      validateFollowUpMessage("Assalamu'alaikum Ibu, ditunggu di Posyandu."),
    ).toBeNull();
  });
});
