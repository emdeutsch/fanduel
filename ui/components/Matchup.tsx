"use client";

export default function Matchup({ left, right, time, boldTeam }: { left?: string; right?: string; time?: string; boldTeam?: string }) {
  if (!left && !right) return null;
  const Left = left ? (
    <span className={`${boldTeam && boldTeam.toUpperCase() === left.toUpperCase() ? "font-semibold" : "font-medium"} uppercase`}>{left}</span>
  ) : null;
  const Right = right ? (
    <span className={`${boldTeam && boldTeam.toUpperCase() === right.toUpperCase() ? "font-semibold" : "font-medium"} uppercase`}>{right}</span>
  ) : null;
  return (
    <div className="leading-tight">
      <div className="flex items-center gap-1 text-[13px]">
        {Left}
        <span className="text-slate-500">@</span>
        {Right}
      </div>
      {time ? (
        <div className="text-[10px] uppercase tracking-wide text-slate-500">{time}</div>
      ) : null}
    </div>
  );
}
