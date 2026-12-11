import { describe, expect, test } from "bun:test";
import {
  confirmationAnswer,
  hasEnoughRegisterData,
  isCompleteNewRegisterDraft,
  missingNewRegisterFields,
  normalizeRtRw,
  parseIndonesianDate,
  parseRegisterData,
} from "../src/server/domain/parentRegister";
import {
  buildRegisterConfirmText,
  buildRegisterIncompleteText,
  buildRegisterInviteText,
  buildRegisterThanksText,
} from "../src/server/domain/parentBot";
import {
  createHttpTranscriber,
  createTranscriberFromEnv,
  type SttConfig,
} from "../src/server/adapters/stt";

describe("parseIndonesianDate", () => {
  test("format iso, strip, dan nama bulan Indonesia", () => {
    expect(parseIndonesianDate("2025-03-12")).toBe("2025-03-12");
    expect(parseIndonesianDate("12-03-2025")).toBe("2025-03-12");
    expect(parseIndonesianDate("12 Maret 2025")).toBe("2025-03-12");
    expect(parseIndonesianDate("3 januari 2024")).toBe("2024-01-03");
  });

  test("tanggal tidak valid ditolak", () => {
    expect(parseIndonesianDate("31-02-2025")).toBeNull();
    expect(parseIndonesianDate("kemarin")).toBeNull();
  });
});

describe("parseRegisterData", () => {
  test("format berlabel lengkap (ketikan ibu)", () => {
    const d = parseRegisterData(
      "Nama ibu: Sari Wulandari\nNama anak: Aisyah Putri\nTanggal lahir anak: 2025-01-15\nRT/RW: RT 02/RW 05",
    );
    expect(d.motherName).toBe("Sari Wulandari");
    expect(d.childName).toBe("Aisyah Putri");
    expect(d.dateOfBirth).toBe("2025-01-15");
    expect(d.rtRw).toBe("RT 02/RW 05");
    expect(hasEnoughRegisterData(d)).toBe(true);
  });

  test("bentuk bebas voice note: nama saya / anak saya / lahir 12 Maret 2025", () => {
    const d = parseRegisterData(
      "nama saya Dewi Anggraini anak saya Bima lahir 12 Maret 2025 rt 1 rw 5",
    );
    expect(d.motherName).toBe("Dewi Anggraini");
    expect(d.childName).toBe("Bima");
    expect(d.dateOfBirth).toBe("2025-03-12");
    expect(d.rtRw).toBe("RT 01/RW 05");
  });

  test("transkrip voice note alami: 'Nama ibu, Ibu Diah. Terus nama anaknya itu … Lahir …, RW1, RT1'", () => {
    const d = parseRegisterData(
      "Nama ibu, Ibu Diah. Terus nama anaknya itu Aisyah Savitri. Lahir 22 September 2024, RW1, RT1.",
    );
    expect(d.motherName).toBe("Diah");
    expect(d.childName).toBe("Aisyah Savitri");
    expect(d.dateOfBirth).toBe("2024-09-22");
    expect(d.rtRw).toBe("RT 01/RW 01");
    expect(hasEnoughRegisterData(d)).toBe(true);
  });

  test("transkrip VN user: 'Nama ibunya Ibu Savitri, anaknya Maimunah, lahirnya 1 Maret 2025, RT2 RW100.'", () => {
    const d = parseRegisterData(
      "Nama ibunya Ibu Savitri, anaknya Maimunah, lahirnya 1 Maret 2025, RT2 RW100.",
    );
    expect(d.motherName).toBe("Savitri");
    expect(d.childName).toBe("Maimunah");
    expect(d.dateOfBirth).toBe("2025-03-01");
    expect(d.rtRw).toBe("RT 02"); // RW100 (>99) dibuang, RT tetap dipakai
  });

  test("jenis kelamin berlabel & bebas terurai ke L/P", () => {
    const labeled = parseRegisterData(
      "Nama ibu: Sari Wulandari\nNama anak: Aisyah Putri\nTanggal lahir anak: 2025-01-15\nJenis kelamin anak: Perempuan\nRT/RW: RT 02/RW 05",
    );
    expect(labeled.sex).toBe("P");
    expect(labeled.childName).toBe("Aisyah Putri");

    const free = parseRegisterData(
      "nama saya Dewi Anggraini anak saya Bima, laki-laki, lahir 12 Maret 2025 rt 1 rw 5",
    );
    expect(free.sex).toBe("L");
    expect(free.childName).toBe("Bima");

    // Tanpa koma setelah nama anak, "laki-laki" tidak boleh ikut tertangkap jadi nama.
    const noComma = parseRegisterData(
      "nama saya Dewi Anggraini anak saya Bima laki-laki lahir 12 Maret 2025 rt 1 rw 5",
    );
    expect(noComma.sex).toBe("L");
    expect(noComma.childName).toBe("Bima");

    const code = parseRegisterData("Nama ibu: Rina\nAnak: Cinta\nKelamin: P");
    expect(code.sex).toBe("P");
  });

  test("kelengkapan pendaftaran baru: umur saja tidak cukup, wajib tanggal lahir + kelamin + RT", () => {
    const ageOnly = parseRegisterData(
      "Nama ibu: Rina\nAnak: Cinta\nUmur: 14 bulan\nJenis kelamin: Perempuan\nRT/RW: RT 01",
    );
    expect(hasEnoughRegisterData(ageOnly)).toBe(true); // cukup untuk alur klarifikasi umum
    expect(isCompleteNewRegisterDraft(ageOnly)).toBe(false); // tapi belum lengkap untuk record baru
    expect(missingNewRegisterFields(ageOnly)).toEqual(["dateOfBirth"]);

    const complete = parseRegisterData(
      "Nama ibu: Sari\nNama anak: Aisyah\nTanggal lahir anak: 2025-01-15\nJenis kelamin: Perempuan\nRT/RW: RT 02/RW 05",
    );
    expect(isCompleteNewRegisterDraft(complete)).toBe(true);
    expect(missingNewRegisterFields(complete)).toEqual([]);
  });

  test("umur teks diterima bila tanggal lahir tidak ada", () => {
    const d = parseRegisterData("Nama ibu: Rina\nAnak: Cinta\nUmur: 14 bulan");
    expect(d.ageText).toBe("14 bulan");
    expect(hasEnoughRegisterData(d)).toBe(true);
  });

  test("teks biasa tidak cukup untuk memicu alur data", () => {
    expect(
      hasEnoughRegisterData(
        parseRegisterData("halo bu, imunisasi anak saya kapan ya"),
      ),
    ).toBe(false);
    expect(hasEnoughRegisterData(parseRegisterData("nama saya Sari"))).toBe(
      false,
    );
    expect(hasEnoughRegisterData(parseRegisterData("1"))).toBe(false);
  });
});

