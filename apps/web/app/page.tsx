import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { AddBranch } from "./branches/forms";
import { signOut } from "./login/actions";

async function Home() {
  await connection(); // always render per request, never ahead of time
  const { user, tenantId } = await requireSession();

  const shop = tenantId
    ? await asUser(user.id, tenantId, async (db) => ({
        name: (await db.query("select name from organizations")).rows[0].name as string,
        isAdmin: (await db.query("select app.is_admin() as ok")).rows[0].ok as boolean,
        branches: (await db.query("select id, code, name, active from branches order by code")).rows,
      }))
    : null;

  // Staff of a single branch go straight to it.
  if (shop && !shop.isAdmin && shop.branches.length === 1) redirect(`/branch/${shop.branches[0].id}`);

  return (
    <>
      <p className="text-sm opacity-70">{user.email?.replace("@staff.laundryai.internal", "")}</p>
      {shop ? (
        <>
          <h1 className="my-4 text-2xl font-semibold">{shop.name}</h1>
          <h2 className="mb-2 font-medium">Branches</h2>
          {shop.branches.length === 0 && <p>No branches yet.</p>}
          <ul className="space-y-2">
            {shop.branches.map((b) => (
              <li key={b.id}>
                <Link href={`/branch/${b.id}`} className="block rounded border border-gray-400 p-4">
                  <span className="font-medium">{b.name}</span>
                  <span className="opacity-70"> {b.code}{b.active ? "" : " (inactive)"}</span>
                </Link>
              </li>
            ))}
          </ul>
          {shop.isAdmin && (
            <>
              <details className="mt-6">
                <summary className="cursor-pointer underline">Add a branch</summary>
                <AddBranch />
              </details>
              <p className="mt-4 text-sm">
                <Link href="/reports" className="underline">Reports</Link>{" · "}
                <Link href="/staff" className="underline">Manage staff</Link>{" · "}
                <Link href="/activity" className="underline">Activity log</Link>{" · "}
                <Link href="/prices?branch=standard" className="underline">Standard prices</Link>
              </p>
            </>
          )}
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

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Suspense fallback={<p>Loading…</p>}>
        <Home />
      </Suspense>
    </main>
  );
}
