export interface RegisterDraft {
  motherName?: string;
  childName?: string;
  dateOfBirth?: string;
  ageText?: string;
  /** Jenis kelamin anak: L = laki-laki, P = perempuan (wajib untuk record baru). */
  sex?: "L" | "P";
  rtRw?: string;
}
