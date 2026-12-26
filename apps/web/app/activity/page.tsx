import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";

const what: Record<string, string> = {
  branches: "branch", memberships: "staff account", membership_roles: "role",
  price_items: "price", customers: "customer", customer_addresses: "customer address",
};
const verb: Record<string, string> = { INSERT: "Added", UPDATE: "Changed", DELETE: "Removed" };

async function Entries() {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");

  const rows = await asUser(user.id, tenantId, async (db) => {
    if (!(await db.query("select app.is_admin() as ok")).rows[0].ok) return null;
    return (await db.query(`select a.id, a.action, a.table_name,
        to_char(a.created_at at time zone 'Asia/Manila', 'Mon DD, YYYY HH12:MI AM') as at,
        coalesce(m.display_name, 'System') as who,
        coalesce(a.after->>'name', a.after->>'display_name', a.after->>'role_key', '') as subject
      from audit_log a
      left join memberships m on m.user_id = a.actor_id
      order by a.id desc limit 50`)).rows;
  });
  if (!rows) redirect("/");

  return (
    <ul>
      {rows.map((r) => (
        <li key={r.id} className="border-b border-gray-500 py-2">
          <p>{verb[r.action]} {what[r.table_name]} {r.subject}</p>
          <p className="text-sm opacity-70">{r.who} · {r.at}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ActivityPage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Link href="/" className="underline">Back</Link>
      <h1 className="my-4 text-2xl font-semibold">Activity log</h1>
      <p className="mb-2 text-sm opacity-70">Latest 50 changes, Manila time.</p>
      <Suspense fallback={<p>Loading…</p>}>
        <Entries />
      </Suspense>
    </main>
  );
}
