// Memuat data sebelum permintaan diproses dan menyimpannya sebelum jawaban dikirim.
import { logMessage } from '../lib/security.js';
import { getStorage, hydrate, persist } from '../repositories/request-data.js';
import { reconcileEsp } from '../services/blower.js';

export function sendDataError(res, err) {
  console.error('[Data]', logMessage(err));
  res.status(503).json({ error: err.expose ? err.message : 'Data sedang tidak bisa dibuka. Coba lagi sebentar.' });
}

/**
 * write = true: antre dengan kunci penuh dan simpan perubahan sebelum membalas.
 * write = false: hanya membaca, tidak menyimpan apa pun.
 */
export function guardData({ write }) {
  return async (_req, res, next) => {
    let storage;
    try {
      storage = await getStorage();
    } catch (err) {
      return sendDataError(res, err);
    }

    let release;
    try {
      release = await storage.lock({ local: !write });
    } catch (err) {
      return sendDataError(res, err);
    }

    try {
      await hydrate();
      if (write) reconcileEsp();
    } catch (err) {
      await release();
      return sendDataError(res, err);
    }

    let finishing = null;
    const finish = (save) =>
      (finishing ??= (async () => {
        try {
          if (write && save) await persist();
          return null;
        } catch (err) {
          console.error('[Data] Gagal menyimpan:', logMessage(err));
          return err;
        } finally {
          await release();
        }
      })());

    // Balasan baru dikirim setelah data tersimpan; kalau gagal, pengguna diberi tahu
    const end = res.end.bind(res);
    res.end = (...args) => {
      finish(res.statusCode < 500).then((err) => {
        if (err) {
          res.statusCode = 500;
          res.removeHeader('Content-Length');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          end(JSON.stringify({ error: 'Gagal menyimpan data. Coba lagi.' }));
        } else {
          end(...args);
        }
      });
      return res;
    };
    res.on('close', () => finish(false));
    next();
  };
}
