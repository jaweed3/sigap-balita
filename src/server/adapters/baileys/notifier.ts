import type {
  InboundWhatsAppMessage,
  Notifier,
  OutboundMessage,
  SendResult,
} from "@server/ports/notifier";
import type {
  BaileysOptions,
  BaileysStatus,
} from "@server/adapters/baileys/types";
import {
  connectNotifier,
  disconnectNotifier,
} from "@server/adapters/baileys/notifier/connection";
import {
  createNotifierState,
  hasSavedCreds,
  notifierStatus,
  type NotifierContext,
  type NotifierState,
} from "@server/adapters/baileys/notifier/context";
import { flushQueuedOutbox } from "@server/adapters/baileys/notifier/outbox";
import { sendViaBaileys } from "@server/adapters/baileys/notifier/send";

/**
 * Adapter WhatsApp memakai Baileys (WA Web unofficial — secara teknis
 * melanggar ToS untuk pemakaian massal; nomor khusus terpisah wajib).
 *
 * Invariant hasil kirim:
 * - `delivered: true` hanya dari socket yang benar-benar mengirim.
 * - Jalur kirim tidak pernah menunggu QR/pairing: bila belum terhubung,
 *   pesan dicatat di outbox (status QUEUED_NOT_SENT) dan hasilnya `queued: true`,
 *   `delivered: false` — pemanggil tidak boleh melaporkannya terkirim.
 * - Pairing hanya dipicu endpoint connect UI (atau reconnect saat
 *   kredensial tersimpan), tidak pernah dari jalur kirim pesan.
 *
 * Kelas ini fasad tipis: keadaan di `notifier/context.ts`, pairing/QR &
 * transisi koneksi di `notifier/connection.ts`, pesan masuk di
 * `notifier/inbound.ts`, pengiriman di `notifier/send.ts`, pencatatan
 * DB/outbox di `notifier/outbox.ts`, dan pemuatan modul opsional di
 * `notifier/loader.ts`.
 */
export class BaileysWhatsAppNotifier implements Notifier {
  private readonly state: NotifierState = createNotifierState();

  constructor(private readonly opts: BaileysOptions = {}) {}

  private context(): NotifierContext {
    return {
      state: this.state,
      opts: this.opts,
      log: (...args: unknown[]) => this.log(...args),
    };
  }

  /** Dipakai singleton: handler masuk boleh dipasang setelah instance dibuat routes. */
  setInboundHandler(
    handler: (msg: InboundWhatsAppMessage) => void | Promise<void>,
  ): void {
    this.opts.onInbound = handler;
  }

  private log(...args: unknown[]): void {
    (this.opts.log ?? console.warn)("[baileys]", ...args);
  }

  getStatus(): BaileysStatus {
    return notifierStatus(this.state);
  }

  /**
   * Mulai koneksi Baileys (idempoten). Resolve segera setelah socket
   * dibuat — QR/terhubung datang async lewat event; UI mem-poll getStatus.
   */
  async connect(): Promise<BaileysStatus> {
    return connectNotifier(this.context());
  }

  /** Logout dari WhatsApp + hapus kredensial lokal, agar pindai QR berikutnya bersih. */
  async disconnect(): Promise<BaileysStatus> {
    return disconnectNotifier(this.context());
  }

  async send(message: OutboundMessage): Promise<SendResult> {
    return sendViaBaileys(this.context(), message);
  }

  /**
   * Auto-connect saat boot (UNIDA-497): hanya bila kredensial pairing
   * tersimpan — tanpa creds tidak memunculkan QR sendiri.
   */
  async connectIfCreds(): Promise<BaileysStatus> {
    if (!hasSavedCreds(this.context())) return this.getStatus();
    return this.connect();
  }

  /** Flush berkala outbox (scheduler boot); no-op bila belum connected. */
  async flushOutbox(): Promise<number> {
    return flushQueuedOutbox(this.context());
  }
}
