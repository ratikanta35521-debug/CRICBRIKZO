import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MatchSummary } from '../types';
import { TeamBadge } from './TeamBadge';

interface MatchTickerProps {
  matches: MatchSummary[];
  selectedMatchId: number | null;
  onSelectMatch: (matchId: number) => void;
}

export const MatchTicker: React.FC<MatchTickerProps> = ({
  matches,
  selectedMatchId,
  onSelectMatch,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (matches.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Live and Upcoming Matches Ticker"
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
              const isLive = m.status === 'LIVE';
              const isResult = m.status === 'RESULT';

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMatch(m.id)}
                  className={`w-[270px] shrink-0 text-left rounded-lg bg-white dark:bg-[#131B24] p-3 border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#009270] ring-1 ring-[#009270]/40 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Top metadata line */}
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
                    <div className="flex items-center gap-1.5 truncate text-slate-500 dark:text-slate-400">
                      <span className="truncate font-medium">
                        {m.matchNumber} · {m.tournamentShort}
                      </span>
                    </div>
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
                            : m.category === 'LOCAL'
                              ? 'text-[#009270]'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {m.category === 'LOCAL' && !isResult ? 'LOCAL' : m.status}
                      </span>
                    )}
                  </div>

                  {/* Team 1 */}
                  <div className="flex items-center justify-between gap-2 py-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamBadge
                        shortName={m.team1.shortName}
                        badgeColor={m.team1.badgeColor}
                        flagCode={m.team1.flagCode}
                        size="sm"
                      />
                      <span
                        className={`text-sm font-semibold truncate ${
                          m.winnerTeamId && m.winnerTeamId !== m.team1.id
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {m.team1.shortName}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {m.team1.score
                        ? `${m.team1.score.runs}/${m.team1.score.wickets} (${m.team1.score.overs})`
                        : '—'}
                    </span>
                  </div>

                  {/* Team 2 */}
                  <div className="flex items-center justify-between gap-2 py-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamBadge
                        shortName={m.team2.shortName}
                        badgeColor={m.team2.badgeColor}
                        flagCode={m.team2.flagCode}
                        size="sm"
                      />
                      <span
                        className={`text-sm font-semibold truncate ${
                          m.winnerTeamId && m.winnerTeamId !== m.team2.id
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {m.team2.shortName}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {m.team2.score
                        ? `${m.team2.score.runs}/${m.team2.score.wickets} (${m.team2.score.overs})`
                        : '—'}
                    </span>
                  </div>

                  {/* 1-line Match Status Summary */}
                  <p
                    className={`mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-xs font-medium truncate ${
                      isLive
                        ? 'text-red-600 dark:text-red-400'
                        : isResult
                          ? 'text-[#009270] dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {m.statusText}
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
