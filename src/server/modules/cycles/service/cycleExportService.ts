import { audit } from "@server/modules/shared/repository/audit";
import {
  getCycle,
  listCycleExportRows,
} from "@server/modules/cycles/repository/cycles";
import type { UserRow } from "@server/modules/users/repository/users";
import {
  buildCycleExportCsv,
  cycleExportFilename,
  type CycleExportResult,
} from "@server/modules/cycles/domain/cycleExport";
import { DomainError } from "@server/modules/shared/service/workflowService";

/**
 * Ekspor CSV hasil kunjungan satu siklus untuk dicatat kembali ke
 * register/sistem sumber (Fondasi Tahap 6). Isi file deterministik —
 * audit hanya mencatat kejadiannya, bukan mengubah isi.
 */
export function getCycleExportCsv(
  actor: UserRow,
  cycleId: string,
): CycleExportResult {
  const cycle = getCycle(cycleId, actor.posyandu_id);
  if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
  const rows = listCycleExportRows(cycle.id, actor.posyandu_id);
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "scan_cycle",
    entity_id: cycle.id,
    action: "CYCLE_EXPORTED",
    payload: { period: cycle.period_label, rows: rows.length },
  });
  return {
    csv: buildCycleExportCsv(rows),
    filename: cycleExportFilename(cycle.period_label),
    rowCount: rows.length,
  };
}
