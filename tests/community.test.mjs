import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../server/db.mjs';
import { app } from '../server/serve.mjs';
import { getTodayKey, weekOf } from '../src/game/calendar.ts';

test('Weekly Rush is the only score service and keeps the best score per player', async (t) => {
  const db = database(':memory:');
  const server = app(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, origin = 'capacitor://localhost') =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(body),
    });
  const day = getTodayKey();
  const key = '1'.repeat(32);
  assert.equal(
    (await post('/events', { id: key, day, name: 'open', page: 0, mode: 'app', variant: 'direct' })).status,
    404
  );
  assert.deepEqual(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name),
    ['scores']
  );
  const rank = '/rush?week=' + weekOf(day);
  assert.equal((await post(rank, { key, score: 550 }, 'http://other.invalid')).status, 403);
  for (const score of [550, 1200, 250]) assert.ok((await post(rank, { key, score })).ok);
  assert.notEqual(db.prepare('SELECT player FROM scores').get().player, key);
  const list = await (await post(rank, { key: '2'.repeat(32), score: 1500 })).json();
  assert.deepEqual(
    list.map((r) => r.score),
    [1500, 1200]
  );
  assert.ok(!JSON.stringify(list).includes(key));
  assert.equal((await post(rank, { key, score: -100 })).status, 400);
  assert.equal((await fetch(base + '/waxbook.sqlite')).status, 404);
});
