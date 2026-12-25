import { createNotifierFromEnv } from "@server/adapters/baileysWhatsApp";
import { createTranscriberFromEnv } from "@server/adapters/stt";
import { createRegisterExtractorFromEnv } from "@server/adapters/llmParse";
import { logger } from "@server/infrastructure/logger";
import { ParentReplyService } from "@server/modules/messages/service/parentReplyService";
import { WorkflowService } from "@server/modules/shared/service/workflowService";

/**
 * Composition root pembangunan service — satu-satunya tempat factory
 * adapter (dari env) dipanggil untuk layer service.
 * Balasan masuk Baileys diteruskan ke instance yang sama yang dipakai
 * route HTTP, agar provider WA tidak terbelah dua antara bidan dan kader.
 */
let instance: WorkflowService | null = null;

export function getWorkflowService(): WorkflowService {
  if (instance) return instance;
  const notifier = createNotifierFromEnv(async (m) => {
    try {
      await instance?.handleParentReplyByPhone(
        m.fromPhone,
        m.body,
        m.messageId,
        m.audio ?? null,
      );
    } catch (e) {
      logger.warn({ err: e }, "[baileys] gagal menangani balasan masuk");
    }
  });
  const parentReplies = new ParentReplyService(
    notifier,
    createTranscriberFromEnv(),
    createRegisterExtractorFromEnv(),
  );
  instance = new WorkflowService(notifier, parentReplies);
  return instance;
}
