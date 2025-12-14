"use client";

import cx from "classnames";

export default function InjuryBadge({ status, note }: { status?: string; note?: string }) {
  if (!status) return <span className="text-xs text-gray-400">-</span>;
  const badgeColor = /out/i.test(status)
    ? "bg-red-100 text-red-700 border-red-300"
    : /questionable|probable|limited/i.test(status)
    ? "bg-yellow-100 text-yellow-700 border-yellow-300"
    : "bg-green-100 text-green-700 border-green-300";
  return (
    <span title={note || ""} className={cx("px-2 py-0.5 rounded text-xs border", badgeColor)}>
      {status}
    </span>
  );
}
