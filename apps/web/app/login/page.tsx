"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

export default function LoginPage() {
  const [message, action, pending] = useActionState(signIn, "");
  const field = "w-full rounded border border-gray-400 bg-transparent p-2";

  return (
    <main className="mx-auto w-full max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">Laundry AI</h1>
      <form action={action} className="space-y-4">
        <label className="block">Email or username<input name="login" autoCapitalize="none" required className={field} /></label>
        <label className="block">Password<input name="password" type="password" required className={field} /></label>
        {message && <p role="alert" className="text-red-500">{message}</p>}
        <button disabled={pending} className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50">
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
