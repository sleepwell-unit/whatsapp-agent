import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import P from 'pino';
import QRCode from 'qrcode';
import fs from 'node:fs/promises';
import { Boom } from '@hapi/boom';
import { config } from '../config.js';
import { saveIncomingMessage, supabase } from './supabase.js';
import { replyToIncoming } from './chatbot.js';

const logger = P({ level: 'warn' });
const state = { status: 'disconnected', qrDataUrl: null, connectedNumber: null, lastError: null, lastUpdated: new Date().toISOString() };
let socket;
let starting = false;
let reconnectTimer;
let manuallyStopped = false;
let generation = 0;

function setState(values) { Object.assign(state, values, { lastUpdated: new Date().toISOString() }); }
function scheduleReconnect(delay) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    starting = false;
    void start();
  }, delay);
}
function extractText(message) {
  const content = message.message;
  return content?.conversation || content?.extendedTextMessage?.text || content?.imageMessage?.caption || content?.videoMessage?.caption || '';
}

async function start() {
  if (starting || manuallyStopped) return;
  starting = true;
  setState({ status: 'connecting', lastError: null });
  const currentGeneration = ++generation;
  try {
    const { state: authState, saveCreds } = await useMultiFileAuthState(config.authDir);
    const sock = makeWASocket({ auth: authState, logger, printQRInTerminal: false, browser: ['Lead Dashboard', 'Chrome', '1.0.0'] });
    socket = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (currentGeneration !== generation) return;
      if (connection || qr) console.info('Baileys connection update:', connection || 'QR received');
      if (qr) {
        try { setState({ status: 'waiting_qr', qrDataUrl: await QRCode.toDataURL(qr), connectedNumber: null }); }
        catch (error) { console.error('Failed to encode Baileys QR:', error); setState({ lastError: error.message }); }
      }
      if (connection === 'open') {
        setState({ status: 'connected', qrDataUrl: null, connectedNumber: sock.user?.id?.split(':')[0] || null, lastError: null });
        console.info('WhatsApp connected');
      } else if (connection === 'close') {
        socket = null;
        const disconnect = lastDisconnect?.error ? new Boom(lastDisconnect.error) : null;
        const statusCode = disconnect?.output?.statusCode;
        const reason = disconnect?.message || 'Koneksi WhatsApp terputus.';
        console.warn('Baileys connection closed:', reason, 'status:', statusCode ?? 'unknown');
        if (statusCode === DisconnectReason.loggedOut) {
          setState({ status: 'disconnected', qrDataUrl: null, connectedNumber: null, lastError: 'Sesi WhatsApp sudah logout. Reset sesi untuk menampilkan QR baru.' });
        } else {
          setState({ status: 'disconnected', qrDataUrl: null, connectedNumber: null, lastError: reason });
          if (!manuallyStopped) {
            scheduleReconnect(3000);
          }
        }
      }
    });
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        const jid = msg.key?.remoteJid || '';
        if (msg.key?.fromMe || jid === 'status@broadcast' || jid.endsWith('@g.us')) continue;
        let personalJid = jid.endsWith('@s.whatsapp.net') ? jid : msg.key?.remoteJidAlt?.endsWith('@s.whatsapp.net') ? msg.key.remoteJidAlt : null;
        if (!personalJid && jid.endsWith('@lid')) {
          try { personalJid = await sock.signalRepository?.lidMapping?.getPNForLID?.(jid); }
          catch (error) { logger.warn({ err: error }, 'Could not resolve incoming LID to phone number'); }
        }
        if (!personalJid?.endsWith('@s.whatsapp.net')) continue;
        const body = extractText(msg);
        if (!body.trim()) continue;
        const seconds = Number(msg.messageTimestamp);
        try {
          await saveIncomingMessage({
            senderName: msg.pushName || 'Unknown', phoneNumber: personalJid.replace('@s.whatsapp.net', ''), body,
            timestamp: new Date((Number.isFinite(seconds) ? seconds : Date.now() / 1000) * 1000),
            messageId: msg.key?.id || null
          });
        } catch (error) { logger.error({ err: error, jid }, 'Could not persist incoming message'); }
        try {
          await replyToIncoming({
            socket: sock, jid, phoneNumber: personalJid.replace('@s.whatsapp.net', ''),
            senderName: msg.pushName || 'Unknown', text: body, messageId: msg.key?.id || null
          });
        } catch (error) { console.error('Chatbot did not reply to incoming message:', error.message); }
      }
    });
  } catch (error) {
    console.error('Baileys startup failed:', error);
    setState({ status: 'disconnected', qrDataUrl: null, lastError: error.message || 'Gagal memulai koneksi Baileys.' });
    if (!manuallyStopped) {
      scheduleReconnect(5000);
    }
  } finally {
    if (currentGeneration === generation) starting = false;
  }
}

async function logout() {
  manuallyStopped = true;
  clearTimeout(reconnectTimer);
  generation++;
  const oldSocket = socket;
  socket = null;
  if (oldSocket) {
    try { await oldSocket.logout(); } catch (error) { logger.warn({ err: error }, 'Socket logout returned an error'); }
    try { oldSocket.end(undefined); } catch { /* socket may already be closed */ }
  }
  await fs.rm(config.authDir, { recursive: true, force: true });
  setState({ status: 'disconnected', qrDataUrl: null, connectedNumber: null, lastError: null });
  manuallyStopped = false;
  starting = false;
  void start();
}

async function sendChatMessage({ phoneNumber, text, senderName = 'Admin' }) {
  if (!socket || state.status !== 'connected') throw new Error('WhatsApp belum terhubung.');
  const normalizedPhone = String(phoneNumber || '').replace(/\D/g, '');
  const body = String(text || '').trim();
  if (!normalizedPhone || !body) throw new Error('Nomor dan pesan wajib diisi.');
  const { data: conversation, error: lookupError } = await supabase.from('conversations')
    .select('id').eq('phone_number', normalizedPhone).maybeSingle();
  if (lookupError) throw lookupError;
  if (!conversation) throw new Error('Percakapan tidak ditemukan.');
  const timestamp = new Date().toISOString();
  const result = await socket.sendMessage(`${normalizedPhone}@s.whatsapp.net`, { text: body });
  const { error: messageError } = await supabase.from('messages').upsert({
    conversation_id: conversation.id,
    whatsapp_message_id: result?.key?.id || null,
    sender_name: senderName || 'Admin',
    phone_number: normalizedPhone,
    message_body: body,
    is_pricelist_inquiry: false,
    message_timestamp: timestamp
  }, { onConflict: 'whatsapp_message_id', ignoreDuplicates: true });
  if (messageError) throw messageError;
  const { error: updateError } = await supabase.from('conversations').update({
    last_message_body: body,
    last_message_timestamp: timestamp,
    updated_at: timestamp
  }).eq('id', conversation.id);
  if (updateError) throw updateError;
  return { phone_number: normalizedPhone, sender_name: senderName || 'Admin', message_body: body, message_timestamp: timestamp };
}

export const whatsapp = { getStatus: () => ({ ...state }), logout, start, sendChatMessage };
