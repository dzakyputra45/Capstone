import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFileStorage, createRedisStorage } from './storage.js';

// Redis tiruan dengan perintah yang sama seperti @upstash/redis
function fakeRedis() {
  const kv = new Map();
  const wrap = (v) => JSON.parse(JSON.stringify(v));
  return {
    kv,
    async get(k) { return kv.has(k) ? wrap(kv.get(k)) : null; },
    async set(k, v, o = {}) { if (o.nx && kv.has(k)) return null; kv.set(k, wrap(v)); return 'OK'; },
    async del(k) { return kv.delete(k) ? 1 : 0; },
    async eval(_s, [k], [token]) { if (kv.get(k) === token) { kv.delete(k); return 1; } return 0; },
    async rpush(k, ...v) { const l = kv.get(k) ?? []; l.push(...wrap(v)); kv.set(k, l); return l.length; },
    async lpush(k, ...v) { const l = kv.get(k) ?? []; for (const x of wrap(v)) l.unshift(x); kv.set(k, l); return l.length; },
    async ltrim(k, a, b) { const l = kv.get(k) ?? []; const n = l.length; const s = a < 0 ? Math.max(0, n + a) : a; const e = b < 0 ? n + b : b; kv.set(k, l.slice(s, e + 1)); return 'OK'; },
    async lrange(k, a, b) { const l = kv.get(k) ?? []; return wrap(l.slice(a, b < 0 ? l.length + b + 1 : b + 1)); },
  };
}

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aa-')), 'db.json');

for (const [name, make] of [
  ['file', () => createFileStorage(tmpFile())],
  ['redis', () => createRedisStorage(fakeRedis())],
]) {
  test(`${name}: data inti disimpan dan dibaca kembali, kosong di awal`, async () => {
    const s = make();
    assert.equal(await s.loadCore(), null);
    await s.saveCore({ users: [{ id: 'u-1' }], settings: { upperThreshold: 30 } });
    assert.deepEqual(await s.loadCore(), { users: [{ id: 'u-1' }], settings: { upperThreshold: 30 } });
  });

  test(`${name}: grafik dibatasi 1440 titik dan urut dari lama ke baru`, async () => {
    const s = make();
    for (let i = 0; i < 1445; i++) await s.pushChart({ ts: i, t: 28, h: 70, label: '00:00' });
    const chart = await s.loadChart();
    assert.equal(chart.length, 1440);
    assert.equal(chart[0].ts, 5);
    assert.equal(chart.at(-1).ts, 1444);
  });

  test(`${name}: log audit terbaru di depan dan dibatasi 500`, async () => {
    const s = make();
    await s.pushAudit([{ id: 'b' }, { id: 'a' }]);
    await s.pushAudit([{ id: 'c' }]);
    assert.deepEqual((await s.loadAudit()).map((e) => e.id), ['c', 'b', 'a']);
    await s.pushAudit(Array.from({ length: 600 }, (_, i) => ({ id: `x${i}` })));
    const log = await s.loadAudit();
    assert.equal(log.length, 500);
    assert.equal(log[0].id, 'x0');
  });

  test(`${name}: kunci membuat dua permintaan bergantian, tidak bersamaan`, async () => {
    const s = make();
    const order = [];
    const job = async (label) => {
      const release = await s.lock();
      order.push(`${label}-mulai`);
      await new Promise((r) => setTimeout(r, 30));
      order.push(`${label}-selesai`);
      await release();
    };
    await Promise.all([job('a'), job('b'), job('c')]);
    assert.deepEqual(order, ['a-mulai', 'a-selesai', 'b-mulai', 'b-selesai', 'c-mulai', 'c-selesai']);
  });
}

test('redis: kunci dari instance lain ditunggu, lalu gagal jelas bila terlalu lama', async () => {
  const redis = fakeRedis();
  const a = createRedisStorage(redis);
  const b = createRedisStorage(redis); // seolah instance lain di Vercel
  const release = await a.lock();
  await assert.rejects(b.lock({ waitMs: 150 }), { code: 'LOCK_TIMEOUT' });
  await release();
  await (await b.lock({ waitMs: 150 }))();
});

test('redis: pembacaan lokal tidak ikut menunggu kunci instance lain', async () => {
  const redis = fakeRedis();
  const a = createRedisStorage(redis);
  const b = createRedisStorage(redis);
  const release = await a.lock();
  await (await b.lock({ local: true, waitMs: 50 }))();
  await release();
});

test('redis: kunci yang sudah dipegang pihak lain tidak ikut terhapus saat melepas', async () => {
  const redis = fakeRedis();
  const a = createRedisStorage(redis);
  const release = await a.lock();
  redis.kv.set('aa:lock', 'milik-orang-lain');
  await release();
  assert.equal(redis.kv.get('aa:lock'), 'milik-orang-lain');
});

test('file: data tetap ada setelah storage dibuat ulang', async () => {
  const file = tmpFile();
  const s1 = createFileStorage(file);
  await s1.saveCore({ users: [1] });
  await s1.pushChart({ ts: 1 });
  const s2 = createFileStorage(file);
  assert.deepEqual(await s2.loadCore(), { users: [1] });
  assert.deepEqual(await s2.loadChart(), [{ ts: 1 }]);
});
