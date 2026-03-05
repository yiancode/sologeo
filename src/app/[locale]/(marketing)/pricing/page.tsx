import type { Metadata } from "next";
import { Pricing } from "@/components/landing/pricing";
import { siteConfig } from "@/config/site.config";

export const metadata: Metadata = {
  title: "Pricing",
  description: `${siteConfig.name} pricing plans`,
};

export default function PricingPage() {
  return <Pricing />;
}
