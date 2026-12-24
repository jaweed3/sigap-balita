import { describe, expect, test } from "bun:test";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";

describe("describeToolCall — langkah agen LLM", () => {
  test("compute_skn & llm_orchestration punya penjelasan manusiawi", () => {
    const skn = describeToolCall(
      "compute_skn",
      { S: 48, K: 32, D: 45, N: 42 },
      { taskCount: 0, referralPending: 0 },
    );
    expect(skn.title).toContain("SKDN");
    expect(skn.facts.map((f) => f.value)).toContain(48);
    const llm = describeToolCall(
      "llm_orchestration",
      { model: "gpt-4o-mini", iterations: 2 },
      { taskCount: 0, referralPending: 0 },
    );
    expect(llm.title).toContain("Model bahasa");
    expect(llm.description).toContain("persetujuan bidan");
  });
});
