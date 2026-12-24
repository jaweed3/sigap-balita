import { nowIso, uuid } from "@server/infrastructure/db";
import { logger } from "@server/infrastructure/logger";
import {
  findPosyanduByKind,
  insertPosyandu,
  type PosyanduRow,
} from "@server/modules/shared/repository/posyandus";
import { insertUser } from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import { PASSWORD_MIN_LENGTH } from "@server/modules/auth/authService";
import { isBlocklistedSeedPassword } from "@server/modules/shared/domain/passwordBlocklist";
import {
  defaultScanConfigJson,
  defaultTemplatesJson,
} from "@server/modules/demo/service/seedService";
import { DomainError } from "@server/modules/shared/service/workflowService";
import { isProductionEnv } from "@server/infrastructure/env";

/**
 * Bootstrap satu-satunya akun asli: posyandu `kind='real'` + bidan pertama.
 * Tidak ada register publik — akun asli pertama hanya lahir dari env
 * (INITIAL_ADMIN_*) saat boot atau CLI `bun run create-admin`. Install
 * tunggal = 1 posyandu asli; bidan baru berarti install baru.
 */
export interface BootstrapAdminInput {
  posyanduName: string;
  username: string;
  email?: string | null;
  password: string;
  displayName?: string;
  village?: string | null;
  puskesmasName?: string | null;
}

export function findRealPosyandu(): PosyanduRow | null {
  return findPosyanduByKind("real");
}

export async function createRealPosyanduWithAdmin(
  input: BootstrapAdminInput,
  env: Record<string, string | undefined> = process.env,
): Promise<{ posyanduId: string; adminId: string }> {
  if (findRealPosyandu()) {
    throw new DomainError(
      409,
      "Posyandu asli sudah ada di install ini. Buat bidan pertama hanya sekali.",
    );
  }
  const posyanduName = input.posyanduName.trim();
  const username = input.username.trim().toLowerCase();
  const email = input.email?.trim().toLowerCase() || null;
  if (!posyanduName) throw new DomainError(400, "Nama posyandu wajib diisi.");
  if (!username) throw new DomainError(400, "Username bidan wajib diisi.");
  if (email && !email.includes("@")) {
    throw new DomainError(400, "Email bidan tidak valid.");
  }
  if (input.password.length < PASSWORD_MIN_LENGTH) {
    throw new DomainError(
      400,
      `Kata sandi bidan minimal ${PASSWORD_MIN_LENGTH} karakter.`,
    );
  }
  if (isProductionEnv(env) && isBlocklistedSeedPassword(input.password)) {
    throw new DomainError(
      400,
      "Kata sandi bidan termasuk sandi umum — pakai sandi kuat yang unik.",
    );
  }

  const now = nowIso();
  const posyanduId = uuid();
  const adminId = uuid();
  insertPosyandu({
    id: posyanduId,
    kind: "real",
    name: posyanduName,
    village: input.village?.trim() || null,
    puskesmas_name: input.puskesmasName?.trim() || null,
    scan_config: defaultScanConfigJson(posyanduName),
    message_templates: defaultTemplatesJson(posyanduName),
    created_at: now,
    updated_at: now,
  });
  insertUser({
    id: adminId,
    posyandu_id: posyanduId,
    role: "BIDAN",
    display_name: input.displayName?.trim() || "Bidan Penanggung Jawab",
    username,
    email,
    isDemo: false,
    password_hash: await Bun.password.hash(input.password),
    phone_pseudonym: null,
    created_at: now,
    updated_at: now,
  });
  audit({
    posyandu_id: posyanduId,
    actor_type: "SYSTEM",
    actor_id: adminId,
    entity_type: "posyandu",
    entity_id: posyanduId,
    action: "POSYANDU_CREATED",
    payload: { kind: "real", admin_username: username },
  });
  return { posyanduId, adminId };
}

/**
 * Boot pertama: buat posyandu asli + bidan dari env INITIAL_ADMIN_* bila
 * belum ada. Tanpa env lengkap, server tetap hidup (mode demo saja untuk
 * lomba) dan operator diarahkan ke CLI — tidak pernah menebak kredensial.
 */
export async function bootstrapRealAdminFromEnv(
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  if (findRealPosyandu()) return false;
  const username = env.INITIAL_ADMIN_USERNAME?.trim() ?? "";
  const password = env.INITIAL_ADMIN_PASSWORD ?? "";
  if (!username || !password) {
    logger.warn(
      "[bootstrap] Belum ada posyandu asli. Set INITIAL_ADMIN_USERNAME + INITIAL_ADMIN_PASSWORD (dan INITIAL_POSYANDU_NAME) di env, atau jalankan: bun run create-admin",
    );
    return false;
  }
  await createRealPosyanduWithAdmin(
    {
      posyanduName: env.INITIAL_POSYANDU_NAME?.trim() || "Posyandu",
      username,
      email: env.INITIAL_ADMIN_EMAIL?.trim() || null,
      password,
      displayName: env.INITIAL_ADMIN_DISPLAY_NAME?.trim() || undefined,
      village: env.INITIAL_POSYANDU_VILLAGE?.trim() || null,
      puskesmasName: env.INITIAL_PUSKESMAS_NAME?.trim() || null,
    },
    env,
  );
  logger.info(
    `[bootstrap] Posyandu asli + bidan ${username.toLowerCase()} dibuat dari env.`,
  );
  return true;
}
