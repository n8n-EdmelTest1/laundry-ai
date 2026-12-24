"use server";

import { redirect } from "next/navigation";
import { loginEmail } from "@/lib/staff-accounts";
import { supabaseServer } from "@/lib/supabase";

export async function signIn(_previous: string, form: FormData): Promise<string> {
  const login = String(form.get("login") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!login || !password) return "Enter your email or username and your password.";

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(login), password });
  if (error) return "Sign-in failed. Check your details.";
  redirect("/");
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
