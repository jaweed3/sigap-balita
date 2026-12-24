/**
 * Tool registry agen (domain murni, tanpa DB/LLM) — satu-satunya jalur
 * yang boleh dipanggil model bahasa. Setiap tool read-only dan
 * deterministik: angka yang dilihat model adalah output fungsi ini,
 * bukan karangan model. Nama anak tidak pernah keluar dari sini —
 * model hanya menerima `child_alias` (kode register) sebagai referensi.
 *
 * Implementasi dipecah per domain di subfolder `agentTools/`; modul ini
 * adalah barrel yang me-re-export semua nama ekspor publik lama.
 */
export type {
  AgentChild,
  AgentToolDataset,
  KaderAssignmentInput,
} from "@server/modules/agent/domain/agentTools/definitions";
export {
  AGENT_TOOLS,
  AGENT_TOOL_NAMES,
} from "@server/modules/agent/domain/agentTools/definitions";
export {
  computeSkdnTool,
  getRegisterOverview,
} from "@server/modules/agent/domain/agentTools/register";
export {
  scanAll,
  scanTriage,
  scanView,
} from "@server/modules/agent/domain/agentTools/scanning";
export { getChildHistory } from "@server/modules/agent/domain/agentTools/childHistory";
export {
  getCoverageByRt,
  getKaderWorkload,
} from "@server/modules/agent/domain/agentTools/coverage";
export {
  SAJI_CHECKLIST,
  draftHouseholdBrief,
} from "@server/modules/agent/domain/agentTools/brief";
export { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
export type {
  CapacityKaderAssignment,
  CapacityQueueInput,
} from "@server/modules/agent/domain/capacityQueue";
export { proposeHomeVisitQueue } from "@server/modules/agent/domain/agentTools/queue";
export type {
  ProposedQueueItem,
  QueueProposal,
  RejectedProposalItem,
  WaitlistSummaryItem,
} from "@server/modules/agent/domain/agentTools/queue";
export {
  FOLLOW_UP_REASON_LABELS,
  FOLLOW_UP_REASONS,
  composeCanonicalDraft,
  composeReminderBody,
  draftReminderMessage,
} from "@server/modules/agent/domain/agentTools/reminderDraft";
export type {
  FollowUpReason,
  ReminderDraft,
  ReminderDraftRejection,
  ReminderDraftResult,
  ReminderRejectionCode,
} from "@server/modules/agent/domain/agentTools/reminderDraft";
