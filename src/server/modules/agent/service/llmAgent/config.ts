/** Konfigurasi LLM (OpenAI-compatible) dari environment. */

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  fetchFn?: typeof fetch;
  maxIterations?: number;
}

export function llmConfigFromEnv(): LlmConfig | null {
  // Sengaja HANYA LLM_API_KEY: OPENAI_API_KEY yang ter-set global di mesin
  // developer tidak boleh diam-diam mengaktifkan panggilan LLM berbayar
  // (seed demo/CI harus deterministik kecuali di-opt-in eksplisit).
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(
      /\/+$/,
      "",
    ),
    model: process.env.LLM_MODEL ?? "gpt-4o-mini",
  };
}
