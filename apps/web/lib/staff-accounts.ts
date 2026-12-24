import "server-only";
import { createClient } from "@supabase/supabase-js";
import { randomInt } from "node:crypto";

/** Staff sign in with a username. Supabase needs an email, so we make an internal one. */
export const loginEmail = (login: string) =>
  login.includes("@") ? login : `${login.toLowerCase()}@staff.laundryai.internal`;

/** Uses the secret key, which bypasses all rules. Check permission before calling. */
export const authAdmin = () =>
  createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;

export function temporaryPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 10 }, () => chars[randomInt(chars.length)]).join("");
}
