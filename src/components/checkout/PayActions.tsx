"use client";

import { useActionState, useState } from "react";
import { orderPayment } from "@/app/actions/payment";

export function PayActions({ orderId, token, amount, retry, canCheck }: {
  orderId: string;
  token: string;
  amount: string;
  /** A payment has already failed. */
  retry: boolean;
  /** A payment may have gone through without us hearing about it. */
  canCheck: boolean;
}) {
  const [state, action, pending] = useActionState(orderPayment, { message: "" });
  const [intent, setIntent] = useState<"pay" | "check">("pay");
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="token" value={token} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" name="intent" value="pay" className="btn btn-primary" disabled={pending} onClick={() => setIntent("pay")}>
          {pending && intent === "pay" ? "Opening SSLCommerz" : retry ? `Try paying ${amount} again` : `Pay ${amount} now`}
        </button>
        {canCheck && (
          <button type="submit" name="intent" value="check" className="btn btn-line" disabled={pending} onClick={() => setIntent("check")}>
            {pending && intent === "check" ? "Checking with SSLCommerz" : "I already paid, check again"}
          </button>
        )}
      </div>
      <p role="status" className="max-w-xl font-medium empty:hidden">{pending ? "" : state.message}</p>
    </form>
  );
}
