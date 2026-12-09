import React, { useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CricApiMatch, CricApiTeamInfo, LiveApiErrorState } from '../types';
import { TeamBadge } from './TeamBadge';

interface LiveMatchTickerProps {
  matches: CricApiMatch[];
  loading: boolean;
  apiError: LiveApiErrorState | null;
  selectedMatchId: string | null;
  onSelectMatch: (id: string) => void;
  onOpenLocalMatches: () => void;
}

export const LiveTeamAvatar: React.FC<{
  teamName: string;
  teamInfo?: CricApiTeamInfo;
  size?: 'sm' | 'md';
}> = ({ teamName, teamInfo, size = 'sm' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const short = (teamInfo?.shortname || teamName.slice(0, 3)).toUpperCase();

  if (teamInfo?.img && !imgFailed) {
    return (
      <img
        src={teamInfo.img}
        alt={teamName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${
          size === 'sm' ? 'w-6 h-5' : 'w-8 h-6'
        } rounded object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0`}
      />
    );
  }

  return <TeamBadge shortName={short} badgeColor="#009270" flagCode={short} size={size} />;
};

export function findTeamScore(match: CricApiMatch, teamName: string) {
  if (!match.score || match.score.length === 0) return null;
  const lowerTeam = teamName.toLowerCase();
  const teamInfo = match.teamInfo?.find(
    (t) => t.name.toLowerCase() === lowerTeam || t.shortname?.toLowerCase() === lowerTeam
  );
  const shortLower = teamInfo?.shortname?.toLowerCase() || '';

  const matching = match.score.filter((s) => {
    const inn = s.inning.toLowerCase();
    return inn.includes(lowerTeam) || (shortLower && inn.includes(shortLower));
  });

  if (matching.length === 0) return null;
  return matching.map((s) => `${s.r}/${s.w} (${s.o})`).join(' & ');
}

export const LiveMatchTicker: React.FC<LiveMatchTickerProps> = ({
  matches,
  loading,
  apiError,
  selectedMatchId,
  onSelectMatch,
  onOpenLocalMatches,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (apiError) {
    return (
      <section
        aria-label="Live Cricket Status"
        className="bg-amber-50/90 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50"
      >
        <div className="max-w-[1320px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{apiError.error}</span>
          </div>
          <button
            type="button"
            onClick={onOpenLocalMatches}
            className="px-3 py-1 rounded-md bg-[#009270] hover:bg-[#007a5e] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Local Matches
          </button>
        </div>
      </section>
    );
  }

  if (loading && matches.length === 0) {
    return (
      <section className="bg-slate-100/90 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-5 py-2.5 flex gap-3 overflow-hidden">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="w-[270px] h-[116px] shrink-0 rounded-lg bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      </section>
    );
  }

  if (matches.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Live and Upcoming Real-Time Matches Ticker"
      className="bg-slate-100/90 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800"
    >
      <div className="max-w-[1320px] mx-auto px-3 sm:px-5 py-2.5 relative">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollBy(-300)}
            aria-label="Scroll matches left"
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#009270] shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={scrollRef}
            className="flex items-stretch gap-3 overflow-x-auto no-scrollbar scroll-smooth w-full"
          >
            {matches.map((m) => {
              const isSelected = m.id === selectedMatchId;
              const isLive = Boolean(m.matchStarted && !m.matchEnded);
              const isResult = Boolean(m.matchEnded);
              const t1Name = m.teams?.[0] || m.teamInfo?.[0]?.name || 'Team A';
              const t2Name = m.teams?.[1] || m.teamInfo?.[1]?.name || 'Team B';
              const t1Info = m.teamInfo?.find((t) => t.name === t1Name) || m.teamInfo?.[0];
              const t2Info = m.teamInfo?.find((t) => t.name === t2Name) || m.teamInfo?.[1];
              const t1Score = findTeamScore(m, t1Name);
              const t2Score = findTeamScore(m, t2Name);

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMatch(m.id)}
                  className={`w-[276px] shrink-0 text-left rounded-lg bg-white dark:bg-[#131B24] p-3 border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#009270] ring-1 ring-[#009270]/40 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
                    <span className="truncate font-medium text-slate-500 dark:text-slate-400">
                      {(m.matchType || 'MATCH').toUpperCase()} · {m.venue?.split(',')[0] || m.date || 'Live'}
                    </span>
                    {isLive ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide text-red-600 dark:text-red-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                        LIVE
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-bold tracking-wide shrink-0 ${
                          isResult
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isResult ? 'RESULT' : 'UPCOMING'}
                      </span>
                    )}
                  </div>

                  {/* Team 1 */}
                  <div className="flex items-center justify-between gap-2 py-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <LiveTeamAvatar teamName={t1Name} teamInfo={t1Info} size="sm" />
                      <span className="text-sm font-semibold truncate text-slate-900 dark:text-slate-100">
                        {t1Info?.shortname || t1Name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {t1Score || '—'}
                    </span>
                  </div>

                  {/* Team 2 */}
                  <div className="flex items-center justify-between gap-2 py-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <LiveTeamAvatar teamName={t2Name} teamInfo={t2Info} size="sm" />
                      <span className="text-sm font-semibold truncate text-slate-900 dark:text-slate-100">
                        {t2Info?.shortname || t2Name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {t2Score || '—'}
                    </span>
                  </div>

                  <p
                    className={`mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-xs font-medium truncate ${
                      isLive
                        ? 'text-red-600 dark:text-red-400'
                        : isResult
                          ? 'text-[#009270] dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {m.status}
                  </p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollBy(300)}
            aria-label="Scroll matches right"
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#009270] shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
