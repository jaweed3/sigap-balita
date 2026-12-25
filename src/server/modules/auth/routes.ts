import { Elysia, t } from "elysia";
import {
  auditLogout,
  changePassword,
  login,
  loginDemo,
  toPublicUser,
} from "@server/modules/auth/authService";
import {
  clearSessionCookie,
  DEMO_SESSION_TTL_MS,
  destroySession,
  REMEMBER_SESSION_TTL_MS,
  SESSION_TTL_SECONDS,
  sessionCookie,
} from "@server/infrastructure/session";
import { currentUser } from "@server/infrastructure/session";
import { errorResponse, requireUser } from "@server/infrastructure/http";
import { isDemoEnabled } from "@server/infrastructure/env";
import {
  peerAddressOf,
  resolveClientIp,
} from "@server/infrastructure/clientIp";
import { listDemoAccounts } from "@server/modules/users/repository/users";

/** IP client untuk throttle: header proxy hanya dari peer tepercaya (UNIDA-511). */
function clientIp(ctx: {
  headers: Record<string, string | undefined>;
  server?: unknown;
  request: Request;
}): string {
  return resolveClientIp(ctx.headers, peerAddressOf(ctx));
}

export const authRoutes = new Elysia({ prefix: "/api/auth" })
  .post(
    "/login",
    async (ctx) => {
      const { body, set } = ctx;
      const result = await login(body.username, body.password, {
        remember: body.remember ?? false,
        ip: clientIp(ctx),
      });
      if (!result.ok) {
        if (result.reason === "locked") {
          set.headers["retry-after"] = String(result.retryAfterSec);
          return errorResponse(
            429,
            "Terlalu banyak percobaan masuk. Coba lagi nanti.",
          );
        }
        return errorResponse(401, "Email/username atau kata sandi salah");
      }
      set.headers["set-cookie"] = sessionCookie(
        result.token,
        body.remember
          ? Math.floor(REMEMBER_SESSION_TTL_MS / 1000)
          : SESSION_TTL_SECONDS,
      );
      return { user: toPublicUser(result.user) };
    },
    {
      body: t.Object({
        username: t.String({ minLength: 1, maxLength: 254 }),
        password: t.String({ minLength: 1, maxLength: 256 }),
        remember: t.Optional(t.Boolean()),
      }),
    },
  )

  // Konfigurasi publik untuk layar login: tombol Demo hanya tampil bila
  // mode demo hidup di server (bukan dari env build-time frontend).
  .get("/config", () => ({ demo_enabled: isDemoEnabled() }))

  .get("/demo-accounts", () => {
    if (!isDemoEnabled()) {
      return errorResponse(404, "Mode demo tidak aktif");
    }
    return { accounts: listDemoAccounts() };
  })

  .post(
    "/demo-login",
    async (ctx) => {
      const { body, set } = ctx;
      if (!isDemoEnabled()) {
        return errorResponse(403, "Mode demo tidak aktif");
      }
      const result = await loginDemo(body.username, clientIp(ctx));
      if (!result.ok) {
        if (result.reason === "locked") {
          set.headers["retry-after"] = String(result.retryAfterSec);
          return errorResponse(
            429,
            "Terlalu banyak percobaan demo. Coba lagi nanti.",
          );
        }
        return errorResponse(401, "Akun demo tidak ditemukan");
      }
      set.headers["set-cookie"] = sessionCookie(
        result.token,
        Math.floor(DEMO_SESSION_TTL_MS / 1000),
      );
      return { user: toPublicUser(result.user) };
    },
    {
      body: t.Object({ username: t.String({ minLength: 1, maxLength: 254 }) }),
    },
  )

  .post(
    "/change-password",
    async ({ body, headers, set }) => {
      const user = requireUser(headers, undefined, {
        allowMustChangePassword: true,
      });
      if (user instanceof Response) return user;
      const result = await changePassword(
        user.id,
        body.current_password,
        body.new_password,
        headers,
      );
      if (!result.ok) return errorResponse(result.status, result.error);
      // Rotasi: token sesi lama sudah dicabut server — terbitkan yang baru.
      set.headers["set-cookie"] = sessionCookie(result.token);
      return { ok: true };
    },
    {
      body: t.Object({
        current_password: t.String({ maxLength: 256 }),
        new_password: t.String({ maxLength: 256 }),
      }),
    },
  )

  .post("/logout", (ctx) => {
    const { headers, set } = ctx;
    auditLogout(currentUser(headers), clientIp(ctx));
    destroySession(headers);
    set.headers["set-cookie"] = clearSessionCookie();
    return { ok: true };
  })

  .get("/me", ({ headers }) => {
    const user = requireUser(headers, undefined, {
      allowMustChangePassword: true,
    });
    if (user instanceof Response) return user;
    return { user: toPublicUser(user) };
  });
