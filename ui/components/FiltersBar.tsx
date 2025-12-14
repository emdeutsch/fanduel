"use client";

import cx from "classnames";
import { useBuilder } from "@/lib/store";

export default function FiltersBar() {
  const { posFilter, setPosFilter, query, setQuery, hideOut, setHideOut } = useBuilder();

  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      {(["ALL","QB","RB","WR","TE","DST"] as const).map((p) => (
        <button
          key={p}
          onClick={() => setPosFilter(p)}
          className={cx("px-3 py-1 rounded border text-xs", posFilter === p ? "bg-blue-600 text-white border-blue-600" : "bg-white")}
        >
          {p}
        </button>
      ))}
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a player or team" className="ml-auto border rounded px-2 py-1 text-sm w-64" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={hideOut} onChange={(e) => setHideOut(e.target.checked)} /> Hide OUT
      </label>
    </div>
  );
}
