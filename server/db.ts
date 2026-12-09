import { createClient, type Client } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';

const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

export const isTursoCloud = Boolean(tursoUrl);

export const db: Client = createClient(
  tursoUrl
    ? {
        url: tursoUrl,
        authToken: tursoToken || undefined,
      }
    : {
        url: 'file:cricbrikzo.db',
      }
);

export async function initSchema(): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS tournaments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      season TEXT NOT NULL,
      format TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      badge_color TEXT NOT NULL,
      flag_code TEXT NOT NULL,
      is_local INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS tournament_teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL,
      team_id INTEGER NOT NULL,
      played INTEGER NOT NULL DEFAULT 0,
      won INTEGER NOT NULL DEFAULT 0,
      lost INTEGER NOT NULL DEFAULT 0,
      tied INTEGER NOT NULL DEFAULT 0,
      nr INTEGER NOT NULL DEFAULT 0,
      points INTEGER NOT NULL DEFAULT 0,
      runs_for INTEGER NOT NULL DEFAULT 0,
      overs_faced_balls INTEGER NOT NULL DEFAULT 0,
      runs_against INTEGER NOT NULL DEFAULT 0,
      overs_bowled_balls INTEGER NOT NULL DEFAULT 0,
      UNIQUE(tournament_id, team_id)
    )`,
    `CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      batting_style TEXT NOT NULL,
      bowling_style TEXT NOT NULL,
      jersey_number INTEGER,
      is_captain INTEGER NOT NULL DEFAULT 0,
      is_wk INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL,
      match_number TEXT NOT NULL,
      category TEXT NOT NULL,
      format TEXT NOT NULL,
      overs_limit INTEGER NOT NULL DEFAULT 20,
      team1_id INTEGER NOT NULL,
      team2_id INTEGER NOT NULL,
      venue TEXT NOT NULL,
      match_date TEXT NOT NULL,
      status TEXT NOT NULL,
      status_text TEXT NOT NULL,
      toss_winner_id INTEGER,
      toss_decision TEXT,
      winner_team_id INTEGER,
      current_innings INTEGER NOT NULL DEFAULT 1,
      striker_id INTEGER,
      non_striker_id INTEGER,
      current_bowler_id INTEGER,
      win_prob_team1 INTEGER NOT NULL DEFAULT 50,
      win_prob_team2 INTEGER NOT NULL DEFAULT 50,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS match_squads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      team_id INTEGER NOT NULL,
      player_id INTEGER NOT NULL,
      is_playing_xi INTEGER NOT NULL DEFAULT 1,
      batting_order INTEGER NOT NULL DEFAULT 99,
      UNIQUE(match_id, player_id)
    )`,
    `CREATE TABLE IF NOT EXISTS innings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      innings_number INTEGER NOT NULL,
      batting_team_id INTEGER NOT NULL,
      bowling_team_id INTEGER NOT NULL,
      runs INTEGER NOT NULL DEFAULT 0,
      wickets INTEGER NOT NULL DEFAULT 0,
      legal_balls INTEGER NOT NULL DEFAULT 0,
      wides INTEGER NOT NULL DEFAULT 0,
      no_balls INTEGER NOT NULL DEFAULT 0,
      byes INTEGER NOT NULL DEFAULT 0,
      leg_byes INTEGER NOT NULL DEFAULT 0,
      is_completed INTEGER NOT NULL DEFAULT 0,
      target_runs INTEGER,
      UNIQUE(match_id, innings_number)
    )`,
    `CREATE TABLE IF NOT EXISTS ball_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      innings_number INTEGER NOT NULL,
      over_number INTEGER NOT NULL,
      ball_in_over INTEGER NOT NULL,
      striker_id INTEGER NOT NULL,
      non_striker_id INTEGER NOT NULL,
      bowler_id INTEGER NOT NULL,
      runs_off_bat INTEGER NOT NULL DEFAULT 0,
      extra_type TEXT,
      extra_runs INTEGER NOT NULL DEFAULT 0,
      is_legal_ball INTEGER NOT NULL DEFAULT 1,
      is_four INTEGER NOT NULL DEFAULT 0,
      is_six INTEGER NOT NULL DEFAULT 0,
      is_wicket INTEGER NOT NULL DEFAULT 0,
      dismissal_type TEXT,
      dismissed_player_id INTEGER,
      fielder_id INTEGER,
      commentary TEXT NOT NULL,
      team_score_after INTEGER NOT NULL,
      team_wickets_after INTEGER NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS news_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      author TEXT NOT NULL,
      image_url TEXT,
      published_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      match_id INTEGER,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS poll_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      votes INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS api_cache (
      cache_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    )`,
  ];

  for (const sql of statements) {
    await db.execute(sql);
  }

  await seedDefaultIconsInDb();
}

async function seedDefaultIconsInDb(): Promise<void> {
  const iconFiles: Array<{ key: string; filePath: string }> = [
    { key: 'brand_logo_512', filePath: 'public/pwa-512x512.png' },
    { key: 'brand_logo_192', filePath: 'public/pwa-192x192.png' },
    { key: 'brand_logo_180', filePath: 'public/apple-touch-icon.png' },
    { key: 'brand_logo_64', filePath: 'public/favicon.png' },
    { key: 'brand_logo_maskable_512', filePath: 'public/pwa-maskable-512x512.png' },
  ];

  const existing = await db.execute(`SELECT key FROM site_settings WHERE key LIKE 'brand_logo_%'`);
  const existingKeys = new Set(existing.rows.map((r) => String(r.key)));
  const now = new Date().toISOString();

  for (const item of iconFiles) {
    if (!existingKeys.has(item.key)) {
      const absPath = path.resolve(process.cwd(), item.filePath);
      if (fs.existsSync(absPath)) {
        const b64 = fs.readFileSync(absPath).toString('base64');
        await db.execute({
          sql: `INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)`,
          args: [item.key, b64, now],
        });
      }
    }
  }
}
