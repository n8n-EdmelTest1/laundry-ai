"use client";

import { useActionState } from "react";
import { changePassword } from "./actions";

export default function ChangePasswordPage() {
  const [message, action, pending] = useActionState(changePassword, "");
  const field = "w-full rounded border border-gray-400 bg-transparent p-2";

  return (
    <main className="mx-auto w-full max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">Choose a new password</h1>
      <form action={action} className="space-y-4">
        <label className="block">New password<input name="password" type="password" required minLength={8} className={field} /></label>
        <label className="block">Repeat it<input name="again" type="password" required minLength={8} className={field} /></label>
        {message && <p role="alert" className="text-red-500">{message}</p>}
        <button disabled={pending} className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50">Save</button>
      </form>
    </main>
  );
}
