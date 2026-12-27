import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { statusLabel } from "../orders/labels";
import { DatePicker } from "./date-picker";

type Search = Promise<{ branch?: string; period?: string; date?: string }>;
const periods: Record<string, string> = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };
const local = (column: string) => `(${column} at time zone 'Asia/Manila')`;

async function Report({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const params = await searchParams;
  const period = params.period && periods[params.period] ? params.period : "day";
  const date = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|1\d|2[0-8])$|^20\d\d-(0[13-9]|1[0-2])-(29|30)$|^20\d\d-(0[13578]|1[02])-31$/
    .test(params.date ?? "") ? params.date! : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const wanted = params.branch ?? "";

  const data = await asUser(user.id, tenantId, async (db) => {
    const admin = (await db.query("select app.is_admin() as ok")).rows[0].ok as boolean;
    const branch = (await db.query("select id, name from branches where id::text = $1 and app.can_promote(id)", [wanted])).rows[0];
    if (!branch && !(admin && wanted === "")) return null;
    // $1 period, $2 date, $3 branch or null for all
    const args = [period, date, branch?.id ?? null];
    const range = (column: string) => `${local(column)} >= date_trunc($1, $2::date::timestamp)
      and ${local(column)} < date_trunc($1, $2::date::timestamp) + ('1 ' || $1)::interval
      and ($3::uuid is null or branch_id = $3)`;
    const one = async (sql: string) => (await db.query(sql, args)).rows[0];
    const orders = (await db.query(`select o.id, o.order_no, o.status, c.name, o.total, app.paid(o.id) as paid,
        (select string_agg(distinct p.method, ', ') from payments p where p.order_id = o.id and p.amount > 0
           and not exists (select 1 from payments v where v.voids = p.id)) as methods
      from (select * from orders where ${range("created_at")}) o
      left join customers c on c.id = o.customer_id
      order by o.created_at desc limit 500`, args)).rows;
    return {
      orders,
      name: (branch?.name ?? "All branches") as string,
      received: await one(`select count(*)::int as n, coalesce(sum(total), 0)::numeric(14,2) as value
        from orders where status <> 'cancelled' and ${range("created_at")}`),
      done: await one(`select count(*)::int as n, coalesce(sum(total), 0)::numeric(14,2) as value
        from orders where status = 'claimed' and ${range("completed_at")}`),
      methods: (await db.query(`select method, sum(amount) as total from payments
        where ${range("created_at")} group by method order by method`, args)).rows,
      collected: (await one(`select coalesce(sum(amount), 0)::numeric(14,2) as total from payments where ${range("created_at")}`)).total as string,
      rows: (await db.query(`select to_char(${local("created_at")}, case when $1 = 'year' then 'Mon YYYY' else 'Mon DD' end) as label,
          sum(amount) as total from payments where ${range("created_at")}
        group by 1 order by min(created_at)`, args)).rows,
      unpaid: (await db.query(`select count(*)::int as n, coalesce(sum(total - app.paid(id)), 0)::numeric(14,2) as value
        from orders where status <> 'cancelled' and app.paid(id) < total and ($1::uuid is null or branch_id = $1)`,
        [branch?.id ?? null])).rows[0],
    };
  });
  if (!data) redirect("/");

  // The date one day, week, month or year before or after the one shown.
  const step = (by: number) => {
    const [y, m, d] = date.split("-").map(Number);
    const next = period === "year" ? Date.UTC(y + by, 0, 1)
      : period === "month" ? Date.UTC(y, m - 1 + by, 1)
      : Date.UTC(y, m - 1, d + by * (period === "week" ? 7 : 1));
    const value = new Date(next).toISOString().slice(0, 10);
    return `/reports?${new URLSearchParams({ branch: wanted, period, date: value })}`;
  };
  const arrow = "rounded border border-gray-400 px-4 py-2";

  return (
    <>
      <p className="mb-3"><Link href={wanted ? `/branch/${wanted}` : "/"} className="underline">{data.name}</Link></p>
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="branch" value={wanted} />
        <input type="hidden" name="date" value={date} />
        <div className="flex w-full gap-2">
          <Link href={step(-1)} aria-label="Previous" className={arrow}>‹ Previous</Link>
          <DatePicker date={date} period={period} branch={wanted} />
          <Link href={step(1)} aria-label="Next" className={arrow}>Next ›</Link>
        </div>
        {Object.entries(periods).map(([key, label]) => (
          <button key={key} name="period" value={key}
            className={`rounded border px-3 py-2 ${key === period ? "border-blue-500 font-semibold" : "border-gray-500"}`}>{label}</button>
        ))}
      </form>
      <h2 className="font-medium">Money collected</h2>
      <p className="text-3xl font-semibold">₱{data.collected}</p>
      <ul className="mb-4">{data.methods.map((m) => <li key={m.method}>{m.method}: ₱{m.total}</li>)}</ul>
      <p>Orders received: {data.received.n} (₱{data.received.value})</p>
      <p>Sales, orders picked up or delivered: {data.done.n} (₱{data.done.value})</p>
      <p className="text-red-500">Unpaid right now: {data.unpaid.n} orders (₱{data.unpaid.value})</p>
      <h2 className="mt-4 font-medium">Orders received in this period</h2>
      {data.orders.length === 0 ? <p>No orders.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>{["Name", "Order number", "Status", "Payment"].map((h) => <th key={h} className="border border-gray-500 p-2">{h}</th>)}</tr>
            </thead>
            <tbody>
              {data.orders.map((o) => {
                const unpaid = o.status !== "cancelled" && Number(o.paid) < Number(o.total);
                return (
                  <tr key={o.id}>
                    <td className="border border-gray-500 p-2">{o.name}</td>
                    <td className="border border-gray-500 p-2"><Link href={`/orders/${o.id}`} className="underline">{o.order_no}</Link></td>
                    <td className={`border border-gray-500 p-2 ${o.status === "claimed" ? "text-green-500" : o.status === "cancelled" ? "" : "text-red-500"}`}>{statusLabel[o.status]}</td>
                    <td className={`border border-gray-500 p-2 ${unpaid ? "text-red-500" : ""}`}>
                      {o.status === "cancelled" ? "-" : unpaid
                        ? `Collect ₱${(Number(o.total) - Number(o.paid)).toFixed(2)}`
                        : `Paid ₱${o.total} (${o.methods ?? "-"})`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <h2 className="mt-4 font-medium">{period === "year" ? "Payments by month" : "Payments by day"}</h2>
      {data.rows.length === 0 && <p>No payments in this period.</p>}
      <ul>
        {data.rows.map((r) => (
          <li key={r.label} className="flex justify-between border-b border-gray-500 py-1"><span>{r.label}</span><span>₱{r.total}</span></li>
        ))}
      </ul>
      <dl className="mt-1 border-t-2 border-gray-400 pt-2 text-lg font-semibold">
        <div className="flex justify-between text-red-500"><dt>Total to be collected</dt><dd>₱{data.unpaid.value}</dd></div>
        <div className="flex justify-between text-green-500"><dt>Total collected</dt><dd>₱{data.collected}</dd></div>
      </dl>
    </>
  );
}

export default function ReportsPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <h1 className="my-4 text-2xl font-semibold">Reports</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Report searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
