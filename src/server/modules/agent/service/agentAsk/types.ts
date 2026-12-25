export interface AskAnswer {
  intent: string;
  title: string;
  lines: string[];
  /** DTO balita penuh (bentuk detail) untuk chip yang bisa diklik di UI. */
  children: any[];
  /**
   * Sumber data yang benar-benar dipakai handler untuk jawaban ini —
   * ditampilkan UI sebagai jejak langkah "tool" Melati.
   */
  sources?: string[];
}
