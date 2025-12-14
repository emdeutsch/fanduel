"use client";

import cx from "classnames";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useBuilder } from "@/lib/store";
import type { UIPlayer } from "@/lib/types";

function Row({ p, inj }: { p: UIPlayer; inj?: { status?: string; note?: string } }) {
  const { addToRoster, locks, setLocks, excludes, setExcludes } = useBuilder();
  const router = useRouter();
  const toggle = (name: string, list: string[], setter: (v: string[]) => void) => {
    setter(list.includes(name) ? list.filter((n) => n !== name) : [...list, name]);
  };
  const badgeColor = inj?.status
    ? /out/i.test(inj.status)
      ? "bg-red-100 text-red-700 border-red-300"
      : /questionable|probable|limited/i.test(inj.status)
      ? "bg-yellow-100 text-yellow-700 border-yellow-300"
      : "bg-green-100 text-green-700 border-green-300"
    : "";
  const openPlayer = () => router.push(`/player/${encodeURIComponent(p.espnId ?? p.name)}`);
  return (
    <tr className="odd:bg-white even:bg-gray-50">
      <td className="px-2 py-1 cursor-pointer" onClick={openPlayer}>
        <div className="flex items-center gap-2">
          {p.headshot && (
            <Image src={p.headshot} alt={p.name} width={24} height={24} className="rounded-full object-cover" />
          )}
          <Link prefetch href={`/player/${encodeURIComponent(p.espnId ?? p.name)}`} className="hover:underline" onClick={(e)=>e.stopPropagation()}>
            {p.name}
          </Link>
        </div>
      </td>
      <td className="px-2 py-1">{p.position}</td>
      <td className="px-2 py-1">
        <div className="flex items-center gap-2">
          {p.teamLogo && (
            <Image src={p.teamLogo} alt={p.team || ""} width={20} height={20} className="object-contain" />
          )}
          <span>{p.team}</span>
        </div>
      </td>
      <td className="px-2 py-1">
        {inj?.status ? (
          <span title={inj?.note || ""} className={cx("px-2 py-0.5 rounded text-xs border", badgeColor)}>
            {inj.status}
          </span>
        ) : (
          <span className={cx("px-2 py-0.5 rounded text-xs border", "bg-green-100 text-green-700 border-green-300")}>
            Active
          </span>
        )}
      </td>
      <td className="px-2 py-1 text-right">{p.salary}</td>
      <td className="px-2 py-1 text-right">{p.projection.toFixed(2)}</td>
      <td className="px-2 py-1 text-right">{(p.multiplier ?? 1).toFixed(2)}</td>
      <td className="px-2 py-1 text-right">
        <button className="px-2 py-0.5 rounded text-xs border" onClick={(e)=>{e.stopPropagation(); addToRoster(p);}}>
          Add
        </button>
      </td>
      <td className="px-2 py-1 text-right">
        <button
          className={cx("px-2 py-0.5 rounded text-xs border", locks.includes(p.name) ? "bg-green-600 text-white border-green-600" : "bg-white")}
          onClick={(e)=>{e.stopPropagation(); toggle(p.name, locks, setLocks);}}
        >
          {locks.includes(p.name) ? "Locked" : "Lock"}
        </button>
      </td>
      <td className="px-2 py-1 text-right">
        <button
          className={cx("px-2 py-0.5 rounded text-xs border", excludes.includes(p.name) ? "bg-red-600 text-white border-red-600" : "bg-white")}
          onClick={(e)=>{e.stopPropagation(); toggle(p.name, excludes, setExcludes);}}
        >
          {excludes.includes(p.name) ? "Excluded" : "Exclude"}
        </button>
      </td>
    </tr>
  );
}

export default function PlayerTable({ injuries }: { injuries: Record<string, { status?: string; note?: string }> }) {
  const { players, query, posFilter, hideOut } = useBuilder();

  const filtered = players.filter((p) => {
    const q = query.trim().toLowerCase();
    if (posFilter !== "ALL" && p.position !== posFilter) return false;
    if (q && !(p.name.toLowerCase().includes(q) || (p.team || "").toLowerCase().includes(q))) return false;
    const inj = p.espnId ? injuries[p.espnId] : undefined;
    if (hideOut && inj && inj.status && /out/i.test(inj.status)) return false;
    return true;
  });

  return (
    <div className="max-h-[560px] overflow-auto border rounded-lg">
      <table className="min-w-full text-sm">
        <thead className="sticky top-0 bg-gray-100 text-gray-700">
          <tr>
            <th className="px-2 py-2 text-left">Player</th>
            <th className="px-2 py-2 text-left">Pos</th>
            <th className="px-2 py-2 text-left">Team</th>
            <th className="px-2 py-2 text-left">Status</th>
            <th className="px-2 py-2 text-right">$</th>
            <th className="px-2 py-2 text-right">Proj</th>
            <th className="px-2 py-2 text-right">x</th>
            <th className="px-2 py-2 text-right">Add</th>
            <th className="px-2 py-2 text-right">L</th>
            <th className="px-2 py-2 text-right">X</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((p) => (
            <Row key={p.name} p={p} inj={p.espnId ? injuries[p.espnId] : undefined} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
