// Kontrol blower dari web: mode, manual, timer, dan ambang suhu.
import { Router } from 'express';
import { send } from '../lib/result.js';
import { requireAuth } from '../middleware/auth.js';
import { executeCommand, getSettings } from '../services/blower.js';

const router = Router();

router.get('/settings', requireAuth, (_req, res) => send(res, getSettings()));
router.post('/command', requireAuth, (req, res) => {
  const body = req.body || {};
  send(res, executeCommand(body.action, body, req.auth.user, req.ip));
});

export default router;
