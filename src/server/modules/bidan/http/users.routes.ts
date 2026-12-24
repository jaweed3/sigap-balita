import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import {
  createKader,
  listManagedUsers,
  resetKaderPassword,
  setKaderActive,
} from "@server/modules/users/service/userManagementService";
import { handle, handleAsync } from "@server/modules/bidan/http/handle";

/**
 * Kelola kader oleh bidan (sesi production saja — sesi demo ditolak).
 * Bidan tidak bisa membuat bidan lain; akun asli pertama lahir dari
 * bootstrap, bukan dari sini.
 */
export const managedUsersRoutes = new Elysia()
  .get("/users", ({ headers }) => {
    const user = requireUser(headers, "BIDAN", { demo: false });
    if (user instanceof Response) return user;
    return handle(() => ({ users: listManagedUsers(user) }));
  })
  .post(
    "/users",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN", { demo: false });
      if (user instanceof Response) return user;
      return handleAsync(() => createKader(user, body));
    },
    {
      body: t.Object({
        display_name: t.String({ minLength: 1, maxLength: 200 }),
        username: t.String({ minLength: 1, maxLength: 64 }),
        email: t.Optional(t.Union([t.String({ maxLength: 254 }), t.Null()])),
        password: t.Optional(t.Union([t.String({ maxLength: 256 }), t.Null()])),
        rt_rw: t.Optional(t.Union([t.String({ maxLength: 64 }), t.Null()])),
        dasawisma: t.Optional(
          t.Union([t.String({ maxLength: 128 }), t.Null()]),
        ),
      }),
    },
  )
  .put(
    "/users/:id/active",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN", { demo: false });
      if (user instanceof Response) return user;
      return handle(() => ({
        user: setKaderActive(user, params.id, body.active),
      }));
    },
    { body: t.Object({ active: t.Boolean() }) },
  )
  .post(
    "/users/:id/reset-password",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN", { demo: false });
      if (user instanceof Response) return user;
      return handleAsync(() =>
        resetKaderPassword(user, params.id, body.password ?? null),
      );
    },
    {
      body: t.Object({
        password: t.Optional(t.Union([t.String({ maxLength: 256 }), t.Null()])),
      }),
    },
  );
