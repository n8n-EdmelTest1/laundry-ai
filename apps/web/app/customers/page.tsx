import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { CustomerForm } from "./forms";

type Search = Promise<{ q?: string | string[] }>;

async function Customers({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const q = String((await searchParams).q ?? "").trim().slice(0, 100);
  const text = q.replace(/[\\%_]/g, "\\$&");
  // 0917... is stored as +63917..., so search without the leading zero
  const digits = q.replace(/\D/g, "").replace(/^0/, "");

  const data = await asUser(user.id, tenantId, async (db) => {
    const may = (await db.query("select app.can_see_customers() as see, app.can_edit_customers() as edit")).rows[0];
    if (!may.see) return null;
    const { rows } = await db.query(
      `select id, name, mobile from customers
       where $1 = '' or name ilike '%' || $1 || '%' or ($2 <> '' and mobile like '%' || $2 || '%')
       order by name limit 50`, [text, digits.length >= 3 ? digits : ""]);
    return { rows, canEdit: may.edit as boolean };
  });
  if (!data) redirect("/");

  return (
    <>
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search name or mobile" aria-label="Search" className="w-full rounded border border-gray-400 bg-transparent p-2" />
        <button className="rounded border border-gray-400 px-4">Search</button>
      </form>
      {data.rows.length === 0 && <p>No customers found.</p>}
      <ul>
        {data.rows.map((c) => (
          <li key={c.id} className="border-b border-gray-500 py-2">
            <Link href={`/customers/${c.id}`} className="underline">{c.name}</Link>
            <span className="opacity-70"> {c.mobile}</span>
          </li>
        ))}
      </ul>
      {data.canEdit && (
        <>
          <h2 className="mt-6 mb-2 font-medium">New customer</h2>
          <CustomerForm />
        </>
      )}
    </>
  );
}

export default function CustomersPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Link href="/" className="underline">Back</Link>
      <h1 className="my-4 text-2xl font-semibold">Customers</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Customers searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
