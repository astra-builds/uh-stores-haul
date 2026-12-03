import { siteUrl } from "@/lib/site";
import type { Order } from "@/lib/types";

/** HTTP client for SSLCommerz. Server only: every request carries the store password. */

const SANDBOX = "https://sandbox.sslcommerz.com";
const LIVE = "https://securepay.sslcommerz.com";
const TIMEOUT_MS = 15_000;
/** The gateway insists on an email and a postcode; the shop asks for neither as a requirement. */
const NO_EMAIL = "no-email@example.com";
const NO_POSTCODE = "0000";

export const isTestMode = () => process.env.SSLCZ_LIVE !== "true";
const baseUrl = () => (isTestMode() ? SANDBOX : LIVE);

function credentials() {
  const id = process.env.SSLCZ_STORE_ID;
  const password = process.env.SSLCZ_STORE_PASSWORD;
  if (!id || !password) throw new GatewayError("SSLCommerz store credentials are not set.");
  return { store_id: id, store_passwd: password };
}

/** The gateway could not be reached or did not give a usable answer. Nothing is known about the money. */
export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayError";
  }
}

/** One transaction as the validator or the transaction query describes it. */
export type GatewayRecord = {
  status: string;
  tranId: string;
  valId: string;
  amount: string;
  currency: string;
  currencyType: string;
  bankTranId: string;
  riskLevel: string;
};

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "");

function toRecord(raw: Record<string, unknown>): GatewayRecord {
  return {
    status: text(raw.status).toUpperCase(),
    tranId: text(raw.tran_id),
    valId: text(raw.val_id),
    amount: text(raw.amount),
    currency: text(raw.currency).toUpperCase(),
    currencyType: text(raw.currency_type).toUpperCase(),
    bankTranId: text(raw.bank_tran_id),
    riskLevel: text(raw.risk_level),
  };
}

/** Error messages never include the URL, because query strings here contain the store password. */
async function request(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new GatewayError(`Could not reach SSLCommerz (${error instanceof Error ? error.name : "network error"}).`);
  }
  if (!response.ok) throw new GatewayError(`SSLCommerz answered with HTTP ${response.status}.`);
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== "object") throw new GatewayError("SSLCommerz sent an unreadable answer.");
  return body as Record<string, unknown>;
}

const isGatewayPage = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "sslcommerz.com" || url.hostname.endsWith(".sslcommerz.com"));
  } catch {
    return false;
  }
};

/** Opens a hosted payment page for the order's current gateway attempt and returns its address. */
export async function createSession(order: Order): Promise<string> {
  if (!order.gatewayTranId) throw new GatewayError("This order has no payment attempt.");
  const callback = (name: string) => `${siteUrl()}/api/payments/sslcommerz/${name}`;
  const cut = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);
  const name = cut(order.customerName, 50);
  const address = cut(order.address, 50);

  const form = new URLSearchParams({
    ...credentials(),
    total_amount: order.total.toFixed(2),
    currency: "BDT",
    tran_id: order.gatewayTranId,
    success_url: callback("success"),
    fail_url: callback("fail"),
    cancel_url: callback("cancel"),
    ipn_url: callback("ipn"),
    cus_name: name,
    cus_email: order.email ?? NO_EMAIL,
    cus_add1: address,
    cus_city: order.district,
    cus_postcode: NO_POSTCODE,
    cus_country: "Bangladesh",
    cus_phone: order.phone,
    shipping_method: "Courier",
    ship_name: name,
    ship_add1: address,
    ship_city: order.district,
    ship_state: order.district,
    ship_postcode: NO_POSTCODE,
    ship_country: "Bangladesh",
    num_of_item: String(order.items.reduce((n, i) => n + i.qty, 0)),
    product_name: cut(order.items.map((i) => i.name).join(", "), 250),
    product_category: "Fashion accessories",
    product_profile: "physical-goods",
    value_a: order.id,
  });

  const body = await request(`${baseUrl()}/gwprocess/v4/api.php`, { method: "POST", body: form });
  const url = text(body.GatewayPageURL);
  if (text(body.status).toUpperCase() !== "SUCCESS" || !isGatewayPage(url)) {
    throw new GatewayError(`SSLCommerz did not open a payment page: ${text(body.failedreason) || "no reason given"}`);
  }
  return url;
}

function assertConnected(body: Record<string, unknown>) {
  const state = text(body.APIConnect).toUpperCase();
  if (state && state !== "DONE") throw new GatewayError(`SSLCommerz refused the request (${state}).`);
}

/** Asks the gateway what a validation ID really stands for. */
export async function validateTransaction(valId: string): Promise<GatewayRecord> {
  const query = new URLSearchParams({ val_id: valId, ...credentials(), v: "1", format: "json" });
  const body = await request(`${baseUrl()}/validator/api/validationserverAPI.php?${query}`);
  assertConnected(body);
  if (!text(body.status)) throw new GatewayError("SSLCommerz sent a validation answer without a status.");
  return toRecord(body);
}

/** Everything the gateway knows about one of our transaction IDs. An empty list means it knows nothing. */
export async function queryTransactions(tranId: string): Promise<GatewayRecord[]> {
  const query = new URLSearchParams({ tran_id: tranId, ...credentials(), v: "1", format: "json" });
  const body = await request(`${baseUrl()}/validator/api/merchantTransIDvalidationAPI.php?${query}`);
  if (text(body.APIConnect).toUpperCase() !== "DONE") {
    throw new GatewayError(`SSLCommerz refused the transaction query (${text(body.APIConnect) || "no answer"}).`);
  }
  const list = Array.isArray(body.element) ? body.element : [];
  if (!list.length && Number(body.no_of_trans_found) > 0) {
    throw new GatewayError("SSLCommerz reported a transaction but did not describe it.");
  }
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map(toRecord)
    .filter((record) => record.tranId === tranId);
}
