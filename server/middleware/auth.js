// Memastikan permintaan datang dari pengguna yang masuk, dengan peran yang diizinkan.
import { resolveSession } from '../services/auth.js';

function extractToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

export function requireAuth(req, res, next) {
  const resolved = resolveSession(extractToken(req));
  if (!resolved) {
    return res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk ulang.' });
  }
  req.auth = resolved;
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ error: 'Autentikasi diperlukan' });
    if (!allowedRoles.includes(req.auth.user.role)) {
      return res.status(403).json({ error: `Akses ditolak. Hanya untuk peran: ${allowedRoles.join(', ')}` });
    }
    next();
  };
}
