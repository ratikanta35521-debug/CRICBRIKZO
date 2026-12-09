import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Globe,
  Menu,
  Moon,
  Newspaper,
  Radio,
  Shield,
  ShieldCheck,
  Sun,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminConsole } from './components/AdminConsole';
import { LiveMatchCenter } from './components/LiveMatchCenter';
import { LiveMatchTicker } from './components/LiveMatchTicker';
import { RealScheduleView, RealSeriesView } from './components/LivePortalViews';
import { MatchCenter } from './components/MatchCenter';
import { MatchTicker } from './components/MatchTicker';
import {
  MatchListView,
  NewsView,
  SeriesPointsView,
  StatsRankingsView,
} from './components/PortalViews';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RightSidebar } from './components/RightSidebar';
import { SecretAdminModal } from './components/SecretAdminModal';
import { SplashScreen } from './components/SplashScreen';
import type {
  AuthUser,
  CricApiMatch,
  CricApiScorecardPayload,
  CricApiSeries,
  CricApiSquadTeam,
  FanPoll,
  LeaderboardStats,
  LiveApiErrorState,
  MatchDetail,
  MatchSummary,
  NewsArticle,
  TeamWithPlayers,
  TournamentItem,
} from './types';

type NavSection =
  | 'live'
  | 'upcoming'
  | 'results'
  | 'local'
  | 'news'
  | 'series'
  | 'stats'
  | 'account'
  | 'admin';

