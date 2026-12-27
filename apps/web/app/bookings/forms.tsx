"use client";

import { startTransition, useActionState, useState } from "react";
import { approve, book, cancel, saveFee } from "./actions";

const field = "w-full rounded border border-gray-400 bg-transparent p-2";
const button = "rounded border border-gray-400 px-3 py-2 disabled:opacity-50";

export function BookingForm({ branch, fee, questions }: { branch: string; fee: string; questions: string }) {
  const [message, action, pending] = useActionState(book, "");
  const [copied, setCopied] = useState(false);

  return (
    <>
      <p className="rounded border border-gray-500 p-2 text-sm">{questions}</p>
      <div className="my-2 flex gap-2">
        <a className={button} href={`sms:?body=${encodeURIComponent(questions)}`}>Text questions</a>
        <button type="button" className={button}
          onClick={() => navigator.clipboard.writeText(questions).then(() => setCopied(true))}>
          {copied ? "Copied" : "Copy questions"}
        </button>
      </div>
      {/* onSubmit keeps what was typed if something is refused */}
      <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}>
        <h2 className="font-medium">New booking</h2>
        <input type="hidden" name="branch" value={branch} />
        <input name="mobile" aria-label="Cell number" placeholder="Cell number (09171234567)" inputMode="tel" required className={field} />
        <input name="name" aria-label="Name" placeholder="Name" maxLength={100} required className={field} />
        <input name="address" aria-label="Pickup address" placeholder="Pickup address" maxLength={300} required className={field} />
        <input name="kg" aria-label="Estimated kg" placeholder="Estimated kg" inputMode="decimal" className={field} />
        <label className="block">Preferred date and time
          <input type="datetime-local" name="wanted" aria-label="Preferred time" step={900}
            onClick={(e) => e.currentTarget.showPicker?.()} className={field} />
        </label>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="font-medium">Pickup and delivery fee</legend>
          <label><input type="radio" name="choice" value="rule" defaultChecked /> Branch rule</label>
          <label><input type="radio" name="choice" value="free" /> Free</label>
          <label><input type="radio" name="choice" value="charge" /> Charge ₱{fee}</label>
        </fieldset>
        <button disabled={pending} className="w-full rounded bg-blue-600 p-3 text-white disabled:opacity-50">Book pickup</button>
        <p role="status">{message}</p>
      </form>
    </>
  );
}

export function CancelBooking({ id }: { id: string }) {
  const [message, action, pending] = useActionState(cancel, "");
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} className={button}>Cancel booking</button> {message}
    </form>
  );
}

export function FeeForm({ branch, fee, promo }: { branch: string; fee: string; promo: boolean }) {
  const [message, action, pending] = useActionState(saveFee, "");
  return (
    <form action={action} key={`${fee}|${promo}`} className="mt-2 space-y-2">
      <input type="hidden" name="branch" value={branch} />
      <label className="block">Fee in pesos<input name="fee" defaultValue={fee} inputMode="decimal" aria-label="Delivery fee" className={field} /></label>
      <label className="flex gap-2"><input type="checkbox" name="promo" defaultChecked={promo} /> Promo: free pickup and delivery for everyone</label>
      <button disabled={pending} className={button}>Save fee</button>
      <p role="status">{message}</p>
    </form>
  );
}

export function ApproveBooking({ id }: { id: string }) {
  const [message, action, pending] = useActionState(approve, "");
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} className="rounded bg-blue-600 px-3 py-2 text-white">Approve request</button> {message}
    </form>
  );
}
