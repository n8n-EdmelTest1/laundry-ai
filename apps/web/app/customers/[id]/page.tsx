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
    customer: (await db.query("select id, name, coalesce(mobile, '') as mobile, notes from customers where id = $1", [id])).rows[0],
    addresses: (await db.query("select id, label, address from customer_addresses where customer_id = $1 order by created_at", [id])).rows,
    canEdit: (await db.query("select app.can_edit_customers() as ok")).rows[0].ok as boolean,
  }));
  const { customer, addresses, canEdit } = data;
  if (!customer) notFound();

  return (
    <>
      <h1 className="my-4 text-2xl font-semibold">{customer.name}</h1>
      {canEdit ? <CustomerForm key={customer.id} customer={customer} /> : (
        <>
          <p>{customer.mobile}</p>
          <p className="whitespace-pre-wrap">{customer.notes}</p>
        </>
      )}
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
      <Link href="/customers" className="underline">Back to customers</Link>
      <Suspense fallback={<p>Loading…</p>}>
        <Customer params={params} />
      </Suspense>
    </main>
  );
}
