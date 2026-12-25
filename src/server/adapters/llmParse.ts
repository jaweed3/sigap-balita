import {
  hasEnoughRegisterData,
  normalizeRtRw,
  normalizeSex,
  parseIndonesianDate,
  parseRegisterData,
  sanitizeRegisterDraft,
  type RegisterDraft,
} from "@server/modules/messages/domain/parentRegister";

/**
 * Ekstraksi draf register dari teks ibu — interface generik dengan dua
 * implementasi yang dirangkai (hybrid):
 *  1. Deterministik (format berlabel/ketikan): presisi, tanpa biaya.
 *  2. LLM kecil khusus ekstraksi (hanya bila hasil deterministik kurang):
 *     temperature 0, output JSON ketat, lalu SETIAP field
 *     tetap divalidasi server (tanggal nyata, format RT, panjang nama).
 * Draf hasil gabungan tetap melewati klarifikasi "ya/salah" ke ibu
 * sebelum disimpan — LLM tidak bisa menulis DB apa pun secara langsung.
 */
import type { RegisterExtractor } from "@server/ports/registerExtractor";

export class DeterministicRegisterExtractor implements RegisterExtractor {
  async extract(text: string): Promise<RegisterDraft> {
    return parseRegisterData(text);
  }
}

export interface LlmParseConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

const SYSTEM_PROMPT = [
  "Kamu mengekstrak data register balita Posyandu dari pesan seorang ibu.",
  "Balas HANYA satu objek JSON dengan field ini (nilai null bila tidak disebutkan eksplisit):",
  '{"motherName": string|null, "childName": string|null, "dateOfBirth": "yyyy-mm-dd"|null, "ageText": string|null, "sex": "L"|"P"|null, "rtRw": "RT 01/RW 05"|null}.',
  "Aturan: jangan mengarang atau menebak field yang tidak disebutkan. Nama ibu tanpa gelar Bu/Ibu. Nama anak tanpa kata 'anaknya/anak saya'. Jenis kelamin anak: L untuk laki-laki, P untuk perempuan.",
  "Ubah tanggal lisan (mis. 'tujuh belas agustus dua ribu dua puluh empat') menjadi yyyy-mm-dd. Ubah umur lisan menjadi ageText seperti '14 bulan'.",
  "RT/RW selalu format 'RT 01/RW 05' (dua digit).",
].join(" ");

function cleanLlmName(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const cleaned = v
    .trim()
    .replace(/^ibu\s+/i, "")
    .slice(0, 40)
    .trim();
  return cleaned.length >= 2 && /[a-zA-Z]/.test(cleaned) ? cleaned : undefined;
}

