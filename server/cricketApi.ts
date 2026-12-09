import { db } from './db.ts';

const BASE_URL = 'https://api.cricapi.com/v1';
const DEFAULT_TTL_MS = 300_000; // 5 minutes server-side cache to save daily API quota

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

function getApiKeys(): string[] {
  const keys = [
    process.env.CRICKET_API_KEY?.trim(),
    process.env.CRICKET_API_KEY_2?.trim(),
    process.env.CRICKET_API_KEY_3?.trim(),
  ].filter((k): k is string => Boolean(k));

  if (keys.length === 0) {
    throw new CricketApiError(
      'Live cricket scores require CRICKET_API_KEY. Ask Admin to configure CRICKET_API_KEY in Settings > Secrets.',
      503,
      'API_KEY_MISSING'
    );
  }
  return keys;
}

// India, IPL, WPL, ICC & Major Broadcast (Star Sports, JioHotstar, Sony Sports) Filter
const MAJOR_KEYWORDS = [
  'india',
  'ind',
  'ipl',
  'indian premier league',
  'wpl',
  'icc',
  'world cup',
  'asia cup',
  'champions trophy',
  'border-gavaskar',
  'ashes',
  'australia',
  'england',
  'south africa',
  'new zealand',
  'pakistan',
  'sri lanka',
  'west indies',
  'bangladesh',
  'afghanistan',
  't20i',
  'odi',
  'test',
];

function isMajorBroadcastMatch(match: CricApiMatch): boolean {
  const haystack = `${match.name || ''} ${match.status || ''} ${match.venue || ''} ${(match.teams || []).join(' ')}`.toLowerCase();
  return MAJOR_KEYWORDS.some((kw) => haystack.includes(kw));
}

async function fetchCricApi<T>(
  endpoint: string,
  queryParams: Record<string, string>,
  ttlMs = DEFAULT_TTL_MS
): Promise<{ data: T; cached: boolean; cachedAt: number }> {
  const apiKeys = getApiKeys();
  const cacheKey = `${endpoint}:${JSON.stringify(queryParams)}`;
  const now = Date.now();

  // 1. Check ultra-fast in-memory cache
  const mem = memoryCache.get(cacheKey);
  if (mem && mem.expiresAt > now) {
    return { data: mem.data as T, cached: true, cachedAt: mem.expiresAt - ttlMs };
  }

  // 2. Check Turso / libSQL api_cache table (keep stale copy as fallback if quota hits)
  let staleData: T | null = null;
  let staleFetchedAt = 0;
  try {
    const dbRow = await db.execute({
      sql: `SELECT payload, fetched_at FROM api_cache WHERE cache_key = ?`,
      args: [cacheKey],
    });
    if (dbRow.rows.length > 0) {
      const fetchedAt = Number(dbRow.rows[0].fetched_at);
      const parsed = JSON.parse(String(dbRow.rows[0].payload)) as T;
      staleData = parsed;
      staleFetchedAt = fetchedAt;

      if (now - fetchedAt < ttlMs) {
        memoryCache.set(cacheKey, { data: parsed, expiresAt: fetchedAt + ttlMs });
        return { data: parsed, cached: true, cachedAt: fetchedAt };
      }
    }
  } catch {
    // Proceed to upstream fetch if cache read fails
  }

  // 3. Try fetching live from CricketData API across all configured keys
  let lastError: CricketApiError | null = null;

  for (const apiKey of apiKeys) {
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
      lastError = new CricketApiError(
        'Unable to reach CricketData API right now. Please try again shortly.',
        502,
        'API_ERROR'
      );
      continue;
    }

    if (!res.ok) {
      if (res.status === 429) {
        lastError = new CricketApiError(
          'CricketData API daily quota reached. Ask Admin to check or upgrade CRICKET_API_KEY.',
          429,
          'QUOTA_EXCEEDED'
        );
        continue;
      }
      lastError = new CricketApiError(
        `CricketData API returned status ${res.status}.`,
        502,
        'API_ERROR'
      );
      continue;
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
      lastError = new CricketApiError(
        isQuota
          ? `CricketData API quota reached (${reason}). Ask Admin to check CRICKET_API_KEY.`
          : isKey
            ? `CricketData API key is invalid (${reason}). Ask Admin to update CRICKET_API_KEY in Settings > Secrets.`
            : reason,
        isQuota ? 429 : isKey ? 503 : 502,
        isQuota ? 'QUOTA_EXCEEDED' : isKey ? 'API_KEY_MISSING' : 'API_ERROR'
      );
      continue;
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

  // 4. If all keys hit quota/error, serve last saved Turso cache instead of breaking the UI
  if (staleData !== null) {
    memoryCache.set(cacheKey, { data: staleData, expiresAt: now + 60_000 });
    return { data: staleData, cached: true, cachedAt: staleFetchedAt || now };
  }

  throw (
    lastError ||
    new CricketApiError(
      'CricketData API quota reached. Please try again shortly.',
      429,
      'QUOTA_EXCEEDED'
    )
  );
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
    300_000 // 5 minutes cache
  );

  const rawList = Array.isArray(data) ? data : [];
  const filteredList = rawList.filter(isMajorBroadcastMatch);
  const list = filteredList.length > 0 ? filteredList : rawList;

  // Sort: India matches first, then Live matches, then Upcoming, then Results
  list.sort((a, b) => {
    const isInd = (m: CricApiMatch) =>
      `${m.name || ''} ${(m.teams || []).join(' ')}`.toLowerCase().includes('india') ? 0 : 1;
    const rank = (m: CricApiMatch) =>
      m.matchStarted && !m.matchEnded ? 0 : !m.matchStarted ? 1 : 2;
    return rank(a) - rank(b) || isInd(a) - isInd(b);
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
    180_000 // 3 minutes cache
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
    180_000 // 3 minutes cache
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
    600_000 // 10 minutes cache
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
    600_000 // 10 minutes cache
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
    300_000 // 5 minutes cache
  );
  return { seriesInfo: data, cached, fetchedAt: cachedAt };
  }

