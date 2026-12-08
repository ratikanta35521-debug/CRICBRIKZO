import React, { useState } from 'react';
import { Award, Calendar, MapPin, Newspaper, Trophy, X } from 'lucide-react';
import type { LeaderboardStats, MatchSummary, NewsArticle, TournamentItem } from '../types';
import { TeamBadge } from './TeamBadge';

interface MatchGridProps {
  matches: MatchSummary[];
  onSelectMatch: (id: number) => void;
  title: string;
  showCategoryFilters?: boolean;
}

export const MatchListView: React.FC<MatchGridProps> = ({
  matches,
  onSelectMatch,
  title,
  showCategoryFilters = true,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'RESULT' | 'LOCAL'>('ALL');

  const filtered = matches.filter((m) => {
    if (filter === 'ALL') return true;
    if (filter === 'LOCAL') return m.category === 'LOCAL';
    return m.status === filter;
  });

  const filters: Array<{ id: 'ALL' | 'LIVE' | 'UPCOMING' | 'RESULT' | 'LOCAL'; label: string }> = [
    { id: 'ALL', label: 'All Matches' },
    { id: 'LIVE', label: 'Live' },
    { id: 'UPCOMING', label: 'Upcoming' },
    { id: 'RESULT', label: 'Results' },
    { id: 'LOCAL', label: 'Local' },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#009270]" />
          {title}
        </h2>
        {showCategoryFilters && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0E151D] rounded-lg overflow-x-auto no-scrollbar">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === f.id
                    ? 'bg-white dark:bg-[#131B24] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          No matches found in this category yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m.id)}
              className="text-left bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#009270] p-4 transition-all shadow-xs cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
                <span className="truncate font-medium">
                  {m.tournamentName} · {m.matchNumber}
                </span>
                {m.status === 'LIVE' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                    LIVE
                  </span>
                ) : (
                  <span className="text-[11px] font-bold shrink-0">{m.status}</span>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <TeamBadge
                      shortName={m.team1.shortName}
                      badgeColor={m.team1.badgeColor}
                      flagCode={m.team1.flagCode}
                    />
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {m.team1.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                    {m.team1.score
                      ? `${m.team1.score.runs}/${m.team1.score.wickets} (${m.team1.score.overs})`
                      : '—'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <TeamBadge
                      shortName={m.team2.shortName}
                      badgeColor={m.team2.badgeColor}
                      flagCode={m.team2.flagCode}
                    />
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {m.team2.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                    {m.team2.score
                      ? `${m.team2.score.runs}/${m.team2.score.wickets} (${m.team2.score.overs})`
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span
                  className={`font-semibold truncate ${
                    m.status === 'LIVE'
                      ? 'text-red-600 dark:text-red-400'
                      : m.status === 'RESULT'
                        ? 'text-[#009270] dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m.statusText}
                </span>
                <span className="text-slate-400 inline-flex items-center gap-1 shrink-0">
                  <MapPin className="w-3 h-3" />
                  {m.venue.split(',')[0]}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface NewsViewProps {
  articles: NewsArticle[];
  selectedArticle: NewsArticle | null;
  onSelectArticle: (a: NewsArticle | null) => void;
}

export const NewsView: React.FC<NewsViewProps> = ({
  articles,
  selectedArticle,
  onSelectArticle,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Newspaper className="w-5 h-5 text-[#009270]" />
          Cricket News &amp; Editorial Reports
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {articles.length} stories
        </span>
      </div>

      {selectedArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-8">
            {selectedArticle.imageUrl ? (
              <img
                src={selectedArticle.imageUrl}
                alt={selectedArticle.title}
                referrerPolicy="no-referrer"
                className="w-full h-56 sm:h-72 object-cover"
              />
            ) : (
              <div className="w-full h-36 bg-gradient-to-br from-[#009270] to-[#005844] flex items-end p-5">
                <span className="text-white/90 font-display font-bold text-sm">
                  Cricbrikzo Editorial · {selectedArticle.category}
                </span>
              </div>
            )}
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span>
                  {selectedArticle.category} · By {selectedArticle.author}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectArticle(null)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white leading-snug">
                {selectedArticle.title}
              </h3>
              <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                {selectedArticle.summary}
              </p>
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {selectedArticle.content}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {articles.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onSelectArticle(a)}
            className="text-left bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#009270] overflow-hidden transition-all shadow-xs flex flex-col cursor-pointer"
          >
            {a.imageUrl ? (
              <img
                src={a.imageUrl}
                alt={a.title}
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover"
              />
            ) : (
              <div className="w-full h-32 bg-gradient-to-br from-[#009270] via-[#007a5e] to-[#0F2F28] p-4 flex items-end">
                <span className="text-xs font-bold text-white/90 tracking-wide">
                  {a.category}
                </span>
              </div>
            )}
            <div className="p-4 flex-1 flex flex-col">
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                {a.category} · {a.author}
              </div>
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white leading-snug mb-2">
                {a.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                {a.summary}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

interface SeriesPointsViewProps {
  tournaments: TournamentItem[];
  matches: MatchSummary[];
  onSelectMatch: (id: number) => void;
}

export const SeriesPointsView: React.FC<SeriesPointsViewProps> = ({
  tournaments,
  matches,
  onSelectMatch,
}) => {
  const [selectedId, setSelectedId] = useState<number>(tournaments[0]?.id ?? 0);
  const current = tournaments.find((t) => t.id === selectedId) || tournaments[0];

  if (!current) {
    return (
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
        No active tournaments available.
      </div>
    );
  }

  const seriesMatches = matches.filter((m) => m.tournamentId === current.id);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white mb-3">
          Series &amp; Points Tables
        </h2>
        <div className="flex flex-wrap gap-2">
          {tournaments.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                current.id === t.id
                  ? 'bg-[#009270] text-white'
                  : 'bg-slate-100 dark:bg-[#0E151D] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Points Table */}
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            {current.name} · Points Table
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {current.format} · {current.category}
          </span>
        </div>
        <div className="overflow-x-auto">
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
              {current.pointsTable.map((row, idx) => (
                <tr key={row.teamId}>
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
                  <td className="py-3 px-4 text-right font-mono-num">{row.nrrFormatted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {seriesMatches.length > 0 && (
        <MatchListView
          matches={seriesMatches}
          onSelectMatch={onSelectMatch}
          title={`${current.shortName} Fixtures & Results`}
          showCategoryFilters={false}
        />
      )}
    </div>
  );
};

interface StatsViewProps {
  tournaments: TournamentItem[];
  globalStats: LeaderboardStats | null;
}

export const StatsRankingsView: React.FC<StatsViewProps> = ({ tournaments, globalStats }) => {
  const [selectedTid, setSelectedTid] = useState<number | 'ALL'>('ALL');
  const activeStats =
    selectedTid === 'ALL'
      ? globalStats
      : tournaments.find((t) => t.id === selectedTid)?.stats ?? globalStats;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#009270]" />
          Rankings &amp; Tournament Leaderboards
        </h2>
        <select
          value={selectedTid}
          onChange={(e) => setSelectedTid(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
        >
          <option value="ALL">All Tournaments Combined</option>
          {tournaments.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {activeStats && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-amber-50 dark:bg-amber-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                <Trophy className="w-4 h-4" /> Orange Cap — Most Runs
              </span>
              <span className="text-xs text-amber-700 dark:text-amber-400">Runs (SR)</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeStats.mostRuns.map((r, i) => (
                <div key={r.playerId} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono-num text-xs text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500">({r.teamShort})</span>
                  </div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {r.runs} <span className="text-xs font-normal text-slate-500">({r.strikeRate})</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-purple-50 dark:bg-purple-950/30 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold text-purple-800 dark:text-purple-300 inline-flex items-center gap-1.5">
                <Award className="w-4 h-4" /> Purple Cap — Most Wickets
              </span>
              <span className="text-xs text-purple-700 dark:text-purple-400">Wkts (ECO)</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeStats.mostWickets.map((r, i) => (
                <div key={r.playerId} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono-num text-xs text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500">({r.teamShort})</span>
                  </div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {r.wickets} <span className="text-xs font-normal text-slate-500">({r.economy})</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white">
              Highest Individual Scores
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeStats.highestScores.map((r, i) => (
                <div key={`${r.playerId}-${i}`} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono-num text-xs text-slate-400 mr-2">{i + 1}.</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="ml-1.5 text-xs text-slate-500">({r.teamShort})</span>
                  </div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">{r.display}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 dark:bg-[#0E151D] border-b border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white">
              Best Bowling Figures
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeStats.bestBowling.map((r, i) => (
                <div key={`${r.playerId}-${i}`} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono-num text-xs text-slate-400 mr-2">{i + 1}.</span>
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