export class LlmRegisterExtractor implements RegisterExtractor {
  constructor(
    private readonly config: LlmParseConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async extract(text: string): Promise<RegisterDraft> {
    const startedAt = Date.now();
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: text.slice(0, 800) },
    ];
    try {
      const call = (withJsonMode: boolean) =>
        this.fetchFn(`${this.config.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            messages,
            temperature: 0,
            max_tokens: 1200,
            ...(withJsonMode
              ? { response_format: { type: "json_object" } }
              : {}),
          }),
          signal: AbortSignal.timeout(30_000),
        });

      let res = await call(true);
      if (res.status === 400) res = await call(false); // gateway tanpa dukungan JSON mode: coba polos sekali
      if (!res.ok) {
        console.warn(
          `[llm-parse] HTTP ${res.status} model=${this.config.model} — ekstraksi LLM dilewati`,
        );
        return {};
      }
      const data: any = await res.json();
      const content: string = data?.choices?.[0]?.message?.content ?? "";
      const jsonText = content
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;

      const draft: RegisterDraft = {};
      const mother = cleanLlmName(parsed.motherName);
      if (mother) draft.motherName = mother;
      const child = cleanLlmName(parsed.childName);
      if (child) draft.childName = child;
      if (typeof parsed.dateOfBirth === "string") {
        const dob = parseIndonesianDate(parsed.dateOfBirth);
        if (dob) draft.dateOfBirth = dob;
      }
      if (
        typeof parsed.ageText === "string" &&
        /^\d{1,3}\s*(bulan|tahun)/i.test(parsed.ageText.trim())
      ) {
        draft.ageText = parsed.ageText.trim().slice(0, 30);
      }
      const sex = normalizeSex(parsed.sex);
      if (sex) draft.sex = sex;
      if (typeof parsed.rtRw === "string") {
        draft.rtRw = normalizeRtRw(parsed.rtRw) ?? undefined;
      }
      console.info(
        `[llm-parse] ekstraksi selesai fields=${Object.keys(draft).join(",") || "(kosong)"} durasi=${Date.now() - startedAt}ms`,
      );
      return sanitizeRegisterDraft(draft);
    } catch (e) {
      console.warn(
        "[llm-parse] gagal mengekstrak via LLM, lanjut hasil deterministik:",
        e,
      );
      return {};
    }
  }
}

/** Field deterministik menang; LLM hanya mengisi yang kosong. */
export function mergeDrafts(
  primary: RegisterDraft,
  filler: RegisterDraft,
): RegisterDraft {
  return {
    motherName: primary.motherName ?? filler.motherName,
    childName: primary.childName ?? filler.childName,
    dateOfBirth: primary.dateOfBirth ?? filler.dateOfBirth,
    ageText: primary.ageText ?? filler.ageText,
    sex: primary.sex ?? filler.sex,
    rtRw: primary.rtRw ?? filler.rtRw,
  };
}

/** Rangkaian hybrid: deterministik dulu, LLM hanya bila kurang. */
export class HybridRegisterExtractor implements RegisterExtractor {
  constructor(
    private readonly deterministic: RegisterExtractor = new DeterministicRegisterExtractor(),
    private readonly llm: RegisterExtractor | null = null,
  ) {}

  async extract(text: string): Promise<RegisterDraft> {
    const det = await this.deterministic.extract(text);
    if (!this.llm || hasEnoughRegisterData(det)) return det;
    const fromLlm = await this.llm
      .extract(text)
      .catch(() => ({}) as RegisterDraft);
    return mergeDrafts(det, fromLlm);
  }
}

/**
 * Konfigurasi LLM ekstraksi dari env, urutan prioritas:
 *  1. LLM_PARSE_* khusus;
 *  2. kredensial Groq yang sama dengan STT (bila STT_PROVIDER=groq);
 *  3. kredensial LLM umum (LLM_*).
 */
export function llmParseConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): LlmParseConfig | null {
  if (env.LLM_PARSE_API_KEY) {
    return {
      apiKey: env.LLM_PARSE_API_KEY,
      baseUrl: (
        env.LLM_PARSE_BASE_URL ?? "https://api.groq.com/openai/v1"
      ).replace(/\/+$/, ""),
      model: env.LLM_PARSE_MODEL ?? "openai/gpt-oss-20b",
    };
  }
  if (
    (env.STT_PROVIDER ?? "").trim().toLowerCase() === "groq" &&
    (env.STT_API_KEY ?? env.GROQ_API_KEY)
  ) {
    return {
      apiKey: (env.STT_API_KEY ?? env.GROQ_API_KEY) as string,
      baseUrl: (env.STT_BASE_URL ?? "https://api.groq.com/openai/v1").replace(
        /\/+$/,
        "",
      ),
      model: env.LLM_PARSE_MODEL ?? "openai/gpt-oss-20b",
    };
  }
  // Hanya LLM_API_KEY: OPENAI_API_KEY global tidak dibaca (lihat config.ts
  // agen LLM) supaya ekstraksi tidak diam-diam berbayar di mesin developer.
  if (env.LLM_API_KEY) {
    return {
      apiKey: env.LLM_API_KEY,
      baseUrl: (env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(
        /\/+$/,
        "",
      ),
      model: env.LLM_PARSE_MODEL ?? env.LLM_MODEL ?? "gpt-4o-mini",
    };
  }
  return null;
}

/** Extractor aktif dari env: hybrid deterministik+LLM, atau deterministik saja bila LLM tak terkonfigurasi. */
export function createRegisterExtractorFromEnv(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): RegisterExtractor {
  const cfg = llmParseConfigFromEnv(env);
  return new HybridRegisterExtractor(
    new DeterministicRegisterExtractor(),
    cfg ? new LlmRegisterExtractor(cfg, fetchFn) : null,
  );
}
