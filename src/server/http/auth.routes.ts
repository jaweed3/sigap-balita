import { Elysia, t } from "elysia";
import { changePassword, login, toPublicUser } from "../services/authService";
import { destroySession, sessionCookie } from "../infrastructure/session";
import { errorResponse, requireUser } from "../infrastructure/http";

export const authRoutes = new Elysia({ prefix: "/api/auth" })
  .post(
    "/login",
    async ({ body, set }) => {
      const result = await login(body.username, body.password);
      if (!result.ok) {
        if (result.reason === "locked") {
          set.headers["retry-after"] = String(result.retryAfterSec);
          return errorResponse(
            429,
            "Terlalu banyak percobaan masuk. Coba lagi nanti.",
          );
        }
        return errorResponse(401, "Username atau kata sandi salah");
      }
      set.headers["set-cookie"] = sessionCookie(result.token);
      return { user: toPublicUser(result.user) };
    },
    { body: t.Object({ username: t.String(), password: t.String() }) },
  )

  .post(
    "/change-password",
    async ({ body, headers }) => {
      const user = requireUser(headers);
      if (user instanceof Response) return user;
      const result = await changePassword(
        user.id,
        body.current_password,
        body.new_password,
        headers,
      );
      if (!result.ok) return errorResponse(result.status, result.error);
      return { ok: true };
    },
    {
      body: t.Object({
        current_password: t.String(),
        new_password: t.String(),
      }),
    },
  )

  .post("/logout", ({ headers, set }) => {
    destroySession(headers);
    set.headers["set-cookie"] = "sid=; HttpOnly; Path=/; Max-Age=0";
    return { ok: true };
  })

  .get("/me", ({ headers }) => {
    const user = requireUser(headers);
    if (user instanceof Response) return user;
    return { user: toPublicUser(user) };
  });
