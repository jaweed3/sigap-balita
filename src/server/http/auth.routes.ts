import { Elysia, t } from "elysia";
import { login, toPublicUser } from "../services/authService";
import { destroySession, sessionCookie } from "../infrastructure/session";
import { errorResponse, requireUser } from "../infrastructure/http";

export const authRoutes = new Elysia({ prefix: "/api/auth" })
  .post(
    "/login",
    async ({ body, set }) => {
      const result = await login(body.username, body.password);
      if (!result) return errorResponse(401, "Username atau kata sandi salah");
      set.headers["set-cookie"] = sessionCookie(result.token);
      return { user: toPublicUser(result.user) };
    },
    { body: t.Object({ username: t.String(), password: t.String() }) },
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
