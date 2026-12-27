"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { asUser } from "@/lib/db";
import { normalizeMobile } from "@/lib/mobile";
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
  const chosen = String(form.get("customer") ?? "");
  const name = String(form.get("newName") ?? "").trim();
  const mobile = normalizeMobile(String(form.get("newMobile") ?? ""));
  if (!chosen && (!name || name.length > 100 || !mobile)) {
    return "Choose a customer, or enter a new name and cell number (09171234567).";
  }
  if (lines.length === 0) return "Add at least one service.";

  let id: string;
  try {
    // A new walk-in is registered and ordered in one step: both happen or neither.
    id = await asUser(user.id, tenantId, async (db) => {
      const customer = chosen || (await db.query(
        "insert into customers (tenant_id, branch_id, name, mobile) values ($1, $2, $3, $4) returning id",
        [tenantId, form.get("branch"), name, mobile])).rows[0].id;
      const order: string = (await db.query("select app.create_order($1, $2, $3, $4, $5) as id",
        [form.get("branch"), customer, JSON.stringify(lines),
          String(form.get("weight") ?? "") || null, String(form.get("notes") ?? "").slice(0, 500)])).rows[0].id;
      // Adds the pickup fee before any payment is recorded.
      if (form.get("booking")) await db.query("select app.attach_booking($1, $2)", [order, form.get("booking")]);
      if (form.get("payNow") === "paid") {
        // The full total, as calculated by the database.
        await db.query("select app.record_payment(id, total, $2, $3) from orders where id = $1",
          [order, form.get("method"), String(form.get("reference") ?? "")]);
      }
      return order;
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return "That cell number is already registered here. Search it above.";
    }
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

async function money(sql: string, values: unknown[]) {
  const { user, tenantId } = await requireSession();
  if (!tenantId) return "You are not allowed to do that.";
  try {
    await asUser(user.id, tenantId, (db) => db.query(sql, values));
  } catch (error) {
    return explain(error);
  }
  refresh();
  return "";
}

export async function pay(_previous: string, form: FormData) {
  const amount = String(form.get("amount") ?? "").trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return "Enter an amount such as 210 or 100.50.";
  return money("select app.record_payment($1, $2, $3, $4)",
    [form.get("id"), amount, form.get("method"), String(form.get("note") ?? "")]);
}

export async function voidPayment(_previous: string, form: FormData) {
  return money("select app.void_payment($1, $2)", [form.get("id"), String(form.get("reason") ?? "")]);
}
