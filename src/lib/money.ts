const grouping = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Whole taka with South Asian digit grouping, e.g. ৳1,45,000. */
export function formatBDT(amount: number): string {
  return `৳${grouping.format(amount)}`;
}
