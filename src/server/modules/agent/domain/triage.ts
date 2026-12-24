import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
  ScanTriage,
} from "@shared/types";
import { assessDataQuality } from "./dataQuality";
import { scanMissingServices } from "@server/modules/agent/domain/scan";

/**
 * Triage sadar ketidakpastian (UNIDA-533): memisahkan hasil pindaian menjadi
 * dua jalur eksplisit tanpa mengubah aturan skor layanan terlewat di scan.ts.
 * Anak dengan masalah kualitas data dikeluarkan dari jalur kunjungan dan
 * masuk daftar verifikasi dengan alasan yang bisa dipahami bidan.
 * Penanda BGM pada data lengkap tetap mempertahankan makna review bidan.
 */
export function assembleScanTriage(input: {
  children: ChildInput[];
  measurements: MeasurementInput[];
  immunizations: ImmunizationInput[];
  period: string;
  weights?: Parameters<typeof scanMissingServices>[0]["weights"];
  absentMonthsTrigger?: number;
}): ScanTriage {
  const canonicalFlags = scanMissingServices(input);
  const needs_verification_items = assessDataQuality(input);
  const verificationIds = new Set(
    needs_verification_items.map((v) => v.child_id),
  );
  const needs_visit_flags = canonicalFlags.filter(
    (f) => !verificationIds.has(f.child_id),
  );
  return {
    period: input.period,
    needs_visit: needs_visit_flags.length,
    needs_verification: needs_verification_items.length,
    needs_visit_flags,
    needs_verification_items,
  };
}
