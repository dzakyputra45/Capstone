// Laporan suhu dan unduhan CSV.
import { Router } from 'express';
import { send } from '../lib/result.js';
import { requireAuth } from '../middleware/auth.js';
import * as reports from '../services/reports.js';

const router = Router();

router.get('/reports/daily', requireAuth, (req, res) => send(res, reports.getDaily(req.query)));
router.get('/reports/monthly', requireAuth, (req, res) => send(res, reports.getMonthly(req.query)));
router.get('/reports/export', requireAuth, (req, res) => {
  const { filename, content } = reports.exportCsv(req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(content);
});

export default router;
