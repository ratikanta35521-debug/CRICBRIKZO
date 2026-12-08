import React, { useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  MapPin,
  Shield,
  Target,
  Trophy,
  UserCheck,
  Zap,
} from 'lucide-react';
import type { InningsDetail, MatchDetail, SquadPlayer } from '../types';
import { TeamBadge } from './TeamBadge';

interface MatchCenterProps {
  detail: MatchDetail | null;
  loading: boolean;
}

type CenterTab = 'commentary' | 'scorecard' | 'squads' | 'points' | 'stats';

function getBallBadgeClasses(kind: string): string {
  switch (kind) {
    case 'four':
      return 'bg-blue-600 text-white border-blue-700';
    case 'six':
      return 'bg-emerald-600 text-white border-emerald-700';
    case 'wicket':
      return 'bg-red-600 text-white border-red-700';
    case 'extra':
      return 'bg-amber-500 text-white border-amber-600';
    case 'dot':
      return 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600';
    default:
      return 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-700';
  }
}

function getRoleBadgeText(role: string): string {
  if (role.includes('WK')) return 'WK';
  if (role === 'All-Rounder') return 'AR';
  if (role === 'Bowler') return 'Bowl';
  return 'Bat';
}

function getRoleIcon(role: string) {
  if (role.includes('WK')) return <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
  if (role === 'All-Rounder') return <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (role === 'Bowler') return <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
  return <UserCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
}

