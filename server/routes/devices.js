// ESP32: data sensor dan tanda hidup (dengan kunci perangkat), serta pengaturan alat untuk owner.
import { Router } from 'express';
import { send } from '../lib/result.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireDeviceKey } from '../middleware/device.js';
import { ROLE } from '../repositories/store.js';
import { recordHeartbeat, recordTelemetry } from '../services/blower.js';
import * as devices from '../services/devices.js';

const router = Router();
const ownerOnly = [requireAuth, requireRole(ROLE.OWNER)];

router.post('/telemetry', requireDeviceKey, (req, res) => send(res, recordTelemetry(req.body || {})));
router.post('/heartbeat', requireDeviceKey, (_req, res) => send(res, recordHeartbeat()));

router.get('/devices', ...ownerOnly, (_req, res) => send(res, devices.getDevice()));
router.post('/devices/rotate-key', ...ownerOnly, (req, res) => send(res, devices.rotateKey(req.auth.user, req.ip)));
router.patch('/devices/security', ...ownerOnly, (req, res) => {
  send(res, devices.setKeyRequired(req.body?.requireDeviceKey, req.auth.user, req.ip));
});

export default router;
