// Dibaca terus-menerus oleh dashboard dan layar tamu, tanpa login dan tanpa menulis data.
import { Router } from 'express';
import { guardData, sendDataError } from '../middleware/data.js';
import { loadChart } from '../repositories/request-data.js';
import { getPublicState } from '../services/blower.js';

const router = Router();

router.get('/state', guardData({ write: false }), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getPublicState());
});

router.get('/chart', async (_req, res) => {
  try {
    const chartHistory = await loadChart();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ chartHistory });
  } catch (err) {
    sendDataError(res, err);
  }
});

export default router;
