import { Show } from "solid-js";

export default function ChildHealthSection(props: { task: any }) {
  const task = () => props.task;
  return (
    <Show when={task().health_history || task().allergies || task().blood_type}>
      <section class="kader-detail-section">
        <h3>Kesehatan anak (tercatat)</h3>
        <Show when={task().health_history}>
          <div class="small" style={{ "margin-bottom": "4px" }}>
            <span class="muted">Riwayat penyakit: </span>
            {task().health_history}
          </div>
        </Show>
        <Show when={task().allergies}>
          <div class="small" style={{ "margin-bottom": "4px" }}>
            <span class="muted">Alergi: </span>
            {task().allergies}
          </div>
        </Show>
        <Show when={task().blood_type}>
          <div class="small">
            <span class="muted">Golongan darah: </span>
            {task().blood_type}
          </div>
        </Show>
      </section>
    </Show>
  );
}
