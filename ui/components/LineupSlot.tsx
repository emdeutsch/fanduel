"use client";

import Image from "next/image";
import Link from "next/link";
import { useBuilder } from "@/lib/store";
import Matchup from "@/components/Matchup";

type Props = {
  label: string;
  idx: number;
  group: keyof ReturnType<typeof useBuilder>["roster"];
};

export default function LineupSlot({ label, idx, group }: Props) {
  const { roster, removeFromRoster, setRosterMultiplier } = useBuilder();
  const p = roster[group][idx];
  return (
    <div className="border border-slate-200 p-4 bg-white hover:bg-slate-50 transition-colors min-h-[68px] rounded-none">
      {!p ? (
        <div className="flex items-center gap-3 min-w-0">
          <div className="text-[12px] uppercase tracking-wide text-slate-500 shrink-0 w-16">{label}</div>
          <div className="text-[16px] font-medium text-slate-800">Select {label}</div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-8 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            {p.headshot ? (
              <Image src={p.headshot} alt={p.name} width={32} height={32} className="rounded-full" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-200" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[12px] uppercase tracking-wide text-slate-500 inline-flex items-center px-1.5 py-0.5 bg-slate-100">{label}</span>
                <Link href={`/player/${encodeURIComponent(p.espnId ?? p.name)}`} className="text-[16px] font-semibold text-blue-700 hover:underline truncate">
                  {p.name}
                </Link>
              </div>
              <div className="text-[13px] text-slate-600 truncate">
                <Matchup left={p.team} right={"OPP"} time={"1:00PM ET"} boldTeam={p.team} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-8 shrink-0">
            <div className="text-slate-900 font-semibold tabular-nums text-[16px]">${p.salary}</div>
            <div className="grid grid-cols-2 gap-x-5 text-[12px] text-slate-600 text-right items-center">
              <div>
                <div className="uppercase">Proj</div>
                <div className="tabular-nums">{p.projection.toFixed(1)}</div>
              </div>
              <div>
                <div className="uppercase">x</div>
                <input
                  type="number"
                  step={0.1}
                  min={0.1}
                  max={3}
                  value={Number(p.multiplier ?? 1)}
                  onChange={(e) => setRosterMultiplier(group, idx, parseFloat(e.target.value))}
                  className="w-16 border rounded px-1 py-0.5 text-right"
                />
              </div>
            </div>
            <button
              aria-label="Remove"
              title="Remove"
              onClick={() => removeFromRoster(p.name)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-rose-400 text-rose-600 hover:bg-rose-50"
            >
              –
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
