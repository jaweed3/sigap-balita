/**
 * Buat satu-satunya posyandu asli + bidan pertama di install ini.
 *
 * Pakai flag (password lewat env lebih aman dari riwayat shell):
 *   INITIAL_ADMIN_PASSWORD='rahasia-kuat' \
 *   bun run create-admin --posyandu-name "Posyandu Melati" \
 *     --username bidan --email bidan@posyandu.id
 * Nilai flag mengalahkan env INITIAL_*; tanpa flag dibaca dari env.
 * Kredensial tidak pernah ditulis ke file/log oleh script ini.
 */
import { createRealPosyanduWithAdmin } from "../src/server/modules/demo/service/bootstrapAdmin";

function flag(name: string): string | undefined {
  const args = process.argv.slice(2);
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

const posyanduName =
  flag("--posyandu-name") ?? process.env.INITIAL_POSYANDU_NAME ?? "";
const username = flag("--username") ?? process.env.INITIAL_ADMIN_USERNAME ?? "";
const password = flag("--password") ?? process.env.INITIAL_ADMIN_PASSWORD ?? "";
const email = flag("--email") ?? process.env.INITIAL_ADMIN_EMAIL ?? null;

if (!posyanduName.trim() || !username.trim() || !password) {
  process.stderr.write(
    "Wajib: --posyandu-name, --username, dan kata sandi bidan\n" +
      "(via --password atau env INITIAL_ADMIN_PASSWORD).\n" +
      "Contoh: INITIAL_ADMIN_PASSWORD='•••' bun run create-admin --posyandu-name \"Posyandu Melati\" --username bidan --email bidan@posyandu.id\n",
  );
  process.exit(1);
}

try {
  const result = await createRealPosyanduWithAdmin({
    posyanduName,
    username,
    email,
    password,
    displayName:
      flag("--display-name") ?? process.env.INITIAL_ADMIN_DISPLAY_NAME,
    village: flag("--village") ?? process.env.INITIAL_POSYANDU_VILLAGE,
    puskesmasName: flag("--puskesmas") ?? process.env.INITIAL_PUSKESMAS_NAME,
  });
  process.stdout.write(
    `Posyandu asli "${posyanduName.trim()}" dibuat. Bidan: ${username.trim().toLowerCase()}\n` +
      `Posyandu ID: ${result.posyanduId}\n` +
      "Login production memakai email/username + kata sandi di atas dari halaman login.\n",
  );
} catch (e) {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
}
