import { errorResponse } from "@server/infrastructure/http";
import { DomainError } from "@server/modules/shared/service/workflowService";

export function handle(fn: () => unknown): unknown {
  try {
    return fn();
  } catch (e) {
    if (e instanceof DomainError) return errorResponse(e.status, e.message);
    throw e;
  }
}
export async function handleAsync(
  fn: () => Promise<unknown>,
): Promise<unknown> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError) return errorResponse(e.status, e.message);
    throw e;
  }
}
