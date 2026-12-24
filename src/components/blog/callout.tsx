import { AlertCircle, AlertTriangle, CheckCircle, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const variants = {
  info: {
    icon: Info,
    className: "border-emerald-500/30 bg-emerald-500/5 text-emerald-900 dark:text-emerald-200",
  },
  warning: {
    icon: AlertTriangle,
    className: "border-yellow-500/30 bg-yellow-500/5 text-yellow-900 dark:text-yellow-200",
  },
  error: {
    icon: AlertCircle,
    className: "border-red-500/30 bg-red-500/5 text-red-900 dark:text-red-200",
  },
  success: {
    icon: CheckCircle,
    className: "border-green-500/30 bg-green-500/5 text-green-900 dark:text-green-200",
  },
};

interface CalloutProps {
  type?: keyof typeof variants;
  children: ReactNode;
}

export function Callout({ type = "info", children }: CalloutProps) {
  const { icon: Icon, className } = variants[type];

  return (
    <div className={cn("my-6 flex gap-3 rounded-lg border p-4", className)}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="text-sm leading-relaxed [&>p]:mt-0">{children}</div>
    </div>
  );
}
