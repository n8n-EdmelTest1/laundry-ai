import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { StatusForm } from "../forms";
import { duration, statusColor, statusLabel } from "../labels";
import { TextCustomer } from "./text-customer";
import { Payments } from "./payments";

const when = (column: string) => `to_char(${column} at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM')`;

async function Order({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const { id } = await params;

  const data = await asUser(user.id, tenantId, async (db) => {
    const order = (await db.query(`select o.id, o.order_no, o.status, o.total, o.notes, floor(extract(epoch from coalesce(o.completed_at, now()) - o.created_at) / 3600)::int as hours, o.weight_kg, o.branch_id,
        ${when("o.created_at")} as created, c.name as customer, c.mobile, b.name as branch, b.phone, s.name as shop,
        app.next_statuses(o.status, o.held_from) as next,
        app.can_take_orders(o.branch_id) as takes,
        app.can_take_orders(o.branch_id) as works, app.is_admin() as admin
      from orders o join branches b on b.id = o.branch_id join organizations s on s.id = o.tenant_id
      left join customers c on c.id = o.customer_id where o.id::text = $1`, [id])).rows[0];
    if (!order) return null;
    return {
      balance: (await db.query("select (total - app.paid(id))::numeric(12,2) as b from orders where id = $1", [order.id])).rows[0].b as string,
      payments: (await db.query(`select p.id, p.amount, p.method, p.note, p.received_by, ${when("p.created_at")} as at,
          p.amount > 0 and not exists (select 1 from payments v where v.voids = p.id) as voidable
        from payments p where p.order_id = $1 order by p.created_at`, [order.id])).rows,
      order,
      lines: (await db.query("select id, name, quantity, unit_price, amount from order_lines where order_id = $1 order by name", [id])).rows,
      events: (await db.query(`select id, status, reason, ${when("created_at")} as at from order_events where order_id = $1 order by id`, [id])).rows,
    };
  });
  if (!data) notFound();
  const { order, lines, events, balance, payments } = data;
  const next = order.works
    ? (order.next as string[]).filter((s) => order.admin || s !== "cancelled")
    : [];

  return (
    <>
      <p className="mt-2 print:hidden">
        <Link href={`/orders?branch=${order.branch_id}`} className="underline">Orders of {order.branch}</Link>
      </p>
      <p className="mt-4">{order.shop} · {order.branch}</p>
      <p className="mt-2 text-sm">Ticket number</p>
      <h1 className="text-4xl font-semibold">{order.order_no}</h1>
      <p className={`border-l-4 pl-3 ${statusColor(order.status)}`}>
        {statusLabel[order.status]} · received {order.created} · {order.status === "claimed" ? "done in " : ""}{duration(order.hours)}
      </p>
      <p className="mt-2">{order.customer} {order.mobile}</p>
      {order.weight_kg && <p>Weight: {Number(order.weight_kg)} kg</p>}
      <ul className="my-3 border-t border-gray-500">
        {lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-2 border-b border-gray-500 py-1">
            <span>{Number(l.quantity)} × {l.name} @ ₱{l.unit_price}</span><span>₱{l.amount}</span>
          </li>
        ))}
      </ul>
      <p className="text-xl font-semibold">Total: ₱{order.total}</p>
      <p className="text-sm">This is an order ticket, not an official receipt.</p>
      {order.status !== "cancelled" && (
        <Payments orderId={order.id} balance={balance} canPay={order.takes} admin={order.admin} list={payments} />
      )}
      {order.phone && <p>To follow up, call {order.phone} and give your ticket number.</p>}
      {order.notes && <p className="mt-2 whitespace-pre-wrap">Notes: {order.notes}</p>}
      {next.length > 0 && <StatusForm key={order.status} id={order.id} next={next} />}
      {order.takes && order.mobile && (
        <TextCustomer key={`t${order.status}`} mobile={order.mobile} message={
          `Hi ${order.customer}, your laundry ticket ${order.order_no} at ${order.shop} (${order.branch}) is now: ${statusLabel[order.status]}.`
          + (order.phone ? ` Questions? Call ${order.phone}.` : "")} />
      )}
      {order.takes && !order.mobile && <p className="mt-4 print:hidden">No mobile number saved for this customer.</p>}
      <h2 className="mt-6 font-medium print:hidden">History</h2>
      <ul className="text-sm opacity-70 print:hidden">
        {events.map((e) => <li key={e.id}>{e.at}: {statusLabel[e.status]}{e.reason ? ` (${e.reason})` : ""}</li>)}
      </ul>
      <p className="mt-4 text-sm print:hidden">To print the ticket, press Ctrl + P.</p>
    </>
  );
}

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Suspense fallback={<p>Loading…</p>}>
        <Order params={params} />
      </Suspense>
    </main>
  );
}
