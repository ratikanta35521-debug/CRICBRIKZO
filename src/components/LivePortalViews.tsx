import React, { useState } from 'react';
import { AlertTriangle, Calendar, Globe, KeyRound, MapPin, RefreshCw, Trophy } from 'lucide-react';
import type { CricApiMatch, CricApiSeries, LiveApiErrorState } from '../types';
import { findTeamScore, LiveTeamAvatar } from './LiveMatchTicker';

interface RealScheduleViewProps {
  matches: CricApiMatch[];
  loading: boolean;
  apiError: LiveApiErrorState | null;
  onSelectMatch: (id: string) => void;
  onRefresh: () => void;
  title?: string;
  fixedFilter?: 'ALL' | 'LIVE' | 'UPCOMING' | 'RESULT';
}

export const RealScheduleView: React.FC<RealScheduleViewProps> = ({
  matches,
  loading,
  apiError,
  onSelectMatch,
  onRefresh,
  title = 'International, IPL & Domestic Matches',
  fixedFilter,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'RESULT'>(
    fixedFilter || 'ALL'
  );

  const activeFilter = fixedFilter || filter;

  const filtered = matches.filter((m) => {
    if (activeFilter === 'ALL') return true;
    if (activeFilter === 'LIVE') return Boolean(m.matchStarted && !m.matchEnded);
    if (activeFilter === 'UPCOMING') return !m.matchStarted && !m.matchEnded;
    if (activeFilter === 'RESULT') return Boolean(m.matchEnded);
    return true;
  });

  const HeaderIcon = activeFilter === 'RESULT' ? Trophy : Calendar;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
          <HeaderIcon className="w-5 h-5 text-[#009270] shrink-0" />
          <span className="truncate">{title}</span>
        </h2>
        {!fixedFilter && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0E151D] rounded-lg overflow-x-auto no-scrollbar max-w-full">
            {(['ALL', 'LIVE', 'UPCOMING', 'RESULT'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === f
                    ? 'bg-white dark:bg-[#131B24] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {f === 'ALL' ? 'All' : f === 'LIVE' ? 'Live' : f === 'UPCOMING' ? 'Upcoming' : 'Results'}
              </button>
            ))}
          </div>
        )}
      </div>

      {apiError ? (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            {apiError.errorCode === 'API_KEY_MISSING' ? (
              <KeyRound className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 max-w-md mx-auto">
            {apiError.error}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009270] text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      ) : loading && matches.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 rounded-xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          No matches found in this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const isLive = Boolean(m.matchStarted && !m.matchEnded);
            const isResult = Boolean(m.matchEnded);
            const t1Name = m.teams?.[0] || m.teamInfo?.[0]?.name || 'Team 1';
            const t2Name = m.teams?.[1] || m.teamInfo?.[1]?.name || 'Team 2';
            const t1Info = m.teamInfo?.find((t) => t.name === t1Name) || m.teamInfo?.[0];
            const t2Info = m.teamInfo?.find((t) => t.name === t2Name) || m.teamInfo?.[1];
            const t1Score = findTeamScore(m, t1Name);
            const t2Score = findTeamScore(m, t2Name);

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m.id)}
                className="text-left bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#009270] p-4 transition-all shadow-xs cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
                  <span className="truncate font-medium">
                    {(m.matchType || 'MATCH').toUpperCase()} · {m.date || 'Live'}
                  </span>
                  {isLive ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                      LIVE
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold shrink-0">
                      {isResult ? 'RESULT' : 'UPCOMING'}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <LiveTeamAvatar teamName={t1Name} teamInfo={t1Info} size="md" />
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {t1Name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs sm:text-sm font-bold text-slate-900 dark:text-white shrink-0">
                      {t1Score || '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <LiveTeamAvatar teamName={t2Name} teamInfo={t2Info} size="md" />
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {t2Name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs sm:text-sm font-bold text-slate-900 dark:text-white shrink-0">
                      {t2Score || '—'}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-semibold truncate ${
                      isLive
                        ? 'text-red-600 dark:text-red-400'
                        : isResult
                          ? 'text-[#009270] dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {m.status}
                  </span>
                  {m.venue && (
                    <span className="text-slate-400 inline-flex items-center gap-1 shrink-0">
                      <MapPin className="w-3 h-3" />
                      {m.venue.split(',')[0]}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface RealSeriesViewProps {
  series: CricApiSeries[];
  loading: boolean;
  apiError: LiveApiErrorState | null;
  onSelectMatch: (id: string) => void;
  onRefresh: () => void;
}

export const RealSeriesView: React.FC<RealSeriesViewProps> = ({
  series,
  loading,
  apiError,
  onSelectMatch,
  onRefresh,
}) => {
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [seriesMatches, setSeriesMatches] = useState<CricApiMatch[]>([]);
  const [loadingSeriesDetail, setLoadingSeriesDetail] = useState(false);

  const loadSeriesFixtures = async (sid: string) => {
    setSelectedSeriesId(sid);
    setLoadingSeriesDetail(true);
    try {
      const res = await fetch(`/api/series-info/${encodeURIComponent(sid)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          seriesInfo?: { matchList?: CricApiMatch[] };
        };
        setSeriesMatches(Array.isArray(data.seriesInfo?.matchList) ? data.seriesInfo.matchList : []);
      } else {
        setSeriesMatches([]);
      }
    } catch {
      setSeriesMatches([]);
    } finally {
      setLoadingSeriesDetail(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Globe className="w-5 h-5 text-[#009270]" />
          International &amp; Domestic Series
        </h2>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#009270] hover:underline cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {apiError ? (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-600 dark:text-slate-300">
          {apiError.error}
        </div>
      ) : loading && series.length === 0 ? (
        <div className="h-40 rounded-xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 animate-pulse" />
      ) : (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {series.map((s) => {
            const isOpen = selectedSeriesId === s.id;
            return (
              <div key={s.id} className="p-4">
                <button
                  type="button"
                  onClick={() => (isOpen ? setSelectedSeriesId(null) : loadSeriesFixtures(s.id))}
                  className="w-full text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#009270] shrink-0" />
                      {s.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {s.startDate || ''} {s.endDate ? `to ${s.endDate}` : ''} · {s.matches ?? 0} Matches
                      {s.t20 ? ` · ${s.t20} T20` : ''}
                      {s.odi ? ` · ${s.odi} ODI` : ''}
                      {s.test ? ` · ${s.test} Test` : ''}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#009270] dark:text-emerald-400">
                    {isOpen ? 'Hide Fixtures' : 'View Fixtures'}
                  </span>
                </button>

                {isOpen && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    {loadingSeriesDetail ? (
                      <p className="text-xs text-slate-500 animate-pulse">Loading series fixtures...</p>
                    ) : seriesMatches.length === 0 ? (
                      <p className="text-xs text-slate-500">No fixtures returned for this series.</p>
                    ) : (
                      seriesMatches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectMatch(m.id)}
                          className="w-full text-left p-2.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] hover:border-[#009270] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {m.name}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">
                              {m.status}
                            </div>
                          </div>
                          <span className="text-[#009270] font-semibold shrink-0">Open</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
