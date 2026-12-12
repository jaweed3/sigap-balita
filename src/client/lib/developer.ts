export interface DeveloperLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface DeveloperProfile {
  name: string;
  role: string;
  bio: string;
  stack: string[];
  links: DeveloperLink[];
}

/** Data profil pengembang untuk halaman kredit (/kredit). Edit di sini saja. */
export const DEVELOPER: DeveloperProfile = {
  name: "Fatih Mumtaz",
  role: "Pengembang SigapBalita",
  bio: "Membangun SigapBalita — co-pilot kunjungan rumah Posyandu yang mengubah data penimbangan bulanan menjadi daftar kunjungan yang terprioritas, disetujui bidan, dan tertutup loop-nya.",
  stack: ["SolidJS", "Elysia", "Bun", "SQLite"],
  links: [
    { label: "GitHub", href: "https://github.com/jaweed3", external: true },
    {
      label: "Repositori SigapBalita",
      href: "https://github.com/jaweed3/sigap-balita",
      external: true,
    },
    { label: "wedjaw22@gmail.com", href: "mailto:wedjaw22@gmail.com" },
    { label: "wedjaw.my.id", href: "https://wedjaw.my.id", external: true },
  ],
};
