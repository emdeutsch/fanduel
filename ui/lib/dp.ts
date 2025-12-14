import type { DPPlayer, LineupRecord, Position } from "@/lib/types";

export const SALARY_CAP = 60000;
export const ROSTER_SLOTS: Array<[Exclude<Position, "ALL">, number]> = [
  ["QB", 1],
  ["RB", 2],
  ["WR", 3],
  ["TE", 1],
  ["FLEX", 1],
  ["DST", 1],
];

type PlayersStructure = Array<[DPPlayer[], number]>;

function knapSackDP(
  capacityUnits: number,
  playersStructure: PlayersStructure,
  totalItems: number
) {
  const K: Array<Array<{ Value: number; Players: DPPlayer[] }>> = Array.from(
    { length: totalItems + 1 },
    () =>
      Array.from({ length: capacityUnits + 1 }, () => ({
        Value: 0,
        Players: [],
      }))
  );

  let i = 1;
  for (const positionType of playersStructure) {
    const [playerList, countNeeded] = positionType;
    for (let rep = 0; rep < countNeeded; rep++) {
      const prevIdx = i - 1;
      for (let w = 0; w <= capacityUnits; w++) {
        let bestVal = Number.NEGATIVE_INFINITY;
        let bestPlayers: DPPlayer[] = [];
        for (const player of playerList) {
          if (player.Salary <= w) {
            const prevState = K[prevIdx][w - player.Salary];
            // prevent duplicates across previous selections
            if (prevState.Players.some((pp) => pp.Name === player.Name))
              continue;
            const candidateVal =
              player.Projection *
                (player.Multiplier ?? 1) *
                (player.r_factor ?? 1) +
              prevState.Value;
            if (candidateVal > bestVal) {
              bestVal = candidateVal;
              bestPlayers = [...prevState.Players, player];
            }
          }
        }
        if (bestVal > Number.NEGATIVE_INFINITY) {
          K[i][w] = { Value: bestVal, Players: bestPlayers };
        } else {
          // No feasible pick at this capacity for this slot; carry forward previous state
          K[i][w] = K[prevIdx][w];
        }
      }
      i += 1;
    }
  }
  return K[totalItems][capacityUnits];
}

export function computeLineupValueAndSalary(
  players: DPPlayer[]
): [number, number] {
  let totalProj = 0;
  let totalSalary = 0;
  for (const p of players) {
    totalProj += p.Projection * (p.Multiplier ?? 1) * (p.r_factor ?? 1);
    totalSalary += p.Salary * 100 + 3000;
  }
  return [totalProj, totalSalary];
}

export function enforceSalary(players: DPPlayer[]): boolean {
  const [, totalSalary] = computeLineupValueAndSalary(players);
  return totalSalary <= SALARY_CAP;
}

