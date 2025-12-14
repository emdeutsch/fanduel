import fs from "node:fs";
import path from "node:path";

type CacheEntry<T> = {
  data: T;
  cachedAt: number; // epoch ms
  ttlMs: number;
};

const CACHE_DIR = path.join(process.cwd(), ".next", "cache", "api-cache");

function ensureDir(p: string) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function keyToPath(key: string) {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(CACHE_DIR, `${safe}.json`);
}

export function getCache<T = unknown>(key: string): T | null {
  try {
    ensureDir(CACHE_DIR);
    const file = keyToPath(key);
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (Date.now() - parsed.cachedAt > parsed.ttlMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCache<T = unknown>(key: string, data: T, ttlMs: number) {
  ensureDir(CACHE_DIR);
  const file = keyToPath(key);
  const entry: CacheEntry<T> = { data, cachedAt: Date.now(), ttlMs };
  fs.writeFileSync(file, JSON.stringify(entry), "utf8");
}

export async function fetchWithCache<T = unknown>(
  key: string,
  url: string,
  ttlMs: number,
  init?: RequestInit
): Promise<T> {
  const cached = getCache<T>(key);
  if (cached) return cached;
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`Failed ${url}: ${res.status}`);
  const data = (await res.json()) as T;
  setCache(key, data, ttlMs);
  return data;
}
