import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { duration, statusColor, statusLabel } from "./labels";

type Search = Promise<{ all?: string | string[]; ticket?: string | string[]; branch?: string | string[] }>;

async function Orders({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const params = await searchParams;
  const wanted = String(params.branch ?? "");
  const ticket = String(params.ticket ?? "").trim().toUpperCase().slice(0, 20);
  // Staff may type the full ticket (CW1-00001) or only its number (1).
  const exact = /^\d{1,5}$/.test(ticket) ? "%-" + ticket.padStart(5, "0") : ticket.replace(/[\\%_]/g, "\\$&");

  const data = await asUser(user.id, tenantId, async (db) => {
    const branches = (await db.query(
      "select id, name, app.can_take_orders(id) as takes from branches where app.can_see_orders(id) order by code")).rows;
    const branch = branches.find((b) => b.id === wanted) ?? (branches.length === 1 ? branches[0] : undefined);
    if (!branch) return null;
    const orders = (await db.query(`select o.id, o.order_no, o.status, o.total, c.name as customer, (o.total - app.paid(o.id))::numeric(12,2) as balance,
        to_char(o.created_at at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM') as at, floor(extract(epoch from coalesce(o.completed_at, now()) - o.created_at) / 3600)::int as hours
      from orders o left join customers c on c.id = o.customer_id
      where o.branch_id = $2
        and ($1 = '' or o.order_no like $1)
      order by o.created_at desc limit 100`, [exact, branch.id])).rows;
    return { branch, orders };
  });
  if (!data) redirect("/");
  if (ticket && data.orders.length === 1) redirect(`/orders/${data.orders[0].id}`);

  return (
    <>
      <p className="mb-4">
        <Link href={`/branch/${data.branch.id}`} className="underline">{data.branch.name}</Link>
      </p>
      {data.branch.takes && (
        <p className="mb-4">
          <Link href={`/orders/new?branch=${data.branch.id}`} className="rounded bg-blue-600 px-3 py-2 text-white">New order</Link>
        </p>
      )}
      <form className="mb-4 flex gap-2">
        <input type="hidden" name="branch" value={data.branch.id} />
        <input key={ticket} name="ticket" defaultValue={ticket} placeholder="Ticket number" aria-label="Ticket number"
          autoCapitalize="characters" className="w-full rounded border border-gray-400 bg-transparent p-2" />
        <button className="rounded border border-gray-400 px-4">Find</button>
      </form>
      {data.orders.length === 0 && <p>{ticket ? "No order with that ticket number." : "No orders."}</p>}
      <ul>
        {data.orders.map((o) => (
          <li key={o.id} className={`mb-2 border-l-4 py-1 pl-3 ${statusColor(o.status)}`}>
            <Link href={`/orders/${o.id}`} className="underline">{o.order_no}</Link> {o.customer}
            <p className="text-sm opacity-70">{statusLabel[o.status]} · ₱{o.total}{o.status !== "cancelled" && Number(o.balance) > 0 ? ` (unpaid ₱${o.balance})` : ""} · {o.at} · {o.status === "claimed" ? "done in " : ""}{duration(o.hours)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <h1 className="my-4 text-2xl font-semibold">Orders</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
