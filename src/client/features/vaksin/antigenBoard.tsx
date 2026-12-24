import { For, Show } from "solid-js";
import Pagination from "@client/components/Pagination";
import mascotCharming from "@client/assets/mascot-charming.webp";
import ChildVaccineCard from "@client/features/vaksin/childVaccineCard";

interface AntigenBoardProps {
  loading: boolean;
  childList: any[];
  visibleImms: (c: any) => any[];
  selectedKey: string | null;
  onSelectImm: (child: any, imm: any) => void;
  selectedImm: { child: any; imm: any } | null;
  editorDate: string;
  onEditorDateChange: (value: string) => void;
  editorPlace: string;
  onEditorPlaceChange: (value: string) => void;
  busyImmId: string | null;
  onSetStatus: (
    child: any,
    imm: any,
    status: string,
    dateGiven?: string,
    place?: string,
  ) => void;
  onOpenDetail: (child: any) => void;
  perPage: number;
  onPerPageChange: (value: number) => void;
  pagination: any;
  onPageChange: (page: number) => void;
  /** Pemulihan empty state: hapus pencarian/saringan papan. */
  onResetFilters?: () => void;
}

/** Daftar anak per antigen: kartu imunisasi tiap anak + pagination bawah. */
export default function AntigenBoard(props: AntigenBoardProps) {
  const loading = () => props.loading;
  const children = () => props.childList;
  const perPage = () => props.perPage;

  const pager = () => (
    <Show when={props.pagination}>
      {(p) => (
        <Pagination
          page={p().page}
          totalPages={p().totalPages}
          from={p().from}
          to={p().to}
          total={p().total}
          noun="balita"
          onPage={(pg) => props.onPageChange(pg)}
        />
      )}
    </Show>
  );

  return (
    <Show when={!loading()} fallback={<div aria-hidden="true" />}>
      <div class="vax-list">
        <For each={children()}>
          {(c: any) => (
            <ChildVaccineCard
              child={c}
              visibleImms={props.visibleImms(c)}
              selectedKey={props.selectedKey}
              onSelectImm={props.onSelectImm}
              selectedImm={props.selectedImm}
              editorDate={props.editorDate}
              onEditorDateChange={props.onEditorDateChange}
              editorPlace={props.editorPlace}
              onEditorPlaceChange={props.onEditorPlaceChange}
              busyImmId={props.busyImmId}
              onSetStatus={props.onSetStatus}
              onOpenDetail={props.onOpenDetail}
            />
          )}
        </For>
        <Show when={children().length === 0}>
          <div class="panel empty-state">
            <img
              src={mascotCharming}
              alt=""
              class="mascot-img"
              width="96"
              height="96"
            />
            <div class="muted">Tidak ada balita yang cocok.</div>
            <Show when={props.onResetFilters}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() => props.onResetFilters?.()}
              >
                Hapus pencarian &amp; saringan
              </button>
            </Show>
          </div>
        </Show>
      </div>

      {/* Pagination hanya di bawah list */}
      <div
        class="pagination-head"
        style={{ "margin-top": "14px", "margin-bottom": "0" }}
      >
        <label class="small muted">
          Per halaman{" "}
          <select
            class="imm-select page-size-select"
            aria-label="Jumlah data per halaman"
            value={String(perPage())}
            onChange={(e) =>
              props.onPerPageChange(Number(e.currentTarget.value))
            }
          >
            <option value="10">10</option>
            <option value="15">15</option>
          </select>
        </label>
        {pager()}
      </div>
    </Show>
  );
}
