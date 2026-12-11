import { describe, expect, test } from "bun:test";
import {
  DeterministicRegisterExtractor,
  HybridRegisterExtractor,
  LlmRegisterExtractor,
  llmParseConfigFromEnv,
  mergeDrafts,
  type LlmParseConfig,
} from "../src/server/adapters/llmParse";

const CFG: LlmParseConfig = {
  apiKey: "k",
  baseUrl: "https://api.groq.com/openai/v1",
  model: "llama-3.3-70b-versatile",
};

function fakeFetchWithContent(content: string, calls?: { n: number }) {
  return (async () => {
    if (calls) calls.n++;
    return new Response(
      JSON.stringify({ choices: [{ message: { content } }] }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;
}

describe("LlmRegisterExtractor", () => {
  test("JSON valid → field tervalidasi (tanggal dicek nyata, RT dinormalisasi, gelar dibuang)", async () => {
    const ex = new LlmRegisterExtractor(
      CFG,
      fakeFetchWithContent(
        JSON.stringify({
          motherName: "Ibu Sari",
          childName: "Aisyah Savitri",
          dateOfBirth: "2024-09-22",
          ageText: null,
          sex: "P",
          rtRw: "RT 1 RW 1",
        }),
      ),
    );
    const d = await ex.extract("apa pun");
    expect(d).toEqual({
      motherName: "Sari",
      childName: "Aisyah Savitri",
      dateOfBirth: "2024-09-22",
      sex: "P",
      rtRw: "RT 01/RW 01",
    });
  });

  test("tanggal mustahil & nama sampah dibuang, bukan disimpan", async () => {
    const ex = new LlmRegisterExtractor(
      CFG,
      fakeFetchWithContent(
        JSON.stringify({
          motherName: "x",
          childName: "Bima",
          dateOfBirth: "2024-02-31",
          ageText: "seratus tahun",
          rtRw: "tempat tinggal",
        }),
      ),
    );
    const d = await ex.extract("apa pun");
    expect(d.dateOfBirth).toBeUndefined();
    expect(d.motherName).toBeUndefined();
    expect(d.ageText).toBeUndefined();
    expect(d.rtRw).toBeUndefined();
    expect(d.childName).toBe("Bima");
  });

  test("respons bukan JSON → draf kosong (pemanggil lanjut deterministik/fallback)", async () => {
    const ex = new LlmRegisterExtractor(
      CFG,
      fakeFetchWithContent("maaf saya tidak bisa"),
    );
    expect(await ex.extract("apa pun")).toEqual({});
  });

  test("HTTP error → draf kosong", async () => {
    const ex = new LlmRegisterExtractor(
      CFG,
      (async () =>
        new Response("nope", { status: 500 })) as unknown as typeof fetch,
    );
    expect(await ex.extract("apa pun")).toEqual({});
  });
});

describe("HybridRegisterExtractor", () => {
  test("format berlabel cukup → LLM tidak dipanggil sama sekali", async () => {
    const calls = { n: 0 };
    const hybrid = new HybridRegisterExtractor(
      new DeterministicRegisterExtractor(),
      new LlmRegisterExtractor(CFG, fakeFetchWithContent("{}", calls)),
    );
    const d = await hybrid.extract(
      "Nama ibu: Sari\nNama anak: Aisyah\nTanggal lahir anak: 2024-09-22",
    );
    expect(d.childName).toBe("Aisyah");
    expect(calls.n).toBe(0);
  });

  test("ucapan alami kurang lengkap → LLM mengisi celah, field deterministik menang", async () => {
    const hybrid = new HybridRegisterExtractor(
      new DeterministicRegisterExtractor(),
      new LlmRegisterExtractor(
        CFG,
        fakeFetchWithContent(
          JSON.stringify({
            motherName: "Nama Salah",
            childName: "Bima Pratama",
            dateOfBirth: "2024-08-17",
            ageText: null,
            rtRw: "RT 03/RW 02",
          }),
        ),
      ),
    );
    const d = await hybrid.extract(
      "nama saya Dewi, anakku itu Bima, lahirnya tujuh belas agustus dua ribu dua puluh empat, tinggal di rt tiga rw dua",
    );
    expect(d.motherName).toBe("Dewi"); // deterministik menang atas LLM
    expect(d.childName).toBeTruthy();
    expect(d.dateOfBirth).toBe("2024-08-17");
    expect(d.rtRw).toBe("RT 03/RW 02");
  });
});

describe("mergeDrafts", () => {
  test("sex dari LLM mengisi yang kosong; yang deterministik menang bila ada", () => {
    expect(
      mergeDrafts({ sex: "L" }, { sex: "P", motherName: "Sari" }).sex,
    ).toBe("L");
    expect(mergeDrafts({}, { sex: "P" }).sex).toBe("P");
  });
});

describe("llmParseConfigFromEnv", () => {
  test("kredensial Groq STT dipakai ulang untuk chat ekstraksi", () => {
    const cfg = llmParseConfigFromEnv({
      STT_PROVIDER: "groq",
      STT_API_KEY: "gsk-x",
    });
    expect(cfg?.baseUrl).toBe("https://api.groq.com/openai/v1");
    expect(cfg?.model).toBe("openai/gpt-oss-20b");
  });

  test("LLM_PARSE_* paling prioritas", () => {
    const cfg = llmParseConfigFromEnv({
      LLM_PARSE_API_KEY: "k1",
      LLM_PARSE_MODEL: "model-kecil",
      STT_PROVIDER: "groq",
      STT_API_KEY: "gsk-x",
    });
    expect(cfg).toEqual({
      apiKey: "k1",
      baseUrl: "https://api.groq.com/openai/v1",
      model: "model-kecil",
    });
  });

  test("tanpa kredensial apa pun → null (deterministik saja)", () => {
    expect(llmParseConfigFromEnv({})).toBeNull();
  });
});
