/**
 * Envelope error API seragam (UNIDA-515): { error, code, fields? }.
 * `error` tetap string pesan Indonesia (kontrak lama client), `code`
 * stabil untuk program, `fields` pesan per-field validasi tanpa
 * merefleksikan nilai input pengguna.
 */
export interface ErrorField {
  field: string;
  message: string;
}

const CODE_BY_STATUS: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  503: "UNAVAILABLE",
};

export function errorCodeForStatus(status: number): string {
  return CODE_BY_STATUS[status] ?? "ERROR";
}

export function errorEnvelope(
  status: number,
  message: string,
  opts?: { code?: string; fields?: ErrorField[] },
): Response {
  return new Response(
    JSON.stringify({
      error: message,
      code: opts?.code ?? errorCodeForStatus(status),
      ...(opts?.fields?.length ? { fields: opts.fields } : {}),
    }),
    { status, headers: { "content-type": "application/json" } },
  );
}

function fieldLabel(path: string): string {
  const name = path.replace(/^\//, "").split("/").filter(Boolean).pop() ?? "";
  return name.replace(/_/g, " ") || "isi permintaan";
}

/** Petakan error validasi Elysia/TypeBox ke pesan per-field Indonesia. */
export function validationFields(error: unknown): ErrorField[] {
  const err = error as {
    all?: unknown;
    errors?: unknown;
    property?: unknown;
  };
  const items = Array.isArray(err?.all)
    ? err.all
    : Array.isArray(err?.errors)
      ? err.errors
      : [];
  const fields: ErrorField[] = [];
  const seen = new Set<string>();
  for (const item of items as Record<string, unknown>[]) {
    const path = String(item.path ?? item.property ?? "");
    const field = path.replace(/^\//, "") || "body";
    if (seen.has(field)) continue;
    seen.add(field);
    const schema = (item.schema ?? {}) as Record<string, unknown>;
    const rawMessage = String(item.message ?? "");
    let message = `${fieldLabel(path)} tidak valid, periksa kembali`;
    if (
      /expected string$/i.test(rawMessage) ||
      (schema.type === "string" &&
        /expected/i.test(rawMessage) &&
        !/length/i.test(rawMessage))
    ) {
      message = `${fieldLabel(path)} harus berupa teks`;
    } else if (
      /length less or equal|too long|maxLength/i.test(rawMessage) &&
      typeof schema.maxLength === "number"
    ) {
      message = `${fieldLabel(path)} terlalu panjang (maksimal ${schema.maxLength} karakter)`;
    } else if (/length greater or equal|required|minLength/i.test(rawMessage)) {
      message = `${fieldLabel(path)} wajib diisi`;
    } else if (schema.type === "number" || schema.type === "integer") {
      message = `${fieldLabel(path)} harus berupa angka`;
    }
    fields.push({ field, message });
    if (fields.length >= 10) break;
  }
  if (fields.length === 0 && typeof err?.property === "string") {
    const field = err.property.replace(/^\//, "") || "body";
    fields.push({
      field,
      message: `${fieldLabel(err.property)} tidak valid, periksa kembali`,
    });
  }
  return fields;
}
