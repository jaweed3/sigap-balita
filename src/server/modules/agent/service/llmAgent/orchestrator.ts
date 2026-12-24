import type {
  AgentOrchestrator,
  AgentRunInput,
  AgentRunResult,
} from "@server/ports/agent";
import {
  DeterministicAgentOrchestrator,
  persistScanRun,
} from "@server/modules/agent/service/agentService";
import {
  AGENT_TOOLS,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import {
  listKaderAssignments,
  findUserById,
} from "@server/modules/users/repository/users";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import {
  llmConfigFromEnv,
  type LlmConfig,
} from "@server/modules/agent/service/llmAgent/config";
import {
  runAgentToolLoop,
  type ChatFn,
} from "@server/modules/agent/service/llmAgent/toolLoop";
import { logger } from "@server/infrastructure/logger";

/**
 * Orkestrator LLM tool-calling (OpenAI-compatible API) di belakang
 * interface yang sama dengan orkestrator deterministik.
 *
 * Agen memilih sendiri urutan tool sesuai use case kunjungan rumah
 * Posyandu: orientasi register → SKDN → scan layanan terlewat →
 * telusuri riwayat anak prioritas → brief SAJI → cakupan & beban kader →
 * usul antrean kunjungan (propose_home_visit_queue) → draf pengingat
 * (draft_reminder_message) → narasi untuk bidan. Kedua tool aksi hanya
 * mengusulkan antrean/draf menunggu persetujuan bidan tanpa menulis DB
 * (lihat domain/agentTools.ts).
 *
 * Guardrail keras (di server, bukan prompt):
 *  - Periode run dikunci server; argumen periode dari model divalidasi
 *    dan selalu di-clamp ke periode run.
 *  - Flags & SKDN yang disimpan adalah output tool kanonis (scan penuh),
 *    bukan angka karangan / saringan model. Usulan antrean dari model
 *    divalidasi server terhadap flag kanonis; skor, alasan, dan urutan
 *    final selalu berasal dari server.
 *  - Model hanya menerima kode register (child_alias) — nama anak, NIK,
 *    dan nomor telepon ibu tidak pernah dikirim; narasi disanitasi dari
 *    kode alias sebelum disimpan/ditampilkan.
 *  - Persistensi lewat persistScanRun yang sama: tugas/rujukan selalu
 *    PENDING_MIDWIFE_APPROVAL. Bidan yang memutuskan.
 *  - Tool tidak dikenal / anak tidak ditemukan → error dikembalikan ke
 *    model untuk dicoba lagi; berhenti sebelum tool inti → diingatkan.
 *    Gagal total apa pun → fallback deterministik. Persistensi hanya di
 *    akhir sukses, jadi tidak pernah ada data ganda.
 *
 * Konfigurasi env: LLM_API_KEY saja (OPENAI_API_KEY environment sengaja
 * tidak dibaca — lihat config.ts),
 * LLM_BASE_URL (default https://api.openai.com/v1),
 * LLM_MODEL (default gpt-4o-mini). Tanpa API key = deterministik.
 */

export class LlmAgentOrchestrator implements AgentOrchestrator {
  private readonly config: LlmConfig | null;
  private readonly fallback: AgentOrchestrator;

  constructor(
    config?: LlmConfig | null,
    fallback: AgentOrchestrator = new DeterministicAgentOrchestrator(),
  ) {
    this.config = config === undefined ? llmConfigFromEnv() : config;
    this.fallback = fallback;
  }

  async runScan(input: AgentRunInput): Promise<AgentRunResult> {
    if (!this.config) return this.fallback.runScan(input);
    try {
      return await this.runWithLlm(input, this.config);
    } catch (e) {
      logger.warn(
        { err: e },
        "[agent] LLM gagal, fallback ke orkestrator deterministik",
      );
      return this.fallback.runScan(input);
    }
  }

  private async runWithLlm(
    input: AgentRunInput,
    cfg: LlmConfig,
  ): Promise<AgentRunResult> {
    const assignments = listKaderAssignments(input.posyanduId).map(
      (a: any) => ({
        kader_user_id: a.kader_user_id,
        kader_label: findUserById(a.kader_user_id)?.display_name ?? null,
        rt_rw: a.rt_rw,
        dasawisma: a.dasawisma ?? null,
      }),
    );
    const dataset: AgentToolDataset = {
      children: listChildren(input.posyanduId),
      measurements: listMeasurements(input.posyanduId),
      immunizations: listImmunizations(input.posyanduId),
      kaderAssignments: assignments,
      scanConfig: parseScanConfig(findPosyandu(input.posyanduId)?.scan_config),
    };

    const fetchFn = cfg.fetchFn ?? fetch;
    const callChat: ChatFn = async (messages) => {
      const res = await fetchFn(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages,
          tools: AGENT_TOOLS,
          tool_choice: "auto",
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok)
        throw new Error(
          `LLM HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`,
        );
      return res.json();
    };

    const { summary, flags, verification, steps, narrative, reminderDrafts } =
      await runAgentToolLoop({
        dataset,
        period: input.period,
        callChat,
        modelLabel: cfg.model,
        maxIterations: cfg.maxIterations,
      });

    return persistScanRun(input, summary, flags, {
      mode: "LLM",
      provider: "openai-compatible",
      model: cfg.model,
      status: "COMPLETED",
      verification,
      steps,
      narrative,
      reminderDrafts,
    });
  }
}

/** Orkestrator aktif dari env: LLM bila terkonfigurasi, deterministik bila tidak. */
export function createAgentOrchestrator(): AgentOrchestrator {
  return new LlmAgentOrchestrator();
}
