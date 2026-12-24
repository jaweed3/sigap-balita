import { Show } from "solid-js";
import { periodLabelHuman } from "@client/lib/format";

export default function BidanPageHeader(props: {
  title: string;
  periodLabel?: string;
  subtitle?: string;
  titleIcon?: string;
}) {
  return (
    <div class="page-header">
      <div style={{ "min-width": "0" }}>
        <Show when={props.subtitle}>
          <p class="page-breadcrumb">
            <a href="#/visits">Beranda</a> › {props.title}
          </p>
        </Show>
        <div class="page-title-row">
          <Show when={props.subtitle}>
            <span class="page-title-icon" aria-hidden="true">
              {props.titleIcon ?? "✦"}
            </span>
          </Show>
          <h1>{props.title}</h1>
        </div>
        <Show when={props.subtitle}>
          {(s) => <p class="page-subtitle">{s()}</p>}
        </Show>
      </div>
      <Show when={props.periodLabel}>
        {(p) => <span class="chip chip-teal">{periodLabelHuman(p())}</span>}
      </Show>
    </div>
  );
}
