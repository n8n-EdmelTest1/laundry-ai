import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { ApproveBooking, BookingForm, CancelBooking, FeeForm } from "./forms";

type Search = Promise<{ branch?: string }>;

async function Bookings({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const wanted = (await searchParams).branch ?? "";

  const data = await asUser(user.id, tenantId, async (db) => {
    const branch = (await db.query(`select b.id, b.name, b.delivery_fee, b.free_promo, o.name as shop, app.is_admin() as admin
      from branches b join organizations o on o.id = b.tenant_id
      where b.id::text = $1 and app.can_take_orders(b.id)`, [wanted])).rows[0];
    if (!branch) return null;
    const rows = (await db.query(`select k.id, k.status, k.address, k.est_kg, k.wanted_at, k.fee, k.fee_reason,
        k.order_id, k.booked_by, c.name, c.mobile,
        to_char(k.created_at at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM') as at
      from bookings k left join customers c on c.id = k.customer_id
      where k.branch_id = $1 order by array_position(array['requested','booked','collected','cancelled'], k.status), k.created_at desc limit 50`, [branch.id])).rows;
    return { branch, rows };
  });
  if (!data) redirect("/");
  const { branch, rows } = data;

  return (
    <>
      <p className="mb-3"><Link href={`/branch/${branch.id}`} className="underline">{branch.name}</Link></p>
      <p className="mb-3 text-sm">
        {branch.free_promo ? "Promo: pickup and delivery are free." : `First pickup free, then ₱${branch.delivery_fee}.`}
      </p>
      <BookingForm key={branch.id} branch={branch.id} fee={branch.delivery_fee}
        questions={`Hi! This is ${branch.shop} (${branch.name}). To book your pickup, please reply with: 1) Name 2) About how many kg 3) Pickup address 4) Preferred date and time.`} />
      {branch.admin && (
        <details className="mt-4">
          <summary className="cursor-pointer underline">Fee and promo settings</summary>
          <FeeForm branch={branch.id} fee={branch.delivery_fee} promo={branch.free_promo} />
        </details>
      )}
      <h2 className="mt-6 font-medium">Bookings</h2>
      {rows.length === 0 && <p>No bookings yet.</p>}
      <ul>
        {rows.map((r) => (
          <li key={r.id} className={`mb-3 border-l-4 pl-3 ${r.status === "collected" ? "border-green-500" : r.status === "cancelled" ? "border-gray-500" : "border-red-500"}`}>
            <p className="font-medium">{r.name} {r.mobile}</p>
            <p>{r.address}</p>
            <p className="text-sm opacity-70">
              {r.status} · {r.est_kg ? `about ${Number(r.est_kg)} kg · ` : ""}{r.wanted_at} · ₱{r.fee} {r.fee_reason} · {r.booked_by}, {r.at}
            </p>
            {r.order_id && <Link href={`/orders/${r.order_id}`} className="underline">Open order</Link>}
            {r.status === "requested" && (
              <div className="mt-1 flex flex-wrap gap-2">
                <ApproveBooking id={r.id} />
                {branch.admin && <CancelBooking id={r.id} />}
              </div>
            )}
            {r.status === "booked" && (
              <div className="mt-1 flex flex-wrap gap-2">
                <a className="rounded border border-gray-400 px-3 py-2" href={`sms:${r.mobile}?body=${encodeURIComponent(
                  `Hi ${r.name}, your pickup is booked. Address: ${r.address}. ${r.wanted_at} Fee: ${Number(r.fee) > 0 ? `₱${r.fee}` : "free"}.`)}`}>Text confirmation</a>
                <Link className="rounded bg-blue-600 px-3 py-2 text-white" href={`/orders/new?branch=${branch.id}&booking=${r.id}`}>Collected: create order</Link>
                {branch.admin && <CancelBooking id={r.id} />}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function BookingsPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <h1 className="my-4 text-2xl font-semibold">Pickup bookings</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Bookings searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
