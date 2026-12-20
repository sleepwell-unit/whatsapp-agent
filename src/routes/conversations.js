import { Router } from 'express';
import { supabase } from '../services/supabase.js';
import { isChatbotEnabledForPhone, setChatbotEnabledForPhone } from '../services/chatbot.js';
import { whatsapp } from '../services/baileys.js';

const router = Router();
const allowedStatuses = new Set(['new', 'ongoing', 'pitching', 'pricelist', 'booked', 'deal', 'completed']);

router.get('/chats', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const { data, error } = await supabase.from('messages')
      .select('id,conversation_id,sender_name,phone_number,message_body,is_pricelist_inquiry,message_timestamp,conversations!inner(status,sender_name)')
      .order('message_timestamp', { ascending: false }).limit(5000);
    if (error) throw error;
    const latestByConversation = new Map();
    for (const message of data || []) {
      if (latestByConversation.has(message.conversation_id)) continue;
      const conversation = Array.isArray(message.conversations) ? message.conversations[0] : message.conversations;
      latestByConversation.set(message.conversation_id, {
        id: message.conversation_id,
        phone_number: message.phone_number,
        sender_name: message.sender_name === 'Chatbot' ? conversation?.sender_name || message.phone_number : message.sender_name,
        status: conversation?.status || 'new',
        is_pricelist_inquiry: message.is_pricelist_inquiry,
        last_message_body: message.message_body,
        last_message_timestamp: message.message_timestamp,
        chatbot_enabled: isChatbotEnabledForPhone(message.phone_number)
      });
    }
    const conversations = [...latestByConversation.values()];
    const normalizedSearch = search.toLowerCase();
    const filtered = normalizedSearch ? conversations.filter((conversation) =>
      `${conversation.sender_name || ''} ${conversation.phone_number || ''} ${conversation.last_message_body || ''}`.toLowerCase().includes(normalizedSearch)
    ) : conversations;
    res.json({ conversations: filtered.slice(0, 500), syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.get('/conversations/:id/messages', async (req, res, next) => {
  try {
    const { data, error } = await supabase.from('messages')
      .select('id,conversation_id,sender_name,phone_number,message_body,is_pricelist_inquiry,message_timestamp')
      .eq('conversation_id', req.params.id).order('message_timestamp', { ascending: true }).limit(1000);
    if (error) throw error;
    res.json({ messages: data || [] });
  } catch (error) { next(error); }
});

router.get('/conversations/phone/:phone/messages', async (req, res, next) => {
  try {
    let phone = String(req.params.phone || '').replace(/\D/g, '');
    if (phone.startsWith('0')) phone = '62' + phone.slice(1);
    const { data: conversation, error: conversationError } = await supabase.from('conversations')
      .select('id,sender_name,phone_number').eq('phone_number', phone).maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return res.status(404).json({ error: 'Riwayat percakapan tidak ditemukan.' });
    const { data, error } = await supabase.from('messages')
      .select('id,conversation_id,sender_name,phone_number,message_body,is_pricelist_inquiry,message_timestamp')
      .eq('conversation_id', conversation.id).order('message_timestamp', { ascending: true }).limit(1000);
    if (error) throw error;
    res.json({ conversation, messages: data || [] });
  } catch (error) { next(error); }
});

router.post('/conversations/:id/messages', async (req, res, next) => {
  try {
    const text = String(req.body?.message || '').trim();
    if (!text) return res.status(400).json({ error: 'Isi pesan tidak boleh kosong.' });
    if (text.length > 4000) return res.status(400).json({ error: 'Pesan maksimal 4000 karakter.' });
    const { data: conversation, error } = await supabase.from('conversations')
      .select('phone_number').eq('id', req.params.id).maybeSingle();
    if (error) throw error;
    if (!conversation) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    const message = await whatsapp.sendChatMessage({
      phoneNumber: conversation.phone_number,
      text,
      senderName: req.user?.full_name || 'Admin'
    });
    res.status(201).json({ message });
  } catch (error) { next(error); }
});

router.patch('/conversations/:id/chatbot', async (req, res, next) => {
  try {
    const { enabled } = req.body || {};
    if (typeof enabled !== 'boolean') return res.status(400).json({ error: 'Nilai enabled harus boolean.' });
    const phoneNumber = String(req.params.id || '').trim();
    if (!phoneNumber) return res.status(400).json({ error: 'Nomor chat tidak valid.' });
    const chatbot_enabled = await setChatbotEnabledForPhone(phoneNumber, enabled);
    res.json({ conversation: { phone_number: phoneNumber, chatbot_enabled } });
  } catch (error) { next(error); }
});

router.patch('/conversations/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!allowedStatuses.has(status)) return res.status(400).json({ error: 'Status tidak valid.' });
    const { data, error } = await supabase.from('conversations').update({ status, updated_at: new Date().toISOString() })
      .eq('id', req.params.id).select('id,status').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Percakapan tidak ditemukan.' });
    res.json({ conversation: data });
  } catch (error) { next(error); }
});

export default router;
