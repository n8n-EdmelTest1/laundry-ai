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
    const branch: string | undefined =
      (branches.find((b) => b.id === wanted) ?? (branches.length === 1 ? branches[0] : undefined))?.id;
    if (!branch) return null;
    const canEdit = (await db.query("select app.can_edit_customers($1) as ok", [branch])).rows[0].ok as boolean;
    const { rows } = await db.query(
      `select id, name, mobile, promo_ok, added_by from customers
       where branch_id = $3
         and ($1 = '' or name ilike '%' || $1 || '%' or ($2 <> '' and mobile like '%' || $2 || '%'))
       order by name limit 100`, [text, digits.length >= 3 ? digits : "", branch]);
    const canPromote = (await db.query(
      "select app.role_at($1, array['owner','org_admin','franchise_admin','branch_manager']) as ok", [branch])).rows[0].ok as boolean;
    const name = branches.find((b) => b.id === branch)!.name as string;
    return { rows, canEdit, canPromote, branch, name };
  });
  if (!data) redirect("/");

  return (
    <>
      <p className="mb-4">
        <Link href={`/branch/${data.branch}`} className="underline">{data.name}</Link>
      </p>
      <form key={data.branch} className="mb-4 flex gap-2">
        <input type="hidden" name="branch" value={data.branch} />
        <input name="q" defaultValue={q} placeholder="Search name or mobile" aria-label="Search" className="w-full rounded border border-gray-400 bg-transparent p-2" />
        <button className="rounded border border-gray-400 px-4">Search</button>
      </form>
      {data.canPromote && (
        <p className="mb-3"><Link href={`/promotions?branch=${data.branch}`} className="underline">Promotion list for this branch</Link></p>
      )}
      {data.rows.length === 0 && <p>No customers found.</p>}
      <ul>
        {data.rows.map((c) => (
          <li key={c.id} className="border-b border-gray-500 py-2">
            <Link href={`/customers/${c.id}`} className="underline">{c.name}</Link>
            <span className="opacity-70"> {c.mobile ?? "No number: open and add one"}{c.promo_ok ? " · promos OK" : ""}{c.added_by ? ` · added by ${c.added_by}` : ""}</span>
            {c.mobile && (
              <span className="ml-2">
                <a className="underline" href={`tel:${c.mobile}`}>Call</a>{" · "}
                <a className="underline" href={`sms:${c.mobile}`}>Text</a>
              </span>
            )}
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
      <h1 className="my-4 text-2xl font-semibold">Customers</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Customers searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
