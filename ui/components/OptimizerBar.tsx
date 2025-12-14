"use client";

import { useState } from "react";
import { useBuilder } from "@/lib/store";
import type { LineupRecord } from "@/lib/types";

export default function OptimizerBar() {
  const { locks, excludes, setGenerated, applyGenerated, players } = useBuilder();
  const [count, setCount] = useState(20);
  const [countStr, setCountStr] = useState("20");
  const [busy, setBusy] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [randomness, setRandomness] = useState<Record<string, number>>({ QB: 15, RB: 15, WR: 15, TE: 15, DST: 25 });

  const run = async () => {
    setBusy(true);
    try {
      const n = Math.max(1, Math.min(300, parseInt(countStr || String(count), 10) || count));
      if (n !== count) setCount(n);
      // build overrides map from current players multipliers
      const overrides: Record<string, number> = {};
      for (const pl of players) {
        if (typeof pl.multiplier === "number" && !Number.isNaN(pl.multiplier)) overrides[pl.name] = pl.multiplier as number;
      }
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locks, excludes, randomness, count: n, overrides })
      });
      const data = (await res.json()) as { lineups?: LineupRecord[] };
      setGenerated(data.lineups || []);
      if (data.lineups && data.lineups[0]) applyGenerated(0);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold">Optimizer</span>
        <div className="ml-auto flex items-center gap-2">
          <label className="text-xs text-slate-600">#</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={countStr}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "" || /^[0-9]{0,3}$/.test(v)) setCountStr(v);
            }}
            onBlur={() => {
              const n = Math.max(1, Math.min(300, parseInt(countStr || "" , 10) || count));
              setCount(n);
              setCountStr(String(n));
            }}
            className="w-16 border rounded px-1 py-0.5 text-sm"
            aria-label="Number of lineups"
          />
          <button
            disabled={busy}
            onClick={run}
            className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-sm shadow hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? "Optimizing…" : "Optimize"}
          </button>
          <button
            onClick={() => setShowAdvanced((s) => !s)}
            className="px-2 py-1 text-xs border rounded"
            aria-expanded={showAdvanced}
          >
            {showAdvanced ? "Hide" : "Advanced"}
          </button>
        </div>
      </div>
      {showAdvanced && (
        <div className="pt-2 border-t space-y-2">
          {(["QB","RB","WR","TE","DST"] as const).map((pos) => (
            <div key={pos} className="flex items-center gap-2">
              <span className="text-xs w-8">{pos}</span>
              <input
                type="range"
                min={0}
                max={50}
                step={1}
                value={randomness[pos] ?? 0}
                onChange={(e) => setRandomness({ ...randomness, [pos]: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="text-xs w-8 text-right">{randomness[pos] ?? 0}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
