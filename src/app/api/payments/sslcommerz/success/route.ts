import { handleReturn, redirectToOrder } from "@/lib/payments/callbacks";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => handleReturn(request, "success");

/** Someone opened or reloaded this address directly; there is nothing to check. */
export const GET = () => redirectToOrder(null);
