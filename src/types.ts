export interface TeamSummary {
  id: number;
  name: string;
  shortName: string;
  badgeColor: string;
  flagCode: string;
  score?: {
    runs: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    targetRuns: number | null;
  } | null;
}

export interface MatchSummary {
  id: number;
  tournamentId: number;
  tournamentName: string;
  tournamentShort: string;
  matchNumber: string;
  category: string;
  format: string;
  oversLimit: number;
  venue: string;
  matchDate: string;
  status: 'LIVE' | 'UPCOMING' | 'RESULT' | string;
  statusText: string;
  currentInnings: number;
  winProbTeam1: number;
  winProbTeam2: number;
  winnerTeamId: number | null;
  team1: TeamSummary;
  team2: TeamSummary;
}

export interface BattingRow {
  playerId: number;
  name: string;
  isCaptain: boolean;
  isWk: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  sr: number;
  isOut: boolean;
  dismissalText: string;
  isStriker: boolean;
  isNonStriker: boolean;
}

export interface BowlingRow {
  playerId: number;
  name: string;
  overs: string;
  legalBalls: number;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  dots: number;
  wides: number;
  noBalls: number;
  isCurrentBowler: boolean;
}

export interface RecentBall {
  id: number;
  over: string;
  label: string;
  kind: 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra';
}

export interface InningsDetail {
  inningsNumber: number;
  battingTeam: TeamSummary;
  bowlingTeam: TeamSummary;
  runs: number;
  wickets: number;
  overs: string;
  legalBalls: number;
  isCompleted: boolean;
  targetRuns: number | null;
  crr: number;
  rrr: number | null;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  partnership: { runs: number; balls: number };
  battingCard: BattingRow[];
  yetToBat: Array<{
    playerId: number;
    name: string;
    role: string;
    isCaptain: boolean;
    isWk: boolean;
  }>;
  bowlingCard: BowlingRow[];
  fallOfWickets: Array<{
    wicketNum: number;
    score: number;
    over: string;
    playerName: string;
    playerId: number;
  }>;
  recentBalls: RecentBall[];
}

export interface CommentaryItem {
  id: number;
  inningsNumber: number;
  over: string;
  ballInOver: number;
  overNumber: number;
  badge: string;
  badgeType: 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra';
  bowlerName: string;
  batterName: string;
  text: string;
  teamScoreAfter: number;
  teamWicketsAfter: number;
  runsAdded: number;
}

export interface SquadPlayer {
  id: number;
  team_id: number;
  name: string;
  role: string;
  batting_style: string;
  bowling_style: string;
  jersey_number: number | null;
  is_captain: number;
  is_wk: number;
  isPlayingXI: boolean;
  battingOrder: number;
}

export interface PointsTableRow {
  teamId: number;
  teamName: string;
  shortName: string;
  badgeColor: string;
  flagCode: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  nr: number;
  points: number;
  nrr: number;
  nrrFormatted: string;
}

export interface LeaderboardStats {
  mostRuns: Array<{
    playerId: number;
    name: string;
    teamShort: string;
    matches: number;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    highestScore: number;
  }>;
  mostWickets: Array<{
    playerId: number;
    name: string;
    teamShort: string;
    matches: number;
    wickets: number;
    overs: string;
    runs: number;
    economy: number;
    bestFigures: string;
  }>;
  highestScores: Array<{
    playerId: number;
    name: string;
    teamShort: string;
    runs: number;
    balls: number;
    notOut: boolean;
    display: string;
    strikeRate: number;
  }>;
  bestBowling: Array<{
    playerId: number;
    name: string;
    teamShort: string;
    wickets: number;
    runs: number;
    overs: string;
    display: string;
    economy: number;
  }>;
}

