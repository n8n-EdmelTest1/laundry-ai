import "server-only";
import { redirect } from "next/navigation";
import { asUser } from "./db";
import { supabaseServer } from "./supabase";

/** The signed-in user and their business, both decided by the server. */
export async function requireSession() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const tenantId = await asUser(user.id, null, async (db) => {
    const { rows } = await db.query("select tenant_id from app.my_tenants() as tenant_id limit 1");
    return (rows[0]?.tenant_id as string | undefined) ?? null;
  });
  return { user, tenantId };
}
