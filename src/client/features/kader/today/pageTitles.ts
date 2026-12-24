export type KaderPage =
  "hari" | "wilayah" | "riwayat" | "pengaturan" | "panduan";

export const PAGE_TITLES: Record<KaderPage, string> = {
  hari: "Perlu Dikunjungi",
  wilayah: "Wilayah Saya",
  riwayat: "Riwayat",
  pengaturan: "Pengaturan",
  panduan: "Panduan",
};