export interface MatchDetail {
  match: {
    id: number;
    tournamentId: number;
    tournamentName: string;
    tournamentShort: string;
    tournamentSeason: string;
    matchNumber: string;
    category: string;
    format: string;
    oversLimit: number;
    venue: string;
    matchDate: string;
    status: 'LIVE' | 'UPCOMING' | 'RESULT' | string;
    statusText: string;
    tossWinnerId: number | null;
    tossDecision: string | null;
    winnerTeamId: number | null;
    currentInnings: number;
    strikerId: number | null;
    nonStrikerId: number | null;
    currentBowlerId: number | null;
    winProbTeam1: number;
    winProbTeam2: number;
    team1: TeamSummary;
    team2: TeamSummary;
  };
  innings: InningsDetail[];
  commentary: CommentaryItem[];
  squads: {
    team1: { playingXI: SquadPlayer[]; bench: SquadPlayer[] };
    team2: { playingXI: SquadPlayer[]; bench: SquadPlayer[] };
  };
  pointsTable: PointsTableRow[];
  stats: LeaderboardStats;
}

export interface TournamentItem {
  id: number;
  name: string;
  shortName: string;
  season: string;
  format: string;
  category: string;
  status: string;
  pointsTable: PointsTableRow[];
  stats: LeaderboardStats;
}

export interface NewsArticle {
  id: number;
  title: string;
  summary: string;
  content: string;
  category: string;
  author: string;
  imageUrl: string | null;
  publishedAt: string;
}

export interface FanPoll {
  id: number;
  question: string;
  matchId: number | null;
  totalVotes: number;
  options: Array<{
    id: number;
    label: string;
    votes: number;
  }>;
}

export interface TeamWithPlayers {
  id: number;
  name: string;
  shortName: string;
  badgeColor: string;
  flagCode: string;
  isLocal: boolean;
  players: Array<{
    id: number;
    teamId: number;
    name: string;
    role: string;
    battingStyle: string;
    bowlingStyle: string;
    jerseyNumber: number | null;
    isCaptain: boolean;
    isWk: boolean;
  }>;
}

// ============================================================================
// CricketData API (cricapi.com) Real-Time Types
// ============================================================================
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
  matchStarted?: boolean;
  matchEnded?: boolean;
  tossWinner?: string;
  tossChoice?: string;
  matchWinner?: string;
}

export interface CricApiBatterRow {
  batsman: { id?: string; name: string };
  dismissal?: string;
  'dismissal-text'?: string;
  r: number;
  b: number;
  '4s': number;
  '6s': number;
  sr: number;
}

export interface CricApiBowlerRow {
  bowler: { id?: string; name: string };
  o: number;
  m: number;
  r: number;
  w: number;
  nb?: number;
  wd?: number;
  eco: number;
}

export interface CricApiScorecardInning {
  inning: string;
  batting?: CricApiBatterRow[];
  bowling?: CricApiBowlerRow[];
  extras?: {
    r?: number;
    b?: number;
    lb?: number;
    w?: number;
    nb?: number;
    p?: number;
  };
  totals?: {
    R?: number;
    O?: number;
    W?: number;
    RR?: number;
  };
}

export interface CricApiScorecardPayload extends CricApiMatch {
  scorecard?: CricApiScorecardInning[];
}

export interface CricApiSquadTeam {
  teamName: string;
  shortname?: string;
  img?: string;
  players: Array<{
    id: string;
    name: string;
    role?: string;
    battingStyle?: string;
    bowlingStyle?: string;
    country?: string;
    playerImg?: string;
  }>;
}

export interface CricApiSeries {
  id: string;
  name: string;
  startDate?: string;
  endDate?: string;
  odi?: number;
  t20?: number;
  test?: number;
  squads?: number;
  matches?: number;
}

export interface LiveApiErrorState {
  errorCode: 'API_KEY_MISSING' | 'QUOTA_EXCEEDED' | 'INVALID_ID' | 'API_ERROR';
  error: string;
}

export interface AuthUser {
  id: number;
  name: string;
  mobile: string;
  isAdmin: boolean;
  createdAt?: string;
}
