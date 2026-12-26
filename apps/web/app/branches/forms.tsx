"use client";

import { useActionState } from "react";
import { saveBranch, setBranchActive } from "./actions";

type Branch = { id: string; code: string; name: string; phone: string; active: boolean };

const field = "rounded border border-gray-400 bg-transparent p-2";
const button = "rounded border border-gray-400 px-3 py-2 disabled:opacity-50";

export function BranchRow({ branch }: { branch: Branch }) {
  const [message, save, saving] = useActionState(saveBranch, "");
  const [toggleMessage, toggle, toggling] = useActionState(setBranchActive, "");

  return (
    <li className="border-b border-gray-500 py-3">
      <p className="font-medium">{branch.code}{branch.active ? "" : " (inactive)"}</p>
      <div className="flex flex-wrap gap-2">
        <form action={save} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={branch.id} />
          <input key={branch.name} name="name" defaultValue={branch.name} maxLength={80} required
            aria-label={`Name of ${branch.code}`} className={field} />
          <input key={`p${branch.phone}`} name="phone" defaultValue={branch.phone} maxLength={30} inputMode="tel"
            placeholder="Contact number" aria-label={`Contact number of ${branch.code}`} className={field} />
          <button disabled={saving} className={button}>Save</button>
        </form>
        <form action={toggle}>
          <input type="hidden" name="id" value={branch.id} />
          <input type="hidden" name="active" value={String(!branch.active)} />
          <button disabled={toggling} className={button}>{branch.active ? "Deactivate" : "Reactivate"}</button>
        </form>
      </div>
      <p role="status">{message || toggleMessage}</p>
    </li>
  );
}

export function AddBranch() {
  const [message, action, pending] = useActionState(saveBranch, "");

  return (
    <form action={action} className="mt-6 flex flex-wrap gap-2">
      <input name="code" placeholder="Code (e.g. CW3)" aria-label="Branch code" required maxLength={8} className={field} />
      <input name="name" placeholder="Branch name" aria-label="Branch name" required maxLength={80} className={field} />
      <button disabled={pending} className={button}>Add branch</button>
      <p role="status" className="w-full">{message}</p>
    </form>
  );
}
