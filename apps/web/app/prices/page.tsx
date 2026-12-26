import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { AddPrice, PriceRow, type Item } from "./forms";

const categories: [string, string][] = [
  ["full_service", "Full service"], ["self_service", "Wash, dry, fold"],
  ["comforter", "Comforters"], ["special", "Special care"], ["extra", "Extras"],
];
const units: Record<string, string> = { per_load: "load", per_piece: "piece", per_kilo: "kilo" };

async function Prices() {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");

  const data = await asUser(user.id, tenantId, async (db) => ({
    isAdmin: (await db.query("select app.is_admin() as ok")).rows[0].ok as boolean,
    items: (await db.query(`select p.id, p.name, p.category, p.unit, p.price, p.max_kg,
        p.starts_at, p.active, b.code as branch
      from price_items p left join branches b on b.id = p.branch_id
      order by p.name, b.code nulls first`)).rows as (Item & { category: string })[],
    branches: (await db.query("select id, name from branches where active order by code")).rows,
  }));

  return (
    <>
      {data.items.length === 0 && <p>No prices yet.</p>}
      {categories.map(([key, label]) => {
        const items = data.items.filter((i) => i.category === key && (data.isAdmin || i.active));
        if (items.length === 0) return null;
        return (
          <section key={key} className="mb-6">
            <h2 className="font-medium">{label}</h2>
            <ul>
              {items.map((i) => data.isAdmin ? <PriceRow key={i.id} item={i} /> : (
                <li key={i.id} className="border-b border-gray-500 py-2">
                  {i.name}{i.branch ? ` (${i.branch} only)` : ""}: {i.starts_at ? "from " : ""}₱{i.price} per {units[i.unit]}
                  {i.max_kg ? `, up to ${Number(i.max_kg)} kg` : ""}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {data.isAdmin && <AddPrice categories={categories} branches={data.branches} />}
    </>
  );
}

export default function PricesPage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Link href="/" className="underline">Back</Link>
      <h1 className="my-4 text-2xl font-semibold">Price list</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Prices />
      </Suspense>
    </main>
  );
}
