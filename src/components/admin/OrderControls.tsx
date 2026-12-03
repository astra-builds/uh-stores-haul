import { changePaymentAction, changeStatusAction } from "@/app/admin/(dash)/orders/actions";
import { METHOD_LABEL, STATUS_LABEL } from "@/lib/admin/labels";
import { NEXT_STEP, allowedPaymentActions, allowedStatuses, type PaymentAction } from "@/lib/admin/order-actions";
import { formatBDT } from "@/lib/money";
import type { Order } from "@/lib/types";
import { ActionButton } from "./ActionButton";
import { StatusSelect } from "./StatusSelect";

export function StatusControls({ order }: { order: Order }) {
  const allowed = allowedStatuses(order);
  const step = NEXT_STEP[order.status];
  const next = step && allowed.includes(step.to) ? step : null;
  const fields = { id: order.id, from: order.status };
  const unchecked = order.paymentStatus === "review" || order.paymentStatus === "failed";
  const others = allowed.filter((s) => s !== "cancelled" && s !== next?.to);
  const cashDue = order.paymentMethod === "cod" && order.paymentStatus === "unpaid";

  return (
    <section className="panel adm-card" aria-labelledby="status-title">
      <h2 id="status-title" className="t-3">Order status: {STATUS_LABEL[order.status].toLowerCase()}</h2>
      {order.paymentStatus === "awaiting" && order.status !== "cancelled" && (
        <p className="adm-alert">The customer has not finished paying online. This order moves on by itself when they pay, and is cancelled if they do not.</p>
      )}
      {next && unchecked && <p className="adm-alert" data-tone="warn">The payment is not confirmed. Check it before you send this order.</p>}
      {next && (
        // Not keyed by step, so a refusal stays on screen after the page catches up.
        <ActionButton
          action={changeStatusAction} fields={{ ...fields, to: next.to }} label={next.label} className="btn btn-primary"
          confirm={
            next.to === "delivered"
              ? { title: "Mark as delivered?", body: cashDue ? `This also records ${formatBDT(order.total)} cash as received.` : "Do this once the customer has the parcel.", yes: "Mark as delivered" }
              : unchecked
                ? { title: "The payment is not confirmed", body: `Go on only if you are sure about the money for ${order.id}.`, yes: next.label }
                : undefined
          }
        />
      )}
      {order.status === "cancelled" && allowed.includes("pending") && (
        <ActionButton
          action={changeStatusAction} fields={{ ...fields, to: "pending" }} label="Reopen order"
          confirm={{ title: "Reopen this order?", body: "Its items are taken out of stock again.", yes: "Reopen order" }}
        />
      )}
      {order.status !== "cancelled" && others.length > 0 && <StatusSelect key={order.status} id={order.id} from={order.status} options={others} />}
      {order.status !== "cancelled" && allowed.includes("cancelled") && (
        <ActionButton
          action={changeStatusAction} fields={{ ...fields, to: "cancelled" }} label="Cancel order" className="adm-danger"
          confirm={{
            title: "Cancel this order?",
            body: order.paymentStatus === "paid" ? "The items go back into stock. You will still need to return the customer's money." : "The items go back into stock.",
            yes: "Cancel order",
          }}
        />
      )}
    </section>
  );
}

function paymentButton(order: Order, action: PaymentAction) {
  const amount = formatBDT(order.total);
  const cash = order.paymentMethod === "cod";
  const method = METHOD_LABEL[order.paymentMethod];
  switch (action) {
    case "received":
      return {
        label: cash ? "Mark cash as received" : "I received this payment",
        className: order.paymentStatus === "review" ? "btn btn-primary" : "btn btn-line btn-sm",
        confirm: {
          title: `Did ${amount} reach you?`,
          body: cash ? "Mark it only once you have the money."
            : order.paymentMethod === "sslcommerz" ? "Check the amount in your SSLCommerz merchant panel first."
            : `Check your ${method} messages for transaction ID ${order.trxId ?? "(none)"} and the full amount.`,
          yes: "Yes, mark as paid",
        },
      };
    case "not-received":
      return {
        label: "I did not receive it", className: "btn btn-line btn-sm",
        confirm: { title: "Mark this payment as not received?", body: "The order stays open so you can contact the customer. Cancel it afterwards if they do not pay.", yes: "Mark as not received", noteLabel: "Note for yourself (optional)" },
      };
    case "check-again":
      return { label: "Check this payment again", className: "btn btn-line btn-sm", confirm: { title: "Move back to payments to check?", body: "Use this if you marked it paid by mistake.", yes: "Check again" } };
    case "not-collected":
      return { label: "Cash was not collected", className: "btn btn-line btn-sm", confirm: { title: "Mark as not paid?", body: "Use this if the money has not reached you after all.", yes: "Mark as not paid" } };
    case "refunded":
      return {
        label: "Mark as refunded", className: "adm-danger",
        confirm: { title: "Have you returned the money?", body: `This only records it. Send ${amount} back to the customer yourself first.`, yes: "Yes, mark as refunded", noteLabel: "How you returned it (optional)" },
      };
  }
}

export function PaymentControls({ order }: { order: Order }) {
  return allowedPaymentActions(order).map((action) => (
    <ActionButton
      key={action} action={changePaymentAction} fields={{ id: order.id, from: order.paymentStatus, action }}
      {...paymentButton(order, action)}
    />
  ));
}
