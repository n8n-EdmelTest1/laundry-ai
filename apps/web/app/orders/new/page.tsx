import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { NewOrder, type Item } from "../forms";

type Search = Promise<{ branch?: string | string[] }>;

async function Form({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const wanted = String((await searchParams).branch ?? "");

  const data = await asUser(user.id, tenantId, async (db) => {
    const branch = (await db.query(
      "select id, name from branches where id::text = $1 and active and app.can_take_orders(id)", [wanted])).rows[0];
    if (!branch) return null;
    return {
      branch,
      customers: (await db.query(
        `select id, name || coalesce(' · ' || mobile, '') as label from customers
         where branch_id = $1 order by name limit 500`, [branch.id])).rows,
      items: (await db.query(`select * from (
          select distinct on (name) id, name, category, unit, price, max_kg, starts_at, active
          from price_items where branch_id is null or branch_id = $1
          order by name, branch_id nulls last) x
        where active order by category = 'extra', name`, [branch.id])).rows as Item[],
    };
  });
  if (!data) redirect("/orders");

  return (
    <>
      <p className="mb-2">
        <Link href={`/orders?branch=${data.branch.id}`} className="underline">Orders of {data.branch.name}</Link>
      </p>
      <p className="mb-4"><Link href={`/customers?branch=${data.branch.id}`} className="underline">Add a new customer first</Link></p>
      <NewOrder key={data.branch.id} branch={data.branch.id} customers={data.customers} items={data.items} />
    </>
  );
}

export default function NewOrderPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <h1 className="my-4 text-2xl font-semibold">New order</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
