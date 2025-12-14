"use client";

import { useBuilder } from "@/lib/store";

export default function SavedPage() {
  const { saved, removeSaved, applySaved } = useBuilder();
  return (
    <main className="mx-auto max-w-5xl p-6 space-y-6">
      <h1 className="text-2xl font-semibold">Saved lineups</h1>
      {saved.length === 0 ? (
        <div className="text-sm text-slate-600">No saved lineups yet.</div>
      ) : (
        <ul className="space-y-3">
          {saved.map((r, i) => (
            <li key={i} className="border rounded p-3 flex items-center justify-between">
              <div className="text-sm text-slate-700">Proj {r.projection.toFixed(2)} • ${r.salary}</div>
              <div className="space-x-2">
                <button className="px-3 py-1.5 border rounded text-sm" onClick={() => applySaved(i)}>Load</button>
                <button className="px-3 py-1.5 border rounded text-sm" onClick={() => removeSaved(i)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
