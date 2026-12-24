import type { Accessor } from "solid-js";
import mascotWonder from "@client/assets/mascot-wonder.webp";
import { greetingName } from "@client/components/agentMode/helpers";

export function AgentHero(props: {
  compact: Accessor<boolean>;
  userName: string;
}) {
  return (
    <div
      class="agent-mode-hero"
      classList={{ collapsed: props.compact() }}
      aria-hidden={props.compact()}
    >
      <img
        class="agent-mode-mascot mascot-bob"
        src={mascotWonder}
        alt="Maskot Melati sedang berpikir"
        width="190"
        height="266"
      />
      <h2 class="agent-mode-greeting">
        Hai {greetingName(props.userName)}, Siapa yang perlu dibantu hari ini?
      </h2>
    </div>
  );
}
