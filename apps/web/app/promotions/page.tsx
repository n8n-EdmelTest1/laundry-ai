import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { smsReady } from "@/lib/sms";
import { TextAll } from "./forms";

type Search = Promise<{ branch?: string | string[] }>;

async function Promotion({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const wanted = String((await searchParams).branch ?? "");

  const data = await asUser(user.id, tenantId, async (db) => {
    const branch = (await db.query(`select b.id, b.name, b.phone, o.name as shop
      from branches b join organizations o on o.id = b.tenant_id
      where b.id::text = $1 and app.can_promote(b.id)`,
      [wanted])).rows[0];
    if (!branch) return null;
    const { rows } = await db.query(
      "select id, name, mobile, promo_ok from customers where branch_id = $1 and mobile is not null and not no_promo order by name",
      [branch.id]);
    const sends = (await db.query(`select id, message, recipients, status,
        to_char(created_at at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM') as at
      from sms_campaigns where branch_id = $1 order by created_at desc limit 10`, [branch.id])).rows;
    return { branch, rows, sends };
  });
  if (!data) redirect("/customers");
  const { branch, rows, sends } = data;

  return (
    <>
      <p><Link href={`/branch/${branch.id}`} className="underline">{branch.name}</Link></p>
      <TextAll key={branch.id} branch={branch.id} ready={smsReady()}
        numbers={rows.map((r) => r.mobile.replace("+63", "0"))} agreed={rows.filter((r) => r.promo_ok).length}
        starter={`${branch.shop}: [your promo here]`} />
      {sends.length > 0 && (
        <>
          <h2 className="font-medium">Recent sends</h2>
          <ul className="mb-4 text-sm">
            {sends.map((s) => <li key={s.id}>{s.at}: {s.recipients} texts, {s.status}. {s.message}</li>)}
          </ul>
        </>
      )}
      <h2 className="font-medium">Customers on the list</h2>
      {rows.length === 0 && <p>No customers yet.</p>}
      <ul>
        {rows.map((r) => (
          <li key={r.id} className="border-b border-gray-500 py-2">
            <Link href={`/customers/${r.id}`} className="underline">{r.name}</Link> {r.mobile}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function PromotionsPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <h1 className="my-4 text-2xl font-semibold">Promotion list</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Promotion searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
