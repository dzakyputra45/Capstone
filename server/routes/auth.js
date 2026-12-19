// Login, sesi, akun sendiri, dan lupa sandi.
import { Router } from 'express';
import { isServerComputer } from '../domain/account.js';
import { send } from '../lib/result.js';
import { requireAuth } from '../middleware/auth.js';
import * as auth from '../services/auth.js';

const router = Router();

router.post('/auth/login', (req, res) => {
  send(res, auth.login(req.body, { ip: req.ip, userAgent: req.headers['user-agent'] }));
});
router.get('/auth/me', requireAuth, (req, res) => send(res, auth.currentSession(req.auth)));
router.post('/auth/logout', requireAuth, (req, res) => send(res, auth.logout(req.auth, req.ip)));
router.post('/auth/change-password', requireAuth, (req, res) => send(res, auth.changePassword(req.auth, req.body, req.ip)));
router.post('/auth/change-username', requireAuth, (req, res) => send(res, auth.changeUsername(req.auth, req.body, req.ip)));
router.post('/auth/photo', requireAuth, (req, res) => send(res, auth.changePhoto(req.auth, req.body?.photo ?? null, req.ip)));
router.post('/auth/revoke-others', requireAuth, (req, res) => send(res, auth.revokeOtherSessions(req.auth, req.ip)));

router.get('/auth/reset-password', (req, res) => send(res, auth.resetPasswordInfo(isServerComputer(req))));
router.post('/auth/reset-password', (req, res) => {
  send(res, auth.resetPassword(req.body, { fromServerComputer: isServerComputer(req), ip: req.ip }));
});

export default router;
