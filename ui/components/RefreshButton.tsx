"use client";

import { useState } from "react";

export default function RefreshButton() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const mode = data?.mode || "ok";
      setResult(mode === "db-upsert" ? "Database updated" : "Cache warmed");
    } catch (e: any) {
      setResult(`Error: ${e?.message || e}`);
    } finally {
      setLoading(false);
      // auto clear result
      setTimeout(() => setResult(null), 4000);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={run}
        disabled={loading}
        className="px-3 py-1 text-sm border rounded disabled:opacity-60"
      >
        {loading ? "Refreshing…" : "Refresh data"}
      </button>
      {result && (
        <span className="text-xs text-slate-600">{result}</span>
      )}
    </div>
  );
}

