"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";

export type CustomerState = {
  message: string;
  askToConfirm?: boolean;
  values?: { name: string; mobile: string; notes: string; promo_ok: boolean; no_promo: boolean };
};

const DENIED = "You are not allowed to change customers.";
const code = (error: unknown) => (error as { code?: string }).code;

/** Accepts 09XXXXXXXXX or +639XXXXXXXXX. */
function normalizeMobile(input: string) {
  const digits = input.replace(/[\s()-]/g, "");
  const match = /^(?:\+?63|0)(9\d{9})$/.exec(digits);
  return match ? `+63${match[1]}` : undefined;
}

export async function saveCustomer(_previous: CustomerState, form: FormData): Promise<CustomerState> {
  const { user, tenantId } = await requireSession();
  const values = {
    name: String(form.get("name") ?? "").trim(),
    mobile: String(form.get("mobile") ?? "").trim(),
    notes: String(form.get("notes") ?? "").trim(),
    promo_ok: form.get("promo") === "on",
    no_promo: form.get("noPromo") === "on",
  };
  const fail = (message: string, askToConfirm = false) => ({ message, askToConfirm, values });
  const id = String(form.get("id") ?? "");
  const branch = String(form.get("branch") ?? "");
  const mobile = normalizeMobile(values.mobile);

  if (!tenantId) return fail(DENIED);
  if (!values.name || values.name.length > 100) return fail("Enter a name of up to 100 characters.");
  if (mobile === undefined) return fail("Enter a mobile number like 09171234567.");
  if (values.notes.length > 1000) return fail("Notes are limited to 1000 characters.");

  let newId = "";
  try {
    const problem = await asUser(user.id, tenantId, async (db) => {
      if (id) {
        const result = await db.query("update customers set name = $2, mobile = $3, notes = $4, promo_ok = $5, no_promo = $6 where id = $1",
          [id, values.name, mobile, values.notes, values.promo_ok, values.no_promo]);
        return result.rowCount ? null : "denied";
      }
      if (form.get("confirm") !== "yes") {
        const same = await db.query("select 1 from customers where lower(name) = lower($1) and branch_id = $2 limit 1", [values.name, branch]);
        if (same.rowCount) return "same-name";
      }
      const result = await db.query(
        "insert into customers (tenant_id, branch_id, name, mobile, notes, promo_ok) values ($1, $2, $3, $4, $5, $6) returning id",
        [tenantId, branch, values.name, mobile, values.notes, values.promo_ok]);
      newId = result.rows[0].id;
      return null;
    });
    if (problem === "denied") return fail(DENIED);
    if (problem === "same-name") {
      return fail("A customer with this name already exists. Search first, or tick the box to add anyway.", true);
    }
  } catch (error) {
    if (code(error) === "23505") return fail("That mobile number already belongs to a customer at this branch.");
    if (code(error) === "42501") return fail(DENIED);
    throw error;
  }
  if (newId) redirect(`/customers/${newId}`);
  refresh();
  return { message: "Saved." };
}

export async function addAddress(_previous: string, form: FormData): Promise<string> {
  const { user, tenantId } = await requireSession();
  const label = String(form.get("label") ?? "").trim() || "Home";
  const address = String(form.get("address") ?? "").trim();
  if (!tenantId) return DENIED;
  if (!address || address.length > 300 || label.length > 30) return "Enter an address of up to 300 characters.";

  try {
    await asUser(user.id, tenantId, (db) => db.query(
      "insert into customer_addresses (tenant_id, customer_id, label, address) values ($1, $2, $3, $4)",
      [tenantId, String(form.get("customer")), label, address]));
  } catch (error) {
    if (code(error) === "42501") return DENIED;
    throw error;
  }
  refresh();
  return "";
}
