"use client";

import { useEffect, useState } from "react";
import { useBuilder } from "@/lib/store";
import FiltersBar from "@/components/FiltersBar";
import PlayerList from "@/components/PlayerList";
import LineupPanel from "@/components/LineupPanel";
import OptimizerBar from "@/components/OptimizerBar";
import GeneratedLineups from "@/components/GeneratedLineups";

function HomeInner() {
  const { setPlayers, players, injuries, injuriesFetchedAt, setInjuries } = useBuilder();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const hadPlayers = players && players.length > 0;
      const injuriesStale = !injuriesFetchedAt || Date.now() - injuriesFetchedAt > 5 * 60 * 1000;
      try {
        if (!hadPlayers) {
          const pRes = await fetch("/api/players", { cache: "no-store" });
          const pdata = await pRes.json();
          setPlayers(pdata.players ?? []);
        }
        if (injuriesStale) {
          const iRes = await fetch("/api/injuries", { cache: "no-store" });
          const idata = await iRes.json();
          const map: Record<string, { status?: string; note?: string }> = {};
          for (const r of idata.injuries ?? []) {
            if (r.playerId) map[String(r.playerId)] = { status: r.status, note: r.note };
          }
          setInjuries(map);
        }
      } catch (e: any) {
        setError(String(e));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [setPlayers, players, injuriesFetchedAt, setInjuries]);

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <OptimizerBar />
          <div className="bg-white rounded-xl shadow-sm ring-1 ring-slate-200 p-4 flex flex-col max-h-[calc(100vh-220px)] overflow-hidden">
            <div className="flex items-center justify-between mb-3 shrink-0">
              <h2 className="font-medium">Available players</h2>
              {loading && <span className="text-sm text-gray-500">Loading…</span>}
            </div>
            {error && <div className="text-red-600 text-sm mb-2">{error}</div>}
            <div className="shrink-0"><FiltersBar /></div>
            <div className="flex-1 overflow-auto">
              <PlayerList injuries={injuries} />
            </div>
          </div>
        </div>
        <div className="lg:col-span-5 lg:sticky lg:top-16 self-start">
          <div className="space-y-4 max-h-[calc(100vh-220px)] overflow-auto">
            <LineupPanel />
          </div>
        </div>
      </section>
      <GeneratedLineups />
    </main>
  );
}

export default function Home() {
  return <HomeInner />;
}