export const MatchCenter: React.FC<MatchCenterProps> = ({ detail, loading }) => {
  const [activeTab, setActiveTab] = useState<CenterTab>('commentary');
  const [collapsedInnings, setCollapsedInnings] = useState<Record<number, boolean>>({});
  const [squadTeamTab, setSquadTeamTab] = useState<'team1' | 'team2'>('team1');

  if (loading && !detail) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="h-6 w-2/3 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="h-4 w-1/2 bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
        <div className="h-28 bg-slate-100 dark:bg-slate-800/50 rounded animate-pulse" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
        <p className="text-slate-600 dark:text-slate-400 text-sm">
          Select a match from the ticker above to open the Match Center.
        </p>
      </div>
    );
  }

  const { match, innings, commentary, squads, pointsTable, stats } = detail;
  const activeInnings: InningsDetail | undefined =
    innings.find((i) => i.inningsNumber === match.currentInnings) || innings[innings.length - 1];
  const inn1 = innings.find((i) => i.inningsNumber === 1);
  const inn2 = innings.find((i) => i.inningsNumber === 2);

  const currentBatters = activeInnings
    ? activeInnings.battingCard.filter((b) => !b.isOut && (b.isStriker || b.isNonStriker || match.status !== 'LIVE'))
    : [];
  const displayBatters =
    match.status === 'LIVE'
      ? currentBatters.slice(0, 2)
      : activeInnings?.battingCard.slice(0, 3) ?? [];

  const displayBowlers =
    match.status === 'LIVE' && activeInnings
      ? activeInnings.bowlingCard
          .filter((b) => b.isCurrentBowler || b.legalBalls > 0)
          .sort((a, b) => Number(b.isCurrentBowler) - Number(a.isCurrentBowler))
          .slice(0, 2)
      : activeInnings?.bowlingCard.slice(0, 2) ?? [];

  const toggleInningsCollapse = (num: number) => {
    setCollapsedInnings((prev) => ({ ...prev, [num]: !prev[num] }));
  };

  const tabs: Array<{ id: CenterTab; label: string }> = [
    { id: 'commentary', label: 'Commentary' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'squads', label: 'Squads' },
    { id: 'points', label: 'Points Table' },
    { id: 'stats', label: 'Stats & Records' },
  ];

  const renderSquadColumn = (teamName: string, xi: SquadPlayer[], bench: SquadPlayer[]) => (
    <div className="space-y-4">
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
          {teamName} · Playing XI
        </h4>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          {xi.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-[#131B24] text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {getRoleIcon(p.role)}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {p.name}
                    {p.is_captain === 1 ? ' (C)' : ''}
                    {p.is_wk === 1 ? ' (WK)' : ''}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {p.batting_style}
                    {p.bowling_style && p.bowling_style !== 'None' ? ` · ${p.bowling_style}` : ''}
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                {getRoleBadgeText(p.role)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {bench.length > 0 && (
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            Bench
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {bench.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between px-3.5 py-2 bg-slate-50/70 dark:bg-[#0F161E] text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {getRoleIcon(p.role)}
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {p.name}
                  </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  {getRoleBadgeText(p.role)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
      {/* Match Header Banner */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
          <span>
            {match.tournamentName} · {match.matchNumber} · {match.format}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            {match.venue} · {match.matchDate}
          </span>
        </div>

        <h1 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white tracking-tight text-balance">
          {match.team1.name} vs {match.team2.name}
        </h1>

        {/* Mini Scoreboard Strip */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[inn1, inn2].map((inn, idx) => {
            if (!inn) {
              const pendingTeam =
                idx === 0
                  ? match.team1
                  : inn1?.battingTeam.id === match.team1.id
                    ? match.team2
                    : match.team1;
              return (
                <div
                  key={`pending-${idx}`}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200/80 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5">
                    <TeamBadge
                      shortName={pendingTeam.shortName}
                      badgeColor={pendingTeam.badgeColor}
                      flagCode={pendingTeam.flagCode}
                    />
                    <span className="font-semibold text-sm text-slate-700 dark:text-slate-300">
                      {pendingTeam.name}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {match.status === 'UPCOMING' ? 'Yet to start' : 'Yet to bat'}
                  </span>
                </div>
              );
            }
            const isCurrent = match.status === 'LIVE' && inn.inningsNumber === match.currentInnings;
            return (
              <div
                key={inn.inningsNumber}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border ${
                  isCurrent
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-[#009270]/40'
                    : 'bg-slate-50 dark:bg-[#0E151D] border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <TeamBadge
                    shortName={inn.battingTeam.shortName}
                    badgeColor={inn.battingTeam.badgeColor}
                    flagCode={inn.battingTeam.flagCode}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {inn.battingTeam.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {inn.inningsNumber === 1 ? '1st Innings' : '2nd Innings'}
                      {inn.targetRuns ? ` · Target ${inn.targetRuns}` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-tight">
                    {inn.runs}/{inn.wickets}
                  </div>
                  <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                    ({inn.overs} ov)
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Status Text */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p
            className={`text-sm font-semibold ${
              match.status === 'LIVE'
                ? 'text-red-600 dark:text-red-400'
                : match.status === 'RESULT'
                  ? 'text-[#009270] dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {match.status === 'LIVE' && (
              <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse mr-2 align-middle" />
            )}
            {match.statusText}
          </p>
          {activeInnings && (
            <div className="flex items-center gap-3 text-xs font-mono-num text-slate-600 dark:text-slate-300">
              <span>CRR: {activeInnings.crr.toFixed(2)}</span>
              {activeInnings.rrr !== null && <span>RRR: {activeInnings.rrr.toFixed(2)}</span>}
              <span>
                P&apos;ship: {activeInnings.partnership.runs} ({activeInnings.partnership.balls})
              </span>
            </div>
          )}
        </div>

        {/* 5-Tab Navigation */}
        <nav
          aria-label="Match Center Tabs"
          className="mt-4 -mb-4 sm:-mb-5 flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-slate-100 dark:border-slate-800/80 pt-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#009270] text-[#009270] dark:text-emerald-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: COMMENTARY (LIVE)                                              */}
      {/* ===================================================================== */}
      {activeTab === 'commentary' && (
        <div className="p-4 sm:p-5 space-y-5">
          {/* Win Probability Bar */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-[#0E151D]">
            <div className="flex items-center justify-between text-xs font-semibold mb-2">
              <span className="text-slate-800 dark:text-slate-200">
                {match.team1.shortName} {match.winProbTeam1}%
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Live Win Probability
              </span>
              <span className="text-slate-800 dark:text-slate-200">
                {match.winProbTeam2}% {match.team2.shortName}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${match.winProbTeam1}%`,
                  backgroundColor: match.team1.badgeColor || '#009270',
                }}
              />
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${match.winProbTeam2}%`,
                  backgroundColor: match.team2.badgeColor || '#D97706',
                }}
              />
            </div>
          </div>

          {activeInnings ? (
            <>
              {/* Current Batsmen & Bowlers Tables */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Current Batsmen */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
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
                      {displayBatters.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-4 px-3 text-center text-xs text-slate-500">
                            Waiting for opening batters
                          </td>
                        </tr>
                      ) : (
                        displayBatters.map((b) => (
                          <tr key={b.playerId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                              <span className="text-[#009270] dark:text-emerald-400 font-semibold">
                                {b.name}
                              </span>
                              {b.isStriker && (
                                <span className="ml-1 text-red-600 dark:text-red-400 font-bold">*</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                              {b.runs}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {b.balls}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {b.fours}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {b.sixes}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {b.sr.toFixed(1)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Current Bowlers */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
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
                      {displayBowlers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-4 px-3 text-center text-xs text-slate-500">
                            Waiting for opening bowler
                          </td>
                        </tr>
                      ) : (
                        displayBowlers.map((bl) => (
                          <tr key={bl.playerId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                              <span className="text-[#009270] dark:text-emerald-400 font-semibold">
                                {bl.name}
                              </span>
                              {bl.isCurrentBowler && (
                                <span className="ml-1 text-red-600 dark:text-red-400 font-bold">*</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-700 dark:text-slate-200">
                              {bl.overs}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {bl.maidens}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {bl.runs}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                              {bl.wickets}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                              {bl.economy.toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Balls Timeline Strip */}
              {activeInnings.recentBalls.length > 0 && (
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-2 px-3 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    Recent:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {activeInnings.recentBalls.map((rb) => (
                      <span
                        key={rb.id}
                        title={`Over ${rb.over}`}
                        className={`min-w-[28px] h-7 px-1.5 rounded-md border font-mono-num text-xs font-bold inline-flex items-center justify-center shrink-0 ${getBallBadgeClasses(
                          rb.kind
                        )}`}
                      >
                        {rb.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Ball-by-Ball Text Commentary */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Ball-by-Ball Commentary
                </h3>
                {commentary.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                    Commentary will appear as soon as the first delivery is bowled.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                    {commentary.slice(0, 40).map((c) => (
                      <div key={c.id} className="py-3 flex items-start gap-3">
                        <div className="w-12 shrink-0 pt-0.5 text-right">
                          <span className="font-mono-num text-xs font-bold text-slate-500 dark:text-slate-400">
                            {c.over}
                          </span>
                        </div>
                        <span
                          className={`w-7 h-7 rounded-md border font-mono-num text-xs font-bold inline-flex items-center justify-center shrink-0 ${getBallBadgeClasses(
                            c.badgeType
                          )}`}
                        >
                          {c.badge}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                            {c.bowlerName} to {c.batterName}
                          </div>
                          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                            {c.text}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Match has not started yet. Check Squads or Points Table tabs for pre-match details.
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SCORECARD                                                      */}
      {/* ===================================================================== */}
      {activeTab === 'scorecard' && (
        <div className="p-4 sm:p-5 space-y-4">
          {innings.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
              Scorecard will populate once play begins.
            </p>
          ) : (
            [...innings].reverse().map((inn) => {
              const isCollapsed = Boolean(collapsedInnings[inn.inningsNumber]);
              return (
                <div
                  key={inn.inningsNumber}
                  className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleInningsCollapse(inn.inningsNumber)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-[#009270] text-white text-left cursor-pointer"
                  >
                    <span className="font-display font-bold text-sm sm:text-base">
                      {inn.battingTeam.name} Innings
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-sm sm:text-base font-bold">
                        {inn.runs}-{inn.wickets} ({inn.overs} Ov)
                      </span>
                      {isCollapsed ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronUp className="w-4 h-4" />
                      )}
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {/* Batting Table */}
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
                            {inn.battingCard.map((b) => (
                              <tr key={b.playerId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                <td className="py-2.5 px-4 font-semibold text-[#009270] dark:text-emerald-400 whitespace-nowrap">
                                  {b.name}
                                  {b.isCaptain ? ' (c)' : ''}
                                  {b.isWk ? ' (wk)' : ''}
                                  {b.isStriker ? '*' : ''}
                                </td>
                                <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-xs">
                                  {b.dismissalText}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                                  {b.runs}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {b.balls}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {b.fours}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {b.sixes}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {b.sr.toFixed(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Extras & Total */}
                      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm bg-slate-50/60 dark:bg-[#0E151D]">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Extras</span>
                        <span className="font-mono-num text-slate-700 dark:text-slate-200">
                          <strong>{inn.extras.total}</strong> (b {inn.extras.byes}, lb {inn.extras.legByes}, w{' '}
                          {inn.extras.wides}, nb {inn.extras.noBalls})
                        </span>
                      </div>

                      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm font-bold bg-slate-100/70 dark:bg-slate-800/40 text-slate-900 dark:text-white">
                        <span>Total</span>
                        <span className="font-mono-num">
                          {inn.runs}/{inn.wickets} ({inn.overs} Ov, RR: {inn.crr.toFixed(2)})
                        </span>
                      </div>

                      {/* Yet to Bat */}
                      {inn.yetToBat.length > 0 && (
                        <div className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 mr-2">
                            {inn.isCompleted ? 'Did not bat:' : 'Yet to bat:'}
                          </span>
                          {inn.yetToBat.map((p) => p.name).join(', ')}
                        </div>
                      )}

                      {/* Fall of Wickets */}
                      {inn.fallOfWickets.length > 0 && (
                        <div className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Fall of Wickets
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono-num">
                            {inn.fallOfWickets.map((fow) => (
                              <span key={fow.wicketNum}>
                                {fow.score}-{fow.wicketNum} ({fow.playerName}, {fow.over} ov)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Bowling Table */}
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
                            {inn.bowlingCard.map((bl) => (
                              <tr key={bl.playerId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                <td className="py-2.5 px-4 font-semibold text-[#009270] dark:text-emerald-400 whitespace-nowrap">
                                  {bl.name}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-700 dark:text-slate-200">
                                  {bl.overs}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {bl.maidens}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {bl.runs}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                                  {bl.wickets}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-500 dark:text-slate-400">
                                  {bl.noBalls}
                                </td>
                                <td className="py-2.5 px-2.5 text-right font-mono-num text-slate-500 dark:text-slate-400">
                                  {bl.wides}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                                  {bl.economy.toFixed(2)}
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

      {/* ===================================================================== */}
      {/* TAB 3: SQUADS                                                         */}
      {/* ===================================================================== */}
      {activeTab === 'squads' && (
        <div className="p-4 sm:p-5">
          {/* Mobile Team Switcher */}
          <div className="flex md:hidden items-center gap-2 p-1 rounded-lg bg-slate-100 dark:bg-[#0E151D] mb-4">
            <button
              type="button"
              onClick={() => setSquadTeamTab('team1')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                squadTeamTab === 'team1'
                  ? 'bg-white dark:bg-[#131B24] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {match.team1.name}
            </button>
            <button
              type="button"
              onClick={() => setSquadTeamTab('team2')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                squadTeamTab === 'team2'
                  ? 'bg-white dark:bg-[#131B24] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {match.team2.name}
            </button>
          </div>

          <div className="hidden md:grid grid-cols-2 gap-5">
            {renderSquadColumn(match.team1.name, squads.team1.playingXI, squads.team1.bench)}
            {renderSquadColumn(match.team2.name, squads.team2.playingXI, squads.team2.bench)}
          </div>

          <div className="md:hidden">
            {squadTeamTab === 'team1'
              ? renderSquadColumn(match.team1.name, squads.team1.playingXI, squads.team1.bench)
              : renderSquadColumn(match.team2.name, squads.team2.playingXI, squads.team2.bench)}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: POINTS TABLE                                                   */}
      {/* ===================================================================== */}
      {activeTab === 'points' && (
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {match.tournamentName} · Standings
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {match.tournamentSeason}
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-[#0E151D] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4">Team</th>
                  <th className="py-2.5 px-2.5 text-right">Mat</th>
                  <th className="py-2.5 px-2.5 text-right">Won</th>
                  <th className="py-2.5 px-2.5 text-right">Lost</th>
                  <th className="py-2.5 px-2.5 text-right">Tied</th>
                  <th className="py-2.5 px-2.5 text-right">NR</th>
                  <th className="py-2.5 px-2.5 text-right">Pts</th>
                  <th className="py-2.5 px-4 text-right">NRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pointsTable.map((row, idx) => (
                  <tr key={row.teamId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                      <span className="font-mono-num text-xs text-slate-400 w-4">{idx + 1}</span>
                      <TeamBadge
                        shortName={row.shortName}
                        badgeColor={row.badgeColor}
                        flagCode={row.flagCode}
                        size="sm"
                      />
                      <span>{row.teamName}</span>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono-num">{row.played}</td>
                    <td className="py-3 px-2.5 text-right font-mono-num">{row.won}</td>
                    <td className="py-3 px-2.5 text-right font-mono-num">{row.lost}</td>
                    <td className="py-3 px-2.5 text-right font-mono-num">{row.tied}</td>
                    <td className="py-3 px-2.5 text-right font-mono-num">{row.nr}</td>
                    <td className="py-3 px-2.5 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                      {row.points}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {row.nrrFormatted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: STATS & RECORDS                                                */}
      {/* ===================================================================== */}
      {activeTab === 'stats' && (
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Orange Cap */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" /> Most Runs (Orange Cap)
              </span>
              <span className="text-[11px] text-amber-700 dark:text-amber-400">Runs / SR</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.mostRuns.slice(0, 5).map((r, i) => (
                <div key={r.playerId} className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm">
                  <div className="min-w-0">
                    <span className="font-mono-num text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">({r.teamShort})</span>
                  </div>
                  <div className="font-mono-num font-bold text-slate-900 dark:text-white shrink-0">
                    {r.runs} <span className="text-xs font-normal text-slate-500">({r.strikeRate})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Purple Cap */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-purple-50 dark:bg-purple-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-purple-800 dark:text-purple-300 inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" /> Most Wickets (Purple Cap)
              </span>
              <span className="text-[11px] text-purple-700 dark:text-purple-400">Wkts / ECO</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.mostWickets.slice(0, 5).map((r, i) => (
                <div key={r.playerId} className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm">
                  <div className="min-w-0">
                    <span className="font-mono-num text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400">({r.teamShort})</span>
                  </div>
                  <div className="font-mono-num font-bold text-slate-900 dark:text-white shrink-0">
                    {r.wickets} <span className="text-xs font-normal text-slate-500">({r.economy})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Highest Individual Score */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
              Highest Individual Scores
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.highestScores.slice(0, 5).map((r, i) => (
                <div key={`${r.playerId}-${i}`} className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm">
                  <div>
                    <span className="font-mono-num text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500">({r.teamShort})</span>
                  </div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">{r.display}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Best Bowling Figures */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
              Best Bowling Figures
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.bestBowling.slice(0, 5).map((r, i) => (
                <div key={`${r.playerId}-${i}`} className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm">
                  <div>
                    <span className="font-mono-num text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500">({r.teamShort})</span>
                  </div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">{r.display}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
