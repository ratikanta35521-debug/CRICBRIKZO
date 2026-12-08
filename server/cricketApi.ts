import { db } from './db.ts';

const BASE_URL = 'https://api.cricapi.com/v1';
const DEFAULT_TTL_MS = 40_000; // 40 seconds server-side cache

interface MemoryEntry {
  data: unknown;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();

export class CricketApiError extends Error {
  status: number;
  errorCode: 'API_KEY_MISSING' | 'QUOTA_EXCEEDED' | 'INVALID_ID' | 'API_ERROR';

  constructor(
    message: string,
    status: number,
    errorCode: 'API_KEY_MISSING' | 'QUOTA_EXCEEDED' | 'INVALID_ID' | 'API_ERROR'
  ) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

export function validateCricketId(rawId: string): string {
  const id = rawId.trim();
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    throw new CricketApiError('Invalid match or series identifier', 400, 'INVALID_ID');
  }
  return id;
}

function getApiKey(): string {
  const key = process.env.CRICKET_API_KEY?.trim();
  if (!key) {
    throw new CricketApiError(
      'Live cricket scores require CRICKET_API_KEY. Ask Admin to configure CRICKET_API_KEY in Settings > Secrets.',
      503,
      'API_KEY_MISSING'
    );
  }
  return key;
}

async function fetchCricApi<T>(
  endpoint: string,
  queryParams: Record<string, string>,
  ttlMs = DEFAULT_TTL_MS
): Promise<{ data: T; cached: boolean; cachedAt: number }> {
  const apiKey = getApiKey();
  const cacheKey = `${endpoint}:${JSON.stringify(queryParams)}`;
  const now = Date.now();

  // 1. Check ultra-fast in-memory cache
  const mem = memoryCache.get(cacheKey);
  if (mem && mem.expiresAt > now) {
    return { data: mem.data as T, cached: true, cachedAt: mem.expiresAt - ttlMs };
  }

  // 2. Check Turso / libSQL api_cache table
  try {
    const dbRow = await db.execute({
      sql: `SELECT payload, fetched_at FROM api_cache WHERE cache_key = ?`,
      args: [cacheKey],
    });
    if (dbRow.rows.length > 0) {
      const fetchedAt = Number(dbRow.rows[0].fetched_at);
      if (now - fetchedAt < ttlMs) {
        const parsed = JSON.parse(String(dbRow.rows[0].payload)) as T;
        memoryCache.set(cacheKey, { data: parsed, expiresAt: fetchedAt + ttlMs });
        return { data: parsed, cached: true, cachedAt: fetchedAt };
      }
    }
  } catch {
    // Proceed to upstream fetch if cache read fails
  }

  // 3. Fetch live from CricketData API
  const url = new URL(`${BASE_URL}/${endpoint}`);
  url.searchParams.set('apikey', apiKey);
  for (const [k, v] of Object.entries(queryParams)) {
    url.searchParams.set(k, v);
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new CricketApiError(
      'Unable to reach CricketData API right now. Please try again shortly.',
      502,
      'API_ERROR'
    );
  }

  if (!res.ok) {
    if (res.status === 429) {
      throw new CricketApiError(
        'CricketData API daily quota reached. Ask Admin to check or upgrade CRICKET_API_KEY.',
        429,
        'QUOTA_EXCEEDED'
      );
    }
    throw new CricketApiError(
      `CricketData API returned status ${res.status}.`,
      502,
      'API_ERROR'
    );
  }

  const json = (await res.json()) as {
    status?: string;
    reason?: string;
    data?: T;
    info?: Record<string, unknown>;
  };

  if (json.status !== 'success' || json.data === undefined) {
    const reason = json.reason || 'CricketData API returned an unsuccessful response.';
    const lower = reason.toLowerCase();
    const isQuota =
      lower.includes('hits') ||
      lower.includes('limit') ||
      lower.includes('quota') ||
      lower.includes('blocked') ||
      lower.includes('exceeded');
    const isKey = lower.includes('apikey') || lower.includes('api key') || lower.includes('invalid key');
    throw new CricketApiError(
      isQuota
        ? `CricketData API quota reached (${reason}). Ask Admin to check CRICKET_API_KEY.`
        : isKey
          ? `CricketData API key is invalid (${reason}). Ask Admin to update CRICKET_API_KEY in Settings > Secrets.`
          : reason,
      isQuota ? 429 : isKey ? 503 : 502,
      isQuota ? 'QUOTA_EXCEEDED' : isKey ? 'API_KEY_MISSING' : 'API_ERROR'
    );
  }

  const payloadStr = JSON.stringify(json.data);
  memoryCache.set(cacheKey, { data: json.data, expiresAt: now + ttlMs });

  try {
    await db.execute({
      sql: `INSERT OR REPLACE INTO api_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?)`,
      args: [cacheKey, payloadStr, now],
    });
  } catch {
    // Non-fatal if cache write fails
  }

  return { data: json.data, cached: false, cachedAt: now };
}

export interface CricApiTeamInfo {
  name: string;
  shortname?: string;
  img?: string;
}

export interface CricApiScore {
  r: number;
  w: number;
  o: number;
  inning: string;
}

export interface CricApiMatch {
  id: string;
  name: string;
  matchType?: string;
  status: string;
  venue?: string;
  date?: string;
  dateTimeGMT?: string;
  teams?: string[];
  teamInfo?: CricApiTeamInfo[];
  score?: CricApiScore[];
  series_id?: string;
  fantasyEnabled?: boolean;
  bbbEnabled?: boolean;
  hasSquad?: boolean;
  matchStarted?: boolean;
  matchEnded?: boolean;
}

export async function fetchLiveMatches(): Promise<{
  matches: CricApiMatch[];
  cached: boolean;
  fetchedAt: number;
}> {
  const { data, cached, cachedAt } = await fetchCricApi<CricApiMatch[]>(
    'currentMatches',
    { offset: '0' },
    40_000
  );

  const list = Array.isArray(data) ? data : [];
  // Sort: Live matches first, then Upcoming, then Results
  list.sort((a, b) => {
    const rank = (m: CricApiMatch) =>
      m.matchStarted && !m.matchEnded ? 0 : !m.matchStarted ? 1 : 2;
    return rank(a) - rank(b);
  });

  return { matches: list, cached, fetchedAt: cachedAt };
}

export async function fetchMatchInfo(id: string): Promise<{
  info: Record<string, unknown>;
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  const { data, cached, cachedAt } = await fetchCricApi<Record<string, unknown>>(
    'match_info',
    { id: validId },
    40_000
  );
  return { info: data, cached, fetchedAt: cachedAt };
}

export async function fetchMatchScorecard(id: string): Promise<{
  scorecard: Record<string, unknown>;
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  const { data, cached, cachedAt } = await fetchCricApi<Record<string, unknown>>(
    'match_scorecard',
    { id: validId },
    40_000
  );
  return { scorecard: data, cached, fetchedAt: cachedAt };
}

export async function fetchMatchSquad(id: string): Promise<{
  squad: unknown[];
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  const { data, cached, cachedAt } = await fetchCricApi<unknown[]>(
    'match_squad',
    { id: validId },
    120_000
  );
  return { squad: Array.isArray(data) ? data : [], cached, fetchedAt: cachedAt };
}

export async function fetchSeriesList(): Promise<{
  series: unknown[];
  cached: boolean;
  fetchedAt: number;
}> {
  const { data, cached, cachedAt } = await fetchCricApi<unknown[]>(
    'series',
    { offset: '0' },
    120_000
  );
  return { series: Array.isArray(data) ? data : [], cached, fetchedAt: cachedAt };
}

export async function fetchSeriesInfo(id: string): Promise<{
  seriesInfo: Record<string, unknown>;
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  const { data, cached, cachedAt } = await fetchCricApi<Record<string, unknown>>(
    'series_info',
    { id: validId },
    90_000
  );
  return { seriesInfo: data, cached, fetchedAt: cachedAt };
}
