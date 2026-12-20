import { Router } from 'express';
import { saveIncomingMessage } from '../services/supabase.js';

const router = Router();
router.post('/whatsapp', async (req, res, next) => {
  try {
    const { senderName, phoneNumber, body, timestamp, messageId } = req.body || {};
    if (!phoneNumber || typeof body !== 'string' || !body.trim() || !timestamp || Number.isNaN(Date.parse(timestamp))) {
      return res.status(400).json({ error: 'Payload pesan tidak valid.' });
    }
    await saveIncomingMessage({ senderName, phoneNumber: String(phoneNumber), body, timestamp, messageId });
    res.status(202).json({ ok: true });
  } catch (error) { next(error); }
});
export default router;
