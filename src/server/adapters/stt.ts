/**
 * Adapter speech-to-text untuk voice note WA ibu — SATU interface generik,
 * provider tinggal ganti:
 *
 *   STT_PROVIDER=groq              Groq  (https://api.groq.com/openai/v1, whisper-large-v3)
 *   STT_PROVIDER=openai-compatible endpoint OpenAI-compatible lain
 *                                  (default: dari env STT_* atau kredensial LLM yang sama)
 *   STT_PROVIDER=none              tanpa STT (voice note dibalas minta diketik)
 *
 * Semua provider OpenAI-compatible memakai kontrak yang sama
 * (POST /audio/transcriptions, multipart), jadi implementasinya satu
 * kelas; beda provider hanya konfigurasi (base URL, kunci, model).
 * Hasil kosong/gagal SELALU null — pemanggil menampilkan fallback yang
 * jujur, tidak pernah mengarang transkrip.
 */

import type { Transcriber } from "../ports/transcriber";

export interface SttConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

/** Implementasi generik untuk provider OpenAI-compatible (OpenAI, Groq, gateway lain). */
export class OpenAiCompatibleTranscriber implements Transcriber {
  constructor(
    private readonly config: SttConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  get configSnapshot(): SttConfig {
    return this.config;
  }

  async transcribe(
    audio: Uint8Array,
    mimeType = "audio/ogg",
  ): Promise<string | null> {
    const startedAt = Date.now();
    let host = this.config.baseUrl;
    try {
      host = new URL(this.config.baseUrl).hostname;
    } catch {
      /* tampilkan apa adanya */
    }
    console.info(
      `[stt] mulai transkripsi provider=${host} model=${this.config.model} bytes=${audio.length} mime=${mimeType}`,
    );
    try {
      const form = new FormData();
      form.append(
        "file",
        new Blob([audio as BlobPart], { type: mimeType }),
        "voice-note.ogg",
      );
      form.append("model", this.config.model);
      form.append("language", "id");
      const res = await this.fetchFn(
        `${this.config.baseUrl}/audio/transcriptions`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${this.config.apiKey}` },
          body: form,
          signal: AbortSignal.timeout(60_000),
        },
      );
      if (!res.ok) {
        console.warn(
          `[stt] HTTP ${res.status} dari ${this.config.baseUrl} (model ${this.config.model}) — voice note tidak tertranskripsikan`,
        );
        return null;
      }
      const data: any = await res.json();
      const text = typeof data?.text === "string" ? data.text.trim() : "";
      if (text)
        console.info(
          `[stt] selesai chars=${text.length} durasi=${Date.now() - startedAt}ms`,
        );
      return text || null;
    } catch (e) {
      console.warn("[stt] gagal menghubungi endpoint transkripsi:", e);
      return null;
    }
  }
}

/**
 * Konfigurasi generik dari env STT_* (fallback ke LLM_API_KEY).
 * OPENAI_API_KEY environment sengaja tidak dibaca (lihat config.ts agen LLM).
 */
export function sttConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): SttConfig | null {
  const apiKey = env.STT_API_KEY ?? env.LLM_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (
      env.STT_BASE_URL ??
      env.LLM_BASE_URL ??
      "https://api.openai.com/v1"
    ).replace(/\/+$/, ""),
    model: env.STT_MODEL ?? "whisper-1",
  };
}

/** Konfigurasi Groq dari env (kunci: STT_API_KEY, atau GROQ_API_KEY khusus). */
export function groqConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): SttConfig | null {
  const apiKey = env.STT_API_KEY ?? env.GROQ_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (env.STT_BASE_URL ?? "https://api.groq.com/openai/v1").replace(
      /\/+$/,
      "",
    ),
    model: env.STT_MODEL ?? "whisper-large-v3",
  };
}

/**
 * Factory provider dari env — satu-satunya tempat pemilihan provider.
 * Urutan: STT_PROVIDER=groq → Groq; none/off → null; selain itu
 * OpenAI-compatible generik dari env STT_* atau LLM_*.
 */
export function createTranscriberFromEnv(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): Transcriber | null {
  const provider = (env.STT_PROVIDER ?? "").trim().toLowerCase();
  if (provider === "none" || provider === "off") return null;
  if (provider === "groq") {
    const cfg = groqConfigFromEnv(env);
    return cfg ? new OpenAiCompatibleTranscriber(cfg, fetchFn) : null;
  }
  const cfg = sttConfigFromEnv(env);
  return cfg ? new OpenAiCompatibleTranscriber(cfg, fetchFn) : null;
}

/** Kompat lama: transcriber HTTP dari konfigurasi eksplisit. */
export function createHttpTranscriber(
  config: SttConfig | null = sttConfigFromEnv(),
  fetchFn: typeof fetch = fetch,
): Transcriber | null {
  return config ? new OpenAiCompatibleTranscriber(config, fetchFn) : null;
}
