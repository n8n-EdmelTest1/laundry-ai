"use server";

import { redirect } from "next/navigation";
import { asUser } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { supabaseServer } from "@/lib/supabase";

export async function changePassword(_previous: string, form: FormData): Promise<string> {
  const { user } = await requireSession({ temporaryPasswordOk: true });
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return "Use at least 8 characters.";
  if (password !== form.get("again")) return "The two passwords do not match.";

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return "Could not change it. Choose a password different from the temporary one.";
  await asUser(user.id, null, (db) => db.query("select app.password_changed()"));
  redirect("/");
}
