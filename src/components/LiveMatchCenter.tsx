import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  KeyRound,
  MapPin,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import type {
  CricApiMatch,
  CricApiScorecardPayload,
  CricApiSquadTeam,
  LiveApiErrorState,
} from '../types';
import { LiveTeamAvatar } from './LiveMatchTicker';

interface LiveMatchCenterProps {
  match: CricApiMatch | null;
  scorecard: CricApiScorecardPayload | null;
  matchInfo: Record<string, unknown> | null;
  cachedSquads?: CricApiSquadTeam[] | null;
  loading: boolean;
  apiError: LiveApiErrorState | null;
  isAdminUnlocked?: boolean;
  onRefreshNow: () => void;
  onOpenAdmin?: () => void;
  onOpenLocalMatches: () => void;
}

type LiveCenterTab = 'summary' | 'scorecard' | 'squads' | 'info';

export const LiveMatchCenter: React.FC<LiveMatchCenterProps> = ({
  match,
  scorecard,
  matchInfo,
  cachedSquads,
  loading,
  apiError,
  isAdminUnlocked = false,
  onRefreshNow,
  onOpenAdmin,
  onOpenLocalMatches,
}) => {
  const [activeTab, setActiveTab] = useState<LiveCenterTab>('summary');
  const [collapsedInnings, setCollapsedInnings] = useState<Record<number, boolean>>({});
  const [squads, setSquads] = useState<CricApiSquadTeam[] | null>(cachedSquads ?? null);
  const [squadLoading, setSquadLoading] = useState(false);
  const [squadError, setSquadError] = useState<string | null>(null);

  useEffect(() => {
    setSquads(cachedSquads ?? null);
    setSquadError(null);
  }, [match?.id, cachedSquads]);

  useEffect(() => {
    if (activeTab === 'squads' && match?.id && squads === null && !squadLoading && !squadError) {
      setSquadLoading(true);
      fetch(`/api/match-squad/${encodeURIComponent(match.id)}`)
        .then(async (res) => {
          const data = (await res.json()) as { squad?: CricApiSquadTeam[]; error?: string };
          if (!res.ok) {
            setSquadError(data.error || 'Squads unavailable for this match.');
          } else {
            setSquads(Array.isArray(data.squad) ? data.squad : []);
          }
        })
        .catch(() => setSquadError('Failed to load squads.'))
        .finally(() => setSquadLoading(false));
    }
  }, [activeTab, match?.id, squads, squadLoading, squadError]);

  if (apiError) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          {apiError.errorCode === 'API_KEY_MISSING' ? (
            <KeyRound className="w-6 h-6" />
          ) : (
            <AlertTriangle className="w-6 h-6" />
          )}
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            {apiError.errorCode === 'API_KEY_MISSING'
              ? 'Live Cricket API Key Required'
              : apiError.errorCode === 'QUOTA_EXCEEDED'
                ? 'Live Cricket API Quota Reached'
                : 'Live Cricket Feed Unavailable'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {apiError.error}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onRefreshNow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Live Feed
          </button>
          <button
            type="button"
            onClick={onOpenLocalMatches}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009270] hover:bg-[#007a5e] text-white text-xs font-semibold cursor-pointer"
          >
            Open Local Matches Scorer
          </button>
          {isAdminUnlocked && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              Admin Panel
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading && !match) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-4 w-36 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-4 w-20 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        </div>
        <div className="h-7 w-3/4 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="h-16 bg-slate-100 dark:bg-slate-800/70 rounded-lg animate-pulse" />
          <div className="h-16 bg-slate-100 dark:bg-slate-800/70 rounded-lg animate-pulse" />
        </div>
        <div className="h-36 bg-slate-100 dark:bg-slate-800/50 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!match) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          No active matches found in the live feed right now. Check the Local Matches tab to score a local tournament match.
        </p>
      </div>
    );
  }

  const activeData = scorecard || match;
  const t1Name = activeData.teams?.[0] || activeData.teamInfo?.[0]?.name || 'Team 1';
  const t2Name = activeData.teams?.[1] || activeData.teamInfo?.[1]?.name || 'Team 2';
  const t1Info = activeData.teamInfo?.find((t) => t.name === t1Name) || activeData.teamInfo?.[0];
  const t2Info = activeData.teamInfo?.find((t) => t.name === t2Name) || activeData.teamInfo?.[1];
  const scores = activeData.score || [];
  const inningsList = scorecard?.scorecard || [];

  const isLive = Boolean(activeData.matchStarted && !activeData.matchEnded);
  const isResult = Boolean(activeData.matchEnded);

  const tossWinner = (matchInfo?.tossWinner as string | undefined) || activeData.tossWinner;
  const tossChoice = (matchInfo?.tossChoice as string | undefined) || activeData.tossChoice;
  const matchWinner = (matchInfo?.matchWinner as string | undefined) || activeData.matchWinner;

  const tabs: Array<{ id: LiveCenterTab; label: string }> = [
    { id: 'summary', label: 'Live Summary' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'squads', label: 'Squads' },
    { id: 'info', label: 'Match Info' },
  ];

  const latestInning = inningsList[inningsList.length - 1];

  return (
    <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
          <span>
            {(activeData.matchType || 'CRICKET').toUpperCase()} · {activeData.date || 'Live Feed'}
          </span>
          <div className="flex items-center gap-3">
            {activeData.venue && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {activeData.venue}
              </span>
            )}
            <button
              type="button"
              onClick={onRefreshNow}
              title="Refresh live scores"
              className="inline-flex items-center gap-1 text-[#009270] dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <h1 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white tracking-tight text-balance">
          {activeData.name}
        </h1>

        {/* Score Strips */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {scores.length > 0 ? (
            scores.map((sc, idx) => {
              const lower = sc.inning.toLowerCase();
              const isT1 = lower.includes(t1Name.toLowerCase()) || (t1Info?.shortname && lower.includes(t1Info.shortname.toLowerCase()));
              const tInfo = isT1 ? t1Info : t2Info;
              const tName = isT1 ? t1Name : t2Name;
              const crr = sc.o > 0 ? (sc.r / sc.o).toFixed(2) : '0.00';

              return (
                <div
                  key={`${sc.inning}-${idx}`}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200/80 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <LiveTeamAvatar teamName={tName} teamInfo={tInfo} size="md" />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {sc.inning}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                        CRR: {crr}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-tight">
                      {sc.r}/{sc.w}
                    </div>
                    <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      ({sc.o} ov)
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            [
              { name: t1Name, info: t1Info },
              { name: t2Name, info: t2Info },
            ].map((t) => (
              <div
                key={t.name}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200/80 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <LiveTeamAvatar teamName={t.name} teamInfo={t.info} size="md" />
                  <span className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                    {t.name}
                  </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Yet to bat</span>
              </div>
            ))
          )}
        </div>

        {/* Status Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p
            className={`text-sm font-semibold ${
              isLive
                ? 'text-red-600 dark:text-red-400'
                : isResult
                  ? 'text-[#009270] dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {isLive && (
              <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse mr-2 align-middle" />
            )}
            {activeData.status}
          </p>
          {tossWinner && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Toss: {tossWinner} {tossChoice ? `opted to ${tossChoice}` : ''}
            </span>
          )}
        </div>

        {/* Tabs */}
        <nav
          aria-label="Live Match Center Tabs"
          className="mt-4 -mb-4 sm:-mb-5 flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-slate-100 dark:border-slate-800/80 pt-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#009270] text-[#009270] dark:text-emerald-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* TAB 1: LIVE SUMMARY */}
      {activeTab === 'summary' && (
        <div className="p-4 sm:p-5 space-y-5">
          {latestInning ? (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Active/Top Batters */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden min-w-0">
                  <div className="px-3 py-2 bg-slate-50 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                    {latestInning.inning} — Batting
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50/70 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 px-3">Batter</th>
                          <th className="py-2 px-2 text-right">R</th>
                          <th className="py-2 px-2 text-right">B</th>
                          <th className="py-2 px-2 text-right">4s</th>
                          <th className="py-2 px-2 text-right">6s</th>
                          <th className="py-2 px-3 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(latestInning.batting || [])
                          .filter((b) => isLive ? (b['dismissal-text'] === 'not out' || !b.dismissal) : true)
                          .slice(0, isLive ? 4 : 6)
                          .map((b, i) => (
                            <tr key={`${b.batsman.name}-${i}`}>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-[#009270] dark:text-emerald-400 whitespace-nowrap">
                                  {b.batsman.name}
                                  {(b['dismissal-text'] === 'not out' || !b.dismissal) && isLive ? '*' : ''}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {b['dismissal-text'] || 'not out'}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num font-bold">{b.r}</td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                {b.b}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                {b['4s']}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                {b['6s']}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                {Number(b.sr || 0).toFixed(1)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Bowling */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden min-w-0">
                  <div className="px-3 py-2 bg-slate-50 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
                    Bowling Figures
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50/70 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 px-3">Bowler</th>
                          <th className="py-2 px-2 text-right">O</th>
                          <th className="py-2 px-2 text-right">M</th>
                          <th className="py-2 px-2 text-right">R</th>
                          <th className="py-2 px-2 text-right">W</th>
                          <th className="py-2 px-3 text-right">ECO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(latestInning.bowling || []).slice(0, 6).map((bl, i) => (
                          <tr key={`${bl.bowler.name}-${i}`}>
                            <td className="py-2.5 px-3 font-semibold text-[#009270] dark:text-emerald-400 whitespace-nowrap">
                              {bl.bowler.name}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num">{bl.o}</td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {bl.m}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {bl.r}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                              {bl.w}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {Number(bl.eco || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                <span>Live scorecard synced from server cache (auto-refreshes every 30s)</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('scorecard')}
                  className="text-[#009270] dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                >
                  View Full Scorecard &rarr;
                </button>
              </div>
            </>
          ) : (
            <div className="py-6 px-4 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {activeData.matchStarted
                  ? 'Innings breakdown is loading from live feed...'
                  : `Scheduled Start: ${activeData.dateTimeGMT || activeData.date || 'Upcoming Fixture'}`}
              </p>
              {activeData.venue && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Venue: {activeData.venue}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('squads')}
                  className="px-3 py-1.5 rounded-lg bg-[#009270] text-white text-xs font-semibold cursor-pointer"
                >
                  View Playing XI / Squads
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('info')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Match Info
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FULL SCORECARD */}
      {activeTab === 'scorecard' && (
        <div className="p-4 sm:p-5 space-y-4">
          {inningsList.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Detailed scorecard is not available yet for this fixture.
            </p>
          ) : (
            [...inningsList].reverse().map((inn, idx) => {
              const isCollapsed = Boolean(collapsedInnings[idx]);
              return (
                <div
                  key={`${inn.inning}-${idx}`}
                  className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedInnings((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    className="w-full flex items-center justify-between px-4 py-3 bg-[#009270] text-white text-left cursor-pointer"
                  >
                    <span className="font-display font-bold text-sm sm:text-base">
                      {inn.inning}
                    </span>
                    <div className="flex items-center gap-3">
                      {inn.totals && (
                        <span className="font-mono-num text-sm sm:text-base font-bold">
                          {inn.totals.R ?? 0}-{inn.totals.W ?? 0} ({inn.totals.O ?? 0} Ov)
                        </span>
                      )}
                      {isCollapsed ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronUp className="w-4 h-4" />
                      )}
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="bg-slate-50 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="py-2.5 px-4">Batter</th>
                              <th className="py-2.5 px-3">Dismissal</th>
                              <th className="py-2.5 px-2.5 text-right">R</th>
                              <th className="py-2.5 px-2.5 text-right">B</th>
                              <th className="py-2.5 px-2.5 text-right">4s</th>
                              <th className="py-2.5 px-2.5 text-right">6s</th>
                              <th className="py-2.5 px-4 text-right">SR</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {(inn.batting || []).map((b, bi) => (
                              <tr key={`${b.batsman.name}-${bi}`}>
                                <td className="py-2.5 px-4 font-semibold text-[#009270] dark:text-emerald-400 whitespace-nowrap">
                                  {b.batsman.name}
                                </td>
                                <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400">
                                  {b['dismissal-text'] || 'not out'}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                                  {b.r}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">{b.b}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">{b['4s']}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">{b['6s']}</td>
                                <td className="py-2.5 px-4 text-right font-mono-num">
                                  {Number(b.sr || 0).toFixed(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {inn.extras && (
                        <div className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm bg-slate-50/60 dark:bg-[#0E151D]">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Extras
                          </span>
                          <span className="font-mono-num">
                            <strong>{inn.extras.r ?? 0}</strong> (b {inn.extras.b ?? 0}, lb{' '}
                            {inn.extras.lb ?? 0}, w {inn.extras.w ?? 0}, nb {inn.extras.nb ?? 0}, p{' '}
                            {inn.extras.p ?? 0})
                          </span>
                        </div>
                      )}

                      {inn.totals && (
                        <div className="px-4 py-2.5 flex items-center justify-between text-sm font-bold bg-slate-100/70 dark:bg-slate-800/40">
                          <span>Total</span>
                          <span className="font-mono-num">
                            {inn.totals.R ?? 0}/{inn.totals.W ?? 0} ({inn.totals.O ?? 0} Ov
                            {inn.totals.RR ? `, RR: ${inn.totals.RR}` : ''})
                          </span>
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="bg-slate-50 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="py-2.5 px-4">Bowler</th>
                              <th className="py-2.5 px-2.5 text-right">O</th>
                              <th className="py-2.5 px-2.5 text-right">M</th>
                              <th className="py-2.5 px-2.5 text-right">R</th>
                              <th className="py-2.5 px-2.5 text-right">W</th>
                              <th className="py-2.5 px-2.5 text-right">NB</th>
                              <th className="py-2.5 px-2.5 text-right">WD</th>
                              <th className="py-2.5 px-4 text-right">ECO</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {(inn.bowling || []).map((bl, bli) => (
                              <tr key={`${bl.bowler.name}-${bli}`}>
                                <td className="py-2.5 px-4 font-semibold text-[#009270] dark:text-emerald-400 whitespace-nowrap">
                                  {bl.bowler.name}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">{bl.o}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">{bl.m}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">{bl.r}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                                  {bl.w}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">
                                  {bl.nb ?? 0}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num">
                                  {bl.wd ?? 0}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono-num">
                                  {Number(bl.eco || 0).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: SQUADS */}
      {activeTab === 'squads' && (
        <div className="p-4 sm:p-5">
          {squadLoading ? (
            <div className="py-8 text-center text-sm text-slate-500 animate-pulse">
              Loading official squads...
            </div>
          ) : squadError ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {squadError}
            </div>
          ) : !squads || squads.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Squad information has not been published for this match yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {squads.map((team) => (
                <div key={team.teamName} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#009270]" />
                    {team.teamName}
                  </h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    {team.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-[#131B24] text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {p.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {p.role || 'Player'}
                            {p.battingStyle ? ` · ${p.battingStyle}` : ''}
                            {p.bowlingStyle ? ` · ${p.bowlingStyle}` : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MATCH INFO */}
      {activeTab === 'info' && (
        <div className="p-4 sm:p-5">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-sm">
            {[
              { label: 'Match', value: activeData.name },
              { label: 'Format', value: (activeData.matchType || '—').toUpperCase() },
              {
                label: 'Date & Time',
                value: activeData.dateTimeGMT || activeData.date || '—',
                icon: <Calendar className="w-3.5 h-3.5 inline mr-1.5 text-slate-400" />,
              },
              { label: 'Venue', value: activeData.venue || '—' },
              {
                label: 'Toss',
                value: tossWinner
                  ? `${tossWinner} won the toss${tossChoice ? ` and elected to ${tossChoice}` : ''}`
                  : '—',
              },
              { label: 'Result / Status', value: matchWinner ? `${matchWinner} (${activeData.status})` : activeData.status },
            ].map((row) => (
              <div
                key={row.label}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {row.label}
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100 text-right">
                  {row.icon}
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
