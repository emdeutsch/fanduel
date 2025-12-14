"use client";

import { useBuilder } from "@/lib/store";
import cx from "classnames";
import { SALARY_CAP } from "@/lib/dp";
import LineupSlot from "@/components/LineupSlot";

// Slots moved to dedicated component

export default function LineupPanel() {
  const { salary, projection, capRemaining, roster, clearRoster } = useBuilder();
  const capPct = Math.min(100, Math.round((salary / SALARY_CAP) * 100));
  return (
    <aside className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-5 space-y-4 text-[15px]">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold tracking-tight">Your lineup</h2>
        <button className="text-xs px-3 py-1 rounded-md border hover:bg-slate-50" onClick={clearRoster}>Clear</button>
      </div>
      <div className="overflow-hidden border border-slate-200 divide-y divide-slate-200 rounded-none">
        <LineupSlot label="QB" idx={0} group="QB" />
        {roster.RB.map((_, i) => (
          <LineupSlot key={i} label="RB" idx={i} group="RB" />
        ))}
        {roster.WR.map((_, i) => (
          <LineupSlot key={i} label="WR" idx={i} group="WR" />
        ))}
        {roster.TE.map((_, i) => (
          <LineupSlot key={i} label="TE" idx={i} group="TE" />
        ))}
        {roster.FLEX.map((_, i) => (
          <LineupSlot key={i} label="FLEX" idx={i} group="FLEX" />
        ))}
        {roster.DST.map((_, i) => (
          <LineupSlot key={i} label="DST" idx={i} group="DST" />
        ))}
      </div>
      <div className="rounded-lg border p-3 bg-gradient-to-r from-blue-50 to-indigo-50">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-3">
            <div className="w-28 h-2 bg-slate-200 rounded overflow-hidden">
              <div className={cx("h-2", capPct > 100 ? "bg-rose-500" : "bg-blue-600")} style={{ width: `${capPct}%` }} />
            </div>
            <span className="text-slate-700">${salary} / ${SALARY_CAP}</span>
          </div>
          <div className="text-slate-700">Proj: <span className="font-medium">{projection.toFixed(2)}</span></div>
          <div className="text-slate-500">Remaining: ${capRemaining}</div>
        </div>
      </div>
    </aside>
  );
}
