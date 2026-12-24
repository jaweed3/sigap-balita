import type { MotherBotContext } from "@server/modules/messages/domain/parentBot";

export const baseCtx: MotherBotContext = {
  motherName: "Sari",
  childName: "Aisyah",
  childAlias: "BAL-001",
  dateOfBirth: "2025-04-04",
  todayIso: "2026-12-12",
  kaderName: "Kader Sari",
  bidanName: "Bidan Ratna",
  posyanduName: "Posyandu Melati",
  scheduleLabel: "Sabtu pertama tiap bulan pukul 08.00–11.00",
  latestWeightKg: 9.4,
  latestMeasuredDate: "2026-11-06",
  latestHeightCm: 78,
  previousWeightKg: 9.1,
  previousMeasuredDate: "2026-10-06",
  measuredThisMonth: false,
  immunizations: [
    { antigen: "BCG", dose_status: "GIVEN", due_date: null },
    { antigen: "DPT-HB-Hib 2", dose_status: "DUE", due_date: "2026-12-03" },
    { antigen: "Campak", dose_status: "MISSED", due_date: "2026-10-01" },
  ],
};
