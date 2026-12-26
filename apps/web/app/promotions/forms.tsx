"use client";

import { startTransition, useActionState, useState } from "react";
import { textAll } from "./actions";

const button = "rounded border border-gray-400 px-3 py-2 disabled:opacity-50";

export function TextAll({ branch, numbers, agreed, starter, ready }: {
  branch: string; numbers: string[]; agreed: number; starter: string; ready: boolean;
}) {
  const [result, action, pending] = useActionState(textAll, "");
  const [message, setMessage] = useState(starter);
  const [audience, setAudience] = useState("all");
  const [copied, setCopied] = useState("");
  const count = audience === "all" ? numbers.length : agreed;
  const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(
    () => setCopied(`${what} copied.`), () => setCopied("Could not copy."));

  return (
    <form className="my-4 space-y-2" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => action(data));
    }}>
      <input type="hidden" name="branch" value={branch} />
      <fieldset className="flex flex-wrap gap-4">
        <label><input type="radio" name="audience" value="all" checked={audience === "all"} onChange={() => setAudience("all")} /> All customers ({numbers.length})</label>
        <label><input type="radio" name="audience" value="agreed" checked={audience === "agreed"} onChange={() => setAudience("agreed")} /> Only those who agreed ({agreed})</label>
      </fieldset>
      <textarea name="message" value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Promo message"
        rows={4} maxLength={160} className="w-full rounded border border-gray-400 bg-transparent p-2" />
      <p className="text-sm opacity-70">{message.length} of 160 characters</p>
      <label className="flex gap-2"><input type="checkbox" name="confirm" value="yes" /> Send to {count} customers (paid texts)</label>
      <button disabled={pending || !ready || count === 0} className="w-full rounded bg-blue-600 p-3 text-white disabled:opacity-50">
        {pending ? "Sending…" : "Text all"}
      </button>
      {!ready && <p>Text all needs a Semaphore API key. Until then, copy the message and numbers.</p>}
      <p role="status">{result}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => copy(message, "Message")}>Copy message</button>
        <button type="button" className={button} disabled={numbers.length === 0}
          onClick={() => copy(numbers.join(", "), "All numbers")}>Copy all numbers</button>
        <span role="status">{copied}</span>
      </div>
    </form>
  );
}
