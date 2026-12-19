// Log aktivitas untuk owner, dikirim per halaman.
import { ok } from '../lib/result.js';
import { loadAudit } from '../repositories/request-data.js';

const PAGE_DEFAULT = 50;
const PAGE_MAX = 100;

export async function getAuditPage({ page: rawPage, limit: rawLimit } = {}) {
  const limit = Math.min(PAGE_MAX, Math.max(1, parseInt(rawLimit, 10) || PAGE_DEFAULT));
  const page = Math.max(1, parseInt(rawPage, 10) || 1);
  const all = await loadAudit();
  const start = (page - 1) * limit;
  return ok({ logs: all.slice(start, start + limit), page, limit, total: all.length, hasMore: start + limit < all.length });
}
