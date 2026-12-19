// Kelola pengguna (owner) dan undangan (tanpa login, memakai token undangan).
import { Router } from 'express';
import { send } from '../lib/result.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ROLE } from '../repositories/store.js';
import * as users from '../services/users.js';

const router = Router();
const ownerOnly = [requireAuth, requireRole(ROLE.OWNER)];

router.get('/users', ...ownerOnly, (_req, res) => send(res, users.listUsers()));
router.post('/users/invite', ...ownerOnly, (req, res) => send(res, users.createInvite(req.body, req.auth.user, req.ip)));
router.patch('/users/:id/toggle', ...ownerOnly, (req, res) => send(res, users.toggleActive(req.params.id, req.auth.user, req.ip)));
router.patch('/users/:id/role', ...ownerOnly, (req, res) => {
  send(res, users.changeRole(req.params.id, req.body?.role, req.auth.user, req.ip));
});
router.post('/users/:id/reset-password', ...ownerOnly, (req, res) => {
  send(res, users.createTempPassword(req.params.id, req.auth.user, req.ip));
});
router.delete('/users/:id', ...ownerOnly, (req, res) => send(res, users.deleteUser(req.params.id, req.auth.user, req.ip)));

router.get('/invites/:token', (req, res) => send(res, users.getInvite(req.params.token)));
router.post('/invites/:token/accept', (req, res) => send(res, users.acceptInvite(req.params.token, req.body, req.ip)));

export default router;
