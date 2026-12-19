// Alat ESP32: kunci rahasia dan statusnya, untuk owner.
import crypto from 'node:crypto';
import { IS_VERCEL } from '../config.js';
import { fail, ok } from '../lib/result.js';
import { secretsMatch } from '../lib/security.js';
import { appendAudit } from '../repositories/store.js';
import { db, markDirty, state } from '../repositories/request-data.js';

/** Di internet kunci selalu wajib, apa pun pengaturan yang tersimpan. */
export function deviceKeyRequired() {
  return IS_VERCEL || Boolean(db.device.requireDeviceKey);
}

/** Benar bila permintaan boleh dianggap datang dari ESP32 milik greenhouse ini. */
export function isTrustedDevice(deviceKey) {
  return !deviceKeyRequired() || secretsMatch(deviceKey, db.device.deviceKey);
}

export function getDevice() {
  return ok({
    device: {
      ...db.device,
      requireDeviceKey: deviceKeyRequired(),
      espOnline: state.espOnline,
      sensorOk: state.sensorOk,
      lastSeen: state.lastDataTimestamp ? new Date(state.lastDataTimestamp).toISOString() : db.device.lastSeen,
    },
  });
}

export function rotateKey(actor, ip) {
  db.device.deviceKey = 'sec_esp32_' + crypto.randomBytes(16).toString('hex');
  appendAudit(db, actor.username, 'ROTATE_DEVICE_KEY', 'Kunci rahasia ESP32 diputar', ip);
  markDirty();
  return ok({ ok: true, deviceKey: db.device.deviceKey });
}

export function setKeyRequired(requireDeviceKey, actor, ip) {
  if (IS_VERCEL && !requireDeviceKey) return fail(400, 'Di internet, kunci perangkat selalu wajib');
  db.device.requireDeviceKey = Boolean(requireDeviceKey);
  appendAudit(
    db,
    actor.username,
    'DEVICE_SECURITY_UPDATE',
    `Validasi x-device-key ESP32 diubah ke ${db.device.requireDeviceKey ? 'WAJIB' : 'OPSIONAL'}`,
    ip
  );
  markDirty();
  return ok({ ok: true, requireDeviceKey: db.device.requireDeviceKey });
}
