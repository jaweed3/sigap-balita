/**
 * Skenario integrasi read-path (kompresi + ETag + DTO ramping + pecahan
 * /summary), dijalankan sebagai subprocess dengan DATABASE_PATH temp
 * (lihat tests/readPath.test.ts). Mencetak SCENARIO-OK bila lolos.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "../../src/server/services/seedService";
import { findUserByRole } from "../../src/server/repositories/users";
import { listChildren } from "../../src/server/repositories/children";
import {
  getAgentTrace,
  getAuditTrail,
  getChildDetail,
  getChildrenMonitoring,
  getSummary,
  getVaccinationBoard,
  getWaMessages,
} from "../../src/server/services/summaryService";
import { getKaderChildren } from "../../src/server/services/summary/kaderSummary";
import { createApp } from "../../src/server/app";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

async function main(): Promise<void> {
  await resetAndSeed();
  const bidan = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  const kader = findUserByRole(SEED_POSYANDU_ID, "KADER");
  assert(!!bidan && !!kader, "user seed ditemukan");
  const b = bidan!;
  const k = kader!;

  // --- Fase 2D: /summary core tidak lagi membawa pecahan halaman lain ---
  const summary: any = getSummary(b);
  for (const key of ["messages", "audit_trail", "agentRun", "toolCalls"]) {
    assert(!(key in summary), `/summary tidak lagi membawa ${key}`);
  }
  assert(
    typeof summary.wa_attention_count === "number",
    "wa_attention_count ada",
  );
  assert(Array.isArray(summary.tasks), "tasks tetap di /summary");

  const trace = getAgentTrace(b);
  assert(
    "agentRun" in trace && Array.isArray(trace.toolCalls),
    "agent-trace shape",
  );
  assert(Array.isArray(getAuditTrail(b).audit_trail), "audit-trail shape");
  assert(Array.isArray(getWaMessages(b).messages), "messages shape");

  // --- Fase 2A: list ramping, detail penuh ---
  const list: any = getChildrenMonitoring(b, { page: 1, perPage: 5 });
  assert(list.children.length > 0, "list anak terisi");
  const item = list.children[0];
  for (const banned of [
    "measurements",
    "immunizations",
    "mother_phone",
    "pending_register_json",
    "health_history",
  ]) {
    assert(!(banned in item), `list item tidak membawa ${banned}`);
  }
  assert(
    typeof item.has_pending_register === "boolean",
    "has_pending_register boolean",
  );
  assert("latest_measurement" in item, "latest_measurement tetap di list");

  const firstChildId = listChildren(b.posyandu_id)[0].id;
  const detail: any = getChildDetail(b, firstChildId);
  assert(
    Array.isArray(detail.measurements),
    "detail membawa riwayat penimbangan",
  );
  assert(Array.isArray(detail.immunizations), "detail membawa imunisasi");
  assert("mother_phone" in detail, "detail membawa telepon ibu");
  assert("pending_register_json" in detail, "detail membawa JSON register WA");

  let notFound = false;
  try {
    getChildDetail(b, "00000000-0000-0000-0000-000000000000");
  } catch (e: any) {
    notFound = e?.status === 404;
  }
  assert(notFound, "detail anak asing dijawab 404");

  // --- Kader Wilayah: tanpa array imunisasi penuh ---
  const kaderList: any = getKaderChildren(k, { page: 1, perPage: 5 });
  if (kaderList.children.length > 0) {
    assert(
      !("immunizations" in kaderList.children[0]),
      "kader list tanpa immunizations[]",
    );
    assert(
      "immunization_counts" in kaderList.children[0],
      "kader list tetap counts",
    );
  }

  // --- Papan vaksin: baris imunisasi ramping ---
  const board: any = getVaccinationBoard(b, { page: 1, perPage: 3 });
  assert(board.children.length > 0, "papan vaksin terisi");
  const imm = board.children[0].immunizations?.[0];
  if (imm) {
    for (const banned of [
      "posyandu_id",
      "import_run_id",
      "edited_by_user_id",
    ]) {
      assert(!(banned in imm), `baris imunisasi tidak membawa ${banned}`);
    }
    assert(
      "antigen" in imm && "dose_status" in imm,
      "field tampil imunisasi tetap",
    );
  }

  // --- Fase 1 (HTTP): kompresi + ETag/304 lewat app.handle ---
  const app = createApp();
  const login = await app.handle(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "bidan", password: "demo1234" }),
    }),
  );
  assert(login.status === 200, "login demo 200");
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  assert(cookie.length > 0, "cookie sesi terbit");

  const first = await app.handle(
    new Request("http://localhost/api/children?perPage=5", {
      headers: { cookie, "accept-encoding": "br" },
    }),
  );
  assert(first.status === 200, "GET /children 200");
  assert(
    first.headers.get("content-encoding") === "br",
    "respons terkompresi br",
  );
  const etag = first.headers.get("etag") ?? "";
  assert(etag.length > 0, "ETag terbit");
  assert(
    (first.headers.get("cache-control") ?? "").includes("private"),
    "cache-control private",
  );
  await first.arrayBuffer();

  const second = await app.handle(
    new Request("http://localhost/api/children?perPage=5", {
      headers: { cookie, "accept-encoding": "br", "if-none-match": etag },
    }),
  );
  assert(second.status === 304, "If-None-Match cocok -> 304");
  assert((await second.text()) === "", "304 tanpa body");

  const detailRes = await app.handle(
    new Request(`http://localhost/api/children/${firstChildId}/detail`, {
      headers: { cookie },
    }),
  );
  assert(detailRes.status === 200, "GET detail 200");
  const detailBody: any = await detailRes.json();
  assert(Array.isArray(detailBody.measurements), "HTTP detail berisi riwayat");

  const missingRes = await app.handle(
    new Request(
      "http://localhost/api/children/00000000-0000-0000-0000-000000000000/detail",
      {
        headers: { cookie },
      },
    ),
  );
  assert(missingRes.status === 404, "HTTP detail asing 404");

  // --- Regresi SSE: stream register-draft tidak boleh dikompresi/dirampas.
  // Membaca chunk pertama dengan batas waktu membuktikan handler
  // mengembalikan stream apa adanya (bug lama: mapResponse membaca
  // arrayBuffer stream tanpa akhir dan menggantung respons).
  const sse = await app.handle(
    new Request(
      "http://localhost/api/children/register-draft/stream?phone=6281234567890",
      {
        headers: { cookie, "accept-encoding": "br" },
      },
    ),
  );
  assert(sse.status === 200, "SSE register-draft 200");
  assert(
    (sse.headers.get("content-type") ?? "").includes("text/event-stream"),
    "SSE content-type event-stream",
  );
  assert(!sse.headers.get("content-encoding"), "SSE tanpa content-encoding");
  const reader = sse.body!.getReader();
  const firstChunk = await Promise.race([
    reader.read(),
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("chunk SSE pertama tidak datang")),
        3_000,
      ),
    ),
  ]);
  assert(
    new TextDecoder().decode(firstChunk.value).includes("ready"),
    "chunk pertama SSE berisi ready",
  );
  await reader.cancel();

  console.log("SCENARIO-OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
