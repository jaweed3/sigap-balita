import { setConversationDraft } from "@server/modules/messages/repository/whatsapp";
import type { NewRegisterField } from "@server/modules/messages/domain/parentRegister";

export interface ParentReplyResult {
  handled: boolean;
  intent?: string;
  replyCode?: string;
  taskId?: string;
  duplicate?: boolean;
  replied?: boolean;
}

export type RegisterSendReply = (
  templateCode: string,
  text: string,
  recipientPseudonym: string | null,
) => Promise<boolean>;

export interface RegisterCandidate {
  id: string;
  child_name?: string | null;
  mother_name?: string | null;
}

export interface RegisterFlowContext {
  phone: string;
  posyanduId: string;
  now: string;
  bodyText: string;
  intent: string;
  candidates: RegisterCandidate[];
  taskId?: string | null;
  messageId?: string | null;
  audioBytes?: number;
  sendReply: RegisterSendReply;
}

export const NEW_REGISTER_LABELS: Record<NewRegisterField, string> = {
  motherName: "nama ibu",
  childName: "nama anak",
  dateOfBirth: "tanggal lahir anak",
  sex: "jenis kelamin anak",
  rtRw: "RT/RW",
};

/** Tulis draft_json sesi register dalam satu bentuk (payload dari domain). */
export function writeDraft(
  phone: string,
  posyanduId: string,
  payload: object | null,
  now: string,
): void {
  setConversationDraft(
    phone,
    posyanduId,
    payload ? JSON.stringify(payload) : null,
    now,
  );
}
