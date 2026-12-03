"use server";

import { redirect } from "next/navigation";
import { requireAdmin, signOut } from "@/lib/admin/session";

export async function signOutAction() {
  await requireAdmin();
  await signOut();
  redirect("/admin/login");
}
