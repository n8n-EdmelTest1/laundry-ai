"use client";

import { useState } from "react";

const button = "rounded border border-gray-400 px-3 py-2";

/** Opens the staff phone's messaging app. Nothing is sent automatically. */
export function TextCustomer({ mobile, message }: { mobile: string; message: string }) {
  const [copied, setCopied] = useState("");

  return (
    <div className="mt-4 print:hidden">
      <h2 className="font-medium">Update the customer</h2>
      <p className="my-2 rounded border border-gray-500 p-2 text-sm">{message}</p>
      <div className="flex flex-wrap gap-2">
        <a className={button} href={`sms:${mobile}?body=${encodeURIComponent(message)}`}>Text {mobile}</a>
        <button type="button" className={button} onClick={() =>
          navigator.clipboard.writeText(message).then(
            () => setCopied("Copied."), () => setCopied("Could not copy. Select the text instead."))
        }>Copy message</button>
        <span role="status">{copied}</span>
      </div>
    </div>
  );
}
