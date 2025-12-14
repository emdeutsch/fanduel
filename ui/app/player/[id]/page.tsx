"use client";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";

type PlayerRow = {
  name: string;
  position: string;
  salary: number;
  projection: number;
  multiplier?: number;
  team?: string;
  teamLogo?: string;
  teamEspnId?: string;
  headshot?: string;
  espnId?: string;
};

function normalizeName(name: string): string {
  return String(name || "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .replace(/\b(JR|SR|III|II|IV)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function PlayerPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(String(params?.id || ""));
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [playersLoading, setPlayersLoading] = useState(true);
  const [news, setNews] = useState<Array<{ id: string; headline: string; link?: string; published: string }>>([]);
  const [injury, setInjury] = useState<{ status?: string; practiceStatus?: string; note?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usedAthleteNews, setUsedAthleteNews] = useState(false);
  const [seasonStats, setSeasonStats] = useState<Array<any>>([]);
  const [gameLogs, setGameLogs] = useState<Array<any>>([]);

  // Utility: choose stat metrics dynamically by position and data availability
  const metricDefs: Record<string, Array<{ label: string; keys: string[] }>> = {
    QB: [
      { label: "Pass Yds", keys: ["passing_yards", "pass_yards"] },
      { label: "TD", keys: ["passing_tds", "pass_tds"] },
      { label: "INT", keys: ["interceptions", "ints"] },
    ],
    RB: [
      { label: "Rush Yds", keys: ["rushing_yards", "rush_yards"] },
      { label: "Rush TD", keys: ["rushing_tds", "rush_tds"] },
      { label: "Rec", keys: ["receptions", "rec"] },
      { label: "Rec Yds", keys: ["receiving_yards", "rec_yards"] },
    ],
    WR: [
      { label: "Rec", keys: ["receptions", "rec"] },
      { label: "Tgt", keys: ["targets", "receiving_targets"] },
      { label: "Rec Yds", keys: ["receiving_yards", "rec_yards"] },
      { label: "Rec TD", keys: ["receiving_tds", "rec_tds"] },
    ],
    TE: [
      { label: "Rec", keys: ["receptions", "rec"] },
      { label: "Tgt", keys: ["targets", "receiving_targets"] },
      { label: "Rec Yds", keys: ["receiving_yards", "rec_yards"] },
      { label: "Rec TD", keys: ["receiving_tds", "rec_tds"] },
    ],
    DST: [
      { label: "PtsA", keys: ["points_allowed", "pa"] },
      { label: "Sacks", keys: ["sacks"] },
      { label: "INT", keys: ["interceptions", "ints"] },
      { label: "TD", keys: ["touchdowns", "tds"] },
    ],
  };

  function resolveMetricKey(obj: any, keys: string[]): string | null {
    for (const k of keys) if (k in (obj || {})) return k;
    return null;
  }

  function chooseMetrics(samples: any[], position: string): Array<{ label: string; key: string }> {
    const defs = metricDefs[position as keyof typeof metricDefs] || [
      { label: "Yds", keys: ["yards", "total_yards", "scrimmage_yards"] },
      { label: "TD", keys: ["tds", "touchdowns"] },
    ];
    const sample = samples.find((s) => s && typeof s === "object") || {};
    const chosen: Array<{ label: string; key: string }> = [];
    for (const d of defs) {
      const k = resolveMetricKey(sample, d.keys);
      if (k) chosen.push({ label: d.label, key: k });
    }
    // cap to 4 cols for compactness
    return chosen.slice(0, 4);
  }

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      setPlayersLoading(true);
      try {
        const res = await fetch("/api/players", { cache: "no-store" });
        const data = await res.json();
        if (!mounted) return;
        setPlayers(data.players ?? []);
      } catch (e: any) {
        if (!mounted) return;
        setError(String(e));
      } finally {
        if (mounted) setPlayersLoading(false);
      }
    };
    run();
    return () => {
      mounted = false;
    };
  }, []);

  const player = useMemo(() => {
    const byId = players.find((p) => (p.espnId || "") === id);
    if (byId) return byId;
    return players.find((p) => normalizeName(p.name) === normalizeName(id));
  }, [players, id]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!player) return;
      try {
        const injUrl = player.teamEspnId ? `/api/injuries?teamId=${encodeURIComponent(player.teamEspnId)}` : "/api/injuries";
        // Use name-based player news via Google News RSS through our API
        const newsUrl = `/api/news?name=${encodeURIComponent(player.name)}`;
        const [injRes, newsRes, statsRes] = await Promise.all([
          fetch(injUrl, { cache: "no-store" }),
          fetch(newsUrl, { cache: "no-store" }),
          player.espnId ? fetch(`/api/player_stats?espnId=${encodeURIComponent(player.espnId)}&seasons=${new Date().getFullYear()},${new Date().getFullYear()-1}&name=${encodeURIComponent(player.name)}`, { cache: "no-store" }) : Promise.resolve(null as any),
        ]);
        const injData = await injRes.json();
        const newsData = await newsRes.json();
        const statsData = statsRes ? await statsRes.json() : { seasons: [], games: [] };
        if (!mounted) return;
        const list: Array<{ teamId: string; playerId?: string; playerName: string; status?: string; practiceStatus?: string; note?: string }> = injData.injuries ?? [];
        const match = list.find(
          (r) => (player.espnId && r.playerId === String(player.espnId)) || normalizeName(r.playerName) === normalizeName(player.name)
        );
        setInjury(match ? { status: match.status, practiceStatus: match.practiceStatus, note: match.note } : null);
        const items = (newsData.news ?? []) as Array<{ id: string; headline: string; link?: string; published: string }>;
        setNews(items.slice(0, 8));
        setUsedAthleteNews(true);
        setSeasonStats(Array.isArray(statsData.seasons) ? statsData.seasons : []);
        setGameLogs(Array.isArray(statsData.games) ? statsData.games.slice(0, 10) : []);
      } catch (e: any) {
        if (!mounted) return;
        setError(String(e));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    setLoading(true);
    load();
    return () => {
      mounted = false;
    };
  }, [player]);

  if (playersLoading && players.length === 0) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <div className="text-sm text-gray-500">Loading player…</div>
      </main>
    );
  }

  if (!player) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <div className="text-sm text-gray-500">Player not found.</div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl p-6 space-y-6">
      <div>
        <a href="/" className="text-sm text-blue-700 hover:underline">← Back to lineup builder</a>
      </div>
      {error && <div className="text-red-600 text-sm">{error}</div>}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center gap-4">
          {player.headshot && (
            <Image
              src={player.headshot}
              alt={player.name}
              width={80}
              height={80}
              className="w-20 h-20 rounded-full object-cover"
              sizes="80px"
            />
          )}
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold">{player.name}</h1>
              {player.teamLogo && (
                <Image
                  src={player.teamLogo}
                  alt={player.team || "Team"}
                  width={24}
                  height={24}
                  className="w-6 h-6 object-contain"
                  sizes="24px"
                />
              )}
              <span className="text-sm text-gray-600">{player.team}</span>
            </div>
            <div className="text-sm text-gray-600 mt-1">
              <span className="mr-3">Pos: {player.position}</span>
              <span className="mr-3">Salary: {player.salary}</span>
              <span className="mr-3">Proj: {player.projection.toFixed(2)}</span>
              <span>Mult: {(player.multiplier ?? 1).toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <section className="md:col-span-2 bg-white rounded-lg shadow p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-medium">Latest Player News</h2>
            {loading && <span className="text-xs text-gray-500">Loading…</span>}
          </div>
          {news.length === 0 ? (
            <div className="text-sm text-gray-500">No news available.</div>
          ) : (
            <ul className="divide-y">
              {news.map((n) => (
                <li key={n.id} className="py-2">
                  <a href={n.link ?? "#"} target="_blank" rel="noreferrer" className="hover:underline">
                    {n.headline}
                  </a>
                  <div className="text-xs text-gray-500">{new Date(n.published).toLocaleString()}</div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="bg-white rounded-lg shadow p-4 space-y-3">
          <h2 className="font-medium">Injury Status</h2>
          {!injury ? (
            <div className="text-sm text-gray-500">No current injury status reported.</div>
          ) : (
            <div className="text-sm">
              {injury.status && (
                <div>
                  <span className="font-medium">Status:</span> {injury.status}
                </div>
              )}
              {injury.practiceStatus && (
                <div>
                  <span className="font-medium">Practice:</span> {injury.practiceStatus}
                </div>
              )}
              {injury.note && <div className="mt-1 text-gray-700">{injury.note}</div>}
            </div>
          )}
          {player.espnId && <div className="text-xs text-gray-500">ESPN ID: {player.espnId}</div>}
        </aside>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <section className="bg-white rounded-lg shadow p-4 md:col-span-2">
          <h2 className="font-medium mb-3">Recent Games</h2>
          {gameLogs.length === 0 ? (
            <div className="text-sm text-gray-500">No recent games available.</div>
          ) : (
            <div className="overflow-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Season</th>
                    <th className="px-2 py-1 text-left">Week</th>
                    <th className="px-2 py-1 text-left">Opp</th>
                    {chooseMetrics(gameLogs, player.position).map((m) => (
                      <th key={m.key} className="px-2 py-1 text-right">{m.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gameLogs.map((g, i) => (
                    <tr key={i} className={i % 2 ? "bg-gray-50" : "bg-white"}>
                      <td className="px-2 py-1">{g.season}</td>
                      <td className="px-2 py-1">{g.week}</td>
                      <td className="px-2 py-1">{g.opponent || ""}</td>
                      {chooseMetrics(gameLogs, player.position).map((m) => (
                        <td key={m.key} className="px-2 py-1 text-right">{Number(g[m.key] ?? 0)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside className="bg-white rounded-lg shadow p-4">
          <h2 className="font-medium mb-2">Season Summary</h2>
          {seasonStats.length === 0 ? (
            <div className="text-sm text-gray-500">No season data.</div>
          ) : (
            <ul className="text-sm space-y-2">
              {seasonStats.map((s: any, idx: number) => (
                <li key={idx} className="border rounded p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{s.season}</span>
                    <span className="text-gray-600">{s.team_abbr || player.team}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 mt-1 text-gray-700">
                    <span>G: {s.games ?? "-"}</span>
                    {chooseMetrics([s], player.position).map((m) => (
                      <span key={m.key}>{m.label}: {Number(s[m.key] ?? 0)}</span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
