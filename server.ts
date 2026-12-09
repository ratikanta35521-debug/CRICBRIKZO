import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { db, initSchema } from './server/db.ts';
import { seedInitialDataIfEmpty } from './server/seed.ts';
import {
  extractBearerToken,
  hashPassword,
  isValidMobile,
  issueAdminToken,
  issueUserToken,
  normalizeMobile,
  requireAdmin,
  verifyAdminPassword,
  verifyScryptHash,
  verifySessionToken,
} from './server/auth.ts';
import {
  formatOvers,
  formatShortName,
  getMatchDetail,
  getMatchSummaryList,
  getTournamentLeaderboard,
  getTournamentPointsTable,
  recalculateInningsAndMatch,
  recalculateTournamentPointsTable,
} from './server/cricketEngine.ts';
import {
  CricketApiError,
  fetchFullMatchDetail,
  fetchLiveMatches,
  fetchMatchInfo,
  fetchMatchScorecard,
  fetchMatchSquad,
  fetchSeriesInfo,
  fetchSeriesList,
} from './server/cricketApi.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  await initSchema();
  await seedInitialDataIfEmpty();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // ==========================================================================
  // Dynamic Icon & Web App Manifest (served from Turso/libSQL site_settings)
  // ==========================================================================
  app.get('/api/icon.png', async (req, res) => {
    try {
      const sizeParam = String(req.query.size || '512');
      const purposeParam = String(req.query.purpose || 'any');
      let key = 'brand_logo_512';
      if (purposeParam === 'maskable') {
        key = 'brand_logo_maskable_512';
      } else if (sizeParam === '192') {
        key = 'brand_logo_192';
      } else if (sizeParam === '180') {
        key = 'brand_logo_180';
      } else if (sizeParam === '64') {
        key = 'brand_logo_64';
      }

      const row = await db.execute({
        sql: `SELECT value FROM site_settings WHERE key = ?`,
        args: [key],
      });

      const b64 = row.rows[0]?.value ? String(row.rows[0].value) : null;
      if (b64) {
        const buf = Buffer.from(b64, 'base64');
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.send(buf);
        return;
      }

      const fallbackPath = path.resolve(process.cwd(), 'public/pwa-512x512.png');
      if (fs.existsSync(fallbackPath)) {
        res.setHeader('Content-Type', 'image/png');
        res.sendFile(fallbackPath);
        return;
      }

      res.status(404).end();
    } catch (err) {
      console.error('Icon error:', err);
      res.status(500).end();
    }
  });

  app.get('/manifest.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      id: '/',
      name: 'Cricbrikzo — Live Cricket Scores & Scorer',
      short_name: 'Cricbrikzo',
      description:
        'Live cricket scores, ball-by-ball commentary, full scorecards, local tournaments, and real-time scoring console.',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait-primary',
      theme_color: '#009270',
      background_color: '#F0F2F5',
      icons: [
        {
          src: '/api/icon.png?size=192',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/api/icon.png?size=512',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/api/icon.png?size=512&purpose=maskable',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    });
  });

  // ==========================================================================
  // Real-Time CricketData API Endpoints (https://api.cricapi.com/v1/)
  // ==========================================================================
  const handleCricketApiError = (err: unknown, res: express.Response) => {
    if (err instanceof CricketApiError) {
      res.status(err.status).json({ error: err.message, errorCode: err.errorCode });
      return;
    }
    console.error('CricketData API error:', err);
    res.status(502).json({ error: 'Unable to fetch live cricket data', errorCode: 'API_ERROR' });
  };

  app.get('/api/live-matches', async (_req, res) => {
    try {
      const result = await fetchLiveMatches();
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  app.get('/api/match-detail/:id', async (req, res) => {
    try {
      const result = await fetchFullMatchDetail(req.params.id);
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  app.get('/api/match-info/:id', async (req, res) => {
    try {
      const result = await fetchMatchInfo(req.params.id);
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  app.get('/api/match-scorecard/:id', async (req, res) => {
    try {
      const result = await fetchMatchScorecard(req.params.id);
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  app.get('/api/match-squad/:id', async (req, res) => {
    try {
      const result = await fetchMatchSquad(req.params.id);
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=60');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  app.get('/api/series-list', async (_req, res) => {
    try {
      const result = await fetchSeriesList();
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=60');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  app.get('/api/series-info/:id', async (req, res) => {
    try {
      const result = await fetchSeriesInfo(req.params.id);
      res.setHeader('Cache-Control', 'public, max-age=45, stale-while-revalidate=45');
      res.json(result);
    } catch (err) {
      handleCricketApiError(err, res);
    }
  });

  // ==========================================================================
  // Local Tournaments & Custom Scorer Portal Endpoints
  // ==========================================================================
  app.get('/api/matches', async (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : '';
      const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
      let list = await getMatchSummaryList();
      if (category && category !== 'ALL') {
        list = list.filter((m) => m.category.toUpperCase() === category);
      }
      if (status && status !== 'ALL') {
        list = list.filter((m) => m.status.toUpperCase() === status);
      }
      res.json({ matches: list });
    } catch (err) {
      console.error('GET /api/matches error:', err);
      res.status(500).json({ error: 'Failed to load matches' });
    }
  });

  app.get('/api/matches/:id', async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      if (!Number.isInteger(matchId) || matchId <= 0) {
        res.status(400).json({ error: 'Invalid match ID' });
        return;
      }
      const detail = await getMatchDetail(matchId);
      if (!detail) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      res.json(detail);
    } catch (err) {
      console.error('GET /api/matches/:id error:', err);
      res.status(500).json({ error: 'Failed to load match center' });
    }
  });

  app.get('/api/tournaments', async (_req, res) => {
    try {
      const tRes = await db.execute(`SELECT * FROM tournaments ORDER BY id ASC`);
      const tournaments = [];
      for (const row of tRes.rows) {
        const tid = Number(row.id);
        const pointsTable = await getTournamentPointsTable(tid);
        const stats = await getTournamentLeaderboard(tid);
        tournaments.push({
          id: tid,
          name: String(row.name),
          shortName: String(row.short_name),
          season: String(row.season),
          format: String(row.format),
          category: String(row.category),
          status: String(row.status),
          pointsTable,
          stats,
        });
      }
      res.json({ tournaments });
    } catch (err) {
      console.error('GET /api/tournaments error:', err);
      res.status(500).json({ error: 'Failed to load tournaments' });
    }
  });

  app.get('/api/stats', async (req, res) => {
    try {
      const tournamentId = req.query.tournamentId ? Number(req.query.tournamentId) : undefined;
      const stats = await getTournamentLeaderboard(
        tournamentId && Number.isInteger(tournamentId) ? tournamentId : undefined
      );
      res.json(stats);
    } catch (err) {
      console.error('GET /api/stats error:', err);
      res.status(500).json({ error: 'Failed to load stats' });
    }
  });

  app.get('/api/teams', async (_req, res) => {
    try {
      const teamsRes = await db.execute(`SELECT * FROM teams ORDER BY id ASC`);
      const playersRes = await db.execute(`SELECT * FROM players ORDER BY team_id ASC, id ASC`);
      const byTeam = new Map<number, Array<Record<string, unknown>>>();
      for (const p of playersRes.rows) {
        const tid = Number(p.team_id);
        if (!byTeam.has(tid)) byTeam.set(tid, []);
        byTeam.get(tid)!.push({
          id: Number(p.id),
          teamId: tid,
          name: String(p.name),
          role: String(p.role),
          battingStyle: String(p.batting_style),
          bowlingStyle: String(p.bowling_style),
          jerseyNumber: p.jersey_number ? Number(p.jersey_number) : null,
          isCaptain: Number(p.is_captain) === 1,
          isWk: Number(p.is_wk) === 1,
        });
      }
      const teams = teamsRes.rows.map((t) => ({
        id: Number(t.id),
        name: String(t.name),
        shortName: String(t.short_name),
        badgeColor: String(t.badge_color),
        flagCode: String(t.flag_code),
        isLocal: Number(t.is_local) === 1,
        players: byTeam.get(Number(t.id)) ?? [],
      }));
      res.json({ teams });
    } catch (err) {
      console.error('GET /api/teams error:', err);
      res.status(500).json({ error: 'Failed to load teams' });
    }
  });

  app.get('/api/news', async (_req, res) => {
    try {
      const newsRes = await db.execute(`SELECT * FROM news_articles ORDER BY id DESC`);
      const articles = newsRes.rows.map((n) => ({
        id: Number(n.id),
        title: String(n.title),
        summary: String(n.summary),
        content: String(n.content),
        category: String(n.category),
        author: String(n.author),
        imageUrl: n.image_url ? String(n.image_url) : null,
        publishedAt: String(n.published_at),
      }));
      res.json({ articles });
    } catch (err) {
      console.error('GET /api/news error:', err);
      res.status(500).json({ error: 'Failed to load news' });
    }
  });

  app.get('/api/polls', async (_req, res) => {
    try {
      const pollsRes = await db.execute(`SELECT * FROM polls WHERE is_active = 1 ORDER BY id DESC LIMIT 1`);
      if (pollsRes.rows.length === 0) {
        res.json({ poll: null });
        return;
      }
      const p = pollsRes.rows[0];
      const optsRes = await db.execute({
        sql: `SELECT * FROM poll_options WHERE poll_id = ? ORDER BY id ASC`,
        args: [Number(p.id)],
      });
      const options = optsRes.rows.map((o) => ({
        id: Number(o.id),
        label: String(o.label),
        votes: Number(o.votes),
      }));
      const totalVotes = options.reduce((acc, o) => acc + o.votes, 0);
      res.json({
        poll: {
          id: Number(p.id),
          question: String(p.question),
          matchId: p.match_id ? Number(p.match_id) : null,
          totalVotes,
          options,
        },
      });
    } catch (err) {
      console.error('GET /api/polls error:', err);
      res.status(500).json({ error: 'Failed to load poll' });
    }
  });

  app.post('/api/polls/:pollId/vote', async (req, res) => {
    try {
      const pollId = Number(req.params.pollId);
      const optionId = Number(req.body?.optionId);
      if (!Number.isInteger(pollId) || !Number.isInteger(optionId)) {
        res.status(400).json({ error: 'Invalid poll or option ID' });
        return;
      }
      const updateRes = await db.execute({
        sql: `UPDATE poll_options SET votes = votes + 1 WHERE id = ? AND poll_id = ?`,
        args: [optionId, pollId],
      });
      if (updateRes.rowsAffected === 0) {
        res.status(404).json({ error: 'Poll option not found' });
        return;
      }
      const pRes = await db.execute({ sql: `SELECT * FROM polls WHERE id = ?`, args: [pollId] });
      const optsRes = await db.execute({
        sql: `SELECT * FROM poll_options WHERE poll_id = ? ORDER BY id ASC`,
        args: [pollId],
      });
      const options = optsRes.rows.map((o) => ({
        id: Number(o.id),
        label: String(o.label),
        votes: Number(o.votes),
      }));
      res.json({
        poll: {
          id: pollId,
          question: String(pRes.rows[0]?.question ?? ''),
          matchId: pRes.rows[0]?.match_id ? Number(pRes.rows[0].match_id) : null,
          totalVotes: options.reduce((acc, o) => acc + o.votes, 0),
          options,
        },
      });
    } catch (err) {
      console.error('POST /api/polls/:pollId/vote error:', err);
      res.status(500).json({ error: 'Failed to submit vote' });
    }
  });

  // ==========================================================================
  // Ask Cricbrikzo AI (Server-side @google/genai)
  // ==========================================================================
  app.post('/api/ai/ask', async (req, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const matchId = req.body?.matchId ? Number(req.body.matchId) : null;

      if (!question || question.length > 600) {
        res.status(400).json({ error: 'Please enter a cricket question (1–600 characters).' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({ error: 'Gemini API key is not configured in server secrets.' });
        return;
      }

      let matchContext = 'No specific match selected.';
      const liveMatchSummary =
        typeof req.body?.liveMatchSummary === 'string'
          ? req.body.liveMatchSummary.trim().slice(0, 1200)
          : '';

      if (liveMatchSummary) {
        matchContext = liveMatchSummary;
      } else if (matchId && Number.isInteger(matchId)) {
        const detail = await getMatchDetail(matchId);
        if (detail) {
          const innSummaries = detail.innings
            .map(
              (i) =>
                `Innings ${i.inningsNumber} (${i.battingTeam.shortName}): ${i.runs}/${i.wickets} in ${i.overs} ov (CRR ${i.crr}${i.rrr ? `, RRR ${i.rrr}` : ''}${i.targetRuns ? `, Target ${i.targetRuns}` : ''})`
            )
            .join(' | ');
          matchContext = `Active Local Match: ${detail.match.team1.name} vs ${detail.match.team2.name} (${detail.match.matchNumber}, ${detail.match.format}) at ${detail.match.venue}. Status: ${detail.match.status} — ${detail.match.statusText}. ${innSummaries}`;
        }
      } else {
        try {
          const live = await fetchLiveMatches();
          const active = live.matches.slice(0, 3);
          if (active.length > 0) {
            matchContext = active
              .map((m) => `${m.name}: ${m.status}`)
              .join(' | ');
          }
        } catch {
          // Proceed without live context if CRICKET_API_KEY is not set
        }
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Live Match Context:\n${matchContext}\n\nUser Question:\n${question}`,
        config: {
          systemInstruction:
            'You are Cricbrikzo AI, an expert cricket analyst, rules umpire, and live tactical commentator. Answer concisely (under 130 words) with crisp cricket insights, accurate ICC laws/rules, pitch/chase calculations, and match context when relevant. Use plain structured text with clear takeaways.',
        },
      });

      const answer = response.text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'No analysis returned by AI model.' });
        return;
      }

      res.json({ answer });
    } catch (err: unknown) {
      console.error('POST /api/ai/ask error:', err);
      const message = err instanceof Error ? err.message : 'AI analyst request failed';
      res.status(502).json({ error: message });
    }
  });

  // ==========================================================================
  // Visitor Registration & Login (Turso DB users table)
  // ==========================================================================
  app.post('/api/auth/register', async (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const rawMobile = typeof req.body?.mobile === 'string' ? req.body.mobile : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const mobile = normalizeMobile(rawMobile);

      if (name.length < 2 || name.length > 60) {
        res.status(400).json({ error: 'Name must be between 2 and 60 characters.' });
        return;
      }
      if (!isValidMobile(mobile)) {
        res.status(400).json({ error: 'Enter a valid 10–15 digit mobile number.' });
        return;
      }
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      const existing = await db.execute({
        sql: `SELECT id FROM users WHERE mobile = ?`,
        args: [mobile],
      });
      if (existing.rows.length > 0) {
        res.status(409).json({ error: 'An account with this mobile number already exists.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const createdAt = new Date().toISOString();
      const inserted = await db.execute({
        sql: `INSERT INTO users (name, mobile, password_hash, is_admin, created_at)
              VALUES (?, ?, ?, 0, ?)`,
        args: [name, mobile, passwordHash, createdAt],
      });
      const userId = Number(inserted.lastInsertRowid);
      const user = { id: userId, name, mobile, isAdmin: false, createdAt };
      const token = issueUserToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      console.error('POST /api/auth/register error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const rawMobile = typeof req.body?.mobile === 'string' ? req.body.mobile : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const mobile = normalizeMobile(rawMobile);

      if (!isValidMobile(mobile) || !password) {
        res.status(400).json({ error: 'Valid mobile number and password are required.' });
        return;
      }

      const result = await db.execute({
        sql: `SELECT id, name, mobile, password_hash, is_admin, created_at FROM users WHERE mobile = ?`,
        args: [mobile],
      });
      if (result.rows.length === 0) {
        res.status(401).json({ error: 'Invalid mobile number or password.' });
        return;
      }

      const row = result.rows[0];
      if (!verifyScryptHash(password, String(row.password_hash))) {
        res.status(401).json({ error: 'Invalid mobile number or password.' });
        return;
      }

      const user = {
        id: Number(row.id),
        name: String(row.name),
        mobile: String(row.mobile),
        isAdmin: Number(row.is_admin) === 1,
        createdAt: String(row.created_at),
      };
      const token = issueUserToken(user);
      res.json({ token, user });
    } catch (err) {
      console.error('POST /api/auth/login error:', err);
      res.status(500).json({ error: 'Sign in failed. Please try again.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'Not signed in' });
        return;
      }
      const session = verifySessionToken(token);
      if (!session || !session.userId) {
        res.status(401).json({ error: 'Invalid or expired session' });
        return;
      }
      const result = await db.execute({
        sql: `SELECT id, name, mobile, is_admin, created_at FROM users WHERE id = ?`,
        args: [session.userId],
      });
      if (result.rows.length === 0) {
        res.status(401).json({ error: 'Account not found' });
        return;
      }
      const row = result.rows[0];
      res.json({
        user: {
          id: Number(row.id),
          name: String(row.name),
          mobile: String(row.mobile),
          isAdmin: Number(row.is_admin) === 1,
          createdAt: String(row.created_at),
        },
      });
    } catch (err) {
      console.error('GET /api/auth/me error:', err);
      res.status(500).json({ error: 'Failed to load profile' });
    }
  });

  // ==========================================================================
  // Admin / Live Scorer Protected Endpoints
  // ==========================================================================
  app.post('/api/admin/login', async (req, res) => {
    try {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const valid = await verifyAdminPassword(password);
      if (!valid) {
        res.status(401).json({ error: 'Incorrect admin password' });
        return;
      }
      const token = issueAdminToken();
      res.json({ token });
    } catch (err) {
      console.error('POST /api/admin/login error:', err);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  app.get('/api/admin/verify', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/admin/users', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.execute(
        `SELECT id, name, mobile, is_admin, created_at FROM users ORDER BY id DESC LIMIT 100`
      );
      res.json({
        users: rows.rows.map((r) => ({
          id: Number(r.id),
          name: String(r.name),
          mobile: String(r.mobile),
          isAdmin: Number(r.is_admin) === 1,
          createdAt: String(r.created_at),
        })),
      });
    } catch (err) {
      console.error('GET /api/admin/users error:', err);
      res.status(500).json({ error: 'Failed to load users' });
    }
  });

  app.put('/api/admin/users/:id/admin', requireAdmin, async (req, res) => {
    try {
      const userId = Number(req.params.id);
      const isAdmin = req.body?.isAdmin ? 1 : 0;
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID' });
        return;
      }
      await db.execute({
        sql: `UPDATE users SET is_admin = ? WHERE id = ?`,
        args: [isAdmin, userId],
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('PUT /api/admin/users/:id/admin error:', err);
      res.status(500).json({ error: 'Failed to update user role' });
    }
  });

  app.post('/api/admin/tournaments', requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const shortName = String(req.body?.shortName ?? '').trim();
      const season = String(req.body?.season ?? '2026').trim();
      const format = String(req.body?.format ?? 'T20').trim();
      const category = String(req.body?.category ?? 'Local').trim();
      const teamIds: number[] = Array.isArray(req.body?.teamIds)
        ? req.body.teamIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];

      if (!name || !shortName) {
        res.status(400).json({ error: 'Tournament name and short name are required' });
        return;
      }

      const result = await db.execute({
        sql: `INSERT INTO tournaments (name, short_name, season, format, category, status, created_at)
              VALUES (?, ?, ?, ?, ?, 'LIVE', ?)`,
        args: [name, shortName, season, format, category, new Date().toISOString()],
      });
      const tournamentId = Number(result.lastInsertRowid);

      for (const tid of teamIds) {
        await db.execute({
          sql: `INSERT OR IGNORE INTO tournament_teams (tournament_id, team_id) VALUES (?, ?)`,
          args: [tournamentId, tid],
        });
      }

      res.json({ id: tournamentId });
    } catch (err) {
      console.error('POST /api/admin/tournaments error:', err);
      res.status(500).json({ error: 'Failed to create tournament' });
    }
  });

  app.post('/api/admin/teams', requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const shortName = String(req.body?.shortName ?? '').trim().toUpperCase().slice(0, 5);
      const badgeColor = String(req.body?.badgeColor ?? '#009270').trim();
      const flagCode = String(req.body?.flagCode ?? shortName).trim().toUpperCase().slice(0, 5);
      const isLocal = req.body?.isLocal ? 1 : 0;

      if (!name || !shortName) {
        res.status(400).json({ error: 'Team name and short code are required' });
        return;
      }

      const result = await db.execute({
        sql: `INSERT INTO teams (name, short_name, badge_color, flag_code, is_local, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [name, shortName, badgeColor, flagCode, isLocal, new Date().toISOString()],
      });

      res.json({ id: Number(result.lastInsertRowid) });
    } catch (err) {
      console.error('POST /api/admin/teams error:', err);
      res.status(500).json({ error: 'Failed to create team' });
    }
  });

  app.post('/api/admin/players', requireAdmin, async (req, res) => {
    try {
      const teamId = Number(req.body?.teamId);
      const name = String(req.body?.name ?? '').trim();
      const role = String(req.body?.role ?? 'Batter').trim();
      const battingStyle = String(req.body?.battingStyle ?? 'RHB').trim();
      const bowlingStyle = String(req.body?.bowlingStyle ?? 'Right-arm medium').trim();
      const jerseyNumber = req.body?.jerseyNumber ? Number(req.body.jerseyNumber) : null;
      const isCaptain = req.body?.isCaptain ? 1 : 0;
      const isWk = req.body?.isWk ? 1 : 0;

      if (!Number.isInteger(teamId) || teamId <= 0 || !name) {
        res.status(400).json({ error: 'Valid team and player name are required' });
        return;
      }

      const result = await db.execute({
        sql: `INSERT INTO players (team_id, name, role, batting_style, bowling_style, jersey_number, is_captain, is_wk)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [teamId, name, role, battingStyle, bowlingStyle, jerseyNumber, isCaptain, isWk],
      });

      res.json({ id: Number(result.lastInsertRowid) });
    } catch (err) {
      console.error('POST /api/admin/players error:', err);
      res.status(500).json({ error: 'Failed to add player' });
    }
  });

  app.post('/api/admin/matches', requireAdmin, async (req, res) => {
    try {
      const tournamentId = Number(req.body?.tournamentId);
      const matchNumber = String(req.body?.matchNumber ?? 'Match').trim();
      const category = String(req.body?.category ?? 'LOCAL').trim().toUpperCase();
      const format = String(req.body?.format ?? 'T20').trim().toUpperCase();
      const oversLimit = Number(req.body?.oversLimit ?? (format === 'T10' ? 10 : format === 'ODI' ? 50 : 20));
      const team1Id = Number(req.body?.team1Id);
      const team2Id = Number(req.body?.team2Id);
      const venue = String(req.body?.venue ?? 'Home Ground').trim();
      const matchDate = String(req.body?.matchDate ?? 'Today').trim();
      const startImmediately = Boolean(req.body?.startImmediately);

      if (
        !Number.isInteger(tournamentId) ||
        !Number.isInteger(team1Id) ||
        !Number.isInteger(team2Id) ||
        team1Id === team2Id
      ) {
        res.status(400).json({ error: 'Select a valid tournament and two different teams' });
        return;
      }

      const t1Players = await db.execute({
        sql: `SELECT id FROM players WHERE team_id = ? ORDER BY id ASC`,
        args: [team1Id],
      });
      const t2Players = await db.execute({
        sql: `SELECT id FROM players WHERE team_id = ? ORDER BY id ASC`,
        args: [team2Id],
      });

      const status = startImmediately ? 'LIVE' : 'UPCOMING';
      const strikerId = startImmediately && t1Players.rows[0] ? Number(t1Players.rows[0].id) : null;
      const nonStrikerId = startImmediately && t1Players.rows[1] ? Number(t1Players.rows[1].id) : null;
      const bowlerId = startImmediately && t2Players.rows[t2Players.rows.length - 1]
        ? Number(t2Players.rows[t2Players.rows.length - 1].id)
        : null;

      const t1Res = await db.execute({ sql: `SELECT short_name FROM teams WHERE id = ?`, args: [team1Id] });
      const t1Short = String(t1Res.rows[0]?.short_name ?? 'T1');
      const statusText = startImmediately ? `${t1Short} 0/0 (0.0 ov)` : `Scheduled • ${matchDate}`;

      const mRes = await db.execute({
        sql: `INSERT INTO matches (
                tournament_id, match_number, category, format, overs_limit,
                team1_id, team2_id, venue, match_date, status, status_text,
                toss_winner_id, toss_decision, current_innings,
                striker_id, non_striker_id, current_bowler_id, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
        args: [
          tournamentId,
          matchNumber,
          category,
          format,
          oversLimit,
          team1Id,
          team2Id,
          venue,
          matchDate,
          status,
          statusText,
          team1Id,
          'bat',
          strikerId,
          nonStrikerId,
          bowlerId,
          new Date().toISOString(),
        ],
      });
      const matchId = Number(mRes.lastInsertRowid);

      await db.execute({
        sql: `INSERT OR IGNORE INTO tournament_teams (tournament_id, team_id) VALUES (?, ?), (?, ?)`,
        args: [tournamentId, team1Id, tournamentId, team2Id],
      });

      for (let i = 0; i < t1Players.rows.length; i++) {
        await db.execute({
          sql: `INSERT OR IGNORE INTO match_squads (match_id, team_id, player_id, is_playing_xi, batting_order)
                VALUES (?, ?, ?, ?, ?)`,
          args: [matchId, team1Id, Number(t1Players.rows[i].id), i < 11 ? 1 : 0, i + 1],
        });
      }
      for (let i = 0; i < t2Players.rows.length; i++) {
        await db.execute({
          sql: `INSERT OR IGNORE INTO match_squads (match_id, team_id, player_id, is_playing_xi, batting_order)
                VALUES (?, ?, ?, ?, ?)`,
          args: [matchId, team2Id, Number(t2Players.rows[i].id), i < 11 ? 1 : 0, i + 1],
        });
      }

      if (startImmediately) {
        await db.execute({
          sql: `INSERT INTO innings (match_id, innings_number, batting_team_id, bowling_team_id, is_completed)
                VALUES (?, 1, ?, ?, 0)`,
          args: [matchId, team1Id, team2Id],
        });
      }

      res.json({ id: matchId });
    } catch (err) {
      console.error('POST /api/admin/matches error:', err);
      res.status(500).json({ error: 'Failed to schedule match' });
    }
  });

  app.post('/api/admin/matches/:id/start', requireAdmin, async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      const battingFirstTeamId = Number(req.body?.battingFirstTeamId);
      const mRes = await db.execute({ sql: `SELECT * FROM matches WHERE id = ?`, args: [matchId] });
      if (mRes.rows.length === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const m = mRes.rows[0];
      const t1 = Number(m.team1_id);
      const t2 = Number(m.team2_id);
      const batId = battingFirstTeamId === t2 ? t2 : t1;
      const bowlId = batId === t1 ? t2 : t1;

      const batPlayers = await db.execute({
        sql: `SELECT id FROM players WHERE team_id = ? ORDER BY id ASC`,
        args: [batId],
      });
      const bowlPlayers = await db.execute({
        sql: `SELECT id FROM players WHERE team_id = ? ORDER BY id ASC`,
        args: [bowlId],
      });

      const strikerId = batPlayers.rows[0] ? Number(batPlayers.rows[0].id) : null;
      const nonStrikerId = batPlayers.rows[1] ? Number(batPlayers.rows[1].id) : null;
      const bowlerId = bowlPlayers.rows[bowlPlayers.rows.length - 1]
        ? Number(bowlPlayers.rows[bowlPlayers.rows.length - 1].id)
        : null;

      await db.execute({
        sql: `INSERT OR IGNORE INTO innings (match_id, innings_number, batting_team_id, bowling_team_id, is_completed)
              VALUES (?, 1, ?, ?, 0)`,
        args: [matchId, batId, bowlId],
      });

      await db.execute({
        sql: `UPDATE matches SET status = 'LIVE', current_innings = 1, toss_winner_id = ?, toss_decision = 'bat',
              striker_id = ?, non_striker_id = ?, current_bowler_id = ? WHERE id = ?`,
        args: [batId, strikerId, nonStrikerId, bowlerId, matchId],
      });

      await recalculateInningsAndMatch(matchId);
      const detail = await getMatchDetail(matchId);
      res.json(detail);
    } catch (err) {
      console.error('POST /api/admin/matches/:id/start error:', err);
      res.status(500).json({ error: 'Failed to start match' });
    }
  });

  app.put('/api/admin/matches/:id/players', requireAdmin, async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      const strikerId = req.body?.strikerId !== undefined ? (req.body.strikerId ? Number(req.body.strikerId) : null) : undefined;
      const nonStrikerId = req.body?.nonStrikerId !== undefined ? (req.body.nonStrikerId ? Number(req.body.nonStrikerId) : null) : undefined;
      const currentBowlerId = req.body?.currentBowlerId !== undefined ? (req.body.currentBowlerId ? Number(req.body.currentBowlerId) : null) : undefined;

      const mRes = await db.execute({ sql: `SELECT striker_id, non_striker_id, current_bowler_id FROM matches WHERE id = ?`, args: [matchId] });
      if (mRes.rows.length === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const cur = mRes.rows[0];

      await db.execute({
        sql: `UPDATE matches SET striker_id = ?, non_striker_id = ?, current_bowler_id = ? WHERE id = ?`,
        args: [
          strikerId !== undefined ? strikerId : cur.striker_id,
          nonStrikerId !== undefined ? nonStrikerId : cur.non_striker_id,
          currentBowlerId !== undefined ? currentBowlerId : cur.current_bowler_id,
          matchId,
        ],
      });

      const detail = await getMatchDetail(matchId);
      res.json(detail);
    } catch (err) {
      console.error('PUT /api/admin/matches/:id/players error:', err);
      res.status(500).json({ error: 'Failed to update active players' });
    }
  });

  app.post('/api/admin/matches/:id/swap-batters', requireAdmin, async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      const mRes = await db.execute({
        sql: `SELECT striker_id, non_striker_id FROM matches WHERE id = ?`,
        args: [matchId],
      });
      if (mRes.rows.length === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const s = mRes.rows[0].striker_id;
      const ns = mRes.rows[0].non_striker_id;
      await db.execute({
        sql: `UPDATE matches SET striker_id = ?, non_striker_id = ? WHERE id = ?`,
        args: [ns, s, matchId],
      });
      const detail = await getMatchDetail(matchId);
      res.json(detail);
    } catch (err) {
      console.error('POST /api/admin/matches/:id/swap-batters error:', err);
      res.status(500).json({ error: 'Failed to swap batters' });
    }
  });

  app.post('/api/admin/matches/:id/ball', requireAdmin, async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      const runsOffBat = Math.max(0, Math.min(6, Number(req.body?.runsOffBat ?? 0)));
      const extraType = req.body?.extraType ? String(req.body.extraType).toUpperCase() : null;
      const extraRuns = Math.max(0, Number(req.body?.extraRuns ?? 0));
      const isWicket = Boolean(req.body?.isWicket);
      const dismissalType = isWicket ? String(req.body?.dismissalType ?? 'bowled') : null;
      const dismissedPlayerIdInput = req.body?.dismissedPlayerId ? Number(req.body.dismissedPlayerId) : null;
      const fielderId = req.body?.fielderId ? Number(req.body.fielderId) : null;
      const customCommentary = typeof req.body?.customCommentary === 'string' ? req.body.customCommentary.trim() : '';

      const mRes = await db.execute({ sql: `SELECT * FROM matches WHERE id = ?`, args: [matchId] });
      if (mRes.rows.length === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const m = mRes.rows[0];
      if (String(m.status) !== 'LIVE') {
        res.status(400).json({ error: 'Match is not currently LIVE' });
        return;
      }

      const strikerId = m.striker_id ? Number(m.striker_id) : null;
      const nonStrikerId = m.non_striker_id ? Number(m.non_striker_id) : null;
      const bowlerId = m.current_bowler_id ? Number(m.current_bowler_id) : null;

      if (!strikerId || !nonStrikerId || !bowlerId) {
        res.status(400).json({ error: 'Select Striker, Non-Striker, and Bowler before scoring' });
        return;
      }

      const currentInnings = Number(m.current_innings);
      const innRes = await db.execute({
        sql: `SELECT * FROM innings WHERE match_id = ? AND innings_number = ?`,
        args: [matchId, currentInnings],
      });
      if (innRes.rows.length === 0) {
        res.status(400).json({ error: 'Active innings not found' });
        return;
      }
      const inn = innRes.rows[0];
      const currentLegalBalls = Number(inn.legal_balls);
      const oversLimit = Number(m.overs_limit);
      if (currentLegalBalls >= oversLimit * 6) {
        res.status(400).json({ error: 'Innings overs limit reached. End innings to proceed.' });
        return;
      }

      const isLegalBall = extraType !== 'WD' && extraType !== 'NB';
      const overNumber = Math.floor(currentLegalBalls / 6);
      const ballInOver = (currentLegalBalls % 6) + 1;
      const newLegalBalls = isLegalBall ? currentLegalBalls + 1 : currentLegalBalls;

      const totalBallRuns = runsOffBat + extraRuns;
      const newRuns = Number(inn.runs) + totalBallRuns;
      const newWickets = Number(inn.wickets) + (isWicket ? 1 : 0);
      const dismissedPlayerId = isWicket ? (dismissedPlayerIdInput ?? strikerId) : null;

      const pRes = await db.execute({
        sql: `SELECT id, name FROM players WHERE id IN (?, ?, ?)`,
        args: [strikerId, bowlerId, fielderId ?? strikerId],
      });
      const pNames = new Map<number, string>();
      for (const r of pRes.rows) pNames.set(Number(r.id), formatShortName(String(r.name)));
      const sName = pNames.get(strikerId) ?? 'Batter';
      const bName = pNames.get(bowlerId) ?? 'Bowler';

      let commentary = customCommentary;
      if (!commentary) {
        if (isWicket) {
          commentary = `OUT! ${bName} strikes — ${sName} departs (${dismissalType ?? 'out'})!`;
        } else if (extraType === 'WD') {
          commentary = `Wide ball from ${bName}, ${extraRuns} extra run${extraRuns > 1 ? 's' : ''} added.`;
        } else if (extraType === 'NB') {
          commentary = `NO BALL! Overstepped by ${bName}${runsOffBat > 0 ? ` and ${sName} scores ${runsOffBat}` : ''}. Free hit coming up!`;
        } else if (extraType === 'B' || extraType === 'LB') {
          commentary = `${extraRuns} ${extraType === 'B' ? 'bye' : 'leg bye'}${extraRuns > 1 ? 's' : ''} sneaked through.`;
        } else if (runsOffBat === 6) {
          commentary = `SIX! ${sName} launches ${bName} high and handsome over the ropes!`;
        } else if (runsOffBat === 4) {
          commentary = `FOUR! Crisp timing from ${sName} finding the boundary gap off ${bName}.`;
        } else if (runsOffBat === 0) {
          commentary = `Dot ball. Tight delivery from ${bName}, ${sName} defends solidly.`;
        } else {
          commentary = `${runsOffBat} run${runsOffBat > 1 ? 's' : ''}. ${sName} works ${bName} into the gap.`;
        }
      }

      await db.execute({
        sql: `INSERT INTO ball_events (
                match_id, innings_number, over_number, ball_in_over,
                striker_id, non_striker_id, bowler_id,
                runs_off_bat, extra_type, extra_runs, is_legal_ball,
                is_four, is_six, is_wicket, dismissal_type, dismissed_player_id, fielder_id,
                commentary, team_score_after, team_wickets_after, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          matchId,
          currentInnings,
          overNumber,
          ballInOver,
          strikerId,
          nonStrikerId,
          bowlerId,
          runsOffBat,
          extraType,
          extraRuns,
          isLegalBall ? 1 : 0,
          runsOffBat === 4 ? 1 : 0,
          runsOffBat === 6 ? 1 : 0,
          isWicket ? 1 : 0,
          dismissalType,
          dismissedPlayerId,
          fielderId,
          commentary,
          newRuns,
          newWickets,
          new Date().toISOString(),
        ],
      });

      // Strike rotation logic
      let nextStriker: number | null = strikerId;
      let nextNonStriker: number | null = nonStrikerId;

      if (isWicket) {
        if (dismissedPlayerId === nonStrikerId) {
          nextNonStriker = null;
        } else {
          nextStriker = null;
        }
      } else {
        const runningRuns =
          extraType === 'WD'
            ? Math.max(0, extraRuns - 1)
            : extraType === 'NB'
              ? runsOffBat
              : extraType === 'B' || extraType === 'LB'
                ? extraRuns
                : runsOffBat;
        if (runningRuns % 2 === 1) {
          const tmp = nextStriker;
          nextStriker = nextNonStriker;
          nextNonStriker = tmp;
        }
      }

      // End of over strike swap
      if (isLegalBall && newLegalBalls % 6 === 0) {
        const tmp = nextStriker;
        nextStriker = nextNonStriker;
        nextNonStriker = tmp;
      }

      await db.execute({
        sql: `UPDATE matches SET striker_id = ?, non_striker_id = ? WHERE id = ?`,
        args: [nextStriker, nextNonStriker, matchId],
      });

      await recalculateInningsAndMatch(matchId);
      const detail = await getMatchDetail(matchId);
      res.json(detail);
    } catch (err) {
      console.error('POST /api/admin/matches/:id/ball error:', err);
      res.status(500).json({ error: 'Failed to record ball' });
    }
  });

  app.post('/api/admin/matches/:id/undo', requireAdmin, async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      const mRes = await db.execute({ sql: `SELECT * FROM matches WHERE id = ?`, args: [matchId] });
      if (mRes.rows.length === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const m = mRes.rows[0];
      const currentInnings = Number(m.current_innings);

      const lastBallRes = await db.execute({
        sql: `SELECT * FROM ball_events WHERE match_id = ? AND innings_number = ? ORDER BY id DESC LIMIT 1`,
        args: [matchId, currentInnings],
      });
      if (lastBallRes.rows.length === 0) {
        res.status(400).json({ error: 'No balls left to undo in this innings' });
        return;
      }
      const lastBall = lastBallRes.rows[0];

      await db.execute({
        sql: `DELETE FROM ball_events WHERE id = ?`,
        args: [Number(lastBall.id)],
      });

      await db.execute({
        sql: `UPDATE matches SET status = 'LIVE', winner_team_id = NULL, striker_id = ?, non_striker_id = ?, current_bowler_id = ? WHERE id = ?`,
        args: [
          Number(lastBall.striker_id),
          Number(lastBall.non_striker_id),
          Number(lastBall.bowler_id),
          matchId,
        ],
      });

      await db.execute({
        sql: `UPDATE innings SET is_completed = 0 WHERE match_id = ? AND innings_number = ?`,
        args: [matchId, currentInnings],
      });

      await recalculateInningsAndMatch(matchId);
      await recalculateTournamentPointsTable(Number(m.tournament_id));
      const detail = await getMatchDetail(matchId);
      res.json(detail);
    } catch (err) {
      console.error('POST /api/admin/matches/:id/undo error:', err);
      res.status(500).json({ error: 'Failed to undo last ball' });
    }
  });

  app.post('/api/admin/matches/:id/end-innings', requireAdmin, async (req, res) => {
    try {
      const matchId = Number(req.params.id);
      const mRes = await db.execute({ sql: `SELECT * FROM matches WHERE id = ?`, args: [matchId] });
      if (mRes.rows.length === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const m = mRes.rows[0];
      const currentInnings = Number(m.current_innings);

      const innRes = await db.execute({
        sql: `SELECT * FROM innings WHERE match_id = ? AND innings_number = ?`,
        args: [matchId, currentInnings],
      });
      if (innRes.rows.length === 0) {
        res.status(400).json({ error: 'Active innings not found' });
        return;
      }
      const inn = innRes.rows[0];

      await db.execute({
        sql: `UPDATE innings SET is_completed = 1 WHERE id = ?`,
        args: [Number(inn.id)],
      });

      if (currentInnings === 1) {
        const target = Number(inn.runs) + 1;
        const newBatId = Number(inn.bowling_team_id);
        const newBowlId = Number(inn.batting_team_id);

        await db.execute({
          sql: `INSERT OR IGNORE INTO innings (match_id, innings_number, batting_team_id, bowling_team_id, is_completed, target_runs)
                VALUES (?, 2, ?, ?, 0, ?)`,
          args: [matchId, newBatId, newBowlId, target],
        });

        const batPlayers = await db.execute({
          sql: `SELECT id FROM players WHERE team_id = ? ORDER BY id ASC`,
          args: [newBatId],
        });
        const bowlPlayers = await db.execute({
          sql: `SELECT id FROM players WHERE team_id = ? ORDER BY id ASC`,
          args: [newBowlId],
        });

        await db.execute({
          sql: `UPDATE matches SET current_innings = 2, striker_id = ?, non_striker_id = ?, current_bowler_id = ? WHERE id = ?`,
          args: [
            batPlayers.rows[0] ? Number(batPlayers.rows[0].id) : null,
            batPlayers.rows[1] ? Number(batPlayers.rows[1].id) : null,
            bowlPlayers.rows[bowlPlayers.rows.length - 1]
              ? Number(bowlPlayers.rows[bowlPlayers.rows.length - 1].id)
              : null,
            matchId,
          ],
        });
      } else {
        const inn1Res = await db.execute({
          sql: `SELECT * FROM innings WHERE match_id = ? AND innings_number = 1`,
          args: [matchId],
        });
        const inn1 = inn1Res.rows[0];
        const inn1Runs = Number(inn1?.runs ?? 0);
        const inn2Runs = Number(inn.runs);

        const teamsRes = await db.execute({
          sql: `SELECT id, short_name FROM teams WHERE id IN (?, ?)`,
          args: [Number(inn.batting_team_id), Number(inn.bowling_team_id)],
        });
        const tNames = new Map<number, string>();
        for (const t of teamsRes.rows) tNames.set(Number(t.id), String(t.short_name));

        let winnerId: number | null = null;
        let statusText = 'Match Tied';
        if (inn2Runs > inn1Runs) {
          winnerId = Number(inn.batting_team_id);
          const wktsLeft = Math.max(1, 10 - Number(inn.wickets));
          statusText = `${tNames.get(winnerId) ?? 'Team'} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
        } else if (inn1Runs > inn2Runs) {
          winnerId = Number(inn.bowling_team_id);
          const margin = inn1Runs - inn2Runs;
          statusText = `${tNames.get(winnerId) ?? 'Team'} won by ${margin} run${margin === 1 ? '' : 's'}`;
        }

        await db.execute({
          sql: `UPDATE matches SET status = 'RESULT', winner_team_id = ?, status_text = ? WHERE id = ?`,
          args: [winnerId, statusText, matchId],
        });
        await recalculateTournamentPointsTable(Number(m.tournament_id));
      }

      await recalculateInningsAndMatch(matchId);
      const detail = await getMatchDetail(matchId);
      res.json(detail);
    } catch (err) {
      console.error('POST /api/admin/matches/:id/end-innings error:', err);
      res.status(500).json({ error: 'Failed to end innings' });
    }
  });

  app.post('/api/admin/news', requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim();
      const summary = String(req.body?.summary ?? '').trim();
      const content = String(req.body?.content ?? '').trim();
      const category = String(req.body?.category ?? 'Match Report').trim();
      const author = String(req.body?.author ?? 'Cricbrikzo Desk').trim();
      const rawImg = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
      const imageUrl = rawImg && (rawImg.startsWith('/src/assets/') || rawImg.startsWith('https://')) ? rawImg : null;

      if (!title || !summary || !content) {
        res.status(400).json({ error: 'Title, summary, and content are required' });
        return;
      }

      const result = await db.execute({
        sql: `INSERT INTO news_articles (title, summary, content, category, author, image_url, published_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [title, summary, content, category, author, imageUrl, new Date().toISOString()],
      });

      res.json({ id: Number(result.lastInsertRowid) });
    } catch (err) {
      console.error('POST /api/admin/news error:', err);
      res.status(500).json({ error: 'Failed to publish article' });
    }
  });

  app.post('/api/admin/polls', requireAdmin, async (req, res) => {
    try {
      const question = String(req.body?.question ?? '').trim();
      const options: string[] = Array.isArray(req.body?.options)
        ? req.body.options.map((o: unknown) => String(o).trim()).filter(Boolean)
        : [];
      const matchId = req.body?.matchId ? Number(req.body.matchId) : null;

      if (!question || options.length < 2) {
        res.status(400).json({ error: 'Question and at least 2 options are required' });
        return;
      }

      await db.execute(`UPDATE polls SET is_active = 0`);
      const pRes = await db.execute({
        sql: `INSERT INTO polls (question, match_id, is_active, created_at) VALUES (?, ?, 1, ?)`,
        args: [question, matchId, new Date().toISOString()],
      });
      const pollId = Number(pRes.lastInsertRowid);

      for (const opt of options) {
        await db.execute({
          sql: `INSERT INTO poll_options (poll_id, label, votes) VALUES (?, ?, 0)`,
          args: [pollId, opt],
        });
      }

      res.json({ id: pollId });
    } catch (err) {
      console.error('POST /api/admin/polls error:', err);
      res.status(500).json({ error: 'Failed to create poll' });
    }
  });

  const httpServer = http.createServer(app);

  // ==========================================================================
  // Frontend Serving (Vite Dev Middleware or Static Production Dist)
  // ==========================================================================
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        port: PORT,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Cricbrikzo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
