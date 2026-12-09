import { db } from './db.ts';

const BASE_URL = 'https://api.cricapi.com/v1';
const DEFAULT_TTL_MS = 30_000; // 30 seconds fresh cache
const STALE_WHILE_REVALIDATE_MS = 300_000; // 5 minutes instant stale fallback while refreshing in background

interface MemoryEntry {
  data: unknown;
  fetchedAt: number;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();
const inFlightFetches = new Map<string, Promise<{ data: unknown; cached: boolean; cachedAt: number }>>();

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
      'Live cricket scores require CRICKET_API_KEY in server secrets.',
      503,
      'API_KEY_MISSING'
    );
  }
  return key;
}

async function performUpstreamFetch<T>(
  cacheKey: string,
  endpoint: string,
  queryParams: Record<string, string>,
  ttlMs: number,
  apiKey: string
): Promise<{ data: T; cached: boolean; cachedAt: number }> {
  const existingFlight = inFlightFetches.get(cacheKey);
  if (existingFlight) {
    return existingFlight as Promise<{ data: T; cached: boolean; cachedAt: number }>;
  }

  const run = (async () => {
    const now = Date.now();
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
          'CricketData API daily quota reached. Please check CRICKET_API_KEY.',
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
      const isKey =
        lower.includes('apikey') || lower.includes('api key') || lower.includes('invalid key');
      throw new CricketApiError(
        isQuota
          ? `CricketData API quota reached (${reason}).`
          : isKey
            ? `CricketData API key is invalid (${reason}).`
            : reason,
        isQuota ? 429 : isKey ? 503 : 502,
        isQuota ? 'QUOTA_EXCEEDED' : isKey ? 'API_KEY_MISSING' : 'API_ERROR'
      );
    }

    const payloadStr = JSON.stringify(json.data);
    memoryCache.set(cacheKey, { data: json.data, fetchedAt: now, expiresAt: now + ttlMs });

    try {
      await db.execute({
        sql: `INSERT OR REPLACE INTO api_cache (cache_key, payload, fetched_at) VALUES (?, ?, ?)`,
        args: [cacheKey, payloadStr, now],
      });
    } catch {
      // Non-fatal if cache write fails
    }

    return { data: json.data, cached: false, cachedAt: now };
  })();

  inFlightFetches.set(cacheKey, run as Promise<{ data: unknown; cached: boolean; cachedAt: number }>);
  try {
    return await run;
  } finally {
    inFlightFetches.delete(cacheKey);
  }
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
  if (mem) {
    if (mem.expiresAt > now) {
      return { data: mem.data as T, cached: true, cachedAt: mem.fetchedAt };
    }
    if (now - mem.fetchedAt < STALE_WHILE_REVALIDATE_MS) {
      // Trigger non-blocking background refresh and return immediately
      void performUpstreamFetch<T>(cacheKey, endpoint, queryParams, ttlMs, apiKey).catch(() => {});
      return { data: mem.data as T, cached: true, cachedAt: mem.fetchedAt };
    }
  }

  // 2. Check Turso / libSQL api_cache table
  let staleDbFallback: { data: T; fetchedAt: number } | null = null;
  try {
    const dbRow = await db.execute({
      sql: `SELECT payload, fetched_at FROM api_cache WHERE cache_key = ?`,
      args: [cacheKey],
    });
    if (dbRow.rows.length > 0) {
      const fetchedAt = Number(dbRow.rows[0].fetched_at);
      const parsed = JSON.parse(String(dbRow.rows[0].payload)) as T;
      memoryCache.set(cacheKey, { data: parsed, fetchedAt, expiresAt: fetchedAt + ttlMs });
      if (now - fetchedAt < ttlMs) {
        return { data: parsed, cached: true, cachedAt: fetchedAt };
      }
      if (now - fetchedAt < STALE_WHILE_REVALIDATE_MS) {
        void performUpstreamFetch<T>(cacheKey, endpoint, queryParams, ttlMs, apiKey).catch(() => {});
        return { data: parsed, cached: true, cachedAt: fetchedAt };
      }
      staleDbFallback = { data: parsed, fetchedAt };
    }
  } catch {
    // Proceed to upstream fetch
  }

  // 3. Fetch live from CricketData API (with stale fallback on transient error)
  try {
    return await performUpstreamFetch<T>(cacheKey, endpoint, queryParams, ttlMs, apiKey);
  } catch (err) {
    if (staleDbFallback && !(err instanceof CricketApiError && err.errorCode === 'API_KEY_MISSING')) {
      return { data: staleDbFallback.data, cached: true, cachedAt: staleDbFallback.fetchedAt };
    }
    throw err;
  }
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
  tossWinner?: string;
  tossChoice?: string;
  matchWinner?: string;
}

