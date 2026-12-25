import { existsSync } from "node:fs";
import { join } from "node:path";
import type {
  BaileysConnectionStatus,
  BaileysOptions,
  BaileysStatus,
} from "@server/adapters/baileys/types";

/** Keadaan mutable satu instance notifier — dipegang kelas fasad, dimutasi fungsi per domain. */
export interface NotifierState {
  socket: any;
  connectPromise: Promise<any> | null;
  status: BaileysConnectionStatus;
  phone: string | null;
  qrDataUrl: string | null;
  connectedAt: string | null;
  lastError: string | null;
  disconnecting: boolean;
  sawQr: boolean;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  flushingOutbox: boolean;
}

/** Deps yang diterima fungsi domain (connection/inbound/send): state + opsi + log instance. */
export interface NotifierContext {
  state: NotifierState;
  opts: BaileysOptions;
  log: (...args: unknown[]) => void;
}

export function createNotifierState(): NotifierState {
  return {
    socket: null,
    connectPromise: null,
    status: "disconnected",
    phone: null,
    qrDataUrl: null,
    connectedAt: null,
    lastError: null,
    disconnecting: false,
    sawQr: false,
    reconnectAttempts: 0,
    reconnectTimer: undefined,
    flushingOutbox: false,
  };
}

export function notifierStatus(state: NotifierState): BaileysStatus {
  return {
    status: state.status,
    phone: state.phone,
    qrDataUrl: state.qrDataUrl,
    connectedAt: state.connectedAt,
    lastError: state.lastError,
  };
}

export function resolveAuthDir(opts: BaileysOptions): string {
  return opts.authDir ?? process.env.BAILEYS_AUTH_DIR ?? "data/baileys-auth";
}

export function hasSavedCreds(ctx: NotifierContext): boolean {
  return existsSync(join(resolveAuthDir(ctx.opts), "creds.json"));
}
