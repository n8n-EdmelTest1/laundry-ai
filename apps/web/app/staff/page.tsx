import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { signOut } from "../login/actions";
import { AddStaff, StaffRow } from "./forms";

async function StaffList() {
  await connection();
  const { user, tenantId } = await requireSession();
  if (!tenantId) redirect("/");

  const data = await asUser(user.id, tenantId, async (db) => {
    if (!(await db.query("select app.is_admin() as ok")).rows[0].ok) return null;
    return {
      limit: (await db.query("select max_staff as n from organizations")).rows[0].n as number,
      used: (await db.query(
        "select count(*)::int as n from memberships where username is not null and status = 'active'")).rows[0].n as number,
      staff: (await db.query(`select m.id, coalesce(m.display_name, 'Unnamed') as name, m.username, m.status,
          string_agg(r.name || coalesce(' at ' || b.name, ''), ', ') as roles
        from memberships m
        join membership_roles mr on mr.membership_id = m.id
        join roles r on r.key = mr.role_key
        left join branches b on b.id = mr.branch_id
        group by m.id order by name`)).rows,
      roles: (await db.query(`select key, name from roles
        where key not in ('owner','org_admin','franchise_admin') order by name`)).rows,
      branches: (await db.query("select id, name from branches where active order by code")).rows,
    };
  });
  if (!data) redirect("/");

  return (
    <>
      <p className="text-sm opacity-70">{data.used} of {data.limit} staff accounts used</p>
      <ul>{data.staff.map((s) => <StaffRow key={s.id} staff={s} />)}</ul>
      <AddStaff roles={data.roles} branches={data.branches} />
    </>
  );
}

export default function StaffPage() {
  return (
    <main className="mx-auto w-full max-w-xl p-6">
      <div className="flex items-center justify-between">
        <Link href="/" className="underline">Back</Link>
        <form action={signOut}>
          <button className="rounded border border-gray-400 px-4 py-2">Sign out</button>
        </form>
      </div>
      <h1 className="my-4 text-2xl font-semibold">Staff</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <StaffList />
      </Suspense>
    </main>
  );
}
