import { Router } from 'express';
import { whatsapp } from '../services/baileys.js';

const router = Router();
router.get('/status', (_req, res) => res.json(whatsapp.getStatus()));
router.post('/logout', async (_req, res, next) => {
  try { await whatsapp.logout(); res.json({ ok: true }); } catch (error) { next(error); }
});
export default router;
