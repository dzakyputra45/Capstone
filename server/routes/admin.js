// Fitur khusus owner: log aktivitas dan notifikasi Telegram. Juga pengecekan terjadwal dari Vercel.
import { Router } from 'express';
import { CRON_SECRET } from '../config.js';
import { send } from '../lib/result.js';
import { secretsMatch } from '../lib/security.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ROLE } from '../repositories/store.js';
import { getAuditPage } from '../services/audit.js';
import { isEspOnline } from '../services/blower.js';
import * as notifications from '../services/notifications.js';

const router = Router();
const ownerOnly = [requireAuth, requireRole(ROLE.OWNER)];

router.get('/audit', ...ownerOnly, async (req, res) => send(res, await getAuditPage(req.query)));

router.get('/telegram', ...ownerOnly, (_req, res) => res.json(notifications.getPublicConfig()));
router.post('/telegram', ...ownerOnly, async (req, res) => send(res, await notifications.updateConfig(req.body, req.auth.user, req.ip)));
router.get('/telegram/verify', ...ownerOnly, async (_req, res) => send(res, await notifications.verifyBot()));
router.post('/telegram/test', ...ownerOnly, async (_req, res) => send(res, await notifications.sendTestMessage()));

// Dipanggil terjadwal oleh Vercel (lihat vercel.json) agar alat yang offline tetap dilaporkan
// walau tidak ada yang membuka dashboard. Pengecekannya sendiri terjadi di guardData.
router.get('/cron/check-esp', (req, res) => {
  if (!CRON_SECRET || !secretsMatch(req.headers.authorization, `Bearer ${CRON_SECRET}`)) {
    return res.status(401).json({ error: 'Tidak diizinkan' });
  }
  res.json({ ok: true, espOnline: isEspOnline() });
});

export default router;
