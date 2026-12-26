import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { CustomerForm } from "./forms";

type Search = Promise<{ q?: string | string[]; branch?: string | string[] }>;

async function Customers({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const params = await searchParams;
  const q = String(params.q ?? "").trim().slice(0, 100);
  const wanted = String(params.branch ?? "");
  const text = q.replace(/[\\%_]/g, "\\$&");
  // 0917... is stored as +63917..., so search without the leading zero
  const digits = q.replace(/\D/g, "").replace(/^0/, "");

  const data = await asUser(user.id, tenantId, async (db) => {
    const branches = (await db.query(
      "select id, name from branches where app.can_see_customers(id) order by code")).rows;
    const branch: string | undefined = (branches.find((b) => b.id === wanted) ?? branches[0])?.id;
    if (!branch) return null;
    const canEdit = (await db.query("select app.can_edit_customers($1) as ok", [branch])).rows[0].ok as boolean;
    const { rows } = await db.query(
      `select id, name, mobile from customers
       where branch_id = $3
         and ($1 = '' or name ilike '%' || $1 || '%' or ($2 <> '' and mobile like '%' || $2 || '%'))
       order by name limit 100`, [text, digits.length >= 3 ? digits : "", branch]);
    return { rows, canEdit, branch, branches };
  });
  if (!data) redirect("/");

  return (
    <>
      <nav className="mb-4 flex flex-wrap gap-2">
        {data.branches.map((b) => (
          <Link key={b.id} href={`/customers?branch=${b.id}`}
            className={`rounded border px-3 py-1 ${b.id === data.branch ? "border-blue-500 font-medium" : "border-gray-500"}`}>
            {b.name}
          </Link>
        ))}
      </nav>
      <form key={data.branch} className="mb-4 flex gap-2">
        <input type="hidden" name="branch" value={data.branch} />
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
          <CustomerForm key={data.branch} branch={data.branch} />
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
