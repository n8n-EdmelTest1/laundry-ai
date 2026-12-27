"use client";

import { useActionState } from "react";
import { pay, voidPayment } from "../actions";

type Payment = { id: string; amount: string; method: string; note: string; received_by: string; at: string; voidable: boolean };
const field = "rounded border border-gray-400 bg-transparent p-2";

export function Payments({ orderId, balance, canPay, admin, list }: {
  orderId: string; balance: string; canPay: boolean; admin: boolean; list: Payment[];
}) {
  const [message, action, pending] = useActionState(pay, "");
  const [voidMessage, voidAction, voiding] = useActionState(voidPayment, "");

  return (
    <section className="mt-4">
      <p className={`text-lg font-semibold ${Number(balance) > 0 ? "text-red-500" : "text-green-500"}`}>
        {Number(balance) > 0 ? `Balance: ₱${balance}` : "Fully paid"}
      </p>
      <ul className="text-sm">
        {list.map((p) => (
          <li key={p.id} className="border-b border-gray-500 py-1">
            {p.at}: ₱{p.amount} {p.method} {p.note} ({p.received_by})
            {admin && p.voidable && (
              <form action={voidAction} className="mt-1 flex gap-2 print:hidden">
                <input type="hidden" name="id" value={p.id} />
                <input name="reason" required placeholder="Reason" aria-label="Void reason" className={field} />
                <button disabled={voiding} className={field}>Void</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {canPay && Number(balance) > 0 && (
        <form action={action} className="mt-2 flex flex-wrap gap-2 print:hidden">
          <input type="hidden" name="id" value={orderId} />
          <input key={balance} name="amount" defaultValue={balance} inputMode="decimal" aria-label="Amount" className={`${field} w-28`} />
          <select name="method" aria-label="Method" className={`${field} text-gray-500`}>
            <option value="cash">Cash</option><option value="gcash">GCash</option>
            <option value="bank">Bank transfer</option>
          </select>
          <input name="note" placeholder="Reference no." aria-label="Reference" maxLength={100} className={field} />
          <button disabled={pending} className="rounded bg-blue-600 px-4 py-2 text-white">Record payment</button>
        </form>
      )}
      <p role="alert" className="text-red-500">{message || voidMessage}</p>
    </section>
  );
}
