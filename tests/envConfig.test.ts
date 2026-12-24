import { describe, expect, test } from "bun:test";
import { llmParseConfigFromEnv } from "@server/adapters/llmParse";
import { sttConfigFromEnv } from "@server/adapters/stt";
import { llmConfigFromEnv } from "@server/modules/agent/service/llmAgent/config";
import { resolveSeedPassword } from "@server/modules/demo/service/demoPassword";

/**
 * OPENAI_API_KEY dari environment TIDAK boleh diam-diam mengaktifkan
 * panggilan LLM/STT berbayar — hanya variabel proyek (prefix LLM_ / STT_)
 * yang dibaca. Regresi: seed demo menembak api.openai.com (429) di mesin yang
 * OPENAI_API_KEY-nya ter-set global.
 */
describe("config LLM/STT dari env", () => {
  test("llmParse: OPENAI_API_KEY saja diabaikan, LLM_API_KEY dipakai", () => {
    expect(llmParseConfigFromEnv({ OPENAI_API_KEY: "sk-uji" })).toBeNull();
    const cfg = llmParseConfigFromEnv({ LLM_API_KEY: "kunci-proyek" });
    expect(cfg?.apiKey).toBe("kunci-proyek");
  });

  test("stt: OPENAI_API_KEY saja diabaikan, LLM_API_KEY dipakai", () => {
    expect(sttConfigFromEnv({ OPENAI_API_KEY: "sk-uji" })).toBeNull();
    const cfg = sttConfigFromEnv({ LLM_API_KEY: "kunci-proyek" });
    expect(cfg?.apiKey).toBe("kunci-proyek");
  });

  test("agen LLM: OPENAI_API_KEY saja → null (deterministik)", () => {
    const savedLlm = process.env.LLM_API_KEY;
    const savedOpenAi = process.env.OPENAI_API_KEY;
    try {
      delete process.env.LLM_API_KEY;
      process.env.OPENAI_API_KEY = "sk-uji";
      expect(llmConfigFromEnv()).toBeNull();
      process.env.LLM_API_KEY = "kunci-proyek";
      expect(llmConfigFromEnv()?.apiKey).toBe("kunci-proyek");
    } finally {
      if (savedLlm === undefined) delete process.env.LLM_API_KEY;
      else process.env.LLM_API_KEY = savedLlm;
      if (savedOpenAi === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = savedOpenAi;
    }
  });
});

describe("resolveSeedPassword", () => {
  const acak = () => "acak-20-karakter!!";

  test("DEMO_PASSWORD ter-set selalu menang (dev & production)", () => {
    expect(
      resolveSeedPassword({ DEMO_PASSWORD: "buatan-operator" }, acak),
    ).toEqual({ password: "buatan-operator", generated: false });
    expect(
      resolveSeedPassword(
        { DEMO_PASSWORD: "buatan-operator", NODE_ENV: "production" },
        acak,
      ),
    ).toEqual({ password: "buatan-operator", generated: false });
  });

  test("tanpa env: non-production demo1234, production digenerate acak", () => {
    expect(resolveSeedPassword({}, acak)).toEqual({
      password: "demo1234",
      generated: false,
    });
    expect(resolveSeedPassword({ NODE_ENV: "production" }, acak)).toEqual({
      password: "acak-20-karakter!!",
      generated: true,
    });
  });
});
