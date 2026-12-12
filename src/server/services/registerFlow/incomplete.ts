import { buildRegisterIncompleteText } from "../../domain/parentBot";
import { inviteDraftPayload } from "../../domain/parentRegister";
import type { NewRegisterField } from "../../domain/parentRegister";
import {
  NEW_REGISTER_LABELS,
  writeDraft,
  type ParentReplyResult,
  type RegisterFlowContext,
} from "./types";

export async function replyRegisterIncomplete(
  ctx: RegisterFlowContext,
  missing: NewRegisterField[],
  motherName: string | null,
): Promise<ParentReplyResult> {
  writeDraft(
    ctx.phone,
    ctx.posyanduId,
    inviteDraftPayload(ctx.now, { newRegistration: true }),
    ctx.now,
  );
  const inc = buildRegisterIncompleteText(
    missing.map((f) => NEW_REGISTER_LABELS[f]),
  );
  const replied = await ctx.sendReply(inc.templateCode, inc.text, motherName);
  return {
    handled: true,
    intent: "REGISTER_DATA",
    replyCode: "REGISTER_INCOMPLETE",
    replied,
  };
}
