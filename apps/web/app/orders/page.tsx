import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { duration, statusColor, statusLabel } from "./labels";

// An order still not delivered after this many days is marked late.
const LATE_DAYS = 2;
const manila = (column: string) => `(${column} at time zone 'Asia/Manila')::date`;

type Search = Promise<{ all?: string | string[]; ticket?: string | string[]; branch?: string | string[]; day?: string | string[] }>;

async function Orders({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const params = await searchParams;
  const wanted = String(params.branch ?? "");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(params.day)) ? String(params.day) : "";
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
        and ($3 = '' or ${manila("o.created_at")}::text = $3)
      order by o.created_at desc limit 100`, [exact, branch.id, day])).rows;
    // One row per date received. Dates with undelivered orders are never cut off.
    const days = (await db.query(`select * from (
        select d::text as day, to_char(d, 'Mon DD, YYYY') as label, count(*)::int as total,
          count(*) filter (where status = 'claimed')::int as delivered,
          count(*) filter (where status <> 'claimed')::int as waiting,
          (${manila("now()")} - d)::int as age,
          round(avg(extract(epoch from completed_at - created_at) / 86400) filter (where status = 'claimed'), 1) as average,
          row_number() over (order by d desc) as recent
        from (select *, ${manila("created_at")} as d from orders where branch_id = $1 and status <> 'cancelled') o
        group by d) x
      where waiting > 0 or recent <= 14 order by day desc`, [branch.id])).rows;
    return { branch, orders, days };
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
      {!ticket && data.days.length > 0 && (
        <section className="mb-6">
          <h2 className="font-medium">Orders by date received</h2>
          <p className="mb-2 text-sm text-red-500">
            Late (over {LATE_DAYS} days, not delivered):{" "}
            {data.days.filter((d) => d.age > LATE_DAYS).reduce((sum, d) => sum + d.waiting, 0)} orders
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>{["Date", "Orders", "Delivered", "Not delivered", "Time"].map((h) => <th key={h} className="border border-gray-500 p-2">{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d.day} className={d.waiting > 0 && d.age > LATE_DAYS ? "bg-red-500/20" : ""}>
                    <td className="border border-gray-500 p-2">
                      <Link href={`/orders?branch=${data.branch.id}&day=${d.day}`} className="underline">{d.label}</Link>
                    </td>
                    <td className="border border-gray-500 p-2">{d.total}</td>
                    <td className="border border-gray-500 p-2 text-green-500">{d.delivered}</td>
                    <td className="border border-gray-500 p-2 text-red-500">{d.waiting}</td>
                    <td className="border border-gray-500 p-2">
                      {d.waiting > 0 ? `waiting ${d.age} day${d.age === 1 ? "" : "s"}` : `avg ${d.average} days`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {day && <p className="mt-3"><Link href={`/orders?branch=${data.branch.id}`} className="underline">Show all dates</Link></p>}
        </section>
      )}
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
