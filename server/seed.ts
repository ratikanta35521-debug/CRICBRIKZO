import { db } from './db.ts';
import { recalculateInningsAndMatch, recalculateTournamentPointsTable } from './cricketEngine.ts';

interface SeedPlayer {
  name: string;
  role: 'Batter' | 'Bowler' | 'All-Rounder' | 'WK-Batter';
  battingStyle: 'RHB' | 'LHB';
  bowlingStyle: string;
  jersey: number;
  isCaptain?: boolean;
  isWk?: boolean;
}

async function insertTournament(
  name: string,
  shortName: string,
  season: string,
  format: string,
  category: string,
  status: string
): Promise<number> {
  const res = await db.execute({
    sql: `INSERT INTO tournaments (name, short_name, season, format, category, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [name, shortName, season, format, category, status, new Date().toISOString()],
  });
  return Number(res.lastInsertRowid);
}

async function insertTeam(
  name: string,
  shortName: string,
  badgeColor: string,
  flagCode: string,
  isLocal = 1
): Promise<number> {
  const res = await db.execute({
    sql: `INSERT INTO teams (name, short_name, badge_color, flag_code, is_local, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [name, shortName, badgeColor, flagCode, isLocal, new Date().toISOString()],
  });
  return Number(res.lastInsertRowid);
}

async function insertSquad(teamId: number, roster: SeedPlayer[]): Promise<number[]> {
  const ids: number[] = [];
  for (const p of roster) {
    const res = await db.execute({
      sql: `INSERT INTO players (team_id, name, role, batting_style, bowling_style, jersey_number, is_captain, is_wk)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        teamId,
        p.name,
        p.role,
        p.battingStyle,
        p.bowlingStyle,
        p.jersey,
        p.isCaptain ? 1 : 0,
        p.isWk ? 1 : 0,
      ],
    });
    ids.push(Number(res.lastInsertRowid));
  }
  return ids;
}

async function addMatchSquads(matchId: number, teamId: number, playerIds: number[]): Promise<void> {
  for (let i = 0; i < playerIds.length; i++) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO match_squads (match_id, team_id, player_id, is_playing_xi, batting_order)
            VALUES (?, ?, ?, ?, ?)`,
      args: [matchId, teamId, playerIds[i], i < 11 ? 1 : 0, i + 1],
    });
  }
}

export async function purgeFakeNonLocalSeeds(): Promise<void> {
  // Remove any legacy fake International/League seeded matches so Live Scores are 100% real CricketData API
  const fakeTournNames = [
    'India vs Australia T20I Series 2026',
    'Cricbrikzo Premier League 2026',
  ];
  for (const tName of fakeTournNames) {
    const tRes = await db.execute({
      sql: `SELECT id FROM tournaments WHERE name = ?`,
      args: [tName],
    });
    for (const row of tRes.rows) {
      const tid = Number(row.id);
      const mRes = await db.execute({
        sql: `SELECT id FROM matches WHERE tournament_id = ?`,
        args: [tid],
      });
      for (const m of mRes.rows) {
        const mid = Number(m.id);
        await db.execute({ sql: `DELETE FROM ball_events WHERE match_id = ?`, args: [mid] });
        await db.execute({ sql: `DELETE FROM innings WHERE match_id = ?`, args: [mid] });
        await db.execute({ sql: `DELETE FROM match_squads WHERE match_id = ?`, args: [mid] });
        await db.execute({ sql: `DELETE FROM matches WHERE id = ?`, args: [mid] });
      }
      await db.execute({ sql: `DELETE FROM tournament_teams WHERE tournament_id = ?`, args: [tid] });
      await db.execute({ sql: `DELETE FROM tournaments WHERE id = ?`, args: [tid] });
    }
  }

  // Remove any legacy fake match report / poll referencing fake IND vs AUS Wankhede match
  await db.execute({
    sql: `DELETE FROM news_articles WHERE title LIKE '%Suryakumar lights up Wankhede%' OR title LIKE '%CPL 2026 Mid-Season%' OR title LIKE '%Tactical Breakdown: Why slower cutters%'`,
    args: [],
  });

  const fakePollRes = await db.execute({
    sql: `SELECT id FROM polls WHERE question LIKE '%2nd T20I at Wankhede%'`,
    args: [],
  });
  for (const r of fakePollRes.rows) {
    const pid = Number(r.id);
    await db.execute({ sql: `DELETE FROM poll_options WHERE poll_id = ?`, args: [pid] });
    await db.execute({ sql: `DELETE FROM polls WHERE id = ?`, args: [pid] });
  }
}

export async function seedInitialDataIfEmpty(): Promise<void> {
  await purgeFakeNonLocalSeeds();

  // Seed a clean Local Tournament & local club teams ONLY if no local tournaments exist yet
  const localCheck = await db.execute(
    `SELECT COUNT(*) as cnt FROM tournaments WHERE UPPER(category) = 'LOCAL'`
  );
  if (Number(localCheck.rows[0]?.cnt ?? 0) === 0) {
    const localId = await insertTournament(
      'District Champions Trophy 2026',
      'DCT Local T10',
      '2026',
      'T10',
      'Local',
      'LIVE'
    );

    const bxiId = await insertTeam('Brikzo XI', 'BXI', '#009270', 'BXI', 1);
    const mstId = await insertTeam('Metro Strikers', 'MST', '#0F766E', 'MST', 1);
    const vttId = await insertTeam('Valley Titans', 'VTT', '#334155', 'VTT', 1);

    for (const tid of [bxiId, mstId, vttId]) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO tournament_teams (tournament_id, team_id) VALUES (?, ?)`,
        args: [localId, tid],
      });
    }

    const bxiPlayers = await insertSquad(bxiId, [
      { name: 'Rajesh Barik', role: 'All-Rounder', battingStyle: 'RHB', bowlingStyle: 'Right-arm medium', jersey: 10, isCaptain: true },
      { name: 'Aarav Das', role: 'WK-Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 7, isWk: true },
      { name: 'Rohan Nayak', role: 'Batter', battingStyle: 'LHB', bowlingStyle: 'Right-arm offbreak', jersey: 18 },
      { name: 'Sourav Behera', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 45 },
      { name: 'Pratik Mohanty', role: 'All-Rounder', battingStyle: 'RHB', bowlingStyle: 'Right-arm legbreak', jersey: 21 },
      { name: 'Subham Jena', role: 'All-Rounder', battingStyle: 'LHB', bowlingStyle: 'Slow left-arm orthodox', jersey: 33 },
      { name: 'Kunal Swain', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm fast-medium', jersey: 93 },
      { name: 'Deepak Rout', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm medium', jersey: 11 },
      { name: 'Nikhil Sahu', role: 'Bowler', battingStyle: 'LHB', bowlingStyle: 'Left-arm medium', jersey: 24 },
      { name: 'Tanmay Panda', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm offbreak', jersey: 5 },
      { name: 'Satyam Patra', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 14 },
    ]);

    const mstPlayers = await insertSquad(mstId, [
      { name: 'Vikram Sethi', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 9, isCaptain: true },
      { name: 'Karan Verma', role: 'WK-Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 1, isWk: true },
      { name: 'Ankit Mishra', role: 'All-Rounder', battingStyle: 'LHB', bowlingStyle: 'Left-arm spin', jersey: 17 },
      { name: 'Harsh Chauhan', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 28 },
      { name: 'Manish Tiwari', role: 'All-Rounder', battingStyle: 'RHB', bowlingStyle: 'Right-arm medium', jersey: 12 },
      { name: 'Gaurav Patel', role: 'All-Rounder', battingStyle: 'RHB', bowlingStyle: 'Right-arm offbreak', jersey: 6 },
      { name: 'Vivek Yadav', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm fast-medium', jersey: 77 },
      { name: 'Sahil Khan', role: 'Bowler', battingStyle: 'LHB', bowlingStyle: 'Left-arm fast', jersey: 3 },
      { name: 'Pankaj Roy', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm legbreak', jersey: 15 },
      { name: 'Sumit Kulkarni', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm medium', jersey: 88 },
      { name: 'Ritesh Gupta', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 41 },
    ]);

    const vttPlayers = await insertSquad(vttId, [
      { name: 'Siddharth Rao', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 16, isCaptain: true },
      { name: 'Devansh Joshi', role: 'WK-Batter', battingStyle: 'LHB', bowlingStyle: 'None', jersey: 22, isWk: true },
      { name: 'Kabir Malhotra', role: 'All-Rounder', battingStyle: 'RHB', bowlingStyle: 'Right-arm medium', jersey: 52 },
      { name: 'Nitin Sharma', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 19 },
      { name: 'Omkar Kulkarni', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm fast', jersey: 91 },
      { name: 'Tarun Nair', role: 'Bowler', battingStyle: 'LHB', bowlingStyle: 'Slow left-arm orthodox', jersey: 37 },
      { name: 'Arjun Menon', role: 'All-Rounder', battingStyle: 'RHB', bowlingStyle: 'Right-arm offbreak', jersey: 8 },
      { name: 'Yuvraj Gill', role: 'Batter', battingStyle: 'RHB', bowlingStyle: 'None', jersey: 77 },
      { name: 'Chetan Bisht', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm medium', jersey: 13 },
      { name: 'Lakshay Rana', role: 'Bowler', battingStyle: 'RHB', bowlingStyle: 'Right-arm legbreak', jersey: 29 },
      { name: 'Raghav Bose', role: 'Batter', battingStyle: 'LHB', bowlingStyle: 'None', jersey: 44 },
    ]);

    const now = new Date().toISOString();
    // Create one scheduled Local Match ready for the Local Ball-by-Ball Scorer (0/0 until scored!)
    const mRes = await db.execute({
      sql: `INSERT INTO matches (
              tournament_id, match_number, category, format, overs_limit,
              team1_id, team2_id, venue, match_date, status, status_text,
              toss_winner_id, toss_decision, current_innings,
              striker_id, non_striker_id, current_bowler_id, created_at
            ) VALUES (?, ?, 'LOCAL', 'T10', 10, ?, ?, ?, ?, 'UPCOMING', ?, ?, 'bat', 1, ?, ?, ?, ?)`,
      args: [
        localId,
        'Match 1 • T10',
        bxiId,
        mstId,
        'Barabati Practice Turf, Cuttack',
        'Local Fixture • Ready to Score',
        'Scheduled — Start in Admin Scorer Console',
        bxiId,
        bxiPlayers[0],
        bxiPlayers[1],
        mstPlayers[6],
        now,
      ],
    });
    const mid = Number(mRes.lastInsertRowid);
    await addMatchSquads(mid, bxiId, bxiPlayers);
    await addMatchSquads(mid, mstId, mstPlayers);

    const m2Res = await db.execute({
      sql: `INSERT INTO matches (
              tournament_id, match_number, category, format, overs_limit,
              team1_id, team2_id, venue, match_date, status, status_text, current_innings, created_at
            ) VALUES (?, ?, 'LOCAL', 'T10', 10, ?, ?, ?, ?, 'UPCOMING', ?, 1, ?)`,
      args: [
        localId,
        'Match 2 • T10',
        vttId,
        bxiId,
        'Barabati Practice Turf, Cuttack',
        'Upcoming Local Match',
        'Scheduled — Start in Admin Scorer Console',
        now,
      ],
    });
    const m2Id = Number(m2Res.lastInsertRowid);
    await addMatchSquads(m2Id, vttId, vttPlayers);
    await addMatchSquads(m2Id, bxiId, bxiPlayers);

    await recalculateInningsAndMatch(mid);
    await recalculateTournamentPointsTable(localId);
  }

  // Ensure at least 1 clean editorial article exists for Local Cricket
  const newsCount = await db.execute(`SELECT COUNT(*) as cnt FROM news_articles`);
  if (Number(newsCount.rows[0]?.cnt ?? 0) === 0) {
    await db.execute({
      sql: `INSERT INTO news_articles (title, summary, content, category, author, image_url, published_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        'District Champions Trophy: Grassroots cricket embraces live ball-by-ball digital scoring',
        'Local clubs across the district can now track verified ball-by-ball scorecards, strike rates, and points tables in real time.',
        'Local cricket communities across the district are adopting ball-by-ball digital scorecards via Cricbrikzo Local Scorer, giving club batters and bowlers verified strike rates, economy figures, and tournament leaderboards alongside live international fixtures.',
        'Local Cricket',
        'Rajesh Barik',
        '/src/assets/images/news_local_cricket_1796622175124.jpg',
        new Date().toISOString(),
      ],
    });
  }

  // Ensure 1 active generic cricket fan poll exists
  const pollCount = await db.execute(`SELECT COUNT(*) as cnt FROM polls WHERE is_active = 1`);
  if (Number(pollCount.rows[0]?.cnt ?? 0) === 0) {
    const pRes = await db.execute({
      sql: `INSERT INTO polls (question, match_id, is_active, created_at) VALUES (?, NULL, 1, ?)`,
      args: ['Which cricket format delivers the best finish?', new Date().toISOString()],
    });
    const pid = Number(pRes.lastInsertRowid);
    for (const label of ['T20 Internationals', 'Test Cricket', 'One Day Internationals']) {
      await db.execute({
        sql: `INSERT INTO poll_options (poll_id, label, votes) VALUES (?, ?, 0)`,
        args: [pid, label],
      });
    }
  }
}
