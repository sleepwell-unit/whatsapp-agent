import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export const COOKIE_NAME = 'dashboard_token';

export function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      req.user = jwt.verify(token, config.jwtSecret, { issuer: 'whatsapp-dashboard' });
      return next();
    } catch { /* invalid or expired cookie */ }
  }
  if (req.path.startsWith('/api/') || req.path.startsWith('/webhook/')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return res.redirect('/login');
}
