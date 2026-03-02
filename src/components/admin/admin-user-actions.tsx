"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";

interface AdminUserActionsProps {
  userId: string;
  role: string;
  banned: boolean;
}

export function AdminUserActions({ userId, role, banned }: AdminUserActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleBan = async () => {
    setLoading(true);
    try {
      if (banned) {
        await authClient.admin.unbanUser({ userId });
        toast.success("User unbanned");
      } else {
        await authClient.admin.banUser({ userId, banReason: "Admin action" });
        toast.success("User banned");
      }
      router.refresh();
    } catch {
      toast.error("Action failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (newRole: "user" | "admin") => {
    setLoading(true);
    try {
      await authClient.admin.setRole({ userId, role: newRole });
      toast.success(`Role changed to ${newRole}`);
      router.refresh();
    } catch {
      toast.error("Failed to change role");
    } finally {
      setLoading(false);
    }
  };

  const handleGrantCredits = async () => {
    const amount = prompt("Enter credits amount to grant:");
    if (!amount || isNaN(parseInt(amount))) return;

    setLoading(true);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, amount: parseInt(amount) }),
      });

      if (!res.ok) throw new Error("Failed");
      toast.success(`Granted ${amount} credits`);
      router.refresh();
    } catch {
      toast.error("Failed to grant credits");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" disabled={loading}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => handleRoleChange("user")}>
          Set as User
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleRoleChange("admin")}>
          Set as Admin
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleGrantCredits}>
          Grant Credits
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleBan}
          className={banned ? "text-green-600" : "text-destructive"}
        >
          {banned ? "Unban User" : "Ban User"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
