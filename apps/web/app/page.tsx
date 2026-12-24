import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { supabaseServer } from "@/lib/supabase";
import { signOut } from "./login/actions";

async function Dashboard() {
  await connection(); // always render per request, never ahead of time
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // The business comes from the user's own membership, never from the browser.
  const tenantId = await asUser(user.id, null, async (db) => {
    const { rows } = await db.query("select tenant_id from app.my_tenants() as tenant_id limit 1");
    return (rows[0]?.tenant_id as string | undefined) ?? null;
  });

  const shop = tenantId
    ? await asUser(user.id, tenantId, async (db) => ({
        name: (await db.query("select name from organizations")).rows[0].name as string,
        branches: (await db.query("select id, code, name from branches order by code")).rows,
      }))
    : null;

  return (
    <>
      <p className="text-sm opacity-70">{user.email}</p>
      {shop ? (
        <>
          <h1 className="my-4 text-2xl font-semibold">{shop.name}</h1>
          <h2 className="font-medium">Branches</h2>
          {shop.branches.length === 0 && <p>No branches yet.</p>}
          <ul>
            {shop.branches.map((b) => <li key={b.id}>{b.code}: {b.name}</li>)}
          </ul>
        </>
      ) : (
        <p className="my-4">Your account is not linked to a business yet.</p>
      )}
      <form action={signOut}>
        <button className="mt-6 rounded border border-gray-400 px-4 py-2">Sign out</button>
      </form>
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Suspense fallback={<p>Loading…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}
