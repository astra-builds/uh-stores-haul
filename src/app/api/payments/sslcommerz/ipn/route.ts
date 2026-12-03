import { handleNotification } from "@/lib/payments/callbacks";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => handleNotification(request);
