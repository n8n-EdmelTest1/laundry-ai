"use server";

import { refresh } from "next/cache";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";

const DENIED = "You are not allowed to change branches.";
const LIMIT = "Your plan's active branch limit is reached.";

// Row level security decides who may write. A refused update changes no rows.
export async function saveBranch(_previous: string, form: FormData): Promise<string> {
  const { user, tenantId } = await requireSession();
  if (!tenantId) return DENIED;

  const id = String(form.get("id") ?? "");
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const name = String(form.get("name") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  if (!/^[0-9+() -]{0,30}$/.test(phone)) return "Enter a phone number using digits only, or leave it empty.";
  if (!name || name.length > 80) return "Enter a branch name of up to 80 characters.";
  if (!id && !/^[A-Z0-9]{2,8}$/.test(code)) return "The code must be 2 to 8 letters or numbers.";

  try {
    const changed = await asUser(user.id, tenantId, async (db) => {
      const result = id
        ? await db.query("update branches set name = $2, phone = $3 where id = $1", [id, name, phone])
        : await db.query("insert into branches (tenant_id, code, name) values ($1, $2, $3)",
            [tenantId, code, name]);
      return result.rowCount;
    });
    if (!changed) return DENIED;
  } catch (error) {
    const pgCode = (error as { code?: string }).code;
    if (pgCode === "23505") return "That branch code is already used.";
    if (pgCode === "42501") return DENIED;
    if (pgCode === "LL001") return LIMIT;
    throw error;
  }
  refresh();
  return "Saved.";
}

export async function setBranchActive(_previous: string, form: FormData): Promise<string> {
  const { user, tenantId } = await requireSession();
  if (!tenantId) return DENIED;

  try {
    const changed = await asUser(user.id, tenantId, async (db) =>
      (await db.query("update branches set active = $2 where id = $1",
        [String(form.get("id")), form.get("active") === "true"])).rowCount);
    if (!changed) return DENIED;
  } catch (error) {
    if ((error as { code?: string }).code === "LL001") return LIMIT;
    throw error;
  }
  refresh();
  return "";
}