interface CachedMatchBundle {
  scorecard: CricApiScorecardPayload | null;
  info: Record<string, unknown> | null;
  squad: CricApiSquadTeam[];
  fetchedAt: number;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('cb_theme') === 'dark';
  });

  const [activeNav, setActiveNav] = useState<NavSection>('live');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Real-time CricketData API State
  const [liveMatches, setLiveMatches] = useState<CricApiMatch[]>([]);
  const [liveMatchesLoading, setLiveMatchesLoading] = useState<boolean>(true);
  const [liveApiError, setLiveApiError] = useState<LiveApiErrorState | null>(null);
  const [selectedLiveMatchId, setSelectedLiveMatchId] = useState<string | null>(null);
  const [liveScorecard, setLiveScorecard] = useState<CricApiScorecardPayload | null>(null);
  const [liveMatchInfo, setLiveMatchInfo] = useState<Record<string, unknown> | null>(null);
  const [liveMatchSquads, setLiveMatchSquads] = useState<CricApiSquadTeam[] | null>(null);
  const [liveDetailLoading, setLiveDetailLoading] = useState<boolean>(false);

  // Client-side ultra-fast match detail memory cache
  const matchCacheRef = useRef<Map<string, CachedMatchBundle>>(new Map());

  const [seriesList, setSeriesList] = useState<CricApiSeries[]>([]);
  const [seriesLoading, setSeriesLoading] = useState<boolean>(false);
  const [seriesError, setSeriesError] = useState<LiveApiErrorState | null>(null);

  // Local Tournaments & Custom Scorer State
  const [localMatches, setLocalMatches] = useState<MatchSummary[]>([]);
  const [selectedLocalMatchId, setSelectedLocalMatchId] = useState<number | null>(null);
  const [localMatchDetail, setLocalMatchDetail] = useState<MatchDetail | null>(null);
  const [localDetailLoading, setLocalDetailLoading] = useState<boolean>(true);

  const [tournaments, setTournaments] = useState<TournamentItem[]>([]);
  const [teams, setTeams] = useState<TeamWithPlayers[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [poll, setPoll] = useState<FanPoll | null>(null);
  const [globalStats, setGlobalStats] = useState<LeaderboardStats | null>(null);

  // User account & private admin session strictly in React state memory
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  // Secret 5-tap logo trigger for private owner admin access
  const [secretModalOpen, setSecretModalOpen] = useState(false);
  const logoTapCountRef = useRef(0);
  const logoTapResetRef = useRef<number | null>(null);

  const effectiveAdminToken = adminToken || (currentUser?.isAdmin ? userToken : null);
  const isAdminUnlocked = Boolean(effectiveAdminToken);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('cb_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('cb_theme', 'light');
    }
  }, [darkMode]);

  const loadLiveMatches = useCallback(async (silent = false) => {
    if (!silent) setLiveMatchesLoading(true);
    try {
      const res = await fetch('/api/live-matches');
      const data = (await res.json()) as {
        matches?: CricApiMatch[];
        error?: string;
        errorCode?: LiveApiErrorState['errorCode'];
      };
      if (!res.ok) {
        setLiveApiError({
          errorCode: data.errorCode || 'API_ERROR',
          error: data.error || 'Unable to load live cricket matches.',
        });
        setLiveMatches([]);
      } else {
        const list = Array.isArray(data.matches) ? data.matches : [];
        setLiveApiError(null);
        setLiveMatches(list);
        setSelectedLiveMatchId((prev) => {
          if (prev && list.some((m) => m.id === prev)) return prev;
          return (
            list.find((m) => m.matchStarted && !m.matchEnded)?.id ??
            list[0]?.id ??
            null
          );
        });
      }
    } catch {
      setLiveApiError({
        errorCode: 'API_ERROR',
        error: 'Network error while connecting to live cricket feed.',
      });
    } finally {
      if (!silent) setLiveMatchesLoading(false);
    }
  }, []);

  const loadLiveMatchDetail = useCallback(async (matchId: string, silent = false) => {
    const cached = matchCacheRef.current.get(matchId);
    if (cached) {
      setLiveScorecard(cached.scorecard);
      setLiveMatchInfo(cached.info);
      setLiveMatchSquads(cached.squad);
      if (!silent && Date.now() - cached.fetchedAt < 25_000) {
        return;
      }
    } else if (!silent) {
      setLiveDetailLoading(true);
    }

    try {
      const res = await fetch(`/api/match-detail/${encodeURIComponent(matchId)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          scorecard?: CricApiScorecardPayload | null;
          info?: Record<string, unknown> | null;
          squad?: CricApiSquadTeam[];
        };
        const sc = data.scorecard || null;
        const inf = data.info || null;
        const sq = Array.isArray(data.squad) ? data.squad : [];
        matchCacheRef.current.set(matchId, {
          scorecard: sc,
          info: inf,
          squad: sq,
          fetchedAt: Date.now(),
        });
        setLiveScorecard(sc);
        setLiveMatchInfo(inf);
        setLiveMatchSquads(sq);
      }
    } catch {
      // Keep existing or cached state on transient error
    } finally {
      if (!silent) setLiveDetailLoading(false);
    }
  }, []);

  const loadSeriesList = useCallback(async () => {
    setSeriesLoading(true);
    try {
      const res = await fetch('/api/series-list');
      const data = (await res.json()) as {
        series?: CricApiSeries[];
        error?: string;
        errorCode?: LiveApiErrorState['errorCode'];
      };
      if (!res.ok) {
        setSeriesError({
          errorCode: data.errorCode || 'API_ERROR',
          error: data.error || 'Unable to load series list.',
        });
      } else {
        setSeriesError(null);
        setSeriesList(Array.isArray(data.series) ? data.series : []);
      }
    } catch {
      setSeriesError({
        errorCode: 'API_ERROR',
        error: 'Network error while loading series.',
      });
    } finally {
      setSeriesLoading(false);
    }
  }, []);

  const loadLocalPortalData = useCallback(async () => {
    try {
      const [mRes, tRes, teamsRes, newsRes, pollRes, statsRes] = await Promise.all([
        fetch('/api/matches?category=LOCAL'),
        fetch('/api/tournaments'),
        fetch('/api/teams'),
        fetch('/api/news'),
        fetch('/api/polls'),
        fetch('/api/stats'),
      ]);

      if (mRes.ok) {
        const mJson = (await mRes.json()) as { matches: MatchSummary[] };
        setLocalMatches(mJson.matches);
        setSelectedLocalMatchId((prev) => {
          if (prev && mJson.matches.some((m) => m.id === prev)) return prev;
          return (
            mJson.matches.find((m) => m.status === 'LIVE')?.id ??
            mJson.matches[0]?.id ??
            null
          );
        });
      }
      if (tRes.ok) {
        const tJson = (await tRes.json()) as { tournaments: TournamentItem[] };
        setTournaments(tJson.tournaments);
      }
      if (teamsRes.ok) {
        const tmJson = (await teamsRes.json()) as { teams: TeamWithPlayers[] };
        setTeams(tmJson.teams);
      }
      if (newsRes.ok) {
        const nJson = (await newsRes.json()) as { articles: NewsArticle[] };
        setNews(nJson.articles);
      }
      if (pollRes.ok) {
        const pJson = (await pollRes.json()) as { poll: FanPoll | null };
        setPoll(pJson.poll);
      }
      if (statsRes.ok) {
        const sJson = (await statsRes.json()) as LeaderboardStats;
        setGlobalStats(sJson);
      }
    } catch (err) {
      console.error('Failed to load local portal data:', err);
    }
  }, []);

  const loadLocalMatchDetail = useCallback(async (matchId: number, silent = false) => {
    if (!silent) setLocalDetailLoading(true);
    try {
      const res = await fetch(`/api/matches/${matchId}`);
      if (res.ok) {
        const data = (await res.json()) as MatchDetail;
        setLocalMatchDetail(data);
      }
    } catch (err) {
      console.error('Failed to load local match detail:', err);
    } finally {
      if (!silent) setLocalDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveMatches();
    loadLocalPortalData();
  }, [loadLiveMatches, loadLocalPortalData]);

  useEffect(() => {
    if (selectedLiveMatchId) {
      loadLiveMatchDetail(selectedLiveMatchId);
    }
  }, [selectedLiveMatchId, loadLiveMatchDetail]);

  useEffect(() => {
    if (selectedLocalMatchId) {
      loadLocalMatchDetail(selectedLocalMatchId);
    }
  }, [selectedLocalMatchId, loadLocalMatchDetail]);

  useEffect(() => {
    if (activeNav === 'series' && seriesList.length === 0 && !seriesError) {
      loadSeriesList();
    }
  }, [activeNav, seriesList.length, seriesError, loadSeriesList]);

  // Auto-refresh live CricketData API match scores every 30 seconds from server cache
  useEffect(() => {
    const liveTimer = setInterval(() => {
      loadLiveMatches(true);
      if (selectedLiveMatchId && activeNav === 'live') {
        loadLiveMatchDetail(selectedLiveMatchId, true);
      }
    }, 30_000);
    return () => clearInterval(liveTimer);
  }, [selectedLiveMatchId, activeNav, loadLiveMatches, loadLiveMatchDetail]);

  // Auto-refresh local scorer matches every 5 seconds when viewing Local Matches
  useEffect(() => {
    if (activeNav !== 'local' && activeNav !== 'admin') return;
    const localTimer = setInterval(() => {
      loadLocalPortalData();
      if (selectedLocalMatchId) {
        loadLocalMatchDetail(selectedLocalMatchId, true);
      }
    }, 5000);
    return () => clearInterval(localTimer);
  }, [activeNav, selectedLocalMatchId, loadLocalPortalData, loadLocalMatchDetail]);

  const handleSelectLiveMatch = (id: string) => {
    setSelectedLiveMatchId(id);
    setActiveNav('live');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectLocalMatch = (id: number) => {
    setSelectedLocalMatchId(id);
    if (activeNav !== 'admin') {
      setActiveNav('local');
    }
  };

  const handleVote = async (pollId: number, optionId: number) => {
    const res = await fetch(`/api/polls/${pollId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { poll: FanPoll };
      setPoll(data.poll);
    }
  };

  const handleLogoTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapResetRef.current) {
      window.clearTimeout(logoTapResetRef.current);
    }

    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      if (isAdminUnlocked) {
        setActiveNav('admin');
      } else {
        setSecretModalOpen(true);
      }
      return;
    }

    logoTapResetRef.current = window.setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 2500);

    setActiveNav('live');
    setMobileMenuOpen(false);
  };

  // Distinct icon-equipped navigation items
  const primaryNavItems: Array<{
    id: NavSection;
    label: string;
    mobileLabel: string;
    Icon: typeof Radio;
  }> = [
    { id: 'live', label: 'Live Scores', mobileLabel: 'Live', Icon: Radio },
    { id: 'upcoming', label: 'Upcoming', mobileLabel: 'Upcoming', Icon: Calendar },
    { id: 'results', label: 'Results', mobileLabel: 'Results', Icon: Trophy },
    { id: 'local', label: 'Local Matches', mobileLabel: 'Local', Icon: Shield },
    {
      id: 'account',
      label: currentUser ? currentUser.name.split(' ')[0] : 'Account',
      mobileLabel: currentUser ? currentUser.name.split(' ')[0] : 'Account',
      Icon: User,
    },
  ];

  const secondaryNavItems: Array<{
    id: NavSection;
    label: string;
    Icon: typeof Newspaper;
  }> = [
    { id: 'news', label: 'News', Icon: Newspaper },
    { id: 'series', label: 'Series', Icon: Globe },
    { id: 'stats', label: 'Stats', Icon: BarChart3 },
  ];

  const activeLiveMatch =
    liveMatches.find((m) => m.id === selectedLiveMatchId) || liveMatches[0] || null;
  const localTournaments = tournaments.filter((t) => t.category.toUpperCase() === 'LOCAL');

  const liveMatchContextForAI =
    activeNav !== 'local' && activeLiveMatch
      ? `${activeLiveMatch.name} (${activeLiveMatch.matchType?.toUpperCase() || ''}) at ${activeLiveMatch.venue || ''}. Status: ${activeLiveMatch.status}. Scores: ${(activeLiveMatch.score || []).map((s) => `${s.inning}: ${s.r}/${s.w} (${s.o} ov)`).join(' | ')}`
      : null;

  return (
    <>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}

      <div className="min-h-screen flex flex-col bg-[#F0F2F5] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100 transition-colors pb-16 lg:pb-0 overflow-x-hidden">
        {/* Top Cricbuzz-Signature Emerald Header */}
        <header className="sticky top-0 z-40 h-14 bg-[#009270] dark:bg-[#006B52] text-white shadow-sm">
          <div className="max-w-[1320px] mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
            <button
              type="button"
              onClick={handleLogoTap}
              className="flex items-center gap-2 sm:gap-2.5 shrink-0 cursor-pointer select-none"
            >
              <img
                src="/api/icon.png?size=64"
                alt="Cricbrikzo Logo"
                className="w-8 h-8 rounded-full bg-white object-cover border border-white/40 shrink-0"
              />
              <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
                Cricbrikzo
              </span>
            </button>

            <nav
              aria-label="Primary Navigation"
              className="hidden lg:flex items-center gap-1 xl:gap-2 overflow-x-auto no-scrollbar"
            >
              {primaryNavItems.map(({ id, label, Icon }) => {
                const active = activeNav === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveNav(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#009270]'
                        : 'text-white/90 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}

              <span aria-hidden="true" className="h-4 w-px bg-white/25 mx-1 shrink-0" />

              {secondaryNavItems.map(({ id, label, Icon }) => {
                const active = activeNav === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveNav(id)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#009270]'
                        : 'text-white/85 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton />

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Hidden Private Admin Access: shown ONLY when unlocked by owner */}
              {isAdminUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('admin');
                    setMobileMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeNav === 'admin'
                      ? 'bg-white text-[#009270]'
                      : 'bg-slate-900/40 hover:bg-slate-900/60 text-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Admin Panel</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle more sections"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Secondary Menu Drawer (News, Series, Stats + Admin only if unlocked) */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#007a5e] dark:bg-[#005440] text-white border-b border-white/15 px-4 py-2.5">
            <div className="flex flex-wrap gap-2">
              {secondaryNavItems.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveNav(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                    activeNav === id
                      ? 'bg-white text-[#009270]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
              {isAdminUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('admin');
                    setMobileMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                    activeNav === 'admin'
                      ? 'bg-white text-[#009270]'
                      : 'bg-slate-900/40 text-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin Panel
                </button>
              )}
            </div>
          </div>
        )}

        {/* Ticker */}
        {activeNav === 'local' ? (
          <MatchTicker
            matches={localMatches}
            selectedMatchId={selectedLocalMatchId}
            onSelectMatch={handleSelectLocalMatch}
          />
        ) : activeNav !== 'admin' && activeNav !== 'account' ? (
          <LiveMatchTicker
            matches={liveMatches}
            loading={liveMatchesLoading}
            apiError={liveApiError}
            selectedMatchId={selectedLiveMatchId}
            onSelectMatch={handleSelectLiveMatch}
            onOpenLocalMatches={() => setActiveNav('local')}
          />
        ) : null}

        <main className="flex-1 max-w-[1320px] w-full mx-auto px-3 sm:px-5 py-4 sm:py-5">
          {activeNav === 'admin' && isAdminUnlocked ? (
            <AdminConsole
              adminToken={effectiveAdminToken}
              onLoginSuccess={(tok) => setAdminToken(tok)}
              onLogout={() => {
                setAdminToken(null);
                if (!currentUser?.isAdmin) {
                  setActiveNav('live');
                }
              }}
              matches={localMatches}
              tournaments={tournaments}
              teams={teams}
              selectedMatchId={selectedLocalMatchId}
              onSelectMatch={(id) => setSelectedLocalMatchId(id)}
              onRefreshAll={async () => {
                await loadLocalPortalData();
                if (selectedLocalMatchId) await loadLocalMatchDetail(selectedLocalMatchId, true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 space-y-5 min-w-0">
                {activeNav === 'live' && (
                  <>
                    <LiveMatchCenter
                      match={activeLiveMatch}
                      scorecard={liveScorecard}
                      matchInfo={liveMatchInfo}
                      cachedSquads={liveMatchSquads}
                      loading={liveDetailLoading || liveMatchesLoading}
                      apiError={liveApiError}
                      isAdminUnlocked={isAdminUnlocked}
                      onRefreshNow={() => {
                        loadLiveMatches();
                        if (selectedLiveMatchId) loadLiveMatchDetail(selectedLiveMatchId);
                      }}
                      onOpenAdmin={() => setActiveNav('admin')}
                      onOpenLocalMatches={() => setActiveNav('local')}
                    />
                    {!liveApiError && (
                      <RealScheduleView
                        matches={liveMatches}
                        loading={liveMatchesLoading}
                        apiError={liveApiError}
                        onSelectMatch={handleSelectLiveMatch}
                        onRefresh={() => loadLiveMatches()}
                        title="Live, Upcoming & Recent Matches"
                      />
                    )}
                  </>
                )}

                {activeNav === 'upcoming' && (
                  <RealScheduleView
                    matches={liveMatches}
                    loading={liveMatchesLoading}
                    apiError={liveApiError}
                    onSelectMatch={handleSelectLiveMatch}
                    onRefresh={() => loadLiveMatches()}
                    title="Upcoming Match Schedule"
                    fixedFilter="UPCOMING"
                  />
                )}

                {activeNav === 'results' && (
                  <RealScheduleView
                    matches={liveMatches}
                    loading={liveMatchesLoading}
                    apiError={liveApiError}
                    onSelectMatch={handleSelectLiveMatch}
                    onRefresh={() => loadLiveMatches()}
                    title="Completed Match Results"
                    fixedFilter="RESULT"
                  />
                )}

                {activeNav === 'local' && (
                  <div className="space-y-5">
                    <MatchCenter detail={localMatchDetail} loading={localDetailLoading} />
                    <MatchListView
                      matches={localMatches}
                      onSelectMatch={handleSelectLocalMatch}
                      title="Local Tournament Fixtures & Live Scorer"
                      showCategoryFilters={false}
                    />
                    {localTournaments.length > 0 && (
                      <SeriesPointsView
                        tournaments={localTournaments}
                        matches={localMatches}
                        onSelectMatch={handleSelectLocalMatch}
                      />
                    )}
                  </div>
                )}

                {activeNav === 'account' && (
                  <AccountView
                    currentUser={currentUser}
                    onAuthSuccess={(tok, usr) => {
                      setUserToken(tok);
                      setCurrentUser(usr);
                    }}
                    onLogout={() => {
                      setUserToken(null);
                      setCurrentUser(null);
                    }}
                    onOpenAdminPanel={
                      isAdminUnlocked ? () => setActiveNav('admin') : undefined
                    }
                  />
                )}

                {activeNav === 'news' && (
                  <NewsView
                    articles={news}
                    selectedArticle={selectedArticle}
                    onSelectArticle={setSelectedArticle}
                  />
                )}

                {activeNav === 'series' && (
                  <div className="space-y-5">
                    <RealSeriesView
                      series={seriesList}
                      loading={seriesLoading}
                      apiError={seriesError}
                      onSelectMatch={handleSelectLiveMatch}
                      onRefresh={() => loadSeriesList()}
                    />
                    {localTournaments.length > 0 && (
                      <SeriesPointsView
                        tournaments={localTournaments}
                        matches={localMatches}
                        onSelectMatch={handleSelectLocalMatch}
                      />
                    )}
                  </div>
                )}

                {activeNav === 'stats' && (
                  <StatsRankingsView tournaments={tournaments} globalStats={globalStats} />
                )}
              </div>

              <div className="lg:col-span-4 min-w-0">
                <RightSidebar
                  poll={poll}
                  onVote={handleVote}
                  news={news}
                  onOpenArticle={(article) => {
                    setSelectedArticle(article);
                    setActiveNav('news');
                  }}
                  activeMatchId={activeNav === 'local' ? selectedLocalMatchId : null}
                  liveMatchSummary={liveMatchContextForAI}
                />
              </div>
            </div>
          )}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar (5 Core Sections with Icons) */}
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white dark:bg-[#131B24] border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 shadow-lg"
        >
          {primaryNavItems.map(({ id, mobileLabel, Icon }) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveNav(id);
                  setMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center gap-1 px-1 min-w-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-[#009270] dark:text-emerald-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] truncate max-w-full leading-none">
                  {mobileLabel}
                </span>
              </button>
            );
          })}
        </nav>

        <footer className="bg-white dark:bg-[#131B24] border-t border-slate-200 dark:border-slate-800 mt-8">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-5 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2.5">
              <img
                src="/api/icon.png?size=64"
                alt="Cricbrikzo"
                className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Powered by Cricbrikzo &bull; Created by Rajesh Barik
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setActiveNav('live')}
                className="hover:text-[#009270] cursor-pointer"
              >
                Live Scores
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('upcoming')}
                className="hover:text-[#009270] cursor-pointer"
              >
                Upcoming
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('results')}
                className="hover:text-[#009270] cursor-pointer"
              >
                Results
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('local')}
                className="hover:text-[#009270] cursor-pointer"
              >
                Local Matches
              </button>
              <button
                type="button"
                onClick={() => setActiveNav('account')}
                className="hover:text-[#009270] cursor-pointer"
              >
                Account
              </button>
              {isAdminUnlocked && (
                <button
                  type="button"
                  onClick={() => setActiveNav('admin')}
                  className="text-[#009270] font-semibold hover:underline cursor-pointer"
                >
                  Admin Panel
                </button>
              )}
            </div>
          </div>
        </footer>

        <SecretAdminModal
          open={secretModalOpen}
          onClose={() => setSecretModalOpen(false)}
          onSuccess={(tok) => {
            setAdminToken(tok);
            setSecretModalOpen(false);
            setActiveNav('admin');
          }}
        />

        <OfflineIndicator />
      </div>
    </>
  );
}
