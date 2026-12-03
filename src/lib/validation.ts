import { z } from "zod";
import { DISTRICTS } from "./delivery";
import { PAYMENT_METHODS, ZONES } from "./types";

export const MAX_QTY_PER_LINE = 10;
export const MAX_LINES = 30;

/** Accepts 01XXXXXXXXX, +8801XXXXXXXXX or 8801XXXXXXXXX with spaces or dashes; returns 01XXXXXXXXX. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, "").replace(/^\+?88(?=01)/, "");
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

const phone = z.string().transform((value, ctx) => {
  const normalised = normalisePhone(value);
  if (!normalised) {
    ctx.addIssue({ code: "custom", message: "Enter a Bangladeshi mobile number, like 01712345678." });
    return z.NEVER;
  }
  return normalised;
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

export const cartLineSchema = z.object({
  variantId: z.string().min(1).max(80),
  qty: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});
export type CartLineInput = z.infer<typeof cartLineSchema>;

export const checkoutSchema = z
  .object({
    customerName: z.string().trim().min(2, "Enter your full name.").max(80),
    phone,
    email: z
      .union([z.literal(""), z.email("Check the email address, or leave it empty.")])
      .optional()
      .transform((v) => v || null),
    district: z.enum(DISTRICTS, { error: "Choose your district." }),
    zone: z.enum(ZONES, { error: "Choose a delivery area." }),
    address: z.string().trim().min(8, "Add house, road and area so the courier can find you.").max(400),
    note: optionalText(300),
    paymentMethod: z.enum(PAYMENT_METHODS, { error: "Choose how you want to pay." }),
    trxId: optionalText(40),
    lines: z.array(cartLineSchema).min(1, "Your bag is empty.").max(MAX_LINES),
    /** Random value made once per checkout page, so a double tap cannot place two orders. */
    idempotencyKey: z.string().min(8).max(64),
  })
  .superRefine((data, ctx) => {
    if (data.zone === "dhaka" && data.district !== "Dhaka") {
      ctx.addIssue({ code: "custom", path: ["zone"], message: "Inside Dhaka delivery needs Dhaka as the district." });
    }
    if ((data.paymentMethod === "bkash" || data.paymentMethod === "nagad") && !/^[A-Za-z0-9]{8,20}$/.test(data.trxId ?? "")) {
      ctx.addIssue({ code: "custom", path: ["trxId"], message: "Enter the transaction ID from your payment message." });
    }
  });

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;
