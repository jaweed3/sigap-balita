import BabyAvatar from "../../../components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  motherLabel,
  taskStatusLabel,
  taskStatusTone,
} from "../../../lib/format";

export default function TaskHeader(props: { task: any; onBack: () => void }) {
  const task = () => props.task;
  return (
    <>
      <button
        type="button"
        class="btn btn-outline btn-sm mobile-back"
        onClick={props.onBack}
      >
        ← Daftar
      </button>

      <div
        style={{
          display: "flex",
          "justify-content": "space-between",
          "align-items": "flex-start",
          gap: "10px",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "12px",
            "align-items": "center",
            "min-width": "0",
          }}
        >
          <BabyAvatar child={task()} size={60} />
          <div style={{ "min-width": "0" }}>
            <h2 style={{ margin: "0 0 4px" }}>{childDisplayName(task())}</h2>
            <div class="small muted">
              {motherLabel(task())} · {ageLabel(task().date_of_birth)} ·{" "}
              {task().rt_rw}
              {task().dasawisma ? <> · {task().dasawisma}</> : null} · KIA:{" "}
              {task().has_kia_book ? "Ada" : "Tidak ada"}
            </div>
          </div>
        </div>
        <span class={`chip chip-${taskStatusTone(task().status)}`}>
          {taskStatusLabel(task().status)}
        </span>
      </div>
    </>
  );
}
