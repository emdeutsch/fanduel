export type Position = "QB" | "RB" | "WR" | "TE" | "DST" | "FLEX";

export interface Player {
  name: string;
  salary: number;
  projection: number;
  multiplier?: number;
  team?: string;
  position: Exclude<Position, "FLEX">;
}

export interface UIPlayer extends Player {
  teamLogo?: string;
  teamEspnId?: string;
  headshot?: string;
  espnId?: string;
}

export interface DPPlayer {
  Name: string;
  Position: Exclude<Position, "FLEX">;
  Team: string;
  Salary: number; // scaled units
  Projection: number;
  Multiplier: number;
  r_factor: number;
}

export interface LineupRecord {
  players: DPPlayer[];
  projection: number;
  salary: number; // actual dollars
}
