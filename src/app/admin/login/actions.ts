"use server";

import { redirect } from "next/navigation";
import { signIn } from "@/lib/admin/session";

export async function signInAction(_previous: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const password = formData.get("password");
  const error = await signIn(typeof password === "string" ? password : "");
  if (error) return { error };
  redirect("/admin");
}
