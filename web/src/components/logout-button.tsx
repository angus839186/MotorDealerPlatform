"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogout() {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut({ scope: "local" });

      if (error) {
        setErrorMessage("登出時發生問題，請重新整理確認登入狀態。");
        return;
      }

      window.location.replace("/login");
    } catch {
      setErrorMessage("目前無法完成登出，請確認網路後重試。");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        onClick={handleLogout}
        disabled={isSubmitting}
        className="min-h-11 w-full"
      >
        <LogOut aria-hidden="true" className="size-4" />
        {isSubmitting ? "登出中…" : "登出"}
      </Button>

      {errorMessage && (
        <p role="alert" className="text-sm text-destructive">{errorMessage}</p>
      )}
    </div>
  );
}