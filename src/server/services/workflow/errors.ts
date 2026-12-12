// Error domain workflow: HTTP status + pesan siap tampil ke pemanggil API.
export class DomainError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
