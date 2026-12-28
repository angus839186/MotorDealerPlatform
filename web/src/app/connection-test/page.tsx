"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export default function ConnectionTestPage() {
  const [message, setMessage] = useState("尚未測試");
  const [isTesting, setIsTesting] = useState(false);

  async function testConnection() {
    setIsTesting(true);
    setMessage("測試中…");

    try {
      createClient();

      const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
      const endpoint = `${url.replace(/\/$/, "")}/auth/v1/settings`;

      const response = await fetch(endpoint, {
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error(`Supabase 回應 HTTP ${response.status}`);
      }

      setMessage("連線成功，Supabase Auth API 已回應。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "連線失敗，請確認網路與設定。");
    } finally {
      setIsTesting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-lg p-6">
      <h1 className="text-2xl font-bold">Supabase 連線測試</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        驗證連線設定與 Auth API，不修改資料。
      </p>

      <Button onClick={testConnection} disabled={isTesting} className="mt-6 min-h-11">
        {isTesting ? "測試中…" : "測試連線"}
      </Button>

      <p role="status" className="mt-4 text-sm">{message}</p>
    </main>
  );
}