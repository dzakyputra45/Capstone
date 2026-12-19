// Memindahkan data dari laptop ke database online (Upstash Redis), atau mengunduh cadangannya.
//   npm run data:periksa   memeriksa saja, tidak mengirim apa pun
//   npm run data:kirim     mengirim; berhenti kalau database online sudah berisi data
//   npm run data:unduh     menyimpan cadangan data online ke server/data/
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logMessage } from './lib/security.js';
import { createStorage } from './repositories/storage.js';
import { coreOf, hydrateDb, PUBLIC_DEFAULT_PASSWORD, ROLE, verifyPassword } from './repositories/store.js';

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const LOCAL_FILE = process.env.DATA_FILE || path.join(DATA_DIR, 'db.json');

/** Data yang layak dikirim ke internet, beserta masalah yang harus dibereskan dulu. */
export function prepareForCloud(local) {
  const { chartHistory = [], auditLog = [], ...stored } = local;
  const db = hydrateDb(structuredClone(stored));
  const problems = [];

  const weak = db.users.filter((u) => verifyPassword(PUBLIC_DEFAULT_PASSWORD, u.passwordHash)).map((u) => u.username);
  if (weak.length > 0) {
    problems.push(`Akun ini masih memakai sandi bawaan yang tertulis di GitHub: ${weak.join(', ')}. Ganti dulu sandinya.`);
  }
  if (!db.users.some((u) => u.role === ROLE.OWNER && u.isActive)) problems.push('Tidak ada akun owner yang aktif.');

  const blank = hydrateDb(null);
  return {
    problems,
    core: coreOf({
      ...db,
      users: db.users.map(({ email: _email, ...user }) => user),
      invites: Object.fromEntries(Object.entries(db.invites).filter(([, inv]) => !inv.used)),
      sessions: {},
      failedLogins: {},
      live: blank.live,
      blower: { ...db.blower, fanOn: false, timerRunning: false },
      device: { ...db.device, requireDeviceKey: true, lastSeen: null },
    }),
    chart: chartHistory,
    audit: auditLog,
  };
}

async function main(action) {
  if (action === 'unduh') {
    const storage = await openCloud();
    const core = await storage.loadCore();
    if (!core) throw new Error('Database online masih kosong.');
    const file = path.join(DATA_DIR, `cadangan-online-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    const all = { ...core, chartHistory: await storage.loadChart(), auditLog: await storage.loadAudit() };
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(all, null, 2));
    console.log(`Cadangan disimpan: ${file}`);
    return;
  }

  if (!fs.existsSync(LOCAL_FILE)) throw new Error(`Data lokal tidak ditemukan: ${LOCAL_FILE}`);
  const { core, chart, audit, problems } = prepareForCloud(JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf-8')));

  console.log(`Akun      : ${core.users.map((u) => `${u.username} (${u.role}${u.isActive ? '' : ', nonaktif'})`).join(', ')}`);
  console.log(`Ambang    : nyala ${core.settings.upperThreshold}°C, mati ${core.settings.lowerThreshold}°C`);
  console.log(`Laporan   : ${Object.keys(core.dailyTelemetry).length} hari, grafik ${chart.length} titik, log ${audit.length} baris`);
  console.log(`Telegram  : ${core.telegram?.botToken ? `${core.telegram.recipients.length} penerima` : 'belum diatur'}`);
  console.log('Tidak ikut: perangkat yang sedang masuk, undangan terpakai, status alat');
  if (problems.length > 0) throw new Error(`Belum bisa dikirim:\n- ${problems.join('\n- ')}`);
  if (action !== 'kirim') {
    console.log('\nData siap dikirim. Jalankan: npm run data:kirim');
    return;
  }

  const storage = await openCloud();
  const release = await storage.lock();
  try {
    if (await storage.loadCore()) {
      throw new Error('Database online sudah berisi data, jadi tidak ditimpa. Kosongkan dulu lewat dasbor Upstash kalau memang ingin mengulang.');
    }
    await storage.importAll({ core, chart, audit });
    const check = await storage.loadCore();
    if (check?.users?.length !== core.users.length || (await storage.loadChart()).length !== chart.length) {
      throw new Error('Data yang terbaca kembali tidak lengkap. Kosongkan database online, lalu coba lagi.');
    }
  } finally {
    await release();
  }
  console.log('\nBerhasil dikirim dan sudah dibaca ulang. Data di laptop tidak diubah.');
}

async function openCloud() {
  const storage = await createStorage(LOCAL_FILE);
  if (storage.kind !== 'redis') {
    throw new Error('Alamat database online belum diisi. Salin .env.example menjadi .env.local, lalu isi dari Vercel.');
  }
  return storage;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).catch((err) => {
    console.error(`\n${logMessage(err)}`);
    process.exitCode = 1;
  });
}
