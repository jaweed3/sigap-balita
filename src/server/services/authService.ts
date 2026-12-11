import { createSession } from "../infrastructure/session";
import {
  findUserByUsername,
  toPublicUser,
  type UserRow,
} from "../repositories/users";

export async function login(
  username: string,
  password: string,
): Promise<{ user: UserRow; token: string } | null> {
  const user = findUserByUsername(username);
  if (!user) return null;
  const ok = await Bun.password.verify(password, user.password_hash);
  if (!ok) return null;
  return { user, token: createSession(user.id) };
}

export { toPublicUser };
export type { UserRow };
