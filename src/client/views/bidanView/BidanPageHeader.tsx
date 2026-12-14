import { Show } from "solid-js";
import { periodLabelHuman } from "../../lib/format";

export default function BidanPageHeader(props: {
  title: string;
  periodLabel?: string;
}) {
  return (
    <div class="page-header">
      <h1>{props.title}</h1>
      <Show when={props.periodLabel}>
        {(p) => <span class="chip chip-teal">{periodLabelHuman(p())}</span>}
      </Show>
    </div>
  );
}
