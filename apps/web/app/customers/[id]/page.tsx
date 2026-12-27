import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { AddressForm, CustomerForm } from "../forms";

async function Customer({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const data = await asUser(user.id, tenantId, async (db) => ({
    customer: (await db.query(`select c.id, c.name, coalesce(c.mobile, '') as mobile, c.notes, c.promo_ok, c.no_promo, c.branch_id, b.name as branch, c.added_by,
      to_char(c.created_at at time zone 'Asia/Manila', 'Mon DD, YYYY HH12:MI AM') as added_at,
      app.can_edit_customers(c.branch_id) as editable
      from customers c left join branches b on b.id = c.branch_id where c.id = $1`, [id])).rows[0],
    addresses: (await db.query("select id, label, address from customer_addresses where customer_id = $1 order by created_at", [id])).rows,
    orders: (await db.query("select id, order_no, total from orders where customer_id = $1 order by created_at desc limit 20", [id])).rows,
  }));
  const { customer, addresses, orders } = data;
  if (!customer) notFound();
  const canEdit = customer.editable as boolean;

  return (
    <>
      <h1 className="mt-4 text-2xl font-semibold">{customer.name}</h1>
      <p className="text-sm">
        <Link href={`/customers?branch=${customer.branch_id}`} className="underline">Customers of {customer.branch}</Link>
      </p>
      {customer.mobile && (
        <p className="my-3 flex gap-2">
          <a className="rounded border border-gray-400 px-3 py-2" href={`tel:${customer.mobile}`}>Call</a>
          <a className="rounded border border-gray-400 px-3 py-2" href={`sms:${customer.mobile}`}>Text</a>
        </p>
      )}
      {canEdit ? <CustomerForm key={customer.id} customer={customer} /> : (
        <>
          <p>{customer.mobile}</p>
          <p className="whitespace-pre-wrap">{customer.notes}</p>
        </>
      )}
      <p className="text-sm opacity-70">Added {customer.added_at}{customer.added_by ? ` by ${customer.added_by}` : ""}</p>
      <h2 className="mt-6 mb-2 font-medium">Orders</h2>
      {orders.length === 0 && <p className="opacity-70">No orders yet.</p>}
      <ul>
        {orders.map((o) => (
          <li key={o.id}><Link href={`/orders/${o.id}`} className="underline">{o.order_no}</Link> ₱{o.total}</li>
        ))}
      </ul>
      <h2 className="mt-6 mb-2 font-medium">Addresses</h2>
      <ul className="mb-3">
        {addresses.map((a) => <li key={a.id}>{a.label}: {a.address}</li>)}
      </ul>
      {addresses.length === 0 && <p className="mb-3 opacity-70">No address yet.</p>}
      {canEdit && <AddressForm customerId={customer.id} />}
    </>
  );
}

export default function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Suspense fallback={<p>Loading…</p>}>
        <Customer params={params} />
      </Suspense>
    </main>
  );
}
