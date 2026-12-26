"use client";

import { useActionState } from "react";
import { addAddress, saveCustomer, type CustomerState } from "./actions";

const field = "w-full rounded border border-gray-400 bg-transparent p-2";
const button = "rounded border border-gray-400 px-4 py-2 disabled:opacity-50";

export function CustomerForm({ customer, branch }: {
  branch?: string;
  customer?: { id: string; name: string; mobile: string; notes: string; promo_ok: boolean; no_promo: boolean };
}) {
  const [state, action, pending] = useActionState<CustomerState, FormData>(saveCustomer, { message: "" });
  const shown = state.values ?? customer;

  return (
    <form action={action} className="space-y-2">
      {customer && <input type="hidden" name="id" value={customer.id} />}
      {branch && <input type="hidden" name="branch" value={branch} />}
      <input key={`n${shown?.name}`} name="name" defaultValue={shown?.name} placeholder="Full name" aria-label="Full name" required maxLength={100} className={field} />
      <input key={`m${shown?.mobile}`} name="mobile" defaultValue={shown?.mobile} placeholder="Mobile (09171234567)" aria-label="Mobile" inputMode="tel" required className={field} />
      <textarea key={`t${shown?.notes}`} name="notes" defaultValue={shown?.notes} placeholder="Notes and preferences" aria-label="Notes" maxLength={1000} className={field} />
      <label className="flex gap-2">
        <input key={`p${shown?.promo_ok}`} type="checkbox" name="promo" defaultChecked={shown?.promo_ok} />
        Customer agreed to receive promo texts and calls
      </label>
      {customer && (
        <label className="flex gap-2">
          <input key={`x${shown?.no_promo}`} type="checkbox" name="noPromo" defaultChecked={shown?.no_promo} />
          Do not send promos to this customer
        </label>
      )}
      {state.askToConfirm && (
        <label className="flex gap-2"><input type="checkbox" name="confirm" value="yes" /> This is a different person</label>
      )}
      <button disabled={pending} className={button}>{customer ? "Save changes" : "Add customer"}</button>
      <p role="status">{state.message}</p>
    </form>
  );
}

export function AddressForm({ customerId }: { customerId: string }) {
  const [message, action, pending] = useActionState(addAddress, "");

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="customer" value={customerId} />
      <input name="label" placeholder="Label (Home, Office)" aria-label="Label" maxLength={30} className={field} />
      <input name="address" placeholder="Address" aria-label="Address" required maxLength={300} className={field} />
      <button disabled={pending} className={button}>Add address</button>
      <p role="status">{message}</p>
    </form>
  );
}
