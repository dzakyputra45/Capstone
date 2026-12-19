// Penyimpanan data. Lokal: satu file JSON. Di Vercel: Redis dari Marketplace (Upstash),
// karena fungsi Vercel tidak bisa menulis file dan tidak menyala terus.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { publicError } from '../lib/security.js';

const CHART_MAX = 1440; // 24 jam, 1 titik per menit
const AUDIT_MAX = 500;
const LOCK_KEY = 'aa:lock';
const LOCK_TTL_MS = 10_000;
const RELEASE_SCRIPT = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// Antrean dalam satu proses: permintaan satu per satu
function createMutex() {
  let tail = Promise.resolve();
  return () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const previous = tail;
    tail = previous.then(() => gate);
    return previous.then(() => release);
  };
}

export function createFileStorage(filePath) {
  let cache = null;
  const mutex = createMutex();

  const read = () => {
    if (cache) return cache;
    try {
      cache = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch {
      cache = {};
    }
    return cache;
  };

  const write = () => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf-8');
    fs.renameSync(tmp, filePath);
  };

  return {
    kind: 'file',
    lock: async () => mutex(),
    async loadCore() {
      const { chartHistory: _c, auditLog: _a, ...core } = read();
      return Object.keys(core).length ? clone(core) : null;
    },
    async saveCore(core) {
      const { chartHistory = [], auditLog = [] } = read();
      cache = { ...clone(core), chartHistory, auditLog };
      write();
    },
    async loadChart() {
      return clone(read().chartHistory ?? []);
    },
    async pushChart(point) {
      const data = read();
      data.chartHistory = [...(data.chartHistory ?? []), clone(point)].slice(-CHART_MAX);
      write();
    },
    async loadAudit() {
      return clone(read().auditLog ?? []);
    },
    async pushAudit(entries) {
      const data = read();
      data.auditLog = [...clone(entries), ...(data.auditLog ?? [])].slice(0, AUDIT_MAX);
      write();
    },
  };
}

export function createRedisStorage(redis) {
  const mutex = createMutex();

  return {
    kind: 'redis',
    // Kunci dua lapis: antrean dalam instance, lalu kunci Redis untuk instance lain
    async lock({ waitMs = 6000, local = false } = {}) {
      const releaseLocal = await mutex();
      // Pembacaan cukup antre di instance ini; hanya penulisan yang perlu kunci Redis
      if (local) return async () => releaseLocal();
      const token = crypto.randomBytes(12).toString('hex');
      const deadline = Date.now() + waitMs;
      try {
        while (!(await redis.set(LOCK_KEY, token, { nx: true, px: LOCK_TTL_MS }))) {
          if (Date.now() >= deadline) {
            throw publicError('Server sedang sibuk, coba lagi sebentar', 'LOCK_TIMEOUT');
          }
          await sleep(40 + Math.random() * 40);
        }
      } catch (err) {
        releaseLocal();
        throw err;
      }
      return async () => {
        try {
          await redis.eval(RELEASE_SCRIPT, [LOCK_KEY], [token]);
        } finally {
          releaseLocal();
        }
      };
    },
    async loadCore() {
      const raw = await redis.get('aa:core');
      if (raw == null) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    },
    async saveCore(core) {
      await redis.set('aa:core', core);
    },
    async loadChart() {
      return (await redis.lrange('aa:chart', 0, -1)).map((p) => (typeof p === 'string' ? JSON.parse(p) : p));
    },
    async pushChart(point) {
      await redis.rpush('aa:chart', point);
      await redis.ltrim('aa:chart', -CHART_MAX, -1);
    },
    async loadAudit() {
      return (await redis.lrange('aa:audit', 0, AUDIT_MAX - 1)).map((e) => (typeof e === 'string' ? JSON.parse(e) : e));
    },
    /** Mengisi database yang masih kosong sekaligus. audit: terbaru di depan. */
    async importAll({ core, chart, audit }) {
      await redis.del('aa:chart', 'aa:audit');
      for (let i = 0; i < chart.length; i += 200) await redis.rpush('aa:chart', ...chart.slice(i, i + 200));
      for (let i = 0; i < audit.length; i += 200) await redis.rpush('aa:audit', ...audit.slice(i, i + 200));
      await redis.set('aa:core', core); // terakhir: tanda bahwa isinya lengkap
    },
    async pushAudit(entries) {
      if (entries.length === 0) return;
      await redis.lpush('aa:audit', ...[...entries].reverse());
      await redis.ltrim('aa:audit', 0, AUDIT_MAX - 1);
    },
  };
}

function redisEnv() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

export async function createStorage(filePath) {
  const env = redisEnv();
  if (env) {
    const { Redis } = await import('@upstash/redis');
    return createRedisStorage(new Redis(env));
  }
  if (process.env.VERCEL) {
    throw publicError(
      'Database belum dihubungkan. Di Vercel, buka Storage lalu sambungkan Upstash Redis ke proyek ini, kemudian deploy ulang.'
    );
  }
  return createFileStorage(filePath);
}
