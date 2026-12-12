// Katalog jenis vaksin yang dilayani posyandu (issue #2).
import {
  findPosyandu,
  mergePosyanduScanConfig,
} from "../../repositories/posyandus";
import {
  normalizeAntigenList,
  resolveAntigenCatalog,
} from "../../../shared/vaccineCatalog";
import { type UserRow } from "../../repositories/users";
import { audit } from "../../repositories/audit";
import { DomainError } from "./errors";

/** Katalog antigen efektif posyandu (issue #2) + penanda kustom vs bawaan. */
export function getAntigenCatalog(actor: UserRow): {
  antigens: string[];
  is_custom: boolean;
} {
  const raw = findPosyandu(actor.posyandu_id)?.scan_config;
  const antigens = resolveAntigenCatalog(raw);
  let isCustom = false;
  try {
    const cfg = JSON.parse(raw ?? "{}") as { antigens?: unknown };
    isCustom = normalizeAntigenList(cfg.antigens) !== null;
  } catch {
    isCustom = false;
  }
  return { antigens, is_custom: isCustom };
}

/** Bidan mengatur daftar jenis vaksin yang dilayani posyandunya (issue #2). */
export function updateAntigenCatalog(
  actor: UserRow,
  rawAntigens: unknown,
): { antigens: string[] } {
  const antigens = normalizeAntigenList(rawAntigens);
  if (!antigens) {
    throw new DomainError(
      400,
      "Daftar vaksin tidak valid — isi 1–40 jenis, masing-masing 2–40 karakter (huruf/angka/spasi/-/+/.), tanpa duplikat",
    );
  }
  mergePosyanduScanConfig(actor.posyandu_id, { antigens });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "posyandu",
    entity_id: actor.posyandu_id,
    action: "ANTIGEN_CATALOG_UPDATED",
    payload: { count: antigens.length },
  });
  return { antigens };
}
