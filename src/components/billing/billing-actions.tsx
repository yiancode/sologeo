"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

interface BillingActionsProps {
  className?: string;
  // For subscription management
  hasSubscription?: boolean;
  hasStripeCustomer?: boolean;
  cancelAtPeriodEnd?: boolean | null;
  // For checkout
  planKey?: string;
  packKey?: string;
  type?: "subscription" | "credits";
  interval?: "monthly" | "yearly";
}

export function BillingActions({
  className,
  hasSubscription,
  hasStripeCustomer,
  cancelAtPeriodEnd,
  planKey,
  packKey,
  type,
  interval = "monthly",
}: BillingActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handlePortal = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/payment/portal", { method: "POST" });
      if (!res.ok) throw new Error("Failed to open portal");
      const { url } = await res.json();
      router.push(url);
    } catch {
      toast.error("Failed to open billing portal");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckout = async () => {
    setLoading(true);
    try {
      const body: Record<string, string> = {
        type: type!,
        provider: "stripe",
      };

      if (type === "subscription" && planKey) {
        body.planKey = planKey;
        body.interval = interval;
      } else if (type === "credits" && packKey) {
        body.planKey = packKey;
      }

      const res = await fetch("/api/payment/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error("Checkout failed");
      const { url } = await res.json();
      router.push(url);
    } catch {
      toast.error("Failed to start checkout");
    } finally {
      setLoading(false);
    }
  };

  // Subscription management button
  if (hasSubscription !== undefined) {
    if (hasSubscription && hasStripeCustomer) {
      return (
        <Button
          variant="outline"
          className={className}
          onClick={handlePortal}
          disabled={loading}
        >
          {loading ? "Loading..." : "Manage Subscription"}
        </Button>
      );
    }
    return null;
  }

  // Checkout button
  return (
    <Button
      variant="outline"
      size="sm"
      className={className}
      onClick={handleCheckout}
      disabled={loading}
    >
      {loading ? "Loading..." : type === "credits" ? "Purchase" : "Subscribe"}
    </Button>
  );
}
