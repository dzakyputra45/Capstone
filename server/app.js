// Menyusun aplikasi Express: pengaman, folder dasar, data per permintaan, route, dan file tampilan.
//
// Lapisan:
//   routes/        presentation   membaca permintaan HTTP dan mengirim jawaban
//   middleware/    presentation   login, peran, kunci alat, muat/simpan data
//   services/      business logic aturan aplikasi (blower, akun, pengguna, notifikasi, laporan)
//   domain/        business rules aturan murni tanpa data (timer, ambang, sensor, laporan, batas login)
//   repositories/  data access    penyimpanan file/Redis dan bentuk data
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { BASE_PATH, BODY_LIMIT, DIST_DIR, IS_VERCEL } from './config.js';
import { logMessage, SECURITY_HEADERS } from './lib/security.js';
import { guardData } from './middleware/data.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import blowerRoutes from './routes/blower.js';
import deviceRoutes from './routes/devices.js';
import reportRoutes from './routes/reports.js';
import statusRoutes from './routes/status.js';
import userRoutes from './routes/users.js';

const app = express();

// Di Vercel, alamat asli pengunjung ada di header X-Forwarded-For
app.set('trust proxy', IS_VERCEL);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set(SECURITY_HEADERS);
  next();
});

// Awalan folder (misalnya /anggria/) dibuang di sini, jadi semua route di bawah tetap ditulis dari "/"
if (BASE_PATH !== '/') {
  app.use((req, res, next) => {
    if (req.path === BASE_PATH.slice(0, -1)) return res.redirect(301, BASE_PATH);
    if (!req.url.startsWith(BASE_PATH)) return res.status(404).json({ error: 'Alamat tidak ditemukan' });
    req.url = req.url.slice(BASE_PATH.length - 1);
    next();
  });
}
app.use(express.json({ limit: BODY_LIMIT }));

// Hanya membaca, tanpa kunci penuh
app.use('/api', statusRoutes);
// Selain itu: data dimuat, diproses satu per satu, dan disimpan sebelum membalas
app.use('/api', guardData({ write: true }));
app.use('/api', authRoutes, userRoutes, deviceRoutes, blowerRoutes, reportRoutes, adminRoutes);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Alamat tidak ditemukan' });
});

// Hasil build tampilan (dist/), bila ada. Alamat yang bukan file dijawab dengan index.html (aplikasi satu halaman).
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Rincian kesalahan hanya untuk log server, bukan untuk pengunjung
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[Server]', logMessage(err));
  const message =
    status === 500 ? 'Terjadi kesalahan di server' : status === 413 ? 'Data yang dikirim terlalu besar' : 'Permintaan tidak valid';
  res.status(status).json({ error: message });
});

export default app;
