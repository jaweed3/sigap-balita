import { describe, expect, test } from "bun:test";
import {
  earlyAccessSeen,
  titleForAppPage,
  titleForAuthScreen,
} from "../src/client/lib/documentTitle";

describe("judul tab dinamis (UNIDA-507)", () => {
  test("layar belum-login dibedakan, tanpa nama posyandu contoh", () => {
    expect(titleForAuthScreen("landing")).not.toContain("Melati");
    expect(titleForAuthScreen("login")).toContain("Masuk");
    expect(titleForAuthScreen("demo")).toContain("demo");
  });

  test("halaman aplikasi memakai judul halaman + posyandu + demo", () => {
    expect(
      titleForAppPage({
        pageTitle: "Impor Data",
        posyanduName: "Posyandu Kenanga",
        isDemo: true,
      }),
    ).toBe("Impor Data · Posyandu Kenanga · Demo · SigapBalita");
    expect(titleForAppPage({ pageTitle: "Riwayat" })).toBe(
      "Riwayat · SigapBalita",
    );
  });

  test("pilihan Early Access diingat, storage rusak tidak melempar", () => {
    expect(earlyAccessSeen(() => "1")).toBe(true);
    expect(earlyAccessSeen(() => null)).toBe(false);
    expect(
      earlyAccessSeen(() => {
        throw new Error("blocked");
      }),
    ).toBe(false);
  });
});
