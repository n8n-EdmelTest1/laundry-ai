"use server";

import { refresh } from "next/cache";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";

export type PriceState = { message: string; values?: Record<string, string> };

const DENIED = "You are not allowed to change prices.";
// Money and weight stay as text so they are never rounded as floating point.
const MONEY = /^\d{1,7}(\.\d{1,2})?$/;
const WEIGHT = /^\d{1,4}(\.\d{1,3})?$/;

export async function savePrice(_previous: PriceState, form: FormData): Promise<PriceState> {
  const { user, tenantId } = await requireSession();
  const values = Object.fromEntries(
    ["id", "name", "category", "unit", "price", "maxKg", "branch", "startsAt", "active"]
      .map((key) => [key, String(form.get(key) ?? "").trim()]));
  const fail = (message: string) => ({ message, values });

  if (!tenantId) return fail(DENIED);
  if (!MONEY.test(values.price)) return fail("Enter a price such as 210 or 18.50.");
  if (values.maxKg && !(WEIGHT.test(values.maxKg) && Number(values.maxKg) > 0)) {
    return fail("Maximum weight must be more than 0, or empty.");
  }
  if (!values.id && (!values.name || values.name.length > 80)) return fail("Enter a name.");

  try {
    const changed = await asUser(user.id, tenantId, async (db) => {
      const result = values.id
        ? await db.query("update price_items set price = $2, max_kg = $3, active = $4 where id = $1",
            [values.id, values.price, values.maxKg || null, values.active === "on"])
        : await db.query(`insert into price_items
              (tenant_id, branch_id, name, category, unit, price, max_kg, starts_at)
              values ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [tenantId, values.branch || null, values.name, values.category, values.unit,
              values.price, values.maxKg || null, values.startsAt === "on"]);
      return result.rowCount;
    });
    if (!changed) return fail(DENIED);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") return fail("That item already exists for this branch.");
    if (code === "42501") return fail(DENIED);
    throw error;
  }
  refresh();
  return { message: "Saved." };
}