const PRIORITY_PATTERNS: Array<{ pattern: RegExp; weight: number }> = [
  { pattern: /\b(india|ind|india women|ind-w|indw)\b/i, weight: 100 },
  { pattern: /\b(ipl|indian premier league|wpl|women's premier league)\b/i, weight: 95 },
  {
    pattern:
      /\b(csk|chennai super kings|mumbai indians|royal challengers|rcb|kkr|kolkata knight riders|delhi capitals|rajasthan royals|sunrisers|punjab kings|gujarat titans|lucknow super giants)\b/i,
    weight: 90,
  },
  {
    pattern: /\b(icc|world cup|champions trophy|asia cup|wtc|world test championship)\b/i,
    weight: 85,
  },
  {
    pattern:
      /\b(australia|aus|england|eng|south africa|rsa|new zealand|nz|pakistan|pak|sri lanka|sl|west indies|wi|bangladesh|ban|afghanistan|afg)\b/i,
    weight: 60,
  },
];

function computeMatchPriority(m: CricApiMatch): number {
  const haystack = `${m.name || ''} ${(m.teams || []).join(' ')} ${(m.teamInfo || [])
    .map((t) => `${t.name} ${t.shortname || ''}`)
    .join(' ')} ${m.status || ''}`;
  let score = 0;
  for (const rule of PRIORITY_PATTERNS) {
    if (rule.pattern.test(haystack)) {
      score += rule.weight;
    }
  }
  return score;
}

function getStatusTier(m: CricApiMatch): number {
  if (m.matchStarted && !m.matchEnded) return 0; // LIVE
  if (!m.matchStarted && !m.matchEnded) return 1; // UPCOMING
  return 2; // COMPLETED / RESULT
}

export async function fetchLiveMatches(): Promise<{
  matches: CricApiMatch[];
  cached: boolean;
  fetchedAt: number;
}> {
  // Fetch BOTH currentMatches (live + recent) AND upcoming matches schedule in parallel
  const [currentRes, scheduleRes] = await Promise.allSettled([
    fetchCricApi<CricApiMatch[]>('currentMatches', { offset: '0' }, 30_000),
    fetchCricApi<CricApiMatch[]>('matches', { offset: '0' }, 60_000),
  ]);

  if (currentRes.status === 'rejected' && scheduleRes.status === 'rejected') {
    throw currentRes.reason;
  }

  const byId = new Map<string, CricApiMatch>();

  if (scheduleRes.status === 'fulfilled' && Array.isArray(scheduleRes.value.data)) {
    for (const m of scheduleRes.value.data) {
      if (m && m.id) byId.set(m.id, m);
    }
  }

  if (currentRes.status === 'fulfilled' && Array.isArray(currentRes.value.data)) {
    for (const m of currentRes.value.data) {
      if (m && m.id) {
        const prev = byId.get(m.id);
        byId.set(m.id, prev ? { ...prev, ...m } : m);
      }
    }
  }

  const merged = Array.from(byId.values());
  merged.sort((a, b) => {
    const tierDiff = getStatusTier(a) - getStatusTier(b);
    if (tierDiff !== 0) return tierDiff;

    const prioDiff = computeMatchPriority(b) - computeMatchPriority(a);
    if (prioDiff !== 0) return prioDiff;

    const timeA = Date.parse(a.dateTimeGMT || a.date || '') || 0;
    const timeB = Date.parse(b.dateTimeGMT || b.date || '') || 0;
    if (getStatusTier(a) === 1) {
      return timeA - timeB; // Upcoming: soonest first
    }
    return timeB - timeA; // Live/Completed: latest first
  });

  const cached =
    (currentRes.status === 'fulfilled' ? currentRes.value.cached : true) &&
    (scheduleRes.status === 'fulfilled' ? scheduleRes.value.cached : true);
  const fetchedAt =
    currentRes.status === 'fulfilled'
      ? currentRes.value.cachedAt
      : scheduleRes.status === 'fulfilled'
        ? scheduleRes.value.cachedAt
        : Date.now();

  return { matches: merged, cached, fetchedAt };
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
    30_000
  );
  return { info: data, cached, fetchedAt: cachedAt };
}

export async function fetchMatchScorecard(id: string): Promise<{
  scorecard: Record<string, unknown>;
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  try {
    const { data, cached, cachedAt } = await fetchCricApi<Record<string, unknown>>(
      'match_scorecard',
      { id: validId },
      30_000
    );
    return { scorecard: data, cached, fetchedAt: cachedAt };
  } catch (err) {
    // Upcoming matches on CricAPI often don't have scorecard data yet — fall back to match_info cleanly
    if (
      err instanceof CricketApiError &&
      err.errorCode !== 'API_KEY_MISSING' &&
      err.errorCode !== 'QUOTA_EXCEEDED'
    ) {
      const infoRes = await fetchMatchInfo(validId);
      return { scorecard: infoRes.info, cached: infoRes.cached, fetchedAt: infoRes.fetchedAt };
    }
    throw err;
  }
}

export async function fetchMatchSquad(id: string): Promise<{
  squad: unknown[];
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  try {
    const { data, cached, cachedAt } = await fetchCricApi<unknown[]>(
      'match_squad',
      { id: validId },
      120_000
    );
    return { squad: Array.isArray(data) ? data : [], cached, fetchedAt: cachedAt };
  } catch (err) {
    if (
      err instanceof CricketApiError &&
      err.errorCode !== 'API_KEY_MISSING' &&
      err.errorCode !== 'QUOTA_EXCEEDED'
    ) {
      const now = Date.now();
      const cacheKey = `match_squad:${JSON.stringify({ id: validId })}`;
      memoryCache.set(cacheKey, { data: [], fetchedAt: now, expiresAt: now + 60_000 });
      return { squad: [], cached: false, fetchedAt: now };
    }
    throw err;
  }
}

export async function fetchFullMatchDetail(id: string): Promise<{
  info: Record<string, unknown> | null;
  scorecard: Record<string, unknown> | null;
  squad: unknown[];
  cached: boolean;
  fetchedAt: number;
}> {
  const validId = validateCricketId(id);
  const [infoRes, scRes, squadRes] = await Promise.allSettled([
    fetchMatchInfo(validId),
    fetchMatchScorecard(validId),
    fetchMatchSquad(validId),
  ]);

  if (infoRes.status === 'rejected' && scRes.status === 'rejected') {
    throw infoRes.reason;
  }

  return {
    info: infoRes.status === 'fulfilled' ? infoRes.value.info : null,
    scorecard: scRes.status === 'fulfilled' ? scRes.value.scorecard : null,
    squad: squadRes.status === 'fulfilled' ? squadRes.value.squad : [],
    cached:
      (infoRes.status === 'fulfilled' ? infoRes.value.cached : true) &&
      (scRes.status === 'fulfilled' ? scRes.value.cached : true),
    fetchedAt:
      scRes.status === 'fulfilled'
        ? scRes.value.fetchedAt
        : infoRes.status === 'fulfilled'
          ? infoRes.value.fetchedAt
          : Date.now(),
  };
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
