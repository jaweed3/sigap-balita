import { For } from "solid-js";
import { FlagIcon } from "../../../components/Icons";
import { parseJson } from "../../../lib/format";
import { taskContextLine } from "../../../../shared/agentContext";

export default function WhyVisitSection(props: { task: any }) {
  const flags = () => parseJson(props.task.reason_flags) ?? [];
  return (
    <section class="kader-detail-section">
      <h3>Kenapa dikunjungi</h3>
      <div class="small" style={{ color: "var(--ink-soft)" }}>
        {taskContextLine(flags(), props.task.priority_score ?? 0)}
      </div>
      <ul
        style={{
          margin: "8px 0 0",
          "padding-left": "20px",
          color: "var(--ink-soft)",
        }}
      >
        <For each={flags()}>
          {(f: any) => (
            <li
              style={{
                display: "flex",
                gap: "8px",
                "align-items": "flex-start",
                "margin-bottom": "5px",
              }}
            >
              <FlagIcon code={f.code} size={16} />
              <span>{f.detail}</span>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
