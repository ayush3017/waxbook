import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { database } from './db.mjs';
import { getTodayKey, dayNumber, weekOf } from '../src/game/calendar.ts';

const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
};
const hash = (id) => createHash('sha256').update(id).digest('hex');
const validKey = (id) => typeof id === 'string' && /^[\da-f]{32}$/.test(id);
const validDay = (d, range) =>
  typeof d === 'string' &&
  /^20\d\d-\d\d-\d\d$/.test(d) &&
  Math.abs(dayNumber(d) - dayNumber(getTodayKey())) <= range &&
  new Date(d).toISOString().startsWith(d);

export function app(
  db,
  allowed = (process.env.WAXBOOK_ORIGINS || 'capacitor://localhost,https://localhost').split(',')
) {
  const preview =
    process.env.WAXBOOK_PREVIEW === 'books' ? '<meta name="waxbook-preview" content="books">' : '';
  const rates = new Map();
  let reset = Date.now() + 60000;
  return createServer(async (req, res) => {
    function send(status, body) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    }
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      if (path !== '/rush') {
        const file = path === '/' ? '/index.html' : path;
        if (
          req.method !== 'GET' ||
          !/^\/(assets\/)?[\w.-]+$/.test(file) ||
          !Object.hasOwn(types, extname(file))
        )
          return send(404, {});
        const content = await readFile(new URL('../dist' + file, import.meta.url)).catch(() => null);
        if (!content) return send(404, {});
        res.writeHead(200, {
          'Content-Type': types[extname(file)],
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        });
        res.end(
          file === '/index.html'
            ? content
                .toString()
                .replace('<head>', '<head><meta name="waxbook-service" content="self">' + preview)
            : content
        );
        return;
      }
      const origin = req.headers.origin;
      if (origin) {
        if (
          !allowed.includes(origin) &&
          !['http://' + req.headers.host, 'https://' + req.headers.host].includes(origin)
        )
          return send(403, {});
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      }
      if (req.method === 'OPTIONS') return send(204, {});
      if (Date.now() > reset) {
        rates.clear();
        reset = Date.now() + 60000;
      }
      const addr = req.socket.remoteAddress;
      rates.set(addr, (rates.get(addr) ?? 0) + 1);
      if (rates.get(addr) > 600) return send(429, {});
      let body;
      if (req.method === 'POST') {
        if (!req.headers['content-type']?.startsWith('application/json')) return send(415, {});
        let text = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          text += chunk;
          if (text.length > 1024) return send(413, {});
        }
        body = JSON.parse(text);
        if (!body || typeof body !== 'object') return send(400, {});
      } else if (req.method !== 'GET') return send(405, {});
      const week = url.searchParams.get('week');
      if (!validDay(week, 8) || weekOf(week) !== week) return send(400, {});
      if (body) {
        if (
          !validKey(body.key) ||
          !Number.isSafeInteger(body.score) ||
          body.score <= 0 ||
          body.score > 2000000 ||
          body.score % 50 !== 0
        )
          return send(400, {});
        db.prepare(
          'INSERT INTO scores VALUES (?,?,?) ON CONFLICT DO UPDATE SET score=max(score,excluded.score)'
        ).run(week, hash(week + body.key), body.score);
      }
      const rows = db
        .prepare(
          "SELECT 'Artist '||upper(substr(player,1,6)) AS alias,score FROM scores WHERE week=? ORDER BY score DESC,player LIMIT 10"
        )
        .all(week);
      send(200, rows);
    } catch (err) {
      send(err instanceof SyntaxError || err instanceof RangeError ? 400 : 500, {});
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4175);
  app(database()).listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Waxbook listening on port', port)
  );
}
