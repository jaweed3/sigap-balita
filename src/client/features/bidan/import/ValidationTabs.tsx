import { For, Show } from "solid-js";
import type { ImportFileReport } from "@client/api";
import { importCountsSuffix } from "@client/features/bidan/import/helpers";
import {
  FILE_TABS,
  type FileTab,
} from "@client/features/bidan/import/validationTables";

interface Props {
  importRunId: string;
  fileTab: FileTab;
  files: ImportFileReport[];
  onTabChange: (file: FileTab) => void;
}

/** Tab per file impor beserta tautan unduh baris ditolak. */
export default function ValidationTabs(props: Props) {
  const fileCounts = (file: string) =>
    props.files.find((f) => f.file === file) ?? null;

  return (
    <>
      <div
        style={{
          display: "flex",
          gap: "8px",
          "flex-wrap": "wrap",
          "margin-bottom": "14px",
        }}
      >
        <For each={FILE_TABS}>
          {(tab) => {
            const counts = () => fileCounts(tab.file);
            return (
              <button
                type="button"
                class={
                  props.fileTab === tab.file
                    ? "btn btn-sm"
                    : "btn btn-outline btn-sm"
                }
                onClick={() => props.onTabChange(tab.file)}
              >
                {tab.label}
                <span class="num">
                  ({counts()?.accepted ?? 0} diterima ·{" "}
                  {counts()?.rejected ?? 0} ditolak
                  {counts() ? importCountsSuffix(counts()!) : ""})
                </span>
              </button>
            );
          }}
        </For>
      </div>

      <Show when={(fileCounts(props.fileTab)?.rejected ?? 0) > 0}>
        <div
          style={{
            display: "flex",
            gap: "8px",
            "align-items": "center",
            "flex-wrap": "wrap",
            "margin-bottom": "12px",
          }}
        >
          <a
            class="btn btn-outline btn-sm"
            href={`/api/imports/${props.importRunId}/rows.csv?file=${props.fileTab}`}
            download={`baris-ditolak-${props.fileTab}`}
          >
            Unduh baris ditolak ({props.fileTab}) sebagai CSV koreksi
          </a>
          <span class="small muted">
            Perbaiki di Excel/Sheets lalu unggah ulang sebagai impor baru —
            baris yang sudah masuk akan dilewati sebagai duplikat. Atau ketuk
            Perbaiki pada barisnya.
          </span>
        </div>
      </Show>
    </>
  );
}
