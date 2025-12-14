import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { generateLineups } from "@/lib/dp";

type Body = {
  locks: string[];
  excludes: string[];
  randomness: Record<string, number>;
  count: number;
  overrides?: Record<string, number>; // name -> multiplier override from client
};

type RawRow = {
  name: string;
  salary: number;
  projection?: number;
  multiplier?: number;
  team?: string;
};

const FILES: Record<string, string> = {
  QB: "qb.json",
  RB: "rb.json",
  WR: "wr.json",
  TE: "te.json",
  DST: "dst.json",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const {
      locks = [],
      excludes = [],
      randomness = {},
      count = 20,
      overrides = {},
    } = (await req.json()) as Body;
    const root = path.resolve(process.cwd(), "..");
    const rows: Array<{
      name: string;
      salary: number;
      projection: number;
      multiplier?: number;
      team?: string;
      position: string;
    }> = [];
    for (const [pos, file] of Object.entries(FILES)) {
      const p = path.join(root, file);
      if (!fs.existsSync(p)) continue;
      const content = fs.readFileSync(p, "utf8");
      const arr = JSON.parse(content) as RawRow[];
      for (const r of arr) {
        rows.push({
          name: r.name,
          salary: Number(r.salary ?? 0),
          projection: Number(r.projection ?? 0),
          multiplier:
            typeof overrides[r.name] === "number"
              ? Number(overrides[r.name])
              : typeof r.multiplier === "number"
              ? r.multiplier
              : 1,
          team: r.team ?? "",
          position: pos,
        });
      }
    }
    // Log input summary
    console.log("/api/generate input:", {
      players: rows.length,
      posCounts: rows.reduce((acc: Record<string, number>, r) => {
        acc[r.position] = (acc[r.position] || 0) + 1;
        return acc;
      }, {}),
      locks: locks.length,
      excludes: excludes.length,
      count,
      rand: randomness,
    });

    const lineups = generateLineups(
      rows,
      locks,
      excludes,
      randomness,
      Math.max(1, Math.min(300, Number(count) || 20))
    );
    // Debug: basic summary in server logs
    console.log("/api/generate summary:", {
      reqCount: count,
      produced: lineups.length,
      locks: locks.length,
      excludes: excludes.length,
    });
    return NextResponse.json({ lineups });
  } catch (e: any) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
