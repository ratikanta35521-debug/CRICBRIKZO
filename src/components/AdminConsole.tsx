import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarPlus,
  CheckCircle2,
  Flag,
  Lock,
  LogOut,
  Newspaper,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { MatchDetail, MatchSummary, TeamWithPlayers, TournamentItem } from '../types';

interface AdminConsoleProps {
  adminToken: string | null;
  onLoginSuccess: (token: string) => void;
  onLogout: () => void;
  matches: MatchSummary[];
  tournaments: TournamentItem[];
  teams: TeamWithPlayers[];
  selectedMatchId: number | null;
  onSelectMatch: (id: number) => void;
  onRefreshAll: () => Promise<void>;
}

type AdminTab = 'scorer' | 'schedule' | 'entities' | 'editorial';

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  adminToken,
  onLoginSuccess,
  onLogout,
  matches,
  tournaments,
  teams,
  selectedMatchId,
  onSelectMatch,
  onRefreshAll,
}) => {
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [adminTab, setAdminTab] = useState<AdminTab>('scorer');
  const [scorerMatchId, setScorerMatchId] = useState<number>(
    selectedMatchId || matches.find((m) => m.status === 'LIVE')?.id || matches[0]?.id || 0
  );
  const [scorerDetail, setScorerDetail] = useState<MatchDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Scoring sub-panels
  const [customCommentary, setCustomCommentary] = useState('');
  const [showWicketPanel, setShowWicketPanel] = useState(false);
  const [dismissalType, setDismissalType] = useState('caught');
  const [dismissedPlayerId, setDismissedPlayerId] = useState<number | ''>('');
  const [fielderId, setFielderId] = useState<number | ''>('');
  const [showExtraPanel, setShowExtraPanel] = useState<'WD' | 'NB' | 'B' | 'LB' | null>(null);
  const [extraRunsCount, setExtraRunsCount] = useState(1);
  const [extraBatRuns, setExtraBatRuns] = useState(0);
  const [confirmEndInnings, setConfirmEndInnings] = useState(false);

  // Start upcoming match state
  const [battingFirstTeamId, setBattingFirstTeamId] = useState<number>(0);

  // Schedule match form
  const [schedTournamentId, setSchedTournamentId] = useState<number>(tournaments[0]?.id || 0);
  const [schedMatchNum, setSchedMatchNum] = useState('Match 1');
  const [schedCategory, setSchedCategory] = useState('LOCAL');
  const [schedFormat, setSchedFormat] = useState('T20');
  const [schedOvers, setSchedOvers] = useState(20);
  const [schedTeam1, setSchedTeam1] = useState<number>(teams[0]?.id || 0);
  const [schedTeam2, setSchedTeam2] = useState<number>(teams[1]?.id || 0);
  const [schedVenue, setSchedVenue] = useState('Central Cricket Ground');
  const [schedDate, setSchedDate] = useState('Today, 6:00 PM');
  const [schedStartNow, setSchedStartNow] = useState(true);

  // Entities forms
  const [tournName, setTournName] = useState('');
  const [tournShort, setTournShort] = useState('');
  const [tournFormat, setTournFormat] = useState('T20');
  const [tournCategory, setTournCategory] = useState('Local');
  const [tournTeamIds, setTournTeamIds] = useState<number[]>([]);

  const [teamName, setTeamName] = useState('');
  const [teamShort, setTeamShort] = useState('');
  const [teamColor, setTeamColor] = useState('#009270');
  const [teamLocal, setTeamLocal] = useState(true);

  const [playerTeamId, setPlayerTeamId] = useState<number>(teams[0]?.id || 0);
  const [playerName, setPlayerName] = useState('');
  const [playerRole, setPlayerRole] = useState('Batter');
  const [playerBatStyle, setPlayerBatStyle] = useState('RHB');
  const [playerBowlStyle, setPlayerBowlStyle] = useState('Right-arm medium');
  const [playerCaptain, setPlayerCaptain] = useState(false);
  const [playerWk, setPlayerWk] = useState(false);

  // News & Poll forms
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState('Match Report');
  const [newsAuthor, setNewsAuthor] = useState('Rajesh Barik');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const loadScorerDetail = async (mid: number) => {
    if (!mid) return;
    try {
      const res = await fetch(`/api/matches/${mid}`);
      if (res.ok) {
        const data = (await res.json()) as MatchDetail;
        setScorerDetail(data);
        setBattingFirstTeamId(data.match.team1.id);
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    if (adminToken && scorerMatchId) {
      loadScorerDetail(scorerMatchId);
    }
  }, [adminToken, scorerMatchId]);

  useEffect(() => {
    if (!schedTournamentId && tournaments[0]) setSchedTournamentId(tournaments[0].id);
    if (!schedTeam1 && teams[0]) setSchedTeam1(teams[0].id);
    if (!schedTeam2 && teams[1]) setSchedTeam2(teams[1].id);
    if (!playerTeamId && teams[0]) setPlayerTeamId(teams[0].id);
  }, [tournaments, teams, schedTournamentId, schedTeam1, schedTeam2, playerTeamId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Invalid scorer password');
      } else {
        setPassword('');
        onLoginSuccess(data.token);
      }
    } catch {
      setLoginError('Unable to reach server');
    } finally {
      setLoggingIn(false);
    }
  };

  const authedFetch = async (url: string, method: string, body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (res.status === 401) {
      onLogout();
      throw new Error('Session expired. Please sign in again.');
    }
    if (!res.ok) {
      throw new Error(data.error || 'Operation failed');
    }
    return data;
  };

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-[#009270]/10 text-[#009270] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Admin &amp; Live Scorer Login
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in to score live matches, manage squads, and publish news
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="scorer-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Scorer Passcode
            </label>
            <input
              id="scorer-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin passcode"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#009270]/40"
            />
          </div>

          {loginError && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {loginError}
            </div>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full h-11 rounded-lg bg-[#009270] hover:bg-[#007a5e] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {loggingIn ? 'Verifying...' : 'Unlock Scoring Console'}
          </button>
        </form>
      </div>
    );
  }

  // Derive active innings & squad options for the Live Scoring Console
  const activeInn = scorerDetail?.innings.find(
    (i) => i.inningsNumber === scorerDetail.match.currentInnings
  );
  const battingTeamId = activeInn?.battingTeam.id;
  const bowlingTeamId = activeInn?.bowlingTeam.id;

  const battingXI =
    scorerDetail && battingTeamId
      ? battingTeamId === scorerDetail.match.team1.id
        ? scorerDetail.squads.team1.playingXI
        : scorerDetail.squads.team2.playingXI
      : [];
  const bowlingXI =
    scorerDetail && bowlingTeamId
      ? bowlingTeamId === scorerDetail.match.team1.id
        ? scorerDetail.squads.team1.playingXI
        : scorerDetail.squads.team2.playingXI
      : [];

  const outBatterIds = new Set(
    activeInn?.battingCard.filter((b) => b.isOut).map((b) => b.playerId) ?? []
  );
  const availableBatters = battingXI.filter((p) => !outBatterIds.has(p.id));

  const recordBall = async (payload: {
    runsOffBat: number;
    extraType?: string | null;
    extraRuns?: number;
    isWicket?: boolean;
    dismissalType?: string | null;
    dismissedPlayerId?: number | null;
    fielderId?: number | null;
  }) => {
    if (!scorerDetail || busy) return;
    setBusy(true);
    try {
      const updated = (await authedFetch(
        `/api/admin/matches/${scorerDetail.match.id}/ball`,
        'POST',
        {
          ...payload,
          customCommentary: customCommentary.trim() || undefined,
        }
      )) as MatchDetail;
      setScorerDetail(updated);
      setCustomCommentary('');
      setShowWicketPanel(false);
      setShowExtraPanel(null);
      await onRefreshAll();
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Failed to score ball');
    } finally {
      setBusy(false);
    }
  };

  const updateActivePlayers = async (patch: {
    strikerId?: number | null;
    nonStrikerId?: number | null;
    currentBowlerId?: number | null;
  }) => {
    if (!scorerDetail || busy) return;
    setBusy(true);
    try {
      const updated = (await authedFetch(
        `/api/admin/matches/${scorerDetail.match.id}/players`,
        'PUT',
        patch
      )) as MatchDetail;
      setScorerDetail(updated);
      await onRefreshAll();
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update players');
    } finally {
      setBusy(false);
    }
  };

  const handleSwapBatters = async () => {
    if (!scorerDetail || busy) return;
    setBusy(true);
    try {
      const updated = (await authedFetch(
        `/api/admin/matches/${scorerDetail.match.id}/swap-batters`,
        'POST'
      )) as MatchDetail;
      setScorerDetail(updated);
      await onRefreshAll();
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Swap failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUndoLastBall = async () => {
    if (!scorerDetail || busy) return;
    setBusy(true);
    try {
      const updated = (await authedFetch(
        `/api/admin/matches/${scorerDetail.match.id}/undo`,
        'POST'
      )) as MatchDetail;
      setScorerDetail(updated);
      showToast('ok', 'Reverted last delivery');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Undo failed');
    } finally {
      setBusy(false);
    }
  };

  const handleEndInnings = async () => {
    if (!scorerDetail || busy) return;
    setBusy(true);
    try {
      const updated = (await authedFetch(
        `/api/admin/matches/${scorerDetail.match.id}/end-innings`,
        'POST'
      )) as MatchDetail;
      setScorerDetail(updated);
      setConfirmEndInnings(false);
      showToast(
        'ok',
        updated.match.status === 'RESULT'
          ? `Match finished: ${updated.match.statusText}`
          : '1st innings ended. 2nd innings started!'
      );
      await onRefreshAll();
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'End innings failed');
    } finally {
      setBusy(false);
    }
  };

  const handleStartMatch = async () => {
    if (!scorerDetail || busy) return;
    setBusy(true);
    try {
      const updated = (await authedFetch(
        `/api/admin/matches/${scorerDetail.match.id}/start`,
        'POST',
        { battingFirstTeamId: battingFirstTeamId || scorerDetail.match.team1.id }
      )) as MatchDetail;
      setScorerDetail(updated);
      showToast('ok', 'Match is now LIVE!');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : 'Failed to start match');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Console Header */}
      <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-[#009270]" />
            Cricbrikzo Admin &amp; Live Scorer Console
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time ball-by-ball scoring persisted to Turso database
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          {toast.msg}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#131B24] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
        {[
          { id: 'scorer' as AdminTab, label: 'Live Scoring Console', icon: Radio },
          { id: 'schedule' as AdminTab, label: 'Schedule Match', icon: CalendarPlus },
          { id: 'entities' as AdminTab, label: 'Tournaments & Squads', icon: Users },
          { id: 'editorial' as AdminTab, label: 'News & Fan Polls', icon: Newspaper },
        ].map((t) => {
          const Icon = t.icon;
          const active = adminTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#009270] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* ADMIN TAB 1: LIVE SCORING CONSOLE                                     */}
      {/* ===================================================================== */}
      {adminTab === 'scorer' && (
        <div className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Select Match to Score
              </label>
              <select
                value={scorerMatchId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setScorerMatchId(id);
                  onSelectMatch(id);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.status}] {m.team1.shortName} vs {m.team2.shortName} — {m.matchNumber} ({m.tournamentShort})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {scorerDetail && scorerDetail.match.status === 'UPCOMING' && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E151D] p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Match Scheduled — Ready to Start Live Scoring
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={battingFirstTeamId || scorerDetail.match.team1.id}
                  onChange={(e) => setBattingFirstTeamId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
                >
                  <option value={scorerDetail.match.team1.id}>
                    {scorerDetail.match.team1.name} bats first
                  </option>
                  <option value={scorerDetail.match.team2.id}>
                    {scorerDetail.match.team2.name} bats first
                  </option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartMatch}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#009270] hover:bg-[#007a5e] text-white text-sm font-semibold cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Start Match Live
                </button>
              </div>
            </div>
          )}

          {scorerDetail && scorerDetail.match.status === 'RESULT' && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#009270] dark:text-emerald-400">
                  Match Completed
                </div>
                <div className="text-base font-display font-bold text-slate-900 dark:text-white">
                  {scorerDetail.match.statusText}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleUndoLastBall}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131B24] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo Last Ball
              </button>
            </div>
          )}

          {scorerDetail && scorerDetail.match.status === 'LIVE' && activeInn && (
            <>
              {/* Live Scoreboard Banner */}
              <div className="rounded-xl bg-[#009270] text-white p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-white/80 font-medium">
                    Innings {activeInn.inningsNumber} · {activeInn.battingTeam.name} batting
                    {activeInn.targetRuns ? ` · Target ${activeInn.targetRuns}` : ''}
                  </div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-bold mt-0.5">
                    {activeInn.runs}/{activeInn.wickets}{' '}
                    <span className="text-base font-medium text-white/90">
                      ({activeInn.overs} / {scorerDetail.match.oversLimit} ov)
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-white/90">
                    {scorerDetail.match.statusText}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 mt-2">
                    {activeInn.recentBalls.slice(-6).map((rb) => (
                      <span
                        key={rb.id}
                        className="min-w-[26px] h-6 px-1.5 rounded bg-white/20 font-mono-num text-xs font-bold inline-flex items-center justify-center"
                      >
                        {rb.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Striker / Non-Striker / Bowler Selectors */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Striker *
                  </label>
                  <select
                    value={scorerDetail.match.strikerId ?? ''}
                    onChange={(e) =>
                      updateActivePlayers({
                        strikerId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className={`w-full rounded-lg border px-3 py-2.5 text-sm font-semibold bg-white dark:bg-[#0B1117] ${
                      !scorerDetail.match.strikerId
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <option value="">-- Select Striker --</option>
                    {availableBatters
                      .filter((p) => p.id !== scorerDetail.match.nonStrikerId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Non-Striker
                  </label>
                  <select
                    value={scorerDetail.match.nonStrikerId ?? ''}
                    onChange={(e) =>
                      updateActivePlayers({
                        nonStrikerId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className={`w-full rounded-lg border px-3 py-2.5 text-sm font-semibold bg-white dark:bg-[#0B1117] ${
                      !scorerDetail.match.nonStrikerId
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <option value="">-- Select Non-Striker --</option>
                    {availableBatters
                      .filter((p) => p.id !== scorerDetail.match.strikerId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Current Bowler
                  </label>
                  <select
                    value={scorerDetail.match.currentBowlerId ?? ''}
                    onChange={(e) =>
                      updateActivePlayers({
                        currentBowlerId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="">-- Select Bowler --</option>
                    {bowlingXI.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Commentary Note */}
              <input
                type="text"
                value={customCommentary}
                onChange={(e) => setCustomCommentary(e.target.value)}
                placeholder="Optional custom commentary for next delivery..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />

              {/* Primary Run Scoring Keypad */}
              <div className="space-y-3">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {[
                    { runs: 0, label: '0', sub: 'Dot', style: 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700' },
                    { runs: 1, label: '1', sub: 'Single', style: 'bg-white dark:bg-[#0E151D] text-slate-900 dark:text-white border-slate-300 dark:border-slate-700' },
                    { runs: 2, label: '2', sub: 'Two', style: 'bg-white dark:bg-[#0E151D] text-slate-900 dark:text-white border-slate-300 dark:border-slate-700' },
                    { runs: 3, label: '3', sub: 'Three', style: 'bg-white dark:bg-[#0E151D] text-slate-900 dark:text-white border-slate-300 dark:border-slate-700' },
                    { runs: 4, label: '4', sub: 'FOUR', style: 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700' },
                    { runs: 6, label: '6', sub: 'SIX', style: 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700' },
                  ].map((btn) => (
                    <button
                      key={btn.runs}
                      type="button"
                      disabled={busy}
                      onClick={() => recordBall({ runsOffBat: btn.runs })}
                      className={`h-14 rounded-xl border font-display font-bold flex flex-col items-center justify-center transition-transform active:scale-95 disabled:opacity-50 cursor-pointer ${btn.style}`}
                    >
                      <span className="font-mono-num text-lg leading-none">{btn.label}</span>
                      <span className="text-[10px] opacity-80 mt-0.5">{btn.sub}</span>
                    </button>
                  ))}
                </div>

                {/* Extras & Wicket Row */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowWicketPanel(false);
                      setShowExtraPanel(showExtraPanel === 'WD' ? null : 'WD');
                      setExtraRunsCount(1);
                      setExtraBatRuns(0);
                    }}
                    className="h-12 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 font-semibold text-sm cursor-pointer"
                  >
                    Wide
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowWicketPanel(false);
                      setShowExtraPanel(showExtraPanel === 'NB' ? null : 'NB');
                      setExtraRunsCount(1);
                      setExtraBatRuns(0);
                    }}
                    className="h-12 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 font-semibold text-sm cursor-pointer"
                  >
                    No Ball
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowWicketPanel(false);
                      setShowExtraPanel(showExtraPanel === 'B' ? null : 'B');
                      setExtraRunsCount(1);
                      setExtraBatRuns(0);
                    }}
                    className="h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0E151D] text-slate-800 dark:text-slate-200 font-semibold text-sm cursor-pointer"
                  >
                    Bye
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowWicketPanel(false);
                      setShowExtraPanel(showExtraPanel === 'LB' ? null : 'LB');
                      setExtraRunsCount(1);
                      setExtraBatRuns(0);
                    }}
                    className="h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0E151D] text-slate-800 dark:text-slate-200 font-semibold text-sm cursor-pointer"
                  >
                    Leg Bye
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowExtraPanel(null);
                      setDismissedPlayerId(scorerDetail.match.strikerId || '');
                      setShowWicketPanel(!showWicketPanel);
                    }}
                    className="col-span-2 sm:col-span-1 h-12 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm cursor-pointer"
                  >
                    Wicket
                  </button>
                </div>
              </div>

              {/* Extra Details Drawer */}
              {showExtraPanel && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-amber-900 dark:text-amber-300">
                      Record {showExtraPanel === 'WD' ? 'Wide' : showExtraPanel === 'NB' ? 'No Ball' : showExtraPanel === 'B' ? 'Bye' : 'Leg Bye'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowExtraPanel(null)}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {showExtraPanel === 'NB' && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">Runs off bat:</span>
                        {[0, 1, 2, 4, 6].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setExtraBatRuns(r)}
                            className={`w-9 h-9 rounded-lg font-mono-num text-xs font-bold border cursor-pointer ${
                              extraBatRuns === r
                                ? 'bg-[#009270] text-white border-[#009270]'
                                : 'bg-white dark:bg-[#131B24] border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                    {showExtraPanel !== 'NB' && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">Total extra runs:</span>
                        {[1, 2, 3, 4, 5].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setExtraRunsCount(r)}
                            className={`w-9 h-9 rounded-lg font-mono-num text-xs font-bold border cursor-pointer ${
                              extraRunsCount === r
                                ? 'bg-[#009270] text-white border-[#009270]'
                                : 'bg-white dark:bg-[#131B24] border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        recordBall({
                          runsOffBat: showExtraPanel === 'NB' ? extraBatRuns : 0,
                          extraType: showExtraPanel,
                          extraRuns: showExtraPanel === 'NB' ? 1 : extraRunsCount,
                        })
                      }
                      className="px-4 py-2 rounded-lg bg-[#009270] hover:bg-[#007a5e] text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm Extra
                    </button>
                  </div>
                </div>
              )}

              {/* Wicket Dismissal Panel */}
              {showWicketPanel && (
                <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-red-700 dark:text-red-300">
                      Record Wicket Dismissal
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWicketPanel(false)}
                      className="text-xs text-slate-500 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Dismissal Type</label>
                      <select
                        value={dismissalType}
                        onChange={(e) => setDismissalType(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
                      >
                        <option value="caught">Caught</option>
                        <option value="bowled">Bowled</option>
                        <option value="lbw">LBW</option>
                        <option value="run out">Run Out</option>
                        <option value="stumped">Stumped</option>
                        <option value="hit wicket">Hit Wicket</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Dismissed Batter</label>
                      <select
                        value={dismissedPlayerId}
                        onChange={(e) => setDismissedPlayerId(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
                      >
                        {scorerDetail.match.strikerId && (
                          <option value={scorerDetail.match.strikerId}>
                            Striker ({battingXI.find((p) => p.id === scorerDetail.match.strikerId)?.name})
                          </option>
                        )}
                        {scorerDetail.match.nonStrikerId && (
                          <option value={scorerDetail.match.nonStrikerId}>
                            Non-Striker ({battingXI.find((p) => p.id === scorerDetail.match.nonStrikerId)?.name})
                          </option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Fielder (Optional)</label>
                      <select
                        value={fielderId}
                        onChange={(e) => setFielderId(e.target.value ? Number(e.target.value) : '')}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
                      >
                        <option value="">None</option>
                        {bowlingXI.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      recordBall({
                        runsOffBat: 0,
                        isWicket: true,
                        dismissalType,
                        dismissedPlayerId: dismissedPlayerId ? Number(dismissedPlayerId) : null,
                        fielderId: fielderId ? Number(fielderId) : null,
                      })
                    }
                    className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer"
                  >
                    Confirm Wicket
                  </button>
                </div>
              )}

              {/* Utility Row: Undo, Swap Batsmen, End Innings */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUndoLastBall}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E151D] hover:bg-slate-50 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Undo Last Ball
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSwapBatters}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E151D] hover:bg-slate-50 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Swap Batsmen
                  </button>
                </div>

                {!confirmEndInnings ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmEndInnings(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    End Innings
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                      End Innings {activeInn.inningsNumber}?
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleEndInnings}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Yes, End
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEndInnings(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADMIN TAB 2: SCHEDULE MATCH                                           */}
      {/* ===================================================================== */}
      {adminTab === 'schedule' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const res = (await authedFetch('/api/admin/matches', 'POST', {
                tournamentId: schedTournamentId,
                matchNumber: schedMatchNum,
                category: schedCategory,
                format: schedFormat,
                oversLimit: schedOvers,
                team1Id: schedTeam1,
                team2Id: schedTeam2,
                venue: schedVenue,
                matchDate: schedDate,
                startImmediately: schedStartNow,
              })) as { id: number };
              await onRefreshAll();
              setScorerMatchId(res.id);
              onSelectMatch(res.id);
              if (schedStartNow) setAdminTab('scorer');
              showToast('ok', 'Match scheduled successfully!');
            } catch (err: unknown) {
              showToast('err', err instanceof Error ? err.message : 'Failed to schedule');
            } finally {
              setBusy(false);
            }
          }}
          className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Schedule or Start New Match
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Tournament</label>
              <select
                value={schedTournamentId}
                onChange={(e) => setSchedTournamentId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Match Label</label>
              <input
                type="text"
                required
                value={schedMatchNum}
                onChange={(e) => setSchedMatchNum(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={schedCategory}
                onChange={(e) => setSchedCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              >
                <option value="LOCAL">Local Tournament</option>
                <option value="LEAGUE">League</option>
                <option value="INTERNATIONAL">International</option>
                <option value="DOMESTIC">Domestic</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Team 1 (Batting First if Live)</label>
              <select
                value={schedTeam1}
                onChange={(e) => setSchedTeam1(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.shortName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Team 2</label>
              <select
                value={schedTeam2}
                onChange={(e) => setSchedTeam2(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.shortName})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Format</label>
                <select
                  value={schedFormat}
                  onChange={(e) => {
                    setSchedFormat(e.target.value);
                    setSchedOvers(e.target.value === 'T10' ? 10 : e.target.value === 'ODI' ? 50 : 20);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
                >
                  <option value="T20">T20</option>
                  <option value="T10">T10</option>
                  <option value="ODI">ODI</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Overs</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={schedOvers}
                  onChange={(e) => setSchedOvers(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm font-mono-num"
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Venue</label>
              <input
                type="text"
                required
                value={schedVenue}
                onChange={(e) => setSchedVenue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Date / Time Label</label>
              <input
                type="text"
                required
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={schedStartNow}
              onChange={(e) => setSchedStartNow(e.target.checked)}
              className="rounded border-slate-300 text-[#009270]"
            />
            Start Live Scoring Immediately
          </label>

          <div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#009270] hover:bg-[#007a5e] text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Match
            </button>
          </div>
        </form>
      )}

      {/* ===================================================================== */}
      {/* ADMIN TAB 3: TOURNAMENTS, TEAMS & PLAYERS                             */}
      {/* ===================================================================== */}
      {adminTab === 'entities' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Create Tournament */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await authedFetch('/api/admin/tournaments', 'POST', {
                  name: tournName,
                  shortName: tournShort,
                  format: tournFormat,
                  category: tournCategory,
                  teamIds: tournTeamIds,
                });
                setTournName('');
                setTournShort('');
                setTournTeamIds([]);
                await onRefreshAll();
                showToast('ok', 'Tournament created!');
              } catch (err: unknown) {
                showToast('err', err instanceof Error ? err.message : 'Failed');
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">New Tournament</h3>
            <input
              type="text"
              required
              placeholder="Tournament Name"
              value={tournName}
              onChange={(e) => setTournName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Short Name (e.g. CPL 2026)"
              value={tournShort}
              onChange={(e) => setTournShort(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tournFormat}
                onChange={(e) => setTournFormat(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2.5 py-2 text-xs"
              >
                <option value="T20">T20</option>
                <option value="T10">T10</option>
                <option value="ODI">ODI</option>
              </select>
              <select
                value={tournCategory}
                onChange={(e) => setTournCategory(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2.5 py-2 text-xs"
              >
                <option value="Local">Local</option>
                <option value="League">League</option>
                <option value="International">International</option>
              </select>
            </div>
            <div className="max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg p-2 space-y-1">
              <div className="text-[11px] font-semibold text-slate-500">Teams in Standings:</div>
              {teams.map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tournTeamIds.includes(t.id)}
                    onChange={(e) =>
                      setTournTeamIds((prev) =>
                        e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)
                      )
                    }
                  />
                  {t.name}
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#009270] text-white text-xs font-bold cursor-pointer"
            >
              Create Tournament
            </button>
          </form>

          {/* Create Team */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await authedFetch('/api/admin/teams', 'POST', {
                  name: teamName,
                  shortName: teamShort,
                  badgeColor: teamColor,
                  flagCode: teamShort,
                  isLocal: teamLocal,
                });
                setTeamName('');
                setTeamShort('');
                await onRefreshAll();
                showToast('ok', 'Team created!');
              } catch (err: unknown) {
                showToast('err', err instanceof Error ? err.message : 'Failed');
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">New Team</h3>
            <input
              type="text"
              required
              placeholder="Team Name (e.g. Cuttack XI)"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="text"
                required
                maxLength={5}
                placeholder="Code (CUT)"
                value={teamShort}
                onChange={(e) => setTeamShort(e.target.value.toUpperCase())}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm uppercase"
              />
              <input
                type="color"
                value={teamColor}
                onChange={(e) => setTeamColor(e.target.value)}
                className="w-12 h-10 rounded-lg border border-slate-300 dark:border-slate-700 p-1 cursor-pointer"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={teamLocal}
                onChange={(e) => setTeamLocal(e.target.checked)}
              />
              Local Club Team
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#009270] text-white text-xs font-bold cursor-pointer"
            >
              Add Team
            </button>
          </form>

          {/* Add Player */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await authedFetch('/api/admin/players', 'POST', {
                  teamId: playerTeamId,
                  name: playerName,
                  role: playerRole,
                  battingStyle: playerBatStyle,
                  bowlingStyle: playerBowlStyle,
                  isCaptain: playerCaptain,
                  isWk: playerWk,
                });
                setPlayerName('');
                setPlayerCaptain(false);
                setPlayerWk(false);
                await onRefreshAll();
                showToast('ok', 'Player added to squad!');
              } catch (err: unknown) {
                showToast('err', err instanceof Error ? err.message : 'Failed');
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add Player to Team</h3>
            <select
              value={playerTeamId}
              onChange={(e) => setPlayerTeamId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Player Full Name"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={playerRole}
                onChange={(e) => setPlayerRole(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2.5 py-2 text-xs"
              >
                <option value="Batter">Batter</option>
                <option value="Bowler">Bowler</option>
                <option value="All-Rounder">All-Rounder</option>
                <option value="WK-Batter">WK-Batter</option>
              </select>
              <select
                value={playerBatStyle}
                onChange={(e) => setPlayerBatStyle(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2.5 py-2 text-xs"
              >
                <option value="RHB">Right-Hand Bat</option>
                <option value="LHB">Left-Hand Bat</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Bowling Style"
              value={playerBowlStyle}
              onChange={(e) => setPlayerBowlStyle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs"
            />
            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={playerCaptain}
                  onChange={(e) => setPlayerCaptain(e.target.checked)}
                />
                Captain
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={playerWk}
                  onChange={(e) => setPlayerWk(e.target.checked)}
                />
                Wicketkeeper
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#009270] text-white text-xs font-bold cursor-pointer"
            >
              Add Player
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADMIN TAB 4: NEWS & POLLS                                             */}
      {/* ===================================================================== */}
      {adminTab === 'editorial' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await authedFetch('/api/admin/news', 'POST', {
                  title: newsTitle,
                  category: newsCategory,
                  author: newsAuthor,
                  summary: newsSummary,
                  content: newsContent,
                });
                setNewsTitle('');
                setNewsSummary('');
                setNewsContent('');
                await onRefreshAll();
                showToast('ok', 'News report published!');
              } catch (err: unknown) {
                showToast('err', err instanceof Error ? err.message : 'Failed');
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Publish Cricket News / Match Report
            </h3>
            <input
              type="text"
              required
              placeholder="Headline"
              value={newsTitle}
              onChange={(e) => setNewsTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newsCategory}
                onChange={(e) => setNewsCategory(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs"
              >
                <option value="Match Report">Match Report</option>
                <option value="Breaking">Breaking</option>
                <option value="Analysis">Analysis</option>
                <option value="Local Cricket">Local Cricket</option>
              </select>
              <input
                type="text"
                required
                placeholder="Author"
                value={newsAuthor}
                onChange={(e) => setNewsAuthor(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              required
              placeholder="1-sentence summary"
              value={newsSummary}
              onChange={(e) => setNewsSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={4}
              placeholder="Full article body..."
              value={newsContent}
              onChange={(e) => setNewsContent(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#009270] text-white text-xs font-bold cursor-pointer"
            >
              Publish Story
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const options = [pollOpt1, pollOpt2, pollOpt3].map((s) => s.trim()).filter(Boolean);
                await authedFetch('/api/admin/polls', 'POST', {
                  question: pollQuestion,
                  options,
                });
                setPollQuestion('');
                setPollOpt1('');
                setPollOpt2('');
                setPollOpt3('');
                await onRefreshAll();
                showToast('ok', 'New Fan Poll is live!');
              } catch (err: unknown) {
                showToast('err', err instanceof Error ? err.message : 'Failed');
              } finally {
                setBusy(false);
              }
            }}
            className="bg-white dark:bg-[#131B24] rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Launch New Fan Poll</h3>
            <input
              type="text"
              required
              placeholder="Poll Question (e.g. Player of the Match?)"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Option 1"
              value={pollOpt1}
              onChange={(e) => setPollOpt1(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Option 2"
              value={pollOpt2}
              onChange={(e) => setPollOpt2(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Option 3 (Optional)"
              value={pollOpt3}
              onChange={(e) => setPollOpt3(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#009270] text-white text-xs font-bold cursor-pointer"
            >
              Launch Poll
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
