import { db } from './db.ts';

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function formatShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]} ${parts.slice(1).join(' ')}`;
}

export interface TeamRow {
  id: number;
  name: string;
  short_name: string;
  badge_color: string;
  flag_code: string;
  is_local: number;
}

export interface PlayerRow {
  id: number;
  team_id: number;
  name: string;
  role: string;
  batting_style: string;
  bowling_style: string;
  jersey_number: number | null;
  is_captain: number;
  is_wk: number;
}

export interface InningsRow {
  id: number;
  match_id: number;
  innings_number: number;
  batting_team_id: number;
  bowling_team_id: number;
  runs: number;
  wickets: number;
  legal_balls: number;
  wides: number;
  no_balls: number;
  byes: number;
  leg_byes: number;
  is_completed: number;
  target_runs: number | null;
}

export interface BallEventRow {
  id: number;
  match_id: number;
  innings_number: number;
  over_number: number;
  ball_in_over: number;
  striker_id: number;
  non_striker_id: number;
  bowler_id: number;
  runs_off_bat: number;
  extra_type: string | null;
  extra_runs: number;
  is_legal_ball: number;
  is_four: number;
  is_six: number;
  is_wicket: number;
  dismissal_type: string | null;
  dismissed_player_id: number | null;
  fielder_id: number | null;
  commentary: string;
  team_score_after: number;
  team_wickets_after: number;
  created_at: string;
}

export function computeWinProbability(params: {
  status: string;
  winnerTeamId: number | null;
  team1Id: number;
  team2Id: number;
  oversLimit: number;
  currentInnings: number;
  inn1: InningsRow | undefined;
  inn2: InningsRow | undefined;
}): { team1Prob: number; team2Prob: number } {
  const { status, winnerTeamId, team1Id, team2Id, oversLimit, currentInnings, inn1, inn2 } = params;

  if (status === 'RESULT' && winnerTeamId) {
    return winnerTeamId === team1Id
      ? { team1Prob: 100, team2Prob: 0 }
      : { team1Prob: 0, team2Prob: 100 };
  }
  if (status === 'UPCOMING' || !inn1) {
    return { team1Prob: 50, team2Prob: 50 };
  }

  const totalBalls = oversLimit * 6;
  const parRpo = oversLimit <= 10 ? 10.0 : oversLimit <= 20 ? 8.2 : 5.8;

  if (currentInnings === 1 || !inn2) {
    const ballsPlayed = Math.max(1, inn1.legal_balls);
    const crr = (inn1.runs * 6) / ballsPlayed;
    const wicketsFactor = (10 - inn1.wickets) * 1.4;
    const rateDiff = (crr - parRpo) * 4.5;
    let batProb = Math.round(50 + rateDiff + (wicketsFactor - 10));
    batProb = Math.max(12, Math.min(88, batProb));
    return inn1.batting_team_id === team1Id
      ? { team1Prob: batProb, team2Prob: 100 - batProb }
      : { team1Prob: 100 - batProb, team2Prob: batProb };
  }

  const target = inn2.target_runs ?? inn1.runs + 1;
  const runsNeeded = Math.max(0, target - inn2.runs);
  const ballsLeft = Math.max(0, totalBalls - inn2.legal_balls);
  const wicketsLeft = Math.max(0, 10 - inn2.wickets);

  if (runsNeeded === 0) {
    return inn2.batting_team_id === team1Id
      ? { team1Prob: 99, team2Prob: 1 }
      : { team1Prob: 1, team2Prob: 99 };
  }
  if (ballsLeft === 0 || wicketsLeft === 0) {
    return inn2.bowling_team_id === team1Id
      ? { team1Prob: 99, team2Prob: 1 }
      : { team1Prob: 1, team2Prob: 99 };
  }

  const rrr = (runsNeeded * 6) / ballsLeft;
  const crr = inn2.legal_balls > 0 ? (inn2.runs * 6) / inn2.legal_balls : parRpo;
  const pressure = rrr - Math.max(parRpo * 0.85, crr);
  let chaseProb = Math.round(55 - pressure * 7 + (wicketsLeft - 5) * 4.2);
  chaseProb = Math.max(5, Math.min(95, chaseProb));

  return inn2.batting_team_id === team1Id
    ? { team1Prob: chaseProb, team2Prob: 100 - chaseProb }
    : { team1Prob: 100 - chaseProb, team2Prob: chaseProb };
}

export async function recalculateInningsAndMatch(matchId: number): Promise<void> {
  const matchRes = await db.execute({
    sql: `SELECT * FROM matches WHERE id = ?`,
    args: [matchId],
  });
  if (matchRes.rows.length === 0) return;
  const match = matchRes.rows[0];

  const inningsRes = await db.execute({
    sql: `SELECT * FROM innings WHERE match_id = ? ORDER BY innings_number ASC`,
    args: [matchId],
  });
  const inningsList = inningsRes.rows as unknown as InningsRow[];

  const teamsRes = await db.execute({
    sql: `SELECT * FROM teams WHERE id IN (?, ?)`,
    args: [Number(match.team1_id), Number(match.team2_id)],
  });
  const teamMap = new Map<number, TeamRow>();
  for (const r of teamsRes.rows) {
    teamMap.set(Number(r.id), r as unknown as TeamRow);
  }

  for (const inn of inningsList) {
    const ballsRes = await db.execute({
      sql: `SELECT * FROM ball_events WHERE match_id = ? AND innings_number = ? ORDER BY id ASC`,
      args: [matchId, inn.innings_number],
    });
    const balls = ballsRes.rows as unknown as BallEventRow[];

    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;
    let wides = 0;
    let noBalls = 0;
    let byes = 0;
    let legByes = 0;

    for (const b of balls) {
      runs += Number(b.runs_off_bat) + Number(b.extra_runs);
      if (Number(b.is_wicket) === 1) wickets += 1;
      if (Number(b.is_legal_ball) === 1) legalBalls += 1;
      if (b.extra_type === 'WD') wides += Number(b.extra_runs);
      if (b.extra_type === 'NB') noBalls += Number(b.extra_runs);
      if (b.extra_type === 'B') byes += Number(b.extra_runs);
      if (b.extra_type === 'LB') legByes += Number(b.extra_runs);
    }

    await db.execute({
      sql: `UPDATE innings SET runs = ?, wickets = ?, legal_balls = ?, wides = ?, no_balls = ?, byes = ?, leg_byes = ? WHERE id = ?`,
      args: [runs, wickets, legalBalls, wides, noBalls, byes, legByes, inn.id],
    });

    inn.runs = runs;
    inn.wickets = wickets;
    inn.legal_balls = legalBalls;
  }

  const inn1 = inningsList.find((i) => Number(i.innings_number) === 1);
  const inn2 = inningsList.find((i) => Number(i.innings_number) === 2);

  const oversLimit = Number(match.overs_limit);
  const currentInnings = Number(match.current_innings);
  let status = String(match.status);
  let statusText = String(match.status_text);
  let winnerTeamId = match.winner_team_id ? Number(match.winner_team_id) : null;

  if (status === 'LIVE' && inn1) {
    const bat1 = teamMap.get(Number(inn1.batting_team_id));
    if (currentInnings === 1) {
      statusText = `${bat1?.short_name ?? 'Team'} ${inn1.runs}/${inn1.wickets} (${formatOvers(inn1.legal_balls)} ov)`;
    } else if (inn2) {
      const bat2 = teamMap.get(Number(inn2.batting_team_id));
      const bowl2 = teamMap.get(Number(inn2.bowling_team_id));
      const target = inn2.target_runs ?? inn1.runs + 1;
      const runsNeeded = target - inn2.runs;
      const ballsLeft = Math.max(0, oversLimit * 6 - inn2.legal_balls);

      if (runsNeeded <= 0) {
        status = 'RESULT';
        winnerTeamId = Number(inn2.batting_team_id);
        const wicketsRemaining = Math.max(1, 10 - inn2.wickets);
        statusText = `${bat2?.short_name ?? 'Team'} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? '' : 's'}`;
        await db.execute({
          sql: `UPDATE innings SET is_completed = 1 WHERE id = ?`,
          args: [inn2.id],
        });
      } else if (inn2.wickets >= 10 || ballsLeft === 0) {
        status = 'RESULT';
        if (inn2.runs === inn1.runs) {
          winnerTeamId = null;
          statusText = 'Match Tied';
        } else {
          winnerTeamId = Number(inn2.bowling_team_id);
          const margin = inn1.runs - inn2.runs;
          statusText = `${bowl2?.short_name ?? 'Team'} won by ${margin} run${margin === 1 ? '' : 's'}`;
        }
        await db.execute({
          sql: `UPDATE innings SET is_completed = 1 WHERE id = ?`,
          args: [inn2.id],
        });
      } else {
        statusText = `${bat2?.short_name ?? 'Team'} need ${runsNeeded} run${runsNeeded === 1 ? '' : 's'} in ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}`;
      }
    }
  }

  const { team1Prob, team2Prob } = computeWinProbability({
    status,
    winnerTeamId,
    team1Id: Number(match.team1_id),
    team2Id: Number(match.team2_id),
    oversLimit,
    currentInnings,
    inn1,
    inn2,
  });

  await db.execute({
    sql: `UPDATE matches SET status = ?, status_text = ?, winner_team_id = ?, win_prob_team1 = ?, win_prob_team2 = ? WHERE id = ?`,
    args: [status, statusText, winnerTeamId, team1Prob, team2Prob, matchId],
  });

  if (status === 'RESULT') {
    await recalculateTournamentPointsTable(Number(match.tournament_id));
  }
}

export async function recalculateTournamentPointsTable(tournamentId: number): Promise<void> {
  const ttRes = await db.execute({
    sql: `SELECT team_id FROM tournament_teams WHERE tournament_id = ?`,
    args: [tournamentId],
  });
  const stats = new Map<
    number,
    {
      played: number;
      won: number;
      lost: number;
      tied: number;
      nr: number;
      points: number;
      runsFor: number;
      oversFacedBalls: number;
      runsAgainst: number;
      oversBowledBalls: number;
    }
  >();

  for (const row of ttRes.rows) {
    stats.set(Number(row.team_id), {
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      nr: 0,
      points: 0,
      runsFor: 0,
      oversFacedBalls: 0,
      runsAgainst: 0,
      oversBowledBalls: 0,
    });
  }

  const matchesRes = await db.execute({
    sql: `SELECT * FROM matches WHERE tournament_id = ? AND status = 'RESULT'`,
    args: [tournamentId],
  });

  for (const m of matchesRes.rows) {
    const t1 = Number(m.team1_id);
    const t2 = Number(m.team2_id);
    const oversLimitBalls = Number(m.overs_limit) * 6;
    const winnerId = m.winner_team_id ? Number(m.winner_team_id) : null;

    if (!stats.has(t1)) {
      stats.set(t1, { played: 0, won: 0, lost: 0, tied: 0, nr: 0, points: 0, runsFor: 0, oversFacedBalls: 0, runsAgainst: 0, oversBowledBalls: 0 });
    }
    if (!stats.has(t2)) {
      stats.set(t2, { played: 0, won: 0, lost: 0, tied: 0, nr: 0, points: 0, runsFor: 0, oversFacedBalls: 0, runsAgainst: 0, oversBowledBalls: 0 });
    }

    const s1 = stats.get(t1)!;
    const s2 = stats.get(t2)!;

    s1.played += 1;
    s2.played += 1;

    if (winnerId === t1) {
      s1.won += 1;
      s1.points += 2;
      s2.lost += 1;
    } else if (winnerId === t2) {
      s2.won += 1;
      s2.points += 2;
      s1.lost += 1;
    } else {
      s1.tied += 1;
      s2.tied += 1;
      s1.points += 1;
      s2.points += 1;
    }

    const innRes = await db.execute({
      sql: `SELECT * FROM innings WHERE match_id = ?`,
      args: [Number(m.id)],
    });
    for (const inn of innRes.rows) {
      const batId = Number(inn.batting_team_id);
      const bowlId = Number(inn.bowling_team_id);
      const runs = Number(inn.runs);
      const wickets = Number(inn.wickets);
      // In cricket NRR, all-out teams count as full quota of overs
      const ballsCounted = wickets >= 10 ? oversLimitBalls : Number(inn.legal_balls);

      const sb = stats.get(batId);
      const sl = stats.get(bowlId);
      if (sb) {
        sb.runsFor += runs;
        sb.oversFacedBalls += ballsCounted;
      }
      if (sl) {
        sl.runsAgainst += runs;
        sl.oversBowledBalls += ballsCounted;
      }
    }
  }

  for (const [teamId, st] of stats.entries()) {
    await db.execute({
      sql: `INSERT INTO tournament_teams (tournament_id, team_id, played, won, lost, tied, nr, points, runs_for, overs_faced_balls, runs_against, overs_bowled_balls)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(tournament_id, team_id) DO UPDATE SET
              played = excluded.played,
              won = excluded.won,
              lost = excluded.lost,
              tied = excluded.tied,
              nr = excluded.nr,
              points = excluded.points,
              runs_for = excluded.runs_for,
              overs_faced_balls = excluded.overs_faced_balls,
              runs_against = excluded.runs_against,
              overs_bowled_balls = excluded.overs_bowled_balls`,
      args: [
        tournamentId,
        teamId,
        st.played,
        st.won,
        st.lost,
        st.tied,
        st.nr,
        st.points,
        st.runsFor,
        st.oversFacedBalls,
        st.runsAgainst,
        st.oversBowledBalls,
      ],
    });
  }
}

export async function getTournamentPointsTable(tournamentId: number) {
  const res = await db.execute({
    sql: `SELECT tt.*, t.name as team_name, t.short_name, t.badge_color, t.flag_code
          FROM tournament_teams tt
          JOIN teams t ON t.id = tt.team_id
          WHERE tt.tournament_id = ?`,
    args: [tournamentId],
  });

  const rows = res.rows.map((r) => {
    const runsFor = Number(r.runs_for);
    const oversFacedBalls = Number(r.overs_faced_balls);
    const runsAgainst = Number(r.runs_against);
    const oversBowledBalls = Number(r.overs_bowled_balls);
    const forRate = oversFacedBalls > 0 ? runsFor / (oversFacedBalls / 6) : 0;
    const againstRate = oversBowledBalls > 0 ? runsAgainst / (oversBowledBalls / 6) : 0;
    const nrr = oversFacedBalls > 0 || oversBowledBalls > 0 ? forRate - againstRate : 0;

    return {
      teamId: Number(r.team_id),
      teamName: String(r.team_name),
      shortName: String(r.short_name),
      badgeColor: String(r.badge_color),
      flagCode: String(r.flag_code),
      played: Number(r.played),
      won: Number(r.won),
      lost: Number(r.lost),
      tied: Number(r.tied),
      nr: Number(r.nr),
      points: Number(r.points),
      nrr: Number(nrr.toFixed(3)),
      nrrFormatted: `${nrr >= 0 ? '+' : ''}${nrr.toFixed(3)}`,
    };
  });

  rows.sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won);
  return rows;
}

export async function getTournamentLeaderboard(tournamentId?: number) {
  const whereClause = tournamentId ? `WHERE m.tournament_id = ?` : '';
  const args = tournamentId ? [tournamentId] : [];

  const eventsRes = await db.execute({
    sql: `SELECT be.*, p.name as striker_name, p.team_id as striker_team_id,
                 bp.name as bowler_name, bp.team_id as bowler_team_id,
                 t1.short_name as striker_team_short, t2.short_name as bowler_team_short
          FROM ball_events be
          JOIN matches m ON m.id = be.match_id
          JOIN players p ON p.id = be.striker_id
          JOIN players bp ON bp.id = be.bowler_id
          JOIN teams t1 ON t1.id = p.team_id
          JOIN teams t2 ON t2.id = bp.team_id
          ${whereClause}
          ORDER BY be.match_id ASC, be.innings_number ASC, be.id ASC`,
    args,
  });

  const batTotals = new Map<
    number,
    {
      playerId: number;
      name: string;
      teamShort: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      matches: Set<number>;
      highestScore: number;
    }
  >();

  const perMatchBat = new Map<string, { playerId: number; name: string; teamShort: string; runs: number; balls: number; notOut: boolean; matchId: number }>();

  const bowlTotals = new Map<
    number,
    {
      playerId: number;
      name: string;
      teamShort: string;
      wickets: number;
      runs: number;
      legalBalls: number;
      matches: Set<number>;
      bestWickets: number;
      bestRuns: number;
    }
  >();

  const perMatchBowl = new Map<string, { playerId: number; name: string; teamShort: string; wickets: number; runs: number; legalBalls: number; matchId: number }>();

  for (const r of eventsRes.rows) {
    const matchId = Number(r.match_id);
    const strikerId = Number(r.striker_id);
    const bowlerId = Number(r.bowler_id);
    const runsBat = Number(r.runs_off_bat);
    const extraType = r.extra_type ? String(r.extra_type) : null;
    const extraRuns = Number(r.extra_runs);
    const isLegal = Number(r.is_legal_ball) === 1;
    const isFour = Number(r.is_four) === 1;
    const isSix = Number(r.is_six) === 1;
    const isWicket = Number(r.is_wicket) === 1;
    const dismissalType = r.dismissal_type ? String(r.dismissal_type) : null;
    const dismissedId = r.dismissed_player_id ? Number(r.dismissed_player_id) : null;

    if (!batTotals.has(strikerId)) {
      batTotals.set(strikerId, {
        playerId: strikerId,
        name: String(r.striker_name),
        teamShort: String(r.striker_team_short),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        matches: new Set(),
        highestScore: 0,
      });
    }
    const bt = batTotals.get(strikerId)!;
    bt.matches.add(matchId);
    bt.runs += runsBat;
    if (extraType !== 'WD') bt.balls += 1;
    if (isFour) bt.fours += 1;
    if (isSix) bt.sixes += 1;

    const batKey = `${matchId}:${strikerId}`;
    if (!perMatchBat.has(batKey)) {
      perMatchBat.set(batKey, {
        playerId: strikerId,
        name: String(r.striker_name),
        teamShort: String(r.striker_team_short),
        runs: 0,
        balls: 0,
        notOut: true,
        matchId,
      });
    }
    const pmb = perMatchBat.get(batKey)!;
    pmb.runs += runsBat;
    if (extraType !== 'WD') pmb.balls += 1;

    if (isWicket && dismissedId) {
      const dk = `${matchId}:${dismissedId}`;
      const existingDk = perMatchBat.get(dk);
      if (existingDk) existingDk.notOut = false;
    }

    if (!bowlTotals.has(bowlerId)) {
      bowlTotals.set(bowlerId, {
        playerId: bowlerId,
        name: String(r.bowler_name),
        teamShort: String(r.bowler_team_short),
        wickets: 0,
        runs: 0,
        legalBalls: 0,
        matches: new Set(),
        bestWickets: 0,
        bestRuns: 999,
      });
    }
    const bl = bowlTotals.get(bowlerId)!;
    bl.matches.add(matchId);
    const bowlerConceded = runsBat + (extraType === 'WD' || extraType === 'NB' ? extraRuns : 0);
    bl.runs += bowlerConceded;
    if (isLegal) bl.legalBalls += 1;
    if (isWicket && dismissalType !== 'run out') bl.wickets += 1;

    const bowlKey = `${matchId}:${bowlerId}`;
    if (!perMatchBowl.has(bowlKey)) {
      perMatchBowl.set(bowlKey, {
        playerId: bowlerId,
        name: String(r.bowler_name),
        teamShort: String(r.bowler_team_short),
        wickets: 0,
        runs: 0,
        legalBalls: 0,
        matchId,
      });
    }
    const pmbl = perMatchBowl.get(bowlKey)!;
    pmbl.runs += bowlerConceded;
    if (isLegal) pmbl.legalBalls += 1;
    if (isWicket && dismissalType !== 'run out') pmbl.wickets += 1;
  }

  for (const pmb of perMatchBat.values()) {
    const bt = batTotals.get(pmb.playerId);
    if (bt && pmb.runs > bt.highestScore) {
      bt.highestScore = pmb.runs;
    }
  }

  for (const pmbl of perMatchBowl.values()) {
    const bl = bowlTotals.get(pmbl.playerId);
    if (bl) {
      if (pmbl.wickets > bl.bestWickets || (pmbl.wickets === bl.bestWickets && pmbl.runs < bl.bestRuns)) {
        bl.bestWickets = pmbl.wickets;
        bl.bestRuns = pmbl.runs;
      }
    }
  }

  const mostRuns = Array.from(batTotals.values())
    .map((b) => ({
      playerId: b.playerId,
      name: b.name,
      teamShort: b.teamShort,
      matches: b.matches.size,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
      highestScore: b.highestScore,
    }))
    .sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate)
    .slice(0, 10);

  const mostWickets = Array.from(bowlTotals.values())
    .map((b) => ({
      playerId: b.playerId,
      name: b.name,
      teamShort: b.teamShort,
      matches: b.matches.size,
      wickets: b.wickets,
      overs: formatOvers(b.legalBalls),
      runs: b.runs,
      economy: b.legalBalls > 0 ? Number(((b.runs / b.legalBalls) * 6).toFixed(2)) : 0,
      bestFigures: `${b.bestWickets}/${b.bestRuns === 999 ? 0 : b.bestRuns}`,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 10);

  const highestScores = Array.from(perMatchBat.values())
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      teamShort: p.teamShort,
      runs: p.runs,
      balls: p.balls,
      notOut: p.notOut,
      display: `${p.runs}${p.notOut ? '*' : ''} (${p.balls})`,
      strikeRate: p.balls > 0 ? Number(((p.runs / p.balls) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate)
    .slice(0, 8);

  const bestBowling = Array.from(perMatchBowl.values())
    .map((p) => ({
      playerId: p.playerId,
      name: p.name,
      teamShort: p.teamShort,
      wickets: p.wickets,
      runs: p.runs,
      overs: formatOvers(p.legalBalls),
      display: `${p.wickets}/${p.runs} (${formatOvers(p.legalBalls)})`,
      economy: p.legalBalls > 0 ? Number(((p.runs / p.legalBalls) * 6).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, 8);

  return { mostRuns, mostWickets, highestScores, bestBowling };
}

export async function getMatchSummaryList() {
  const matchesRes = await db.execute(
    `SELECT m.*, 
            t.name as tournament_name, t.short_name as tournament_short, t.category as tournament_category,
            t1.name as team1_name, t1.short_name as team1_short, t1.badge_color as team1_color, t1.flag_code as team1_flag,
            t2.name as team2_name, t2.short_name as team2_short, t2.badge_color as team2_color, t2.flag_code as team2_flag
     FROM matches m
     JOIN tournaments t ON t.id = m.tournament_id
     JOIN teams t1 ON t1.id = m.team1_id
     JOIN teams t2 ON t2.id = m.team2_id
     ORDER BY CASE m.status WHEN 'LIVE' THEN 0 WHEN 'UPCOMING' THEN 1 ELSE 2 END, m.id ASC`
  );

  const inningsRes = await db.execute(`SELECT * FROM innings ORDER BY match_id ASC, innings_number ASC`);
  const inningsByMatch = new Map<number, InningsRow[]>();
  for (const row of inningsRes.rows) {
    const mid = Number(row.match_id);
    if (!inningsByMatch.has(mid)) inningsByMatch.set(mid, []);
    inningsByMatch.get(mid)!.push(row as unknown as InningsRow);
  }

  return matchesRes.rows.map((m) => {
    const mid = Number(m.id);
    const inns = inningsByMatch.get(mid) ?? [];
    const inn1 = inns.find((i) => Number(i.innings_number) === 1);
    const inn2 = inns.find((i) => Number(i.innings_number) === 2);

    const getTeamScore = (teamId: number) => {
      const inn = inns.find((i) => Number(i.batting_team_id) === teamId);
      if (!inn) return null;
      return {
        runs: Number(inn.runs),
        wickets: Number(inn.wickets),
        overs: formatOvers(Number(inn.legal_balls)),
        legalBalls: Number(inn.legal_balls),
        targetRuns: inn.target_runs ? Number(inn.target_runs) : null,
      };
    };

    return {
      id: mid,
      tournamentId: Number(m.tournament_id),
      tournamentName: String(m.tournament_name),
      tournamentShort: String(m.tournament_short),
      matchNumber: String(m.match_number),
      category: String(m.category),
      format: String(m.format),
      oversLimit: Number(m.overs_limit),
      venue: String(m.venue),
      matchDate: String(m.match_date),
      status: String(m.status),
      statusText: String(m.status_text),
      currentInnings: Number(m.current_innings),
      winProbTeam1: Number(m.win_prob_team1),
      winProbTeam2: Number(m.win_prob_team2),
      winnerTeamId: m.winner_team_id ? Number(m.winner_team_id) : null,
      team1: {
        id: Number(m.team1_id),
        name: String(m.team1_name),
        shortName: String(m.team1_short),
        badgeColor: String(m.team1_color),
        flagCode: String(m.team1_flag),
        score: getTeamScore(Number(m.team1_id)),
      },
      team2: {
        id: Number(m.team2_id),
        name: String(m.team2_name),
        shortName: String(m.team2_short),
        badgeColor: String(m.team2_color),
        flagCode: String(m.team2_flag),
        score: getTeamScore(Number(m.team2_id)),
      },
      hasInnings1: Boolean(inn1),
      hasInnings2: Boolean(inn2),
    };
  });
}

export async function getMatchDetail(matchId: number) {
  const matchRes = await db.execute({
    sql: `SELECT m.*, 
            t.name as tournament_name, t.short_name as tournament_short, t.season as tournament_season,
            t1.name as team1_name, t1.short_name as team1_short, t1.badge_color as team1_color, t1.flag_code as team1_flag,
            t2.name as team2_name, t2.short_name as team2_short, t2.badge_color as team2_color, t2.flag_code as team2_flag
          FROM matches m
          JOIN tournaments t ON t.id = m.tournament_id
          JOIN teams t1 ON t1.id = m.team1_id
          JOIN teams t2 ON t2.id = m.team2_id
          WHERE m.id = ?`,
    args: [matchId],
  });

  if (matchRes.rows.length === 0) return null;
  const m = matchRes.rows[0];

  const playersRes = await db.execute({
    sql: `SELECT p.*, ms.is_playing_xi, ms.batting_order
          FROM players p
          LEFT JOIN match_squads ms ON ms.player_id = p.id AND ms.match_id = ?
          WHERE p.team_id IN (?, ?)
          ORDER BY COALESCE(ms.batting_order, 99) ASC, p.id ASC`,
    args: [matchId, Number(m.team1_id), Number(m.team2_id)],
  });

  const playerMap = new Map<number, PlayerRow & { isPlayingXI: boolean; battingOrder: number }>();
  const team1PlayingXI: Array<PlayerRow & { isPlayingXI: boolean; battingOrder: number }> = [];
  const team1Bench: Array<PlayerRow & { isPlayingXI: boolean; battingOrder: number }> = [];
  const team2PlayingXI: Array<PlayerRow & { isPlayingXI: boolean; battingOrder: number }> = [];
  const team2Bench: Array<PlayerRow & { isPlayingXI: boolean; battingOrder: number }> = [];

  for (const r of playersRes.rows) {
    const p = {
      id: Number(r.id),
      team_id: Number(r.team_id),
      name: String(r.name),
      role: String(r.role),
      batting_style: String(r.batting_style),
      bowling_style: String(r.bowling_style),
      jersey_number: r.jersey_number ? Number(r.jersey_number) : null,
      is_captain: Number(r.is_captain),
      is_wk: Number(r.is_wk),
      isPlayingXI: r.is_playing_xi === null ? true : Number(r.is_playing_xi) === 1,
      battingOrder: r.batting_order ? Number(r.batting_order) : 99,
    };
    playerMap.set(p.id, p);
    if (p.team_id === Number(m.team1_id)) {
      if (p.isPlayingXI) team1PlayingXI.push(p);
      else team1Bench.push(p);
    } else {
      if (p.isPlayingXI) team2PlayingXI.push(p);
      else team2Bench.push(p);
    }
  }

  const inningsRes = await db.execute({
    sql: `SELECT * FROM innings WHERE match_id = ? ORDER BY innings_number ASC`,
    args: [matchId],
  });
  const ballsRes = await db.execute({
    sql: `SELECT * FROM ball_events WHERE match_id = ? ORDER BY innings_number ASC, id ASC`,
    args: [matchId],
  });
  const allBalls = ballsRes.rows as unknown as BallEventRow[];

  const strikerId = m.striker_id ? Number(m.striker_id) : null;
  const nonStrikerId = m.non_striker_id ? Number(m.non_striker_id) : null;
  const currentBowlerId = m.current_bowler_id ? Number(m.current_bowler_id) : null;

  const teamInfo = (tid: number) =>
    tid === Number(m.team1_id)
      ? { id: tid, name: String(m.team1_name), shortName: String(m.team1_short), badgeColor: String(m.team1_color), flagCode: String(m.team1_flag) }
      : { id: tid, name: String(m.team2_name), shortName: String(m.team2_short), badgeColor: String(m.team2_color), flagCode: String(m.team2_flag) };

  const inningsDetails = inningsRes.rows.map((innRow) => {
    const innNum = Number(innRow.innings_number);
    const batTeamId = Number(innRow.batting_team_id);
    const bowlTeamId = Number(innRow.bowling_team_id);
    const balls = allBalls.filter((b) => Number(b.innings_number) === innNum);

    const batStats = new Map<
      number,
      {
        playerId: number;
        name: string;
        isCaptain: boolean;
        isWk: boolean;
        runs: number;
        balls: number;
        fours: number;
        sixes: number;
        isOut: boolean;
        dismissalText: string;
        orderIndex: number;
      }
    >();

    const bowlStats = new Map<
      number,
      {
        playerId: number;
        name: string;
        legalBalls: number;
        runs: number;
        wickets: number;
        wides: number;
        noBalls: number;
        dots: number;
        maidens: number;
        overRuns: Map<number, { runs: number; legalBalls: number }>;
      }
    >();

    const fallOfWickets: Array<{ wicketNum: number; score: number; over: string; playerName: string; playerId: number }> = [];
    let appearanceOrder = 0;

    const ensureBatter = (pid: number) => {
      if (!batStats.has(pid)) {
        const p = playerMap.get(pid);
        appearanceOrder += 1;
        batStats.set(pid, {
          playerId: pid,
          name: p?.name ?? `Player #${pid}`,
          isCaptain: p?.is_captain === 1,
          isWk: p?.is_wk === 1,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          isOut: false,
          dismissalText: 'not out',
          orderIndex: appearanceOrder,
        });
      }
      return batStats.get(pid)!;
    };

    const ensureBowler = (pid: number) => {
      if (!bowlStats.has(pid)) {
        const p = playerMap.get(pid);
        bowlStats.set(pid, {
          playerId: pid,
          name: p?.name ?? `Bowler #${pid}`,
          legalBalls: 0,
          runs: 0,
          wickets: 0,
          wides: 0,
          noBalls: 0,
          dots: 0,
          maidens: 0,
          overRuns: new Map(),
        });
      }
      return bowlStats.get(pid)!;
    };

    // Track current partnership since last wicket
    let partnershipRuns = 0;
    let partnershipBalls = 0;

    for (const b of balls) {
      const sId = Number(b.striker_id);
      const nsId = Number(b.non_striker_id);
      const blId = Number(b.bowler_id);
      const runsBat = Number(b.runs_off_bat);
      const extraType = b.extra_type ? String(b.extra_type) : null;
      const extraRuns = Number(b.extra_runs);
      const isLegal = Number(b.is_legal_ball) === 1;
      const isFour = Number(b.is_four) === 1;
      const isSix = Number(b.is_six) === 1;
      const isWicket = Number(b.is_wicket) === 1;
      const dismissalType = b.dismissal_type ? String(b.dismissal_type) : null;
      const dismissedId = b.dismissed_player_id ? Number(b.dismissed_player_id) : null;
      const fielderId = b.fielder_id ? Number(b.fielder_id) : null;

      const sb = ensureBatter(sId);
      ensureBatter(nsId);

      sb.runs += runsBat;
      if (extraType !== 'WD') sb.balls += 1;
      if (isFour) sb.fours += 1;
      if (isSix) sb.sixes += 1;

      const bl = ensureBowler(blId);
      const bowlerConceded = runsBat + (extraType === 'WD' || extraType === 'NB' ? extraRuns : 0);
      bl.runs += bowlerConceded;
      if (isLegal) bl.legalBalls += 1;
      if (extraType === 'WD') bl.wides += extraRuns;
      if (extraType === 'NB') bl.noBalls += extraRuns;
      if (isLegal && runsBat === 0 && !extraType) bl.dots += 1;

      const overNum = Number(b.over_number);
      if (!bl.overRuns.has(overNum)) {
        bl.overRuns.set(overNum, { runs: 0, legalBalls: 0 });
      }
      const ovStat = bl.overRuns.get(overNum)!;
      ovStat.runs += bowlerConceded;
      if (isLegal) ovStat.legalBalls += 1;

      partnershipRuns += runsBat + extraRuns;
      if (extraType !== 'WD') partnershipBalls += 1;

      if (isWicket) {
        const outPid = dismissedId ?? sId;
        const outBatter = ensureBatter(outPid);
        outBatter.isOut = true;
        const bowlerShort = formatShortName(bl.name);
        const fielderName = fielderId ? formatShortName(playerMap.get(fielderId)?.name ?? '') : '';

        if (dismissalType === 'bowled') {
          outBatter.dismissalText = `b ${bowlerShort}`;
        } else if (dismissalType === 'lbw') {
          outBatter.dismissalText = `lbw b ${bowlerShort}`;
        } else if (dismissalType === 'caught') {
          outBatter.dismissalText = fielderName && fielderId === blId
            ? `c & b ${bowlerShort}`
            : fielderName
              ? `c ${fielderName} b ${bowlerShort}`
              : `c sub b ${bowlerShort}`;
        } else if (dismissalType === 'stumped') {
          outBatter.dismissalText = fielderName ? `st ${fielderName} b ${bowlerShort}` : `st wk b ${bowlerShort}`;
        } else if (dismissalType === 'run out') {
          outBatter.dismissalText = fielderName ? `run out (${fielderName})` : 'run out';
        } else if (dismissalType === 'hit wicket') {
          outBatter.dismissalText = `hit wicket b ${bowlerShort}`;
        } else {
          outBatter.dismissalText = `b ${bowlerShort}`;
        }

        if (dismissalType !== 'run out') {
          bl.wickets += 1;
        }

        fallOfWickets.push({
          wicketNum: fallOfWickets.length + 1,
          score: Number(b.team_score_after),
          over: `${Number(b.over_number)}.${Number(b.ball_in_over)}`,
          playerName: formatShortName(outBatter.name),
          playerId: outPid,
        });

        partnershipRuns = 0;
        partnershipBalls = 0;
      }
    }

    // If match is currently live in this innings, ensure current striker/non-striker/bowler appear even on 0 balls
    if (String(m.status) === 'LIVE' && Number(m.current_innings) === innNum) {
      if (strikerId && playerMap.get(strikerId)?.team_id === batTeamId) ensureBatter(strikerId);
      if (nonStrikerId && playerMap.get(nonStrikerId)?.team_id === batTeamId) ensureBatter(nonStrikerId);
      if (currentBowlerId && playerMap.get(currentBowlerId)?.team_id === bowlTeamId) ensureBowler(currentBowlerId);
    }

    const battingCard = Array.from(batStats.values())
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((b) => ({
        ...b,
        sr: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
        isStriker: Number(m.current_innings) === innNum && strikerId === b.playerId && !b.isOut,
        isNonStriker: Number(m.current_innings) === innNum && nonStrikerId === b.playerId && !b.isOut,
      }));

    const battedIds = new Set(battingCard.map((b) => b.playerId));
    const squadXI = batTeamId === Number(m.team1_id) ? team1PlayingXI : team2PlayingXI;
    const yetToBat = squadXI
      .filter((p) => !battedIds.has(p.id))
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        role: p.role,
        isCaptain: p.is_captain === 1,
        isWk: p.is_wk === 1,
      }));

    const bowlingCard = Array.from(bowlStats.values()).map((bl) => {
      let maidens = 0;
      for (const ov of bl.overRuns.values()) {
        if (ov.legalBalls === 6 && ov.runs === 0) maidens += 1;
      }
      return {
        playerId: bl.playerId,
        name: bl.name,
        overs: formatOvers(bl.legalBalls),
        legalBalls: bl.legalBalls,
        maidens,
        runs: bl.runs,
        wickets: bl.wickets,
        economy: bl.legalBalls > 0 ? Number(((bl.runs / bl.legalBalls) * 6).toFixed(2)) : 0,
        dots: bl.dots,
        wides: bl.wides,
        noBalls: bl.noBalls,
        isCurrentBowler: Number(m.current_innings) === innNum && currentBowlerId === bl.playerId,
      };
    });

    const totalRuns = Number(innRow.runs);
    const legalBalls = Number(innRow.legal_balls);
    const crr = legalBalls > 0 ? Number(((totalRuns / legalBalls) * 6).toFixed(2)) : 0;
    const targetRuns = innRow.target_runs ? Number(innRow.target_runs) : null;
    const ballsRemaining = Math.max(0, Number(m.overs_limit) * 6 - legalBalls);
    const rrr =
      targetRuns && ballsRemaining > 0
        ? Number((Math.max(0, targetRuns - totalRuns) / (ballsRemaining / 6)).toFixed(2))
        : null;

    const recentBalls = balls.slice(-18).map((b) => {
      const runsBat = Number(b.runs_off_bat);
      const extraType = b.extra_type ? String(b.extra_type) : null;
      const extraRuns = Number(b.extra_runs);
      const isWicket = Number(b.is_wicket) === 1;
      let label = String(runsBat);
      let kind: 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra' = 'run';

      if (isWicket) {
        label = runsBat > 0 ? `W+${runsBat}` : 'W';
        kind = 'wicket';
      } else if (extraType === 'WD') {
        label = extraRuns > 1 ? `WD+${extraRuns - 1}` : 'WD';
        kind = 'extra';
      } else if (extraType === 'NB') {
        label = runsBat > 0 ? `NB+${runsBat}` : 'NB';
        kind = 'extra';
      } else if (extraType === 'B' || extraType === 'LB') {
        label = `${extraRuns}${extraType}`;
        kind = 'extra';
      } else if (Number(b.is_six) === 1) {
        label = '6';
        kind = 'six';
      } else if (Number(b.is_four) === 1) {
        label = '4';
        kind = 'four';
      } else if (runsBat === 0) {
        label = '0';
        kind = 'dot';
      }

      return {
        id: Number(b.id),
        over: `${Number(b.over_number)}.${Number(b.ball_in_over)}`,
        label,
        kind,
      };
    });

    return {
      inningsNumber: innNum,
      battingTeam: teamInfo(batTeamId),
      bowlingTeam: teamInfo(bowlTeamId),
      runs: totalRuns,
      wickets: Number(innRow.wickets),
      overs: formatOvers(legalBalls),
      legalBalls,
      isCompleted: Number(innRow.is_completed) === 1,
      targetRuns,
      crr,
      rrr,
      extras: {
        total: Number(innRow.wides) + Number(innRow.no_balls) + Number(innRow.byes) + Number(innRow.leg_byes),
        wides: Number(innRow.wides),
        noBalls: Number(innRow.no_balls),
        byes: Number(innRow.byes),
        legByes: Number(innRow.leg_byes),
      },
      partnership: { runs: partnershipRuns, balls: partnershipBalls },
      battingCard,
      yetToBat,
      bowlingCard,
      fallOfWickets,
      recentBalls,
    };
  });

  const commentary = [...allBalls]
    .reverse()
    .map((b) => {
      const striker = playerMap.get(Number(b.striker_id));
      const bowler = playerMap.get(Number(b.bowler_id));
      const runsBat = Number(b.runs_off_bat);
      const extraType = b.extra_type ? String(b.extra_type) : null;
      const extraRuns = Number(b.extra_runs);
      const isWicket = Number(b.is_wicket) === 1;

      let badge = String(runsBat);
      let badgeType: 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra' = 'run';
      if (isWicket) {
        badge = 'W';
        badgeType = 'wicket';
      } else if (Number(b.is_six) === 1) {
        badge = '6';
        badgeType = 'six';
      } else if (Number(b.is_four) === 1) {
        badge = '4';
        badgeType = 'four';
      } else if (extraType) {
        badge = extraType;
        badgeType = 'extra';
      } else if (runsBat === 0) {
        badge = '0';
        badgeType = 'dot';
      }

      return {
        id: Number(b.id),
        inningsNumber: Number(b.innings_number),
        over: `${Number(b.over_number)}.${Number(b.ball_in_over)}`,
        ballInOver: Number(b.ball_in_over),
        overNumber: Number(b.over_number),
        badge,
        badgeType,
        bowlerName: formatShortName(bowler?.name ?? 'Bowler'),
        batterName: formatShortName(striker?.name ?? 'Batter'),
        text: String(b.commentary),
        teamScoreAfter: Number(b.team_score_after),
        teamWicketsAfter: Number(b.team_wickets_after),
        runsAdded: runsBat + extraRuns,
      };
    });

  const pointsTable = await getTournamentPointsTable(Number(m.tournament_id));
  const stats = await getTournamentLeaderboard(Number(m.tournament_id));

  return {
    match: {
      id: Number(m.id),
      tournamentId: Number(m.tournament_id),
      tournamentName: String(m.tournament_name),
      tournamentShort: String(m.tournament_short),
      tournamentSeason: String(m.tournament_season),
      matchNumber: String(m.match_number),
      category: String(m.category),
      format: String(m.format),
      oversLimit: Number(m.overs_limit),
      venue: String(m.venue),
      matchDate: String(m.match_date),
      status: String(m.status),
      statusText: String(m.status_text),
      tossWinnerId: m.toss_winner_id ? Number(m.toss_winner_id) : null,
      tossDecision: m.toss_decision ? String(m.toss_decision) : null,
      winnerTeamId: m.winner_team_id ? Number(m.winner_team_id) : null,
      currentInnings: Number(m.current_innings),
      strikerId,
      nonStrikerId,
      currentBowlerId,
      winProbTeam1: Number(m.win_prob_team1),
      winProbTeam2: Number(m.win_prob_team2),
      team1: teamInfo(Number(m.team1_id)),
      team2: teamInfo(Number(m.team2_id)),
    },
    innings: inningsDetails,
    commentary,
    squads: {
      team1: { playingXI: team1PlayingXI, bench: team1Bench },
      team2: { playingXI: team2PlayingXI, bench: team2Bench },
    },
    pointsTable,
    stats,
  };
}
