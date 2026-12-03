import type { Order } from "../types";
import { ZONE_LABEL } from "../delivery";
import { METHOD_LABEL, PAYMENT_LABEL, STATUS_LABEL, amountToCollect, formatDateTime, itemCount } from "./labels";

/**
 * Spreadsheets run a cell as a formula when it begins with one of these. Shoppers type their own
 * names and addresses, so such cells get a leading apostrophe and stay plain text.
 */
const FORMULA_START = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/;

export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The byte order mark makes Excel read Bangla correctly. */
export const toCsv = (rows: (string | number)[][]) => `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;

const HEADINGS = [
  "Order number", "Placed", "Customer name", "Phone", "Address", "District", "Delivery area", "Items",
  "Pieces", "Order total", "Collect on delivery", "Payment method", "Payment", "Order status", "Customer note",
];

export function ordersCsv(orders: Order[]): string {
  return toCsv([
    HEADINGS,
    ...orders.map((o) => [
      o.id,
      formatDateTime(o.createdAt),
      o.customerName,
      o.phone,
      o.address,
      o.district,
      ZONE_LABEL[o.zone],
      o.items.map((i) => `${i.qty} x ${i.name}${i.variantName ? ` (${i.variantName})` : ""}`).join("; "),
      itemCount(o),
      o.total,
      amountToCollect(o),
      METHOD_LABEL[o.paymentMethod],
      PAYMENT_LABEL[o.paymentStatus],
      STATUS_LABEL[o.status],
      o.note ?? "",
    ]),
  ]);
}
