"use server";

import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin/session";
import { updateSettings, type SaveSettingsResult } from "@/lib/admin/settings";

export async function saveSettingsAction(input: unknown): Promise<SaveSettingsResult> {
  if (!(await isAdmin())) {
    return { ok: false, message: "You have been signed out. Sign in again in a new tab, come back here and save once more.", errors: {} };
  }
  const result = await updateSettings(input);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
