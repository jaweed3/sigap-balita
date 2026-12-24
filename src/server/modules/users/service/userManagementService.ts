import { randomBytes } from "node:crypto";
import { nowIso, uuid } from "@server/infrastructure/db";
import { destroyOtherSessions } from "@server/infrastructure/session";
import { audit } from "@server/modules/shared/repository/audit";
import {
  findUserById,
  findUserByPosyanduEmail,
  findUserByPosyanduUsername,
  insertKaderAssignment,
  insertUser,
  listKaderAssignments,
  listKaderAssignmentsByKader,
  listUsersByPosyandu,
  updateUserActive,
  updateUserPassword,
  type UserRow,
} from "@server/modules/users/repository/users";
import { normalizeRtRw } from "@server/modules/messages/domain/parentRegister";
import { PASSWORD_MIN_LENGTH } from "@server/modules/auth/authService";
import { isBlocklistedSeedPassword } from "@server/modules/shared/domain/passwordBlocklist";
import { DomainError } from "@server/modules/shared/service/workflowService";

/**
 * Kelola pengguna asli oleh bidan. Bidan hanya bisa menambah kader —
 * bidan kedua tidak pernah dibuat dari UI (install baru = instalasi baru).
 * Semua operasi menolak sesi demo: akun demo tidak bisa mengelola apa pun
 * dan akun asli tidak bisa disentuh dari workspace demo.
 */
export interface ManagedUser {
  id: string;
  username: string;
  email: string | null;
  display_name: string;
  role: "BIDAN" | "KADER";
  is_active: boolean;
  must_change_password: boolean;
  rt_rw: string | null;
}

function toManagedUser(u: UserRow, rtRw?: string | null): ManagedUser {
  const assignment =
    rtRw !== undefined
      ? undefined
      : (listKaderAssignmentsByKader(u.id, u.posyandu_id)[0] as
          { rt_rw?: string } | undefined);
  return {
    id: u.id,
    username: u.username,
    email: u.email ?? null,
    display_name: u.display_name,
    role: u.role,
    is_active: u.is_active === 1,
    must_change_password: u.must_change_password === 1,
    rt_rw: rtRw !== undefined ? rtRw : (assignment?.rt_rw ?? null),
  };
}

function assertRealBidan(actor: UserRow): void {
  if (actor.role !== "BIDAN") {
    throw new DomainError(403, "Tidak berwenang untuk peran ini");
  }
  if (actor.is_demo === 1) {
    throw new DomainError(403, "Khusus sesi akun asli (production).");
  }
}

function managedKader(actor: UserRow, targetId: string): UserRow {
  const target = findUserById(targetId);
  if (
    !target ||
    target.posyandu_id !== actor.posyandu_id ||
    target.role !== "KADER" ||
    target.is_demo === 1
  ) {
    throw new DomainError(404, "Kader tidak ditemukan");
  }
  return target;
}

function validatePassword(password: string, username: string): void {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new DomainError(
      400,
      `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`,
    );
  }
  if (
    isBlocklistedSeedPassword(password) ||
    password.trim().toLowerCase() === username.toLowerCase()
  ) {
    throw new DomainError(
      400,
      "Kata sandi terlalu umum atau sama dengan username.",
    );
  }
}

function generateTempPassword(): string {
  return randomBytes(12).toString("base64url").slice(0, 16);
}

export function listManagedUsers(actor: UserRow): ManagedUser[] {
  assertRealBidan(actor);
  // Satu query penugasan untuk semua kader (bukan satu per pengguna).
  const rtByKader = new Map(
    (
      listKaderAssignments(actor.posyandu_id) as Array<{
        kader_user_id: string;
        rt_rw: string;
      }>
    ).map((a) => [a.kader_user_id, a.rt_rw]),
  );
  return listUsersByPosyandu(actor.posyandu_id).map((u) =>
    toManagedUser(u, rtByKader.get(u.id) ?? null),
  );
}

export interface CreateKaderInput {
  display_name: string;
  username: string;
  email?: string | null;
  password?: string | null;
  rt_rw?: string | null;
  dasawisma?: string | null;
}

