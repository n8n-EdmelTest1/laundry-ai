"use server";

import { refresh } from "next/cache";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { authAdmin, loginEmail, temporaryPassword } from "@/lib/staff-accounts";

const DENIED = "You are not allowed to manage staff.";
const LIMIT = "Your plan's staff limit is reached.";
const isLimit = (error: unknown) => (error as { code?: string }).code === "LL001";

async function requireAdmin() {
  const { user, tenantId } = await requireSession();
  const ok = tenantId !== null && await asUser(user.id, tenantId, async (db) =>
    (await db.query("select app.is_admin() as ok")).rows[0].ok as boolean);
  return ok ? { user, tenantId: tenantId! } : null;
}

export async function addStaff(_previous: string, form: FormData): Promise<string> {
  const admin = await requireAdmin();
  if (!admin) return DENIED;

  const name = String(form.get("name") ?? "").trim();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  if (!name || name.length > 80) return "Enter the person's name.";
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return "Username: 3 to 30 letters, numbers, dots, dashes or underscores.";

  const password = temporaryPassword();
  const { data, error } = await authAdmin().createUser(
    { email: loginEmail(username), password, email_confirm: true });
  if (error) return "Could not create the account. The username may be taken.";

  try {
    await asUser(admin.user.id, admin.tenantId, (db) => db.query(
      "select app.add_staff($1, $2, $3, $4, $5)",
      [data.user.id, name, username, String(form.get("role")), String(form.get("branch"))]));
  } catch (failure) {
    await authAdmin().deleteUser(data.user.id); // do not leave an unused account behind
    if (isLimit(failure)) return LIMIT;
    throw failure;
  }
  refresh();
  return `Created. Username: ${username}  Temporary password: ${password}  (shown only once)`;
}

export async function setStaffStatus(_previous: string, form: FormData): Promise<string> {
  const admin = await requireAdmin();
  if (!admin) return DENIED;
  try {
    await asUser(admin.user.id, admin.tenantId, (db) => db.query(
      "select app.set_staff_status($1, $2)", [String(form.get("id")), String(form.get("status"))]));
  } catch (error) {
    if (isLimit(error)) return LIMIT;
    throw error;
  }
  refresh();
  return "";
}

export async function resetPassword(_previous: string, form: FormData): Promise<string> {
  const admin = await requireAdmin();
  if (!admin) return DENIED;

  // The database confirms this is a staff member of this business before we touch the account.
  const userId = await asUser(admin.user.id, admin.tenantId, async (db) =>
    (await db.query("select app.require_password_change($1) as id", [String(form.get("id"))]))
      .rows[0].id as string);
  const password = temporaryPassword();
  const { error } = await authAdmin().updateUserById(userId, { password });
  return error ? "Could not reset the password. Try again."
    : `Temporary password: ${password}  (shown only once)`;
}
