import React, { useState } from 'react';
import { Bot, CheckCircle2, MessageSquare, Newspaper, Send, Vote } from 'lucide-react';
import type { FanPoll, NewsArticle } from '../types';

interface RightSidebarProps {
  poll: FanPoll | null;
  onVote: (pollId: number, optionId: number) => Promise<void>;
  news: NewsArticle[];
  onOpenArticle: (article: NewsArticle) => void;
  activeMatchId: number | null;
  liveMatchSummary?: string | null;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  poll,
  onVote,
  news,
  onOpenArticle,
  activeMatchId,
  liveMatchSummary,
}) => {
  const [votedPollIds, setVotedPollIds] = useState<Record<number, number>>({});
  const [voting, setVoting] = useState(false);

  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const handleVote = async (optionId: number) => {
    if (!poll || voting) return;
    setVoting(true);
    try {
      await onVote(poll.id, optionId);
      setVotedPollIds((prev) => ({ ...prev, [poll.id]: optionId }));
    } finally {
      setVoting(false);
    }
  };

  const askAI = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          matchId: activeMatchId,
          liveMatchSummary: liveMatchSummary || undefined,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        setAiError(data.error || 'Unable to reach Cricbrikzo AI');
      } else {
        setAiAnswer(data.answer || '');
      }
    } catch {
      setAiError('Network error while asking Cricbrikzo AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askAI(aiQuestion);
  };

  const quickPrompts = [
    'Analyze the current chase equation & win odds',
    'What is a good death-overs bowling plan here?',
    'Explain Powerplay fielding restrictions in T20',
  ];

  const hasVoted = poll ? votedPollIds[poll.id] !== undefined : false;

  return (
    <aside className="space-y-5">
      {/* Interactive Fan Poll */}
      {poll && (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#009270] dark:text-emerald-400">
              <Vote className="w-3.5 h-3.5" />
              Fan Poll
            </span>
            <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
              {poll.totalVotes.toLocaleString()} votes
            </span>
          </div>

          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-3">
            {poll.question}
          </h3>

          <div className="space-y-2">
            {poll.options.map((opt) => {
              const pct =
                poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
              const isSelected = votedPollIds[poll.id] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={voting}
                  onClick={() => handleVote(opt.id)}
                  className={`w-full relative overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#009270] bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-[#009270]/60 bg-slate-50/50 dark:bg-[#0E151D]'
                  }`}
                >
                  {hasVoted && (
                    <div
                      className="absolute inset-y-0 left-0 bg-[#009270]/15 dark:bg-emerald-500/15 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  <div className="relative flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-[#009270] shrink-0" />}
                      {opt.label}
                    </span>
                    <span className="font-mono-num font-bold text-slate-700 dark:text-slate-300">
                      {pct}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Ask Cricbrikzo AI */}
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#009270] dark:text-emerald-400">
            <Bot className="w-4 h-4" />
            Ask Cricbrikzo AI
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Match Analyst</span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
          Ask about live chase odds, pitch behavior, or ICC cricket laws.
        </p>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => {
                setAiQuestion(qp);
                askAI(qp);
              }}
              className="text-left text-[11px] font-medium px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-[#0E151D] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            >
              {qp}
            </button>
          ))}
        </div>

        <form onSubmit={handleAiSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            placeholder="Ask cricket rules, pitch or prediction..."
            className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#009270]/40"
          />
          <button
            type="submit"
            disabled={aiLoading || !aiQuestion.trim()}
            className="inline-flex items-center justify-center h-9 px-3 rounded-lg bg-[#009270] hover:bg-[#007a5e] disabled:opacity-50 text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
            aria-label="Send question to Cricbrikzo AI"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

        {aiLoading && (
          <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 animate-pulse">
            Analyzing live match numbers...
          </div>
        )}

        {aiError && (
          <div className="mt-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
            {aiError}
          </div>
        )}

        {aiAnswer && !aiLoading && (
          <div className="mt-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#0E151D] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#009270] dark:text-emerald-400 mb-1.5">
              <MessageSquare className="w-3.5 h-3.5" />
              Cricbrikzo Analyst
            </div>
            {aiAnswer}
          </div>
        )}
      </div>

      {/* Latest News Digest */}
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#009270] dark:text-emerald-400">
            <Newspaper className="w-3.5 h-3.5" />
            Top Cricket Stories
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {news.slice(0, 4).map((article) => (
            <button
              key={article.id}
              type="button"
              onClick={() => onOpenArticle(article)}
              className="w-full py-3 first:pt-0 last:pb-0 text-left group cursor-pointer"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {article.category} · {article.author}
              </div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#009270] dark:group-hover:text-emerald-400 transition-colors leading-snug">
                {article.title}
              </h4>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
