"use client";

import { useActionState } from "react";
import { addStaff, resetPassword, setStaffStatus } from "./actions";

type Staff = { id: string; name: string; username: string | null; roles: string; status: string };

const field = "rounded border border-gray-400 bg-transparent p-2";
const button = "rounded border border-gray-400 px-3 py-2 disabled:opacity-50";

export function StaffRow({ staff }: { staff: Staff }) {
  const [statusMessage, toggle, toggling] = useActionState(setStaffStatus, "");
  const [resetMessage, reset, resetting] = useActionState(resetPassword, "");
  const active = staff.status === "active";

  return (
    <li className="border-b border-gray-500 py-3">
      <p className="font-medium">{staff.name}{active ? "" : " (disabled)"}</p>
      <p className="text-sm opacity-70">{staff.username ?? "email account"} · {staff.roles}</p>
      {staff.username && (
        <div className="mt-2 flex gap-2">
          <form action={toggle}>
            <input type="hidden" name="id" value={staff.id} />
            <input type="hidden" name="status" value={active ? "disabled" : "active"} />
            <button disabled={toggling} className={button}>{active ? "Disable" : "Enable"}</button>
          </form>
          <form action={reset}>
            <input type="hidden" name="id" value={staff.id} />
            <button disabled={resetting} className={button}>Reset password</button>
          </form>
        </div>
      )}
      <p role="status" className="whitespace-pre-wrap">{statusMessage || resetMessage}</p>
    </li>
  );
}

export function AddStaff({ roles, branches }: {
  roles: { key: string; name: string }[];
  branches: { id: string; name: string }[];
}) {
  const [message, action, pending] = useActionState(addStaff, "");

  return (
    <form action={action} className="mt-6 flex flex-col gap-2">
      <h2 className="font-medium">Add staff</h2>
      <input name="name" placeholder="Full name" aria-label="Full name" required maxLength={80} className={field} />
      <input name="username" placeholder="Username (e.g. cw.juan)" aria-label="Username" required maxLength={30} autoCapitalize="none" className={field} />
      <select name="role" aria-label="Role" required defaultValue="" className={`${field} text-gray-500`}>
        <option value="" disabled>Choose a role</option>
        {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
      </select>
      <select name="branch" aria-label="Branch" className={`${field} text-gray-500`}>
        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <button disabled={pending} className={button}>Create account</button>
      <p role="status" className="whitespace-pre-wrap">{message}</p>
    </form>
  );
}
