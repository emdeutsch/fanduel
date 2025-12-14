"use client";

import { useRef } from "react";
import Image from "next/image";
import { useBuilder } from "@/lib/store";
import { SALARY_CAP } from "@/lib/dp";

export default function GeneratedLineups() {
  const { generated, applyGenerated, players } = useBuilder();
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  if (!generated || generated.length === 0) {
    return (
      <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-4">
        <div className="text-sm text-slate-500">No lineups yet. Click Optimize.</div>
      </section>
    );
  }

  const byName = new Map(players.map((p) => [p.name, p]));

  return (
    <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold tracking-tight">Generated Lineups</h2>
        <div className="text-xs text-slate-500">{generated.length} total</div>
      </div>
      <div className="flex flex-col gap-4">
        {generated.map((l, i) => {
          return (
            <div key={i} className="border rounded-xl p-4 flex items-start gap-6">
              <div className="flex-1 overflow-x-auto">
                <div className="flex items-start gap-6 min-w-max">
                  {l.players.map((pp, idx) => {
                    const m = byName.get(pp.Name);
                    const isDst = (pp.Position || "").toUpperCase() === "DST";
                    const img = m ? (isDst ? (m.teamLogo || null) : (m.headshot || m.teamLogo || null)) : null;
                    const imgClass = isDst ? "object-contain p-1" : "object-cover";
                    const displayName = m?.name || pp.Name;
                    const proj = m ? m.projection.toFixed(1) : "-";
                    const sal = m ? `$${m.salary}` : "-";
                    return (
                      <div key={idx} className="w-16 text-center">
                        <div className="relative w-14 h-14 mx-auto rounded-full bg-slate-200 overflow-hidden ring-2 ring-white">
                          {img && <Image src={img} alt={pp.Name} fill sizes="56px" className={imgClass} />}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-900 font-medium truncate" title={displayName}>{displayName}</div>
                        <div className="mt-1 text-[11px] text-slate-600 uppercase">{pp.Position}</div>
                        <div className="text-[11px] text-slate-700 tabular-nums">{proj}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">{sal}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="text-right text-sm shrink-0 w-40">
                <div className="tabular-nums">{l.projection.toFixed(2)} proj</div>
                <div className="tabular-nums">${l.salary} / ${SALARY_CAP}</div>
                <button onClick={() => applyGenerated(i)} className="mt-2 px-3 py-1.5 rounded-md border text-sm hover:bg-slate-50 w-full">Apply</button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
