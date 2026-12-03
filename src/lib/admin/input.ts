import { z } from "zod";

/** Phones set to Bangla type Bangla digits; accept them wherever a number is asked for. */
export const toAsciiDigits = (value: string) => value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));

export function wholeNumber(options: { empty: string; min: number; max: number }) {
  return z.string({ error: options.empty }).transform((value, ctx) => {
    const cleaned = toAsciiDigits(value).replace(/[,\s৳]/g, "");
    const fail = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    if (!cleaned) return fail(options.empty);
    if (!/^\d+$/.test(cleaned)) return fail("Use a whole number, without decimals or letters.");
    const number = Number(cleaned);
    if (number < options.min) return fail(`Enter ${options.min} or more.`);
    if (number > options.max) return fail(`Enter ${options.max} or less.`);
    return number;
  });
}

/** Zod issues as `{ "variants.1.name": "..." }`, keeping the first message for each field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[issue.path.join(".") || "form"] ??= issue.message;
  return errors;
}