export async function createKader(
  actor: UserRow,
  input: CreateKaderInput,
): Promise<{ user: ManagedUser; temp_password: string | null }> {
  assertRealBidan(actor);
  const displayName = input.display_name.trim();
  const username = input.username.trim().toLowerCase();
  const email = input.email?.trim().toLowerCase() || null;
  if (!displayName) throw new DomainError(400, "Nama kader wajib diisi.");
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    throw new DomainError(
      400,
      "Username 3–32 karakter: huruf kecil, angka, titik, garis bawah, atau strip.",
    );
  }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new DomainError(400, "Email tidak valid.");
  }
  if (findUserByPosyanduUsername(actor.posyandu_id, username)) {
    throw new DomainError(409, "Username sudah dipakai di posyandu ini.");
  }
  if (email && findUserByPosyanduEmail(actor.posyandu_id, email)) {
    throw new DomainError(409, "Email sudah dipakai di posyandu ini.");
  }

  const trimmedPassword = input.password?.trim() ?? "";
  const generated = trimmedPassword.length === 0;
  const password = generated ? generateTempPassword() : trimmedPassword;
  validatePassword(password, username);

  let rtRw: string | null = null;
  if (input.rt_rw?.trim()) {
    const rtRaw = input.rt_rw.trim().replace(/\s+/g, " ");
    rtRw = normalizeRtRw(rtRaw) ?? (rtRaw.length >= 2 ? rtRaw : null);
    if (!rtRw) {
      throw new DomainError(400, "RT/RW wajib diisi. Contoh: RT 01/RW 05");
    }
  }

  const now = nowIso();
  const kaderId = uuid();
  insertUser({
    id: kaderId,
    posyandu_id: actor.posyandu_id,
    role: "KADER",
    display_name: displayName,
    username,
    email,
    isDemo: false,
    password_hash: await Bun.password.hash(password),
    phone_pseudonym: null,
    created_at: now,
    updated_at: now,
    mustChangePassword: true,
  });
  if (rtRw) {
    insertKaderAssignment({
      id: uuid(),
      posyandu_id: actor.posyandu_id,
      kader_user_id: kaderId,
      rt_rw: rtRw,
      dasawisma: input.dasawisma?.trim().slice(0, 40) || null,
      created_at: now,
    });
  }
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "user",
    entity_id: kaderId,
    action: "KADER_CREATED",
    payload: { username, email, rt_rw: rtRw },
  });
  const created = findUserById(kaderId);
  if (!created) throw new DomainError(500, "Kader gagal dibuat.");
  return {
    user: toManagedUser(created),
    temp_password: generated ? password : null,
  };
}

export function setKaderActive(
  actor: UserRow,
  targetId: string,
  active: boolean,
): ManagedUser {
  assertRealBidan(actor);
  const target = managedKader(actor, targetId);
  updateUserActive(target.id, actor.posyandu_id, active);
  if (!active) destroyOtherSessions(target.id);
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "user",
    entity_id: target.id,
    action: active ? "KADER_ACTIVATED" : "KADER_DEACTIVATED",
    payload: { username: target.username },
  });
  return toManagedUser(findUserById(target.id) ?? target);
}

export async function resetKaderPassword(
  actor: UserRow,
  targetId: string,
  password?: string | null,
): Promise<{ user: ManagedUser; temp_password: string | null }> {
  assertRealBidan(actor);
  const target = managedKader(actor, targetId);
  const trimmed = password?.trim() ?? "";
  const generated = trimmed.length === 0;
  const next = generated ? generateTempPassword() : trimmed;
  validatePassword(next, target.username);
  updateUserPassword(target.id, await Bun.password.hash(next), nowIso(), true);
  destroyOtherSessions(target.id);
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "user",
    entity_id: target.id,
    action: "KADER_PASSWORD_RESET",
    payload: { username: target.username },
  });
  return {
    user: toManagedUser(findUserById(target.id) ?? target),
    temp_password: generated ? next : null,
  };
}
