import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { BranchRow } from "../../branches/forms";
import { signOut } from "../../login/actions";

async function Branch({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const { id } = await params;

  // Row level security returns a branch only to people who belong there.
  const data = await asUser(user.id, tenantId, async (db) => {
    const branch = (await db.query(`select id, code, name, phone, active,
        app.is_admin() as admin, app.can_promote(id) as promote
      from branches where id::text = $1`, [id])).rows[0];
    if (!branch) return null;
    const count = (await db.query("select count(*)::int as n from branches")).rows[0].n as number;
    return { branch, many: count > 1 };
  });
  if (!data) notFound();
  const { branch, many } = data;
  const card = "block rounded border border-gray-400 p-4 text-lg font-medium";

  return (
    <>
      {(branch.admin || many) && <Link href="/" className="underline">All branches</Link>}
      <p className="mt-2 text-sm opacity-70">{user.email?.replace("@staff.laundryai.internal", "")}</p>
      <h1 className="my-4 text-2xl font-semibold">{branch.name}</h1>
      <nav className="space-y-2">
        <Link href={`/orders?branch=${branch.id}`} className={card}>Orders</Link>
        <Link href={`/bookings?branch=${branch.id}`} className={card}>Pickup bookings</Link>
        <Link href={`/customers?branch=${branch.id}`} className={card}>Customers</Link>
        <Link href={`/prices?branch=${branch.id}`} className={card}>Price list</Link>
        {branch.promote && <Link href={`/reports?branch=${branch.id}`} className={card}>Reports</Link>}
        {branch.promote && <Link href={`/promotions?branch=${branch.id}`} className={card}>Promotions</Link>}
      </nav>
      {branch.admin && (
        <details className="mt-6">
          <summary className="cursor-pointer underline">Branch settings</summary>
          <ul><BranchRow branch={branch} /></ul>
        </details>
      )}
      <form action={signOut}>
        <button className="mt-6 rounded border border-gray-400 px-4 py-2">Sign out</button>
      </form>
    </>
  );
}

export default function BranchPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Suspense fallback={<p>Loading…</p>}>
        <Branch params={params} />
      </Suspense>
    </main>
  );
}
