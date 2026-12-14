import { Elysia, t } from "elysia";
import { requireUser } from "../../infrastructure/http";
import {
  confirmImportForBidan,
  exportRejectedRowsCsv,
  fixImportRow,
  getImportDetail,
  getImportRows,
  getLatestImportDetail,
  listImportDetails,
  uploadImportForBidan,
} from "../../services/importApiService";
import { handle, handleAsync } from "../handle";

export const importsRoutes = new Elysia()
  // Impor data register oleh bidan (Tahap 1): tiga file tidy CSV,
  // laporan diterima/ditolak per file + per baris, lalu konfirmasi
  // bidan sebelum snapshot dipakai POST /api/agent/run.
  .post(
    "/imports",
    async ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await uploadImportForBidan(user, {
          period: body.period,
          // Buffer mentah: service mengenali CSV teks maupun .xlsx dari isinya.
          registerCsv: body.register
            ? await body.register.arrayBuffer()
            : undefined,
          childrenCsv: body.children
            ? await body.children.arrayBuffer()
            : undefined,
          measurementsCsv: body.measurements
            ? await body.measurements.arrayBuffer()
            : undefined,
          immunizationsCsv: body.immunizations
            ? await body.immunizations.arrayBuffer()
            : undefined,
        })),
      }));
    },
    {
      // Dua mode: register (1 file lebar Format 2) atau tiga file tidy.
      body: t.Object({
        period: t.String(),
        register: t.Optional(t.File()),
        children: t.Optional(t.File()),
        measurements: t.Optional(t.File()),
        immunizations: t.Optional(t.File()),
      }),
    },
  )
  .get("/imports", ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return { imports: listImportDetails(user) };
  })
  .get("/imports/latest", ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return { importRun: getLatestImportDetail(user) };
  })
  .get("/imports/:id", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => getImportDetail(user, params.id));
  })
  // Baris tervalidasi satu impor per file (halaman Validasi Impor):
  // verdict per baris Diterima/Ditolak + alasan, terpaginasi.
  .get(
    "/imports/:id/rows",
    ({ params, query, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() =>
        getImportRows(
          user,
          params.id,
          query.file ?? "children.csv",
          query.page ?? 1,
          query.perPage ?? 25,
        ),
      );
    },
    {
      query: t.Object({
        file: t.Optional(t.String()),
        page: t.Optional(t.Numeric()),
        perPage: t.Optional(t.Numeric()),
      }),
    },
  )
  // Perbaiki satu baris REJECTED langsung dari halaman Validasi Impor:
  // payload hasil edit bidan divalidasi ulang server dengan aturan yang sama.
  .post(
    "/imports/:id/rows/:rowId/fix",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({
        ok: true,
        ...fixImportRow(user, params.id, params.rowId, body.payload),
      }));
    },
    {
      body: t.Object({
        payload: t.Record(t.String(), t.String()),
      }),
    },
  )
  // CSV baris ditolak satu file — unduhan koreksi untuk diperbaiki di spreadsheet.
  .get(
    "/imports/:id/rows.csv",
    ({ params, query, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => {
        const file = query.file ?? "children.csv";
        const csv = exportRejectedRowsCsv(user, params.id, file);
        return new Response(csv, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="baris-ditolak-${file}"`,
          },
        });
      });
    },
    {
      query: t.Object({
        file: t.Optional(t.String()),
      }),
    },
  )
  .post("/imports/:id/confirm", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => ({
      ok: true,
      ...confirmImportForBidan(user, params.id),
    }));
  });
