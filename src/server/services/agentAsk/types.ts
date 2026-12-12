export interface AskAnswer {
  intent: string;
  title: string;
  lines: string[];
  /** DTO balita penuh (bentuk detail) untuk chip yang bisa diklik di UI. */
  children: any[];
}
