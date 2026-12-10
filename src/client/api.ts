import { treaty } from "@elysiajs/eden";
import type { App } from "../server/index";

export const api = treaty<App>(typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");

export async function unwrap(result: Promise<{ data: any; error: any }>): Promise<any> {
  const { data, error } = await result;
  if (error) {
    const value = (error as { value?: { error?: string } }).value;
    throw new Error(value?.error ?? "Permintaan gagal. Coba lagi.");
  }
  if (data === null || data === undefined) throw new Error("Respons kosong dari server.");
  return data;
}
