"use client";

import { useState } from "react";
import { useBuilder } from "@/lib/store";
import type { DPPlayer, LineupRecord } from "@/lib/types";

export default function OptimizerControls() {
  const { locks, excludes, players, clearRoster, addToRoster, setGenerated, applyGenerated } = useBuilder();
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState(false);
  const [randomness, setRandomness] = useState<Record<string, number>>({ QB: 15, RB: 15, WR: 15, TE: 15, DST: 25 });

  const generate = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locks, excludes, randomness, count })
      });
      const data = (await res.json()) as { lineups?: LineupRecord[] };
      setGenerated(data.lineups || []);
      if (data.lineups && data.lineups[0]) applyGenerated(0);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-4 space-y-4">
      <h2 className="font-semibold tracking-tight">Optimizer</h2>
      <div className="space-y-2">
        <label className="block text-sm">Number of lineups</label>
        <input type="number" value={count} min={1} max={300} onChange={(e) => setCount(Number(e.target.value))} className="w-full border rounded px-2 py-1" />
      </div>
      <div className="space-y-2">
        <label className="block text-sm">Randomness (%) by position</label>
        {(["QB","RB","WR","TE","DST"] as const).map((pos) => (
          <div key={pos} className="flex items-center justify-between gap-2">
            <span className="text-sm w-8">{pos}</span>
            <input type="range" min={0} max={50} step={1} value={randomness[pos] ?? 0} onChange={(e) => setRandomness({ ...randomness, [pos]: Number(e.target.value) })} className="flex-1" />
            <span className="w-10 text-right text-sm">{randomness[pos] ?? 0}</span>
          </div>
        ))}
      </div>
      <button disabled={busy} onClick={generate} className="w-full bg-blue-600 text-white rounded-md py-2 disabled:opacity-50 shadow hover:bg-blue-700">
        {busy ? "Optimizing…" : "Optimize"}
      </button>
      <div className="text-xs text-gray-500">Locks: {locks.length} | Excludes: {excludes.length}</div>
    </div>
  );
}
