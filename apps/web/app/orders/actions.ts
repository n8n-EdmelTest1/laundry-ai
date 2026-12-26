"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";

// The database raises these with a short message that is safe to show.
function explain(error: unknown) {
  const { code, message } = error as { code?: string; message: string };
  if (code === "42501") return "You are not allowed to do that.";
  if (code === "22023") return `Not saved: ${message}.`;
  if (code === "22P02" || code === "22003") return "Check the numbers you typed.";
  throw error;
}

export async function createOrder(_previous: string, form: FormData): Promise<string> {
  const { user, tenantId } = await requireSession();
  if (!tenantId) return "You are not allowed to do that.";
  const lines = [...form.entries()]
    .filter(([key, value]) => key.startsWith("qty:") && Number(value) !== 0)
    .map(([key, value]) => {
      const item = key.slice(4);
      return { item, quantity: String(value), price: String(form.get(`price:${item}`) ?? "") };
    });
  if (!form.get("customer")) return "Choose a customer.";
  if (lines.length === 0) return "Add at least one service.";

  let id: string;
  try {
    id = await asUser(user.id, tenantId, async (db) =>
      (await db.query("select app.create_order($1, $2, $3, $4, $5) as id",
        [form.get("branch"), form.get("customer"), JSON.stringify(lines),
          String(form.get("weight") ?? "") || null, String(form.get("notes") ?? "").slice(0, 500)])).rows[0].id);
  } catch (error) {
    return explain(error);
  }
  redirect(`/orders/${id}`);
}

export async function setStatus(_previous: string, form: FormData): Promise<string> {
  const { user, tenantId } = await requireSession();
  if (!tenantId) return "You are not allowed to do that.";
  try {
    await asUser(user.id, tenantId, (db) => db.query("select app.set_order_status($1, $2, $3)",
      [form.get("id"), form.get("status"), String(form.get("reason") ?? "")]));
  } catch (error) {
    return explain(error);
  }
  refresh();
  return "";
}
