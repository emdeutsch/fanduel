"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { UIPlayer, Position } from "@/lib/types";
import { SALARY_CAP } from "@/lib/dp";
import type { LineupRecord } from "@/lib/types";

export type RosterSlots = {
  QB: (UIPlayer | null)[];
  RB: (UIPlayer | null)[];
  WR: (UIPlayer | null)[];
  TE: (UIPlayer | null)[];
  FLEX: (UIPlayer | null)[];
  DST: (UIPlayer | null)[];
};

type Store = {
  players: UIPlayer[];
  setPlayers: (p: UIPlayer[]) => void;

  query: string;
  setQuery: (q: string) => void;
  posFilter: "ALL" | Exclude<Position, "FLEX">;
  setPosFilter: (p: Store["posFilter"]) => void;
  hideOut: boolean;
  setHideOut: (b: boolean) => void;

  locks: string[];
  setLocks: (v: string[]) => void;
  excludes: string[];
  setExcludes: (v: string[]) => void;
  canLockPlayer: (player: UIPlayer) => boolean;

  roster: RosterSlots;
  addToRoster: (player: UIPlayer) => void;
  removeFromRoster: (playerName: string) => void;
  clearRoster: () => void;
  setRosterMultiplier: (group: keyof RosterSlots, index: number, mult: number) => void;
  setPlayerMultiplier: (playerName: string, mult: number) => void;

  salary: number;
  projection: number;
  capRemaining: number;

  generated: LineupRecord[];
  setGenerated: (l: LineupRecord[]) => void;
  applyGenerated: (index: number) => void;

  injuries: Record<string, { status?: string; note?: string }>;
  injuriesFetchedAt: number | null;
  setInjuries: (m: Record<string, { status?: string; note?: string }>) => void;

  saved: LineupRecord[];
  saveCurrentLineup: () => void;
  removeSaved: (index: number) => void;
  applySaved: (index: number) => void;

  matchups: Record<string, string>;
  setMatchups: (m: Record<string, string>) => void;
};

const BuilderContext = createContext<Store | null>(null);

