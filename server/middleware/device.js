// Memastikan data sensor datang dari ESP32 yang memegang kunci perangkat.
import { isTrustedDevice } from '../services/devices.js';

export function requireDeviceKey(req, res, next) {
  if (!isTrustedDevice(req.headers['x-device-key'])) {
    return res.status(401).json({ error: 'Header x-device-key tidak valid atau tidak disertakan' });
  }
  next();
}
