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

type Search = Promise<{ branch?: string | string[] }>;

async function Prices({ searchParams }: { searchParams: Search }) {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");
  const wanted = String((await searchParams).branch ?? "");

  const data = await asUser(user.id, tenantId, async (db) => {
    const isAdmin = (await db.query("select app.is_admin() as ok")).rows[0].ok as boolean;
    const branches = (await db.query("select id, code, name from branches where active order by code")).rows;
    // Only branches this person can see are accepted. Staff always view one branch.
    const branch: string = branches.find((b) => b.id === wanted)?.id ?? (isAdmin ? "" : branches[0]?.id ?? "");
    const canEdit = (await db.query("select app.can_edit_price($1) as ok", [branch || null])).rows[0].ok as boolean;
    // The branch's own row wins over the standard row of the same name.
    const items = (await db.query(`select * from (
        select distinct on (p.name) p.id, p.name, p.category, p.unit, p.price, p.max_kg,
          p.starts_at, p.active, p.branch_id is not null as own, s.price as standard
        from price_items p
        left join price_items s on s.name = p.name and s.branch_id is null
        where p.branch_id is null or p.branch_id = $1
        order by p.name, p.branch_id nulls last) x
      order by name`, [branch || null])).rows as Item[];
    return { isAdmin, branches, branch, canEdit, items };
  });

  const tab = (id: string, label: string) => (
    <Link key={id} href={id ? `/prices?branch=${id}` : "/prices"}
      className={`rounded border px-3 py-1 ${data.branch === id ? "border-blue-500 font-medium" : "border-gray-500"}`}>
      {label}
    </Link>
  );

  return (
    <>
      <nav className="mb-4 flex flex-wrap gap-2">
        {data.isAdmin && tab("", "Standard (all branches)")}
        {data.branches.map((b) => tab(b.id, b.name))}
      </nav>
      {data.items.length === 0 && <p>No prices yet.</p>}
      {categories.map(([key, label]) => {
        const items = data.items.filter((i) => i.category === key && (data.canEdit || i.active));
        if (items.length === 0) return null;
        return (
          <section key={key} className="mb-6">
            <h2 className="font-medium">{label}</h2>
            <ul>
              {items.map((i) => data.canEdit
                ? <PriceRow key={`${data.branch}|${i.name}`} item={i} branch={data.branch} />
                : (
                  <li key={i.id} className="border-b border-gray-500 py-2">
                    {i.name}: {i.starts_at ? "from " : ""}₱{i.price} per {units[i.unit]}
                    {i.max_kg ? `, up to ${Number(i.max_kg)} kg` : ""}
                  </li>
                ))}
            </ul>
          </section>
        );
      })}
      {data.canEdit && <AddPrice key={data.branch} categories={categories} branch={data.branch} />}
    </>
  );
}

export default function PricesPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <Link href="/" className="underline">Back</Link>
      <h1 className="my-4 text-2xl font-semibold">Price list</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Prices searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
