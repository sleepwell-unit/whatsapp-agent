import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { supabase } from '../services/supabase.js';
import { config } from '../config.js';
import { COOKIE_NAME, requireAuth } from '../middleware/auth.js';

const router = Router();
const cookieOptions = () => ({ httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: '/', maxAge: 8 * 60 * 60 * 1000 });

router.post('/login', async (req, res, next) => {
  try {
    const { login, password } = req.body || {};
    if (typeof login !== 'string' || typeof password !== 'string' || !login.trim() || !password) {
      return res.status(400).json({ error: 'Username/email dan password wajib diisi.' });
    }
    const value = login.trim();
    const field = value.includes('@') ? 'email' : 'username';
    const { data: user, error } = await supabase.from('users').select('id,username,email,full_name,password_hash').eq(field, value.toLowerCase()).maybeSingle();
    if (error) throw error;
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Kredensial tidak valid.' });
    const token = jwt.sign({ sub: user.id, username: user.username, fullName: user.full_name }, config.jwtSecret, { expiresIn: '8h', issuer: 'whatsapp-dashboard' });
    res.cookie(COOKIE_NAME, token, cookieOptions());
    res.json({ ok: true, redirect: '/' });
  } catch (error) { next(error); }
});

router.post('/password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if ([currentPassword, newPassword, confirmPassword].some(value => typeof value !== 'string' || !value)) {
      return res.status(400).json({ error: 'Semua kolom password wajib diisi.' });
    }
    if (newPassword.length < 8) return res.status(400).json({ error: 'Password baru minimal 8 karakter.' });
    if (newPassword !== confirmPassword) return res.status(400).json({ error: 'Konfirmasi password baru tidak cocok.' });
    if (currentPassword === newPassword) return res.status(400).json({ error: 'Password baru harus berbeda dari password saat ini.' });

    const { data: user, error: userError } = await supabase.from('users').select('id,password_hash').eq('id', req.user.sub).maybeSingle();
    if (userError) throw userError;
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(401).json({ error: 'Password saat ini tidak benar.' });
    }
    const password_hash = await bcrypt.hash(newPassword, 12);
    const { error: updateError } = await supabase.from('users').update({ password_hash }).eq('id', user.id);
    if (updateError) throw updateError;
    res.json({ ok: true, message: 'Password berhasil diperbarui.' });
  } catch (error) { next(error); }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: '/' });
  res.json({ ok: true, redirect: '/login' });
});

export default router;
