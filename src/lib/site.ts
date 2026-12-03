export const SITE = {
  name: "UH Store's Haul",
  tagline: "Believe in quality",
  description:
    "Jewellery, hair flowers, bags and little luxuries from UH Store's Haul, delivered anywhere in Bangladesh. Prices in taka, cash on delivery available.",
} as const;

export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}
