import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { AddBranch, BranchRow } from "./branches/forms";
import { signOut } from "./login/actions";

async function Dashboard() {
  await connection(); // always render per request, never ahead of time
  const { user, tenantId } = await requireSession();

  const shop = tenantId
    ? await asUser(user.id, tenantId, async (db) => ({
        name: (await db.query("select name from organizations")).rows[0].name as string,
        isAdmin: (await db.query("select app.is_admin() as ok")).rows[0].ok as boolean,
        seesCustomers: (await db.query("select app.can_see_customers() as ok")).rows[0].ok as boolean,
        maxBranches: (await db.query("select max_branches as n from organizations")).rows[0].n as number,
        branches: (await db.query("select id, code, name, phone, active from branches order by code")).rows,
      }))
    : null;

  return (
    <>
      <p className="text-sm opacity-70">{user.email?.replace("@staff.laundryai.internal", "")}</p>
      {shop ? (
        <>
          <h1 className="my-4 text-2xl font-semibold">{shop.name}</h1>
          {shop.seesCustomers && <p className="mb-4"><Link href="/customers" className="underline">Customers</Link></p>}
          <p className="mb-4"><Link href="/orders" className="underline">Orders</Link></p>
          <p className="mb-4"><Link href="/prices" className="underline">Price list</Link></p>
          <h2 className="font-medium">Branches</h2>
          {shop.isAdmin && (
            <p className="text-sm opacity-70">
              {shop.branches.filter((b) => b.active).length} of {shop.maxBranches} active branches used
            </p>
          )}
          {shop.branches.length === 0 && <p>No branches yet.</p>}
          <ul>
            {shop.branches.map((b) =>
              shop.isAdmin
                ? <BranchRow key={b.id} branch={b} />
                : <li key={b.id}>{b.code}: {b.name}{b.active ? "" : " (inactive)"}</li>,
            )}
          </ul>
          {shop.isAdmin && <AddBranch />}
          {shop.isAdmin && <p className="mt-6"><Link href="/staff" className="underline">Manage staff</Link>{" · "}<Link href="/activity" className="underline">Activity log</Link></p>}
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
