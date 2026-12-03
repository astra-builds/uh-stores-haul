"use server";

import { revalidatePath } from "next/cache";
import { ImageError, storeImage } from "@/lib/admin/media";
import { MAX_IMAGE_BYTES, type SaveProductResult } from "@/lib/admin/product-form";
import { saveProduct } from "@/lib/admin/products";
import { isAdmin } from "@/lib/admin/session";

// These answer with a message instead of redirecting, so a half-filled form is not thrown away.
const SIGNED_OUT = "You have been signed out. Sign in again in a new tab, come back here and press the button once more.";

export async function saveProductAction(input: unknown): Promise<SaveProductResult> {
  if (!(await isAdmin())) return { ok: false, message: SIGNED_OUT, errors: {} };
  const result = await saveProduct(input);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function uploadImageAction(data: FormData): Promise<{ ok: true; src: string } | { ok: false; message: string }> {
  if (!(await isAdmin())) return { ok: false, message: SIGNED_OUT };
  const file = data.get("file");
  if (!(file instanceof File)) return { ok: false, message: "Choose a picture to upload." };
  // Checked before reading, so an oversized file is never loaded into memory.
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, message: "That picture is larger than 4 MB. Choose a smaller one." };
  try {
    return { ok: true, src: await storeImage(new Uint8Array(await file.arrayBuffer())) };
  } catch (error) {
    if (error instanceof ImageError) return { ok: false, message: error.message };
    throw error;
  }
}
