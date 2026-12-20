import { Router } from 'express';
import { getChatbotStatus, setChatbotEnabled } from '../services/chatbot.js';

const router = Router();
router.get('/status', async (_req, res, next) => {
  try { res.json(await getChatbotStatus()); } catch (error) { next(error); }
});
router.patch('/status', async (req, res, next) => {
  try {
    if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'Nilai enabled harus boolean.' });
    res.json(await setChatbotEnabled(req.body.enabled));
  } catch (error) { res.status(400).json({ error: error.message }); }
});
export default router;
