import { Router } from 'express';
import { supabase } from '../services/supabase.js';

const router = Router();
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
const allIndicatorsGreen = row => ['album_progress', 'percetakan_progress', 'video_progress']
  .every(field => String(row?.[field] || '').trim().toLowerCase() === 'done');
const questionTopics = [
  { name: 'Pricelist', pattern: /harga|price|pricelist|biaya|tarif|paket/i },
  { name: 'Layanan', pattern: /layanan|jasa|wedding|prewedding|engagement|siraman|wisuda|maternity|event/i },
  { name: 'Jadwal', pattern: /jadwal|tanggal|kapan|booking|reservasi|available|tersedia/i },
  { name: 'Lokasi', pattern: /lokasi|alamat|studio|dimana|di mana|tempat/i },
  { name: 'Output', pattern: /album|foto|video|cetak|soft.?file|hasil|edit/i },
  { name: 'Pembayaran', pattern: /bayar|pembayaran|dp|down payment|transfer|pelunasan/i },
  { name: 'Lainnya', pattern: /.*/ }
];
const monthKey = date => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
const monthLabel = key => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' });

router.get('/summary', async (_req, res, next) => {
  try {
    const queries = [
      supabase.from('conversations').select('id', { count: 'exact', head: true }).gte('created_at', startOfDay()),
      supabase.from('conversations').select('id', { count: 'exact', head: true }).eq('status', 'ongoing'),
      supabase.from('conversations').select('id', { count: 'exact', head: true }).eq('status', 'pitching'),
      supabase.from('messages').select('id', { count: 'exact', head: true }).eq('is_pricelist_inquiry', true)
    ];
    const [results, { data: progressRows, error: progressError }] = await Promise.all([
      Promise.all(queries),
      supabase.from('data_progress').select('no,album_progress,percetakan_progress,video_progress').limit(5000)
    ]);
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    if (progressError) throw progressError;
    const progressByNo = new Map((progressRows || []).map(row => [String(row.no), row]));
    const completed = (progressRows || []).filter(allIndicatorsGreen).length;
    const dealsThisMonth = (progressRows || []).filter(row => !allIndicatorsGreen(row)).length;
    const keys = ['newToday', 'ongoing', 'pitching', 'pricelistInquiries'];
    const metrics = Object.fromEntries(keys.map((key, index) => [key, results[index].count || 0]));
    metrics.dealsThisMonth = dealsThisMonth;
    metrics.completed = completed;
    const now = new Date();
    const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const monthKeys = Array.from({ length: 12 }, (_, index) => monthKey(new Date(Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + index, 1))));
    const { data: questionMessages, error: questionError } = await supabase.from('messages')
      .select('message_body,message_timestamp,sender_name')
      .gte('message_timestamp', firstMonth.toISOString()).neq('sender_name', 'Chatbot').neq('sender_name', 'Admin')
      .order('message_timestamp', { ascending: true }).limit(10000);
    if (questionError) throw questionError;
    const topicCounts = Object.fromEntries(questionTopics.map(topic => [topic.name, Object.fromEntries(monthKeys.map(key => [key, 0]))]));
    for (const message of questionMessages || []) {
      const text = String(message.message_body || '');
      const key = monthKey(new Date(message.message_timestamp));
      if (!monthKeys.includes(key) || !text.trim()) continue;
      const topic = questionTopics.find(item => item.name !== 'Lainnya' && item.pattern.test(text)) || questionTopics.at(-1);
      if (topic) topicCounts[topic.name][key] += 1;
    }
    const questionTrend = { labels: monthKeys.map(monthLabel), datasets: questionTopics.map(topic => ({ label: topic.name, data: monthKeys.map(key => topicCounts[topic.name][key]) })) };
    const { data: recent, error } = await supabase.from('conversations').select('id,phone_number,sender_name,status,is_pricelist_inquiry,last_message_body,last_message_timestamp')
      .order('last_message_timestamp', { ascending: false }).limit(8);
    if (error) throw error;
    res.json({ metrics, questionTrend, recent: recent || [] });
  } catch (error) { next(error); }
});

export default router;

