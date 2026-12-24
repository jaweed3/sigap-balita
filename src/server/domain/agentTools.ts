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
} from "./agentTools/definitions";
export { AGENT_TOOLS, AGENT_TOOL_NAMES } from "./agentTools/definitions";
export { computeSkdnTool, getRegisterOverview } from "./agentTools/register";
export { scanAll, scanTriage, scanView } from "./agentTools/scanning";
export { getChildHistory } from "./agentTools/childHistory";
export { getCoverageByRt, getKaderWorkload } from "./agentTools/coverage";
export { SAJI_CHECKLIST, draftHouseholdBrief } from "./agentTools/brief";
export { buildCapacityQueue } from "./capacityQueue";
export type {
  CapacityKaderAssignment,
  CapacityQueueInput,
} from "./capacityQueue";
export { proposeHomeVisitQueue } from "./agentTools/queue";
export type {
  ProposedQueueItem,
  QueueProposal,
  RejectedProposalItem,
} from "./agentTools/queue";
export {
  FOLLOW_UP_REASON_LABELS,
  FOLLOW_UP_REASONS,
  composeCanonicalDraft,
  composeReminderBody,
  draftReminderMessage,
} from "./agentTools/reminderDraft";
export type {
  FollowUpReason,
  ReminderDraft,
  ReminderDraftRejection,
  ReminderDraftResult,
  ReminderRejectionCode,
} from "./agentTools/reminderDraft";
