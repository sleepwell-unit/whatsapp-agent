import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

export async function seedAdmin() {
  const { count, error } = await supabase.from('users').select('id', { count: 'exact', head: true });
  if (error) throw new Error(`Unable to check admin users: ${error.message}`);
  if (count > 0) return;
  const password_hash = await bcrypt.hash(config.adminPassword, 12);
  const { error: insertError } = await supabase.from('users').insert({
    username: config.adminUsername, email: config.adminEmail.toLowerCase(), password_hash,
    full_name: 'Administrator'
  });
  if (insertError && insertError.code !== '23505') throw new Error(`Unable to seed admin: ${insertError.message}`);
  console.info('Initial admin account seeded.');
}

const inquiryPattern = /\b(pricelist|price\s*list|harga|paket|rate\s*card|biaya)\b/i;
const questionPattern = /[?？]|\b(apa|apakah|berapa|bagaimana|gimana|kapan|siapa|dimana|di mana|kenapa|mengapa|bisa|boleh|ada|minta|tolong|mohon|info|informasi|kirim|detail)\b/i;
export const isPricelistInquiry = (body) => inquiryPattern.test(body || '');

export async function saveIncomingMessage(message) {
  const phone = message.phoneNumber;
  const detected = isPricelistInquiry(message.body);
  const timestamp = new Date(message.timestamp).toISOString();
  const { data: existing, error: lookupError } = await supabase.from('conversations')
    .select('id,status,is_pricelist_inquiry').eq('phone_number', phone).maybeSingle();
  if (lookupError) throw lookupError;

  let conversation;
  if (!existing) {
    const { data, error } = await supabase.from('conversations').insert({
      phone_number: phone, sender_name: message.senderName || 'Unknown', status: detected ? 'pricelist' : 'new',
      is_pricelist_inquiry: detected, last_message_body: message.body,
      last_message_timestamp: timestamp, updated_at: new Date().toISOString()
    }).select('id').single();
    if (error) throw error;
    conversation = data;
  } else {
    const update = {
      sender_name: message.senderName || 'Unknown', last_message_body: message.body,
      last_message_timestamp: timestamp, updated_at: new Date().toISOString(),
      is_pricelist_inquiry: existing.is_pricelist_inquiry || detected
    };
    if (detected && existing.status === 'new') update.status = 'pricelist';
    const { data, error } = await supabase.from('conversations').update(update).eq('id', existing.id).select('id').single();
    if (error) throw error;
    conversation = data;
  }

  const { error: messageError } = await supabase.from('messages').upsert({
    conversation_id: conversation.id, whatsapp_message_id: message.messageId || null,
    sender_name: message.senderName || 'Unknown', phone_number: phone, message_body: message.body,
    is_pricelist_inquiry: detected, message_timestamp: timestamp
  }, { onConflict: 'whatsapp_message_id', ignoreDuplicates: true });
  if (messageError) throw messageError;

  if (questionPattern.test(message.body || '')) {
    const { data: recentMessages, error: questionLookupError } = await supabase.from('messages')
      .select('message_body,sender_name').eq('conversation_id', conversation.id)
      .neq('sender_name', 'Chatbot').order('message_timestamp', { ascending: false }).limit(1000);
    if (questionLookupError) throw questionLookupError;
    const questionCount = (recentMessages || []).reduce((count, row) => count + (questionPattern.test(row.message_body || '') ? 1 : 0), 0);
    if (questionCount > 2) {
      const { data: current, error: statusLookupError } = await supabase.from('conversations')
        .select('status').eq('id', conversation.id).maybeSingle();
      if (statusLookupError) throw statusLookupError;
      if (current && ['new', 'pricelist'].includes(current.status)) {
        const { error: statusUpdateError } = await supabase.from('conversations')
          .update({ status: 'ongoing', updated_at: new Date().toISOString() }).eq('id', conversation.id);
        if (statusUpdateError) throw statusUpdateError;
      }
    }
  }
}
