import { ordersCsv } from "@/lib/admin/csv";
import { ordersForExport, readOrderQuery } from "@/lib/admin/order-queries";
import { isAdmin } from "@/lib/admin/session";

export async function GET(request: Request) {
  if (!(await isAdmin())) {
    return new Response("Sign in to the dashboard first.", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const query = readOrderQuery(Object.fromEntries(new URL(request.url).searchParams));
  const { orders } = await ordersForExport(query);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  return new Response(ordersCsv(orders), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="uh-orders-${query.status ?? "all"}-${day}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
