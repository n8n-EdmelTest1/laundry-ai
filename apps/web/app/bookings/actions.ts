"use server";

import { refresh } from "next/cache";
import { asUser } from "@/lib/db";
import { normalizeMobile } from "@/lib/mobile";
import { requireSession } from "@/lib/session";

async function run(sql: string, values: unknown[]) {
  const { user, tenantId } = await requireSession();
  if (!tenantId) return "You are not allowed to do that.";
  try {
    const result = await asUser(user.id, tenantId, (db) => db.query(sql, values));
    if (result.rowCount === 0) return "You are not allowed to do that.";
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42501") return "You are not allowed to do that.";
    if (code === "23514" || code === "22P02" || code === "22003") return "Check the address and numbers you typed.";
    throw error;
  }
  refresh();
  return "Saved.";
}

export async function book(_previous: string, form: FormData) {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const mobile = normalizeMobile(text("mobile"));
  if (!text("name") || !mobile || !text("address")) return "Enter the name, cell number and pickup address.";
  // The picker gives "2026-12-28T14:00" in the shop's local time.
  const picked = text("wanted");
  const now = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Manila" }).slice(0, 16).replace(" ", "T");
  if (picked && picked < now) return "Choose a date and time that has not passed.";
  // Read and print as UTC so the clock time is not shifted.
  const wanted = picked ? new Date(`${picked}Z`).toLocaleString("en-PH",
    { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  return run("select app.create_booking($1, $2, $3, $4, $5, $6, $7)",
    [text("branch"), text("name"), mobile, text("address"), text("kg") || null, wanted, text("choice")]);
}

export async function cancel(_previous: string, form: FormData) {
  return run("select app.cancel_booking($1)", [form.get("id")]);
}

// The database lets only owners and organization admins change a branch.
export async function saveFee(_previous: string, form: FormData) {
  const fee = String(form.get("fee") ?? "").trim();
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(fee)) return "Enter a fee such as 50, or 0.";
  return run("update branches set delivery_fee = $2, free_promo = $3 where id = $1",
    [form.get("branch"), fee, form.get("promo") === "on"]);
}

export async function approve(_previous: string, form: FormData) {
  return run("select app.approve_booking($1)", [form.get("id")]);
}
