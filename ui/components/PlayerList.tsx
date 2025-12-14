"use client";

import cx from "classnames";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Matchup from "@/components/Matchup";
import { useBuilder } from "@/lib/store";
import type { UIPlayer } from "@/lib/types";

function Row({ p, inj, teamMatchups }: { p: UIPlayer; inj?: { status?: string; note?: string }; teamMatchups: Record<string, string> }) {
  const router = useRouter();
  const { addToRoster, removeFromRoster, locks, setLocks, excludes, setExcludes, setPlayerMultiplier, canLockPlayer } = useBuilder();

  const toggle = (name: string, list: string[], setter: (v: string[]) => void) => {
    setter(list.includes(name) ? list.filter((n) => n !== name) : [...list, name]);
  };
  const isExcluded = excludes.includes(p.name);
  const open = () => router.push(`/player/${encodeURIComponent(p.espnId ?? p.name)}`);

  const injBadge = inj?.status ? (
    <span
      title={inj?.note || ""}
      className={cx(
        "px-2 py-0.5 rounded text-[11px] border",
        /out/i.test(inj.status)
          ? "bg-red-100 text-red-700 border-red-300"
          : /questionable|probable|limited/i.test(inj.status)
          ? "bg-yellow-100 text-yellow-700 border-yellow-300"
          : "bg-green-100 text-green-700 border-green-300"
      )}
    >
      {inj.status}
    </span>
  ) : (
    <span className="px-2 py-0.5 rounded text-[11px] border bg-green-100 text-green-700 border-green-300">Active</span>
  );



  return (
    <li onClick={open} className="group flex items-center gap-3 border-b last:border-b-0 px-3 py-2 hover:bg-slate-50 cursor-pointer">
      <div className="shrink-0">
        {(() => {
          const isDst = String(p.position).toUpperCase() === "DST";
          const img = isDst ? (p.teamLogo || null) : (p.headshot || null);
          const cls = isDst ? "rounded-full object-contain bg-white" : "rounded-full object-cover";
          return img ? (
            <Image src={img} alt={p.name} width={36} height={36} className={cls} />
          ) : (
            <div className="w-9 h-9 rounded-full bg-slate-200" />
          );
        })()}
      </div>
      <div className="min-w-0 flex-1 flex items-center gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-wide text-slate-500">{p.position}</span>
            <Link prefetch href={`/player/${encodeURIComponent(p.espnId ?? p.name)}`} onClick={(e)=>e.stopPropagation()} className="text-sm font-medium text-blue-700 hover:underline truncate">
              {p.name}
            </Link>
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-1">
              {p.teamLogo && (
                <Image src={p.teamLogo} alt={p.team || ""} width={16} height={16} className="object-contain" />
              )}
            </div>
            {(() => {
              const raw = p.team ? teamMatchups[p.team] : undefined;
              if (!raw) return null;
              const atIdx = raw.indexOf("@");
              if (atIdx === -1) return <Matchup left={p.team} right={undefined} boldTeam={p.team} />;
              const leftTeam = raw.slice(0, atIdx).trim();
              const rest = raw.slice(atIdx + 1).trim();
              const [rightTeam, ...timeParts] = rest.split(/\s+/);
              const timeStr = timeParts.join(" ");
              return (
                <Matchup left={leftTeam} right={rightTeam} time={timeStr} boldTeam={p.team} />
              );
            })()}
            {injBadge}
          </div>
        </div>
        <div className="ml-auto grid grid-cols-4 items-center gap-4 text-right text-sm">
          <div>
            <div className="text-slate-500 text-[11px]">Proj</div>
            <div className="tabular-nums">{p.projection.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-slate-500 text-[11px]">x</div>
            <input
              type="number"
              step={0.1}
              min={0.1}
              max={3}
              value={Number(p.multiplier ?? 1)}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setPlayerMultiplier(p.name, parseFloat(e.target.value))}
              className="w-16 border rounded px-1 py-0.5 text-right"
            />
          </div>
          <div>
            <div className="text-slate-500 text-[11px]">Salary</div>
            <div className="tabular-nums">${p.salary}</div>
          </div>
          <div className="flex items-center justify-end gap-1">
            <button
              aria-label={isExcluded ? "Un-exclude" : "Add"}
              title={isExcluded ? "Un-exclude" : "Add (Shift-click to exclude)"}
              onClick={(e) => {
                e.stopPropagation();
                if (e.shiftKey) { toggle(p.name, excludes, setExcludes); return; }
                if (isExcluded) { toggle(p.name, excludes, setExcludes); } else { addToRoster(p); }
              }}
              className={cx(
                "inline-flex items-center justify-center w-7 h-7 rounded-full border leading-none",
                isExcluded ? "border-rose-500 text-rose-600 hover:bg-rose-50" : "border-emerald-500 text-emerald-600 hover:bg-emerald-50"
              )}
            >
              {isExcluded ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 6h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
              )}
            </button>
            <button
              aria-label={locks.includes(p.name) ? "Unlock" : "Lock"}
              title={locks.includes(p.name) ? "Unlock" : canLockPlayer(p) ? "Lock" : "Position full"}
              onClick={(e) => {
                e.stopPropagation();
                const isLocked = locks.includes(p.name);
                if (isLocked) {
                  setLocks(locks.filter((n) => n !== p.name));
                  removeFromRoster(p.name);
                } else {
                  // Check if we can lock this player
                  if (!canLockPlayer(p)) return;
                  setLocks([...locks, p.name]);
                  addToRoster(p);
                }
              }}
              className={cx(
                "inline-flex items-center justify-center w-7 h-7 rounded-full border leading-none",
                locks.includes(p.name)
                  ? "bg-green-600 border-green-600 text-white"
                  : canLockPlayer(p)
                  ? "border-slate-300 text-slate-600 hover:bg-slate-50"
                  : "border-slate-200 text-slate-300 cursor-not-allowed"
              )}
              disabled={!locks.includes(p.name) && !canLockPlayer(p)}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="11" width="16" height="10" rx="2" stroke="currentColor" strokeWidth="2"/><path d="M8 11V8a4 4 0 1 1 8 0v3" stroke="currentColor" strokeWidth="2"/></svg>
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function PlayerList({ injuries }: { injuries: Record<string, { status?: string; note?: string }> }) {
  const { players, query, posFilter, hideOut, matchups, setMatchups } = useBuilder();
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/matchups.json", { cache: "no-cache" });
        const data = await res.json();
        const teamMap = data.teamMap || {};
        const displayMap: Record<string, string> = {};

        for (const [team, info] of Object.entries(teamMap)) {
          const opp = (info as any).opp;
          const homeAway = (info as any).homeAway;
          const kickoff = (info as any).kickoff;

          // Format kickoff time (HH:MM ET)
          let timeStr = "";
          if (kickoff) {
            const date = new Date(kickoff);
            const hours = date.getUTCHours() - 5; // Convert to ET (rough, no DST handling)
            const mins = date.getUTCMinutes();
            const ampm = hours >= 12 ? "PM" : "AM";
            const displayHours = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
            timeStr = ` ${displayHours}:${mins.toString().padStart(2, "0")}${ampm} ET`;
          }

          // Format as "AWAY @ HOME TIME"
          if (homeAway === "home") {
            displayMap[team] = `${opp} @ ${team}${timeStr}`;
          } else {
            displayMap[team] = `${team} @ ${opp}${timeStr}`;
          }
        }

        setMatchups(displayMap);
      } catch {}
    })();
  }, [setMatchups]);

  const filtered = players.filter((p) => {
    const q = query.trim().toLowerCase();
    if (posFilter !== "ALL" && p.position !== posFilter) return false;
    if (q && !(p.name.toLowerCase().includes(q) || (p.team || "").toLowerCase().includes(q))) return false;
    const inj = p.espnId ? injuries[p.espnId] : undefined;
    if (hideOut && inj && inj.status && /out/i.test(inj.status)) return false;
    return true;
  });

  return (
    <div className="rounded-xl border overflow-hidden">
      <ul>
        {filtered.map((p) => (
          <Row key={p.name} p={p} inj={p.espnId ? injuries[p.espnId] : undefined} teamMatchups={matchups} />
        ))}
      </ul>
    </div>
  );
}
