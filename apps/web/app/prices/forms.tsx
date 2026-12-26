"use client";

import { useActionState } from "react";
import { savePrice, resetToStandard, type PriceState } from "./actions";

export type Item = {
  id: string; name: string; category: string; unit: string; price: string; max_kg: string | null;
  starts_at: boolean; active: boolean; own: boolean; standard: string | null;
};

const field = "rounded border border-gray-400 bg-transparent p-2";
const button = "rounded border border-gray-400 px-4 py-2 disabled:opacity-50";

export function PriceRow({ item, branch }: { item: Item; branch: string }) {
  const [state, action, pending] = useActionState<PriceState, FormData>(savePrice, { message: "" });
  const [resetMessage, reset, resetting] = useActionState(resetToStandard, "");

  return (
    <li className="border-b border-gray-500 py-3">
      <p>{item.name}{item.active ? "" : " (not offered)"}</p>
      {branch && (
        <p className="text-sm opacity-70">
          {!item.own ? "Using the standard price"
            : item.standard ? `Branch price (standard ₱${item.standard})` : "Only at this branch"}
        </p>
      )}
      <form action={action} key={`${item.id}|${item.price}|${item.max_kg}|${item.active}`} className="mt-1 flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="branch" value={branch} />
        <label>₱ <input name="price" defaultValue={item.price} inputMode="decimal" required className={`${field} w-24`} aria-label={`Price of ${item.name}`} /></label>
        <label><input name="maxKg" defaultValue={item.max_kg ? String(Number(item.max_kg)) : ""} inputMode="decimal" className={`${field} w-20`} aria-label={`Maximum kg of ${item.name}`} /> kg max</label>
        <label className="flex gap-1"><input type="checkbox" name="active" defaultChecked={item.active} /> Offered</label>
        <button disabled={pending} className={button}>Save</button>
        <span role="status">{state.message || resetMessage}</span>
      </form>
      {branch && item.own && item.standard && (
        <form action={reset} className="mt-2">
          <input type="hidden" name="id" value={item.id} />
          <button disabled={resetting} className={button}>Use standard price</button>
        </form>
      )}
    </li>
  );
}

export function AddPrice({ categories, branch }: { categories: [string, string][]; branch: string }) {
  const [state, action, pending] = useActionState<PriceState, FormData>(savePrice, { message: "" });
  const kept = state.message === "Saved." ? undefined : state.values;
  const select = `${field} text-gray-500`;

  return (
    <form action={action} className="mt-6 flex flex-col gap-2">
      <h2 className="font-medium">Add a price</h2>
      <input name="name" defaultValue={kept?.name} placeholder="Name" aria-label="Name" required maxLength={80} className={field} />
      <select name="category" key={`c${kept?.category}`} defaultValue={kept?.category} aria-label="Category" className={select}>
        {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select name="unit" key={`u${kept?.unit}`} defaultValue={kept?.unit} aria-label="Charged" className={select}>
        <option value="per_load">Per load</option>
        <option value="per_piece">Per piece</option>
        <option value="per_kilo">Per kilo</option>
      </select>
      <input name="price" defaultValue={kept?.price} placeholder="Price in pesos" aria-label="Price" inputMode="decimal" required className={field} />
      <input name="maxKg" defaultValue={kept?.maxKg} placeholder="Maximum kg (optional)" aria-label="Maximum kg" inputMode="decimal" className={field} />
      <input type="hidden" name="branch" value={branch} />
      <label className="flex gap-2"><input type="checkbox" name="startsAt" /> This is a starting price</label>
      <button disabled={pending} className={button}>Add price</button>
      <p role="status">{state.message}</p>
    </form>
  );
}
