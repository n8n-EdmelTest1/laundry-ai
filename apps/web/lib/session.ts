import "server-only";
import { redirect } from "next/navigation";
import { asUser } from "./db";
import { supabaseServer } from "./supabase";

/** The signed-in user and their business, both decided by the server. */
export async function requireSession({ temporaryPasswordOk = false } = {}) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { tenantId, mustChange } = await asUser(user.id, null, async (db) => {
    const tenant = await db.query("select tenant_id from app.my_tenants() as tenant_id limit 1");
    const flag = await db.query("select app.must_change_password() as yes");
    return {
      tenantId: (tenant.rows[0]?.tenant_id as string | undefined) ?? null,
      mustChange: flag.rows[0].yes as boolean,
    };
  });
  if (mustChange && !temporaryPasswordOk) redirect("/change-password");
  return { user, tenantId };
}