describe("normalizeRtRw & confirmationAnswer", () => {
  test("rt/rw dinormalisasi dua digit", () => {
    expect(normalizeRtRw("RT1/RW5")).toBe("RT 01/RW 05");
    expect(normalizeRtRw("rt 12 rw 3")).toBe("RT 12/RW 03");
    expect(normalizeRtRw("bukan rt")).toBeNull();
  });

  test("ya/salah tegas dikenali, teks lain netral", () => {
    expect(confirmationAnswer("ya")).toBe("yes");
    expect(confirmationAnswer("Iya, benar.")).toBe("yes");
    expect(confirmationAnswer("salah")).toBe("no");
    expect(confirmationAnswer("imunisasi")).toBeNull();
  });
});

describe("validasi nilai tidak masuk akal", () => {
  test("RT/RW di luar rentang 1–99 ditolak", () => {
    expect(normalizeRtRw("RT 1000/RW 3000")).toBeNull();
    expect(normalizeRtRw("RT 0/RW 05")).toBeNull();
    expect(normalizeRtRw("RT 99/RW 99")).toBe("RT 99/RW 99");
  });

  test("nama tokoh publik & nama bertitel ditolak", () => {
    const d = parseRegisterData(
      "Nama ibu: Prabowo Subianto\nNama anak: Jenderal Nasution Jr\nTanggal lahir anak: 2024-01-01",
    );
    expect(d.motherName).toBeUndefined();
    expect(d.childName).toBeUndefined();
    // Nama serupa tapi orang biasa tetap lolos.
    const ok = parseRegisterData(
      "Nama ibu: Sri Wahyuni\nNama anak: Budi Santoso\nTanggal lahir anak: 2024-01-01",
    );
    expect(ok.motherName).toBe("Sri Wahyuni");
    expect(ok.childName).toBe("Budi Santoso");
  });

  test("tanggal lahir orang dewasa (1998) untuk register balita dibuang", () => {
    const d = parseRegisterData(
      "Nama ibu: Sari\nNama anak: Aisyah\nTanggal lahir anak: 1998-01-01",
    );
    expect(d.dateOfBirth).toBeUndefined();
    expect(d.childName).toBe("Aisyah");
  });

  test("umur mustahil dibuang", () => {
    const d = parseRegisterData("Nama ibu: Sari\nAnak: Aisyah\nUmur: 30 tahun");
    expect(d.ageText).toBeUndefined();
  });
});

describe("templte bot register", () => {
  test("undangan menyebut format & voice note", () => {
    const msg = buildRegisterInviteText({
      motherName: "Sari",
      posyanduName: "Melati",
    });
    expect(msg.templateCode).toBe("REGISTER_INVITE");
    expect(msg.text).toContain("Bu Sari");
    expect(msg.text).toContain("Nama ibu:");
    expect(msg.text).toContain("Jenis kelamin anak:");
    expect(msg.text).toContain("voice note");
  });

  test("klarifikasi membacakan data dan meminta jawaban ya/salah", () => {
    const msg = buildRegisterConfirmText({
      motherName: "Sari",
      childName: "Aisyah",
      dateOfBirth: "2025-01-15",
      sex: "P",
      rtRw: "RT 02/RW 05",
    });
    expect(msg.text).toContain("izin klarifikasi");
    expect(msg.text).toContain("Aisyah");
    expect(msg.text).toContain("2025-01-15");
    expect(msg.text).toContain("Jenis kelamin anak: Perempuan");
    expect(msg.text).toContain("*ya*");
  });

  test("data belum lengkap menyebut field yang kurang", () => {
    const msg = buildRegisterIncompleteText(["jenis kelamin anak", "RT/RW"]);
    expect(msg.templateCode).toBe("REGISTER_INCOMPLETE");
    expect(msg.text).toContain("jenis kelamin anak");
    expect(msg.text).toContain("belum lengkap");
  });

  test("terima kasih menyebut data masuk ke bidan", () => {
    expect(buildRegisterThanksText("Aisyah").text).toContain(
      "langsung masuk ke bidan",
    );
  });
});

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