export function buildPlayersStructure(
  base: Array<{
    name: string;
    position: string;
    team?: string;
    salary: number;
    projection: number;
    multiplier?: number;
    r_factor?: number;
  }>,
  locks: string[],
  excludes: string[],
  randomness: Record<string, number>
): [PlayersStructure, number, DPPlayer[]] {
  const lockedList: DPPlayer[] = base
    .filter((r) => locks.includes(r.name))
    .map((r) => ({
      Name: r.name,
      Position: r.position as any,
      Team: r.team ?? "",
      Salary: Math.floor((r.salary - 3000) / 100),
      Projection: r.projection,
      Multiplier: r.multiplier ?? 1,
      r_factor: 1,
    }));

  const posCounts = new Map<string, number>(
    ROSTER_SLOTS.map(([p, c]) => [p, c])
  );
  for (const lp of lockedList) {
    let posToReduce = lp.Position;
    let cur = posCounts.get(posToReduce) ?? 0;

    // If this position is full and it's FLEX-eligible, count against FLEX instead
    if (cur === 0 && ["RB", "WR", "TE"].includes(lp.Position)) {
      posToReduce = "FLEX";
      cur = posCounts.get("FLEX") ?? 0;
    }

    if (cur > 0) posCounts.set(posToReduce, cur - 1);
  }

  const excludedNames = new Set([...excludes, ...locks]);
  const pool = base.filter((r) => !excludedNames.has(r.name));

  const randFactor = (pos: string) => {
    const r = Number(randomness[pos] ?? 0);
    const lo = 1 - r / 100;
    const hi = 1 + r / 100;
    return Math.random() * (hi - lo) + lo;
  };

  const playersStructure: PlayersStructure = [];
  let totalItems = 0;

  for (const [pos, cnt] of ROSTER_SLOTS) {
    if (pos === "FLEX") {
      const flex = base.filter(
        (r) =>
          ["RB", "WR", "TE"].includes(r.position) && !excludedNames.has(r.name)
      );
      const plist: DPPlayer[] = flex.map((r) => ({
        Name: r.name,
        Position: r.position as any,
        Team: r.team ?? "",
        Salary: Math.floor((r.salary - 3000) / 100),
        Projection: r.projection,
        Multiplier: r.multiplier ?? 1,
        r_factor: randFactor(r.position),
      }));
      const need = Math.max(0, posCounts.get(pos) ?? 0);
      playersStructure.push([plist, need]);
      totalItems += need;
    } else {
      const sub = pool.filter((r) => r.position === pos);
      const plist: DPPlayer[] = sub.map((r) => ({
        Name: r.name,
        Position: pos,
        Team: r.team ?? "",
        Salary: Math.floor((r.salary - 3000) / 100),
        Projection: r.projection,
        Multiplier: r.multiplier ?? 1,
        r_factor: randFactor(pos),
      }));
      const need = Math.max(0, posCounts.get(pos) ?? 0);
      playersStructure.push([plist, need]);
      totalItems += need;
    }
  }

  return [playersStructure, totalItems, lockedList];
}

export function generateLineups(
  base: Array<{
    name: string;
    position: string;
    team?: string;
    salary: number;
    projection: number;
    multiplier?: number;
  }>,
  locks: string[],
  excludes: string[],
  randomness: Record<string, number>,
  count: number
): LineupRecord[] {
  const results: LineupRecord[] = [];
  const seen = new Set<string>();
  let attempts = 0;
  const maxAttempts = 25 * Math.max(1, count);

  while (results.length < count && attempts < maxAttempts) {
    attempts += 1;
    const [structure, totalItems, lockedList] = buildPlayersStructure(
      base,
      locks,
      excludes,
      randomness
    );
    // Compute remaining capacity in DP units. Each DP item uses weight (salary - 3000) / 100,
    // so subtract the base 3000 for each remaining slot (totalItems), not for locked players.
    const spentByLocks = lockedList.reduce(
      (sum, p) => sum + (p.Salary * 100 + 3000),
      0
    );
    let remainingBudget = SALARY_CAP - spentByLocks - 3000 * totalItems;
    let capUnits = Math.max(0, Math.floor(remainingBudget / 100));
    // Debug: log the first few attempts to diagnose empty results
    if (attempts <= 5) {
      const sizeSummary = structure.map(([plist, need]) => ({
        need,
        size: plist.length,
      }));
      // eslint-disable-next-line no-console
      console.log("[DP] attempt", attempts, {
        totalItems,
        sizeSummary,
        spentByLocks,
        remainingBudget,
        capUnits,
      });
    }
    const dpResult = knapSackDP(capUnits, structure, totalItems);
    const lineup = dpResult.Players;
    if (attempts <= 5) {
      const [val, sal] = computeLineupValueAndSalary(lineup);
      // eslint-disable-next-line no-console
      console.log("[DP] result", attempts, {
        picked: lineup.length,
        value: val,
        salary: sal,
      });
    }
    const merged: DPPlayer[] = [...lockedList, ...lineup];
    if (merged.length !== ROSTER_SLOTS.reduce((s, [, c]) => s + c, 0)) continue;
    if (!enforceSalary(merged)) continue;
    const key = JSON.stringify(merged.map((p) => p.Name).sort());
    if (seen.has(key)) continue;
    seen.add(key);
    const [proj, salary] = computeLineupValueAndSalary(merged);
    results.push({ players: merged, projection: proj, salary });
  }
  return results;
}
