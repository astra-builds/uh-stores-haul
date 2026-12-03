import { readMedia } from "@/lib/admin/media";

/** Product pictures uploaded from the dashboard. Public, because shoppers see them. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const media = await readMedia((await params).id);
  if (!media) return new Response("Picture not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(media.data, {
    headers: {
      "Content-Type": media.mime,
      "Content-Length": String(media.data.byteLength),
      // Every upload gets a new address, so a picture never changes under the same one.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
