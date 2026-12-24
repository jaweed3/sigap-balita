import { For, Show } from "solid-js";
import { importErrorLabel } from "@client/lib/format";
import type { ImportRowView, ImportRowsResult } from "@client/api";
import Pagination from "@client/components/Pagination";
import {
  rowCells,
  type FileTab,
} from "@client/features/bidan/import/validationTables";
import ValidationRowEditor from "@client/features/bidan/import/ValidationRowEditor";

interface Props {
  fileTab: FileTab;
  headers: string[];
  rows: ImportRowView[];
  rowsData: ImportRowsResult | null;
  rowsLoading: boolean;
  editingId: string | null;
  editDraft: Record<string, string>;
  confirmed: boolean;
  onStartEdit: (rowId: string, payload: Record<string, string>) => void;
  onFieldChange: (key: string, value: string) => void;
  onSaveEdit: (rowId: string) => void;
  onCancelEdit: () => void;
  onPage: (page: number) => void;
}

/** Tabel baris validasi per file beserta verdict, editor koreksi, dan pagination. */
export default function ValidationTable(props: Props) {
  return (
    <>
      <div style={{ overflow: "auto" }}>
        <table class="data-table">
          <thead>
            <tr>
              <th>Baris</th>
              <For each={props.headers}>{(h) => <th>{h}</th>}</For>
              <th>Hasil periksa</th>
            </tr>
          </thead>
          <tbody>
            <For each={props.rows}>
              {(row) => (
                <>
                  <tr>
                    <td class="num">{row.row_number}</td>
                    <For each={rowCells(props.fileTab, row.payload).cells}>
                      {(c) => <td>{c}</td>}
                    </For>
                    <td>
                      <span
                        class={`chip ${
                          row.verdict === "ACCEPTED"
                            ? row.error_code === "CONFLICT_MANUAL"
                              ? "chip-amber"
                              : row.error_code === "UNCHANGED"
                                ? "chip-grey"
                                : "chip-teal"
                            : row.verdict === "DUPLICATE"
                              ? "chip-grey"
                              : "chip-red"
                        }`}
                      >
                        {row.verdict === "DUPLICATE"
                          ? "Duplikat di file"
                          : row.verdict === "ACCEPTED"
                            ? row.error_code === "CONFLICT_MANUAL"
                              ? "Konflik — catatan bidan dipertahankan"
                              : row.error_code === "UPDATED"
                                ? "Diperbarui"
                                : row.error_code === "UNCHANGED"
                                  ? "Sudah ada"
                                  : "Diterima"
                            : "Ditolak"}
                      </span>
                      <Show when={row.error_code}>
                        <div
                          class="small muted"
                          style={{ "margin-top": "4px" }}
                        >
                          {importErrorLabel(row.error_code)}:{" "}
                          {row.error_message}
                        </div>
                      </Show>
                      <Show
                        when={row.verdict === "REJECTED" && !props.confirmed}
                      >
                        <button
                          type="button"
                          class="btn btn-outline btn-sm"
                          style={{ "margin-top": "6px" }}
                          onClick={() => props.onStartEdit(row.id, row.payload)}
                        >
                          Perbaiki baris
                        </button>
                      </Show>
                    </td>
                  </tr>
                  <Show when={props.editingId === row.id}>
                    <ValidationRowEditor
                      colspan={props.headers.length + 2}
                      draft={props.editDraft}
                      onFieldChange={props.onFieldChange}
                      onSave={() => props.onSaveEdit(row.id)}
                      onCancel={props.onCancelEdit}
                    />
                  </Show>
                </>
              )}
            </For>
            <Show when={props.rows.length === 0 && !props.rowsLoading}>
              <tr>
                <td colspan={props.headers.length + 2} class="muted">
                  Tidak ada baris pada file ini.
                </td>
              </tr>
            </Show>
          </tbody>
        </table>
      </div>

      <Show when={props.rowsData}>
        {(d) => (
          <Pagination
            page={d().page}
            totalPages={d().totalPages}
            from={d().from}
            to={d().to}
            total={d().total}
            noun="baris"
            onPage={(p) => props.onPage(p)}
          />
        )}
      </Show>
    </>
  );
}
