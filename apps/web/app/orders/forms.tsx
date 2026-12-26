"use client";

import { startTransition, useActionState, useState } from "react";
import { createOrder, setStatus } from "./actions";
import { statusLabel } from "./labels";

export type Item = {
  id: string; name: string; category: string; unit: string; price: string;
  max_kg: string | null; starts_at: boolean;
};

const field = "rounded border border-gray-400 bg-transparent p-2";
const button = "rounded border border-gray-400 px-3 py-2 disabled:opacity-50";
// Screen estimate in whole centavos. The database calculates the real total.
const centavos = (value: string) => Math.round(Number(value || 0) * 100);
const peso = (value: number) => `₱${(value / 100).toFixed(2)}`;

export function NewOrder({ branch, customers, items }: {
  branch: string; customers: { id: string; label: string }[]; items: Item[];
}) {
  const [message, action, pending] = useActionState(createOrder, "");
  const [weight, setWeight] = useState("");
  const [qty, setQty] = useState<Record<string, string>>({});
  const [price, setPrice] = useState<Record<string, string>>({});

  const total = items.reduce((sum, i) =>
    sum + Math.round(centavos(price[i.id] || i.price) * Number(qty[i.id] || 0)), 0);
  const kg = Number(weight);
  const options = kg > 0
    ? items.filter((i) => i.category === "full_service" && i.max_kg)
        .map((i) => {
          const loads = Math.ceil(kg / Number(i.max_kg));
          return { item: i, loads, cost: loads * centavos(i.price) };
        })
        .sort((a, b) => a.cost - b.cost)
    : [];

  return (
    // onSubmit instead of action, so a refused order keeps what was typed
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => action(data));
    }}>
      <input type="hidden" name="branch" value={branch} />
      <select name="customer" aria-label="Customer" defaultValue="" className={`${field} w-full text-gray-500`}>
        <option value="" disabled>Choose a customer</option>
        {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      <input name="weight" aria-label="Weight in kg" placeholder="Weight in kg (optional)" inputMode="decimal"
        value={weight} onChange={(e) => setWeight(e.target.value)} className={`${field} w-full`} />

      {options.length > 0 && (
        <div>
          <p className="font-medium">Full service options for {kg} kg</p>
          {options.map(({ item, loads, cost }) => (
            <button key={item.id} type="button" className={`${button} mt-1 block w-full text-left`}
              onClick={() => setQty((current) => ({
                ...Object.fromEntries(Object.entries(current)
                  .filter(([id]) => !options.some((o) => o.item.id === id))),
                [item.id]: String(loads),
              }))}>
              {item.name}: {loads} load{loads > 1 ? "s" : ""} = {peso(cost)}
            </button>
          ))}
        </div>
      )}

      <ul>
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 border-b border-gray-500 py-2">
            <span>{i.name} <span className="opacity-70">{i.starts_at ? "from " : ""}₱{i.price}</span></span>
            <span className="flex gap-2">
              {i.starts_at && (
                <input name={`price:${i.id}`} aria-label={`Price for ${i.name}`} placeholder={i.price} inputMode="decimal"
                  value={price[i.id] ?? ""} onChange={(e) => setPrice({ ...price, [i.id]: e.target.value })} className={`${field} w-24`} />
              )}
              <input name={`qty:${i.id}`} aria-label={`Quantity of ${i.name}`} placeholder="0" inputMode="decimal"
                value={qty[i.id] ?? ""} onChange={(e) => setQty({ ...qty, [i.id]: e.target.value })} className={`${field} w-16`} />
            </span>
          </li>
        ))}
      </ul>
      <textarea name="notes" aria-label="Notes" placeholder="Notes (stains, instructions)" maxLength={500} className={`${field} w-full`} />
      <p className="text-xl font-semibold">Total: {peso(total)}</p>
      <button disabled={pending} className="w-full rounded bg-blue-600 p-3 text-white disabled:opacity-50">Create order</button>
      <p role="alert" className="text-red-500">{message}</p>
    </form>
  );
}

export function StatusForm({ id, next }: { id: string; next: string[] }) {
  const [message, action, pending] = useActionState(setStatus, "");

  return (
    <form action={action} className="mt-4 space-y-2 print:hidden">
      <input type="hidden" name="id" value={id} />
      <input name="reason" aria-label="Reason" placeholder="Reason (for hold, rewash or cancel)" maxLength={300} className={`${field} w-full`} />
      <div className="flex flex-wrap gap-2">
        {next.map((status) => (
          <button key={status} name="status" value={status} disabled={pending} className={button}>{statusLabel[status]}</button>
        ))}
      </div>
      <p role="alert" className="text-red-500">{message}</p>
    </form>
  );
}