export function BuilderProvider({ children }: { children: React.ReactNode }) {
  const [players, _setPlayers] = useState<UIPlayer[]>([]);
  // simple in-memory cache for players/news/injuries between navigations
  // if players were already loaded, skip refetch in page
  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState<Store["posFilter"]>("ALL");
  const [hideOut, setHideOut] = useState(true);
  const [locks, setLocks] = useState<string[]>([]);
  const [excludes, setExcludes] = useState<string[]>([]);
  const [generated, setGenerated] = useState<LineupRecord[]>([]);
  const [saved, setSaved] = useState<LineupRecord[]>([]);
  const [injuries, _setInjuries] = useState<Record<string, { status?: string; note?: string }>>({});
  const [injuriesFetchedAt, setInjuriesFetchedAt] = useState<number | null>(null);
  const setInjuries = (m: Record<string, { status?: string; note?: string }>) => {
    _setInjuries(m);
    setInjuriesFetchedAt(Date.now());
  };
  const [matchups, setMatchups] = useState<Record<string, string>>({});

  // Track multipliers separately for persistence
  // Load multipliers synchronously on initialization
  const [multipliers, setMultipliers] = useState<Record<string, number>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem("player_multipliers") : null;
      if (raw) {
        const mult = JSON.parse(raw);
        if (typeof mult === "object" && mult !== null) {
          return mult;
        }
      }
    } catch {}
    return {};
  });

  // Wrapper for setPlayers that applies saved multipliers
  const setPlayers = (newPlayers: UIPlayer[]) => {
    const playersWithMultipliers = newPlayers.map(p => ({
      ...p,
      multiplier: multipliers[p.name] || p.multiplier || 1
    }));
    _setPlayers(playersWithMultipliers);
  };

  const [roster, setRoster] = useState<RosterSlots>({
    QB: [null],
    RB: [null, null],
    WR: [null, null, null],
    TE: [null],
    FLEX: [null],
    DST: [null],
  });

  const { salary, projection, capRemaining } = useMemo(() => {
    let salary = 0;
    let projection = 0;
    for (const arr of Object.values(roster)) {
      for (const p of arr) {
        if (!p) continue;
        salary += p.salary;
        projection += p.projection * (p.multiplier ?? 1);
      }
    }
    return { salary, projection, capRemaining: SALARY_CAP - salary };
  }, [roster]);

  const addToRoster = (player: UIPlayer) => {
    const pos = player.position;
    const next = { ...roster } as RosterSlots;
    const assign = (key: keyof RosterSlots) => {
      const idx = next[key].findIndex((s) => s === null);
      if (idx !== -1) next[key][idx] = player;
      return idx !== -1;
    };
    if (pos === "RB" || pos === "WR" || pos === "TE") {
      if (!assign(pos)) assign("FLEX");
    } else {
      assign(pos as keyof RosterSlots);
    }
    setRoster(next);
  };

  const removeFromRoster = (playerName: string) => {
    const next = { ...roster } as RosterSlots;
    (Object.keys(next) as Array<keyof RosterSlots>).forEach((k) => {
      next[k] = next[k].map((p) => (p && p.name === playerName ? null : p));
    });
    setRoster(next);
  };

  const setRosterMultiplier = (group: keyof RosterSlots, index: number, mult: number) => {
    setRoster((prev) => {
      const next: RosterSlots = {
        QB: [...prev.QB],
        RB: [...prev.RB],
        WR: [...prev.WR],
        TE: [...prev.TE],
        FLEX: [...prev.FLEX],
        DST: [...prev.DST],
      };
      const row = next[group][index];
      if (row) {
        const clamped = Math.max(0.1, Math.min(3, Number.isFinite(mult) ? mult : 1));
        next[group][index] = { ...row, multiplier: clamped } as any;
        // keep also the master players pool in sync by name
        const playerName = row.name;
        // Update the multipliers mapping for persistence
        setMultipliers((prev) => ({ ...prev, [playerName]: clamped }));
        _setPlayers((prevPlayers) => prevPlayers.map((pp) => (pp.name === playerName ? { ...pp, multiplier: clamped } : pp)));
      }
      return next;
    });
  };

  const setPlayerMultiplier = (playerName: string, mult: number) => {
    const clamped = Math.max(0.1, Math.min(3, Number.isFinite(mult) ? mult : 1));

    // Update the multipliers mapping for persistence
    setMultipliers((prev) => ({ ...prev, [playerName]: clamped }));

    _setPlayers((prev) => prev.map((p) => (p.name === playerName ? { ...p, multiplier: clamped } : p)));
    // keep roster in sync
    setRoster((prev) => {
      const next: RosterSlots = {
        QB: prev.QB.map((p) => (p && p.name === playerName ? { ...p, multiplier: clamped } : p)) as any,
        RB: prev.RB.map((p) => (p && p.name === playerName ? { ...p, multiplier: clamped } : p)) as any,
        WR: prev.WR.map((p) => (p && p.name === playerName ? { ...p, multiplier: clamped } : p)) as any,
        TE: prev.TE.map((p) => (p && p.name === playerName ? { ...p, multiplier: clamped } : p)) as any,
        FLEX: prev.FLEX.map((p) => (p && p.name === playerName ? { ...p, multiplier: clamped } : p)) as any,
        DST: prev.DST.map((p) => (p && p.name === playerName ? { ...p, multiplier: clamped } : p)) as any,
      };
      return next;
    });
  };

  const clearRoster = () => {
    setRoster({
      QB: [null],
      RB: [null, null],
      WR: [null, null, null],
      TE: [null],
      FLEX: [null],
      DST: [null],
    });
  };

  const canLockPlayer = (player: UIPlayer): boolean => {
    // Position limits
    const POSITION_LIMITS: Record<string, number> = {
      QB: 1,
      RB: 2,
      WR: 3,
      TE: 1,
      DST: 1,
    };

    // Count locked players by position
    const lockedPlayers = players.filter((p) => locks.includes(p.name));
    const positionCounts = new Map<string, number>();

    for (const pos of ["QB", "RB", "WR", "TE", "DST"]) {
      positionCounts.set(pos, 0);
    }

    for (const lp of lockedPlayers) {
      const count = positionCounts.get(lp.position) ?? 0;
      positionCounts.set(lp.position, count + 1);
    }

    const pos = player.position;
    const currentCount = positionCounts.get(pos) ?? 0;
    const posLimit = POSITION_LIMITS[pos] ?? 0;

    // For QB and DST: simple check
    if (pos === "QB" || pos === "DST") {
      return currentCount < posLimit;
    }

    // For RB/WR/TE: check position limit first
    if (currentCount < posLimit) {
      return true;
    }

    // Position is full, check if FLEX is available
    // FLEX can hold one RB/WR/TE, so count how many are already overflow
    const rbCount = positionCounts.get("RB") ?? 0;
    const wrCount = positionCounts.get("WR") ?? 0;
    const teCount = positionCounts.get("TE") ?? 0;

    const rbOverflow = Math.max(0, rbCount - (POSITION_LIMITS["RB"] ?? 0));
    const wrOverflow = Math.max(0, wrCount - (POSITION_LIMITS["WR"] ?? 0));
    const teOverflow = Math.max(0, teCount - (POSITION_LIMITS["TE"] ?? 0));

    const totalFlexUsed = rbOverflow + wrOverflow + teOverflow;

    // FLEX has 1 slot, so if totalFlexUsed < 1, we can use FLEX
    return totalFlexUsed < 1;
  };

  const applyGenerated = (index: number) => {
    if (!generated[index]) return;
    const lineup = generated[index];
    const byName = new Map(players.map((p) => [p.name, p]));
    const empty: RosterSlots = { QB: [null], RB: [null, null], WR: [null, null, null], TE: [null], FLEX: [null], DST: [null] };
    const next = { ...empty } as RosterSlots;
    const assign = (key: keyof RosterSlots, pl: UIPlayer) => {
      const idx = next[key].findIndex((s) => s === null);
      if (idx !== -1) next[key][idx] = pl;
    };
    for (const p of lineup.players) {
      const pl = byName.get(p.Name);
      if (!pl) continue;
      if (p.Position === "RB" || p.Position === "WR" || p.Position === "TE") {
        assign(p.Position, pl);
        assign("FLEX", pl);
      } else {
        assign(p.Position as keyof RosterSlots, pl);
      }
    }
    setRoster(next);
  };


  // Save multipliers whenever they change
  useEffect(() => {
    try {
      window.localStorage.setItem("player_multipliers", JSON.stringify(multipliers));
    } catch {}
  }, [multipliers]);


  // Saved lineups: localStorage hydrate/persist
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("saved_lineups");
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setSaved(arr);
      }
    } catch {}
    // run once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("saved_lineups", JSON.stringify(saved));
    } catch {}
  }, [saved]);

  const saveCurrentLineup = () => {
    // build DP-like players from current roster
    const picks: any[] = [];
    (Object.entries(roster) as Array<[keyof RosterSlots, (UIPlayer|null)[]]>).forEach(([g, arr]) => {
      arr.forEach((pl) => {
        if (!pl) return;
        picks.push({
          Name: pl.name,
          Position: g === "FLEX" ? pl.position : (g as any),
          Team: pl.team || "",
          Salary: Math.floor((pl.salary - 3000) / 100),
          Projection: pl.projection,
          Multiplier: pl.multiplier ?? 1,
        });
      });
    });
    if (picks.length === 0) return;
    const proj = picks.reduce((s, p) => s + p.Projection * (p.Multiplier ?? 1), 0);
    const sal = (Object.values(roster) as any[]).flat().filter(Boolean).reduce((s: number, pl: any) => s + (pl?.salary || 0), 0);
    const record: LineupRecord = { players: picks, projection: proj, salary: sal } as any;
    setSaved((prev) => [record, ...prev].slice(0, 100));
  };

  const removeSaved = (index: number) => {
    setSaved((prev) => prev.filter((_, i) => i !== index));
  };

  const applySaved = (index: number) => {
    const r = saved[index];
    if (!r) return;
    const byName = new Map(players.map((p) => [p.name, p]));
    const empty: RosterSlots = { QB: [null], RB: [null, null], WR: [null, null, null], TE: [null], FLEX: [null], DST: [null] };
    const next = { ...empty } as RosterSlots;
    const assign = (key: keyof RosterSlots, pl: UIPlayer) => {
      const idx = next[key].findIndex((s) => s === null);
      if (idx !== -1) next[key][idx] = pl;
    };
    for (const p of r.players as any[]) {
      const pl = byName.get(p.Name);
      if (!pl) continue;
      if (p.Position === "RB" || p.Position === "WR" || p.Position === "TE") {
        assign(p.Position, pl);
        assign("FLEX", pl);
      } else {
        assign(p.Position as keyof RosterSlots, pl);
      }
    }
    setRoster(next);
  };

  const value: Store = {
    players,
    setPlayers,
    query,
    setQuery,
    posFilter,
    setPosFilter,
    hideOut,
    setHideOut,
    locks,
    setLocks,
    excludes,
    setExcludes,
    canLockPlayer,
    roster,
    addToRoster,
    removeFromRoster,
    clearRoster,
    setRosterMultiplier,
    setPlayerMultiplier,
    salary,
    projection,
    capRemaining,
    generated,
    setGenerated,
    applyGenerated,
    injuries,
    injuriesFetchedAt,
    setInjuries,
    saved,
    saveCurrentLineup,
    removeSaved,
    applySaved,
    matchups,
    setMatchups,
  };

  return (
    <BuilderContext.Provider value={value}>{children}</BuilderContext.Provider>
  );
}

export function useBuilder() {
  const ctx = useContext(BuilderContext);
  if (!ctx) throw new Error("useBuilder must be used within BuilderProvider");
  return ctx;
}
