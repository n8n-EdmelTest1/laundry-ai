import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { statusLabel } from "./labels";

type Search = Promise<{ all?: string | string[]; ticket?: string | string[] }>;

async function Orders({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const params = await searchParams;
  const all = params.all === "1";
  const ticket = String(params.ticket ?? "").trim().toUpperCase().slice(0, 20);
  // Staff may type the full ticket (CW1-00001) or only its number (1).
  const exact = /^\d{1,5}$/.test(ticket) ? "%-" + ticket.padStart(5, "0") : ticket.replace(/[\\%_]/g, "\\$&");

  const data = await asUser(user.id, tenantId, async (db) => ({
    branches: (await db.query(
      "select id, name from branches where active and app.can_take_orders(id) order by code")).rows,
    orders: (await db.query(`select o.id, o.order_no, o.status, o.total, c.name as customer, b.name as branch
      from orders o join branches b on b.id = o.branch_id left join customers c on c.id = o.customer_id
      where case when $2 = '' then $1 or o.status not in ('claimed','cancelled')
                 else o.order_no like $2 end
      order by o.created_at desc limit 100`, [all, exact])).rows,
  }));
  if (ticket && data.orders.length === 1) redirect(`/orders/${data.orders[0].id}`);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {data.branches.map((b) => (
          <Link key={b.id} href={`/orders/new?branch=${b.id}`} className="rounded bg-blue-600 px-3 py-2 text-white">
            New order: {b.name}
          </Link>
        ))}
      </div>
      <form className="mb-4 flex gap-2">
        <input key={ticket} name="ticket" defaultValue={ticket} placeholder="Ticket number" aria-label="Ticket number"
          autoCapitalize="characters" className="w-full rounded border border-gray-400 bg-transparent p-2" />
        <button className="rounded border border-gray-400 px-4">Find</button>
      </form>
      <p className="mb-2">
        <Link href={all ? "/orders" : "/orders?all=1"} className="underline">
          {all ? "Show open orders only" : "Include claimed and cancelled"}
        </Link>
      </p>
      {data.orders.length === 0 && <p>{ticket ? "No order with that ticket number." : "No orders."}</p>}
      <ul>
        {data.orders.map((o) => (
          <li key={o.id} className="border-b border-gray-500 py-2">
            <Link href={`/orders/${o.id}`} className="underline">{o.order_no}</Link> {o.customer}
            <p className="text-sm opacity-70">{statusLabel[o.status]} · ₱{o.total} · {o.branch}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Link href="/" className="underline">Back</Link>
      <h1 className="my-4 text-2xl font-semibold">Orders</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
