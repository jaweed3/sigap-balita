import { describe, expect, test } from "bun:test";
import {
  createHttpTranscriber,
  createTranscriberFromEnv,
  type SttConfig,
} from "../src/server/adapters/stt";

describe("createHttpTranscriber", () => {
  const cfg: SttConfig = {
    apiKey: "k",
    baseUrl: "https://contoh.test/v1",
    model: "whisper-1",
  };

  test("transkrip sukses dari endpoint OpenAI-compatible", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ text: "nama saya Sari" }), {
        status: 200,
      })) as unknown as typeof fetch;
    const tr = createHttpTranscriber(cfg, fakeFetch);
    expect(await tr?.transcribe(new Uint8Array([1, 2, 3]))).toBe(
      "nama saya Sari",
    );
  });

  test("HTTP error → null (pemanggil menampilkan fallback ketik)", async () => {
    const fakeFetch = (async () =>
      new Response("nope", { status: 404 })) as unknown as typeof fetch;
    const tr = createHttpTranscriber(cfg, fakeFetch);
    expect(await tr?.transcribe(new Uint8Array([1]))).toBeNull();
  });

  test("tanpa konfigurasi → null", () => {
    expect(createHttpTranscriber(null)).toBeNull();
  });
});

describe("createTranscriberFromEnv (pemilihan provider)", () => {
  test("groq: endpoint & model Groq dipakai", async () => {
    let seenUrl = "";
    let seenModel: unknown = null;
    const fakeFetch = (async (url: any, init: any) => {
      seenUrl = String(url);
      seenModel =
        init?.body instanceof FormData ? init.body.get("model") : null;
      return new Response(JSON.stringify({ text: "nama anak saya aisyah" }), {
        status: 200,
      });
    }) as unknown as typeof fetch;
    const tr = createTranscriberFromEnv(
      { STT_PROVIDER: "groq", STT_API_KEY: "gsk-test" },
      fakeFetch,
    );
    expect(await tr?.transcribe(new Uint8Array([1, 2]))).toBe(
      "nama anak saya aisyah",
    );
    expect(seenUrl).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect(seenModel).toBe("whisper-large-v3");
  });

  test("openai-compatible generik dari kredensial LLM", async () => {
    let seenUrl = "";
    const fakeFetch = (async (url: any) => {
      seenUrl = String(url);
      return new Response(JSON.stringify({ text: "halo" }), { status: 200 });
    }) as unknown as typeof fetch;
    const tr = createTranscriberFromEnv(
      {
        LLM_API_KEY: "k",
        LLM_BASE_URL: "https://gateway.test/v1/",
        STT_MODEL: "whisper-1",
      },
      fakeFetch,
    );
    expect(await tr?.transcribe(new Uint8Array([1]))).toBe("halo");
    expect(seenUrl).toBe("https://gateway.test/v1/audio/transcriptions");
  });

  test("none/off atau groq tanpa kunci → null", () => {
    expect(
      createTranscriberFromEnv({ STT_PROVIDER: "none", STT_API_KEY: "x" }),
    ).toBeNull();
    expect(createTranscriberFromEnv({ STT_PROVIDER: "groq" })).toBeNull();
    expect(createTranscriberFromEnv({})).toBeNull();
  });
});
