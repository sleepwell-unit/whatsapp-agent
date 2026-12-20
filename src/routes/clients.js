import { Router } from 'express';
import { supabase } from '../services/supabase.js';

const router = Router();
const categories = new Set(['Wedding','Prewedding','Engagement','Siraman','Wisuda','Maternity','Event']);
const clientStatuses = new Set(['deal','pitching']);
const progressFields = { album: 'album_progress', video: 'video_progress', cetakan: 'percetakan_progress' };
const progressOutputFields = { album: 'album_output', video: 'video_output', cetakan: 'percetakan_output' };
const progressOptions = {
  album: new Set(['belum dikerjakan','processing','approve client','revisi','sedang dicetak','done']),
  video: new Set(['belum dikerjakan','processing','approve client','revisi','done']),
  cetakan: new Set(['belum dikerjakan','processing','revisi','dicetak','done'])
};
const softFileFields = new Set([
  'wedding_softfile_foto','foto_group','wedding_softfile_video','prewedding_softfile_foto','prewedding_softfile_video',
  'engagement_softfile_foto','engagement_softfile_video','siraman_softfile_foto','siraman_softfile_video',
  'maternity_softfile_foto','maternity_softfile_video','produk_softfile_foto','produk_softfile_video',
  'wisuda_softfile_foto','wisuda_softfile_video','event_softfile_foto','event_softfile_video'
]);
function normalizeLink(value) {
  let link = String(value || '').trim();
  if (!link) throw new Error('Link wajib diisi.');
  if (link.length > 2000) throw new Error('Link maksimal 2000 karakter.');
  if (!/^https?:\/\//i.test(link)) link = `https://${link}`;
  let parsed;
  try { parsed = new URL(link); } catch { throw new Error('Format link tidak valid.'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Link harus menggunakan HTTP atau HTTPS.');
  return link;
}
function isAvailableLink(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}
async function fetchAlbumFiles() {
  let result = await supabase.from('data_data').select('no,wedding_softfile_foto,foto_group').limit(1000);
  if (result.error && /foto_group/i.test(result.error.message || '')) {
    result = await supabase.from('data_data').select('no,wedding_softfile_foto').limit(1000);
    if (!result.error) result.data = (result.data || []).map(row => ({ ...row, foto_group: null }));
  }
  return result;
}

router.get('/', async (_req, res, next) => {
  try {
    const [{ data: clients, error: clientsError }, { data: categoryRows, error: categoryError }] = await Promise.all([
      supabase.from('data_client').select('no,nama_cpp,nama_cpw,no_wa,rate_harga').order('no', { ascending: false }).limit(1000),
      supabase.from('data_category').select('*').limit(1000)
    ]);
    if (clientsError) throw clientsError;
    if (categoryError) throw categoryError;
    const categoriesByClient = new Map((categoryRows || []).map(row => [String(row.no), row]));
    const rows = (clients || []).map(client => ({
      ...client,
      data_category: categoriesByClient.get(String(client.no)) || null
    }));
    res.json({ clients: rows, syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.get('/invoice-payment', async (_req, res, next) => {
  try {
    const [{ data: invoices, error: invoiceError }, { data: clients, error: clientError }] = await Promise.all([
      supabase.from('data_invoice_payment').select('*').order('no', { ascending: false }).limit(5000),
      supabase.from('data_client').select('no,nama_cpp,nama_cpw,no_wa').order('no', { ascending: false }).limit(5000)
    ]);
    if (invoiceError) throw invoiceError;
    if (clientError) throw clientError;
    const clientsByNo = new Map((clients || []).map(client => [String(client.no), client]));
    const invoiceFields = [...new Set((invoices || []).flatMap(row => Object.keys(row).filter(field => field !== 'no')))];
    const fields = invoiceFields.length ? invoiceFields : ['package','created_date','first_payment','second_payment','pelunasan'];
    const invoicesByNo = new Map((invoices || []).map(row => [String(row.no), row]));
    const rows = (clients || []).map(client => ({
      no: client.no,
      ...Object.fromEntries(fields.map(field => [field, invoicesByNo.get(String(client.no))?.[field] ?? null])),
      client
    }));
    res.json({ rows, fields, syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.patch('/invoice-payment/:no', async (req, res, next) => {
  try {
    const no = Number(req.params.no);
    const updates = req.body?.fields && typeof req.body.fields === 'object' && !Array.isArray(req.body.fields)
      ? req.body.fields
      : { [req.body?.field]: req.body?.value };
    if (!Number.isSafeInteger(no) || no <= 0) return res.status(400).json({ error: 'Nomor client tidak valid.' });
    const entries = Object.entries(updates);
    if (!entries.length || entries.some(([field, value]) =>
      !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field) || field === 'no' || field === 'client' ||
      (value !== null && typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
    )) return res.status(400).json({ error: 'Kolom atau nilai invoice tidak valid.' });
    const { data: current, error: readError } = await supabase.from('data_invoice_payment').select('*').eq('no', no).maybeSingle();
    if (readError) throw readError;
    if (current && entries.some(([field]) => !Object.hasOwn(current, field))) return res.status(400).json({ error: 'Kolom invoice tidak tersedia.' });
    const query = current
      ? supabase.from('data_invoice_payment').update(updates).eq('no', no)
      : supabase.from('data_invoice_payment').upsert({ no, ...updates }, { onConflict: 'no' });
    const { data, error } = await query.select('*').single();
    if (error) throw error;
    res.json({ row: data });
  } catch (error) { next(error); }
});

router.get('/pitching', async (_req, res, next) => {
  try {
    const { data, error } = await supabase.from('conversations')
      .select('id,sender_name,phone_number,status,client_category,created_at,updated_at,last_message_body,last_message_timestamp')
      .eq('status', 'pitching').order('updated_at', { ascending: false }).limit(1000);
    if (error) throw error;
    res.json({ clients: data || [], syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.get('/album', async (_req, res, next) => {
  try {
    const [{ data: clients, error: clientsError }, { data: progressRows, error: progressError }] = await Promise.all([
      supabase.from('data_client').select('no,nama_cpp,nama_cpw,no_wa').order('no', { ascending: false }).limit(1000),
      supabase.from('data_progress').select('*').limit(1000)
    ]);
    if (clientsError) throw clientsError;
    if (progressError) throw progressError;
    const progressByClient = new Map((progressRows || []).map(row => [String(row.no), row]));
    const rows = (clients || []).map(client => {
      const progress = progressByClient.get(String(client.no)) || null;
      return {
        ...client,
        data_progress: progress ? {
          ...progress,
          album_done: progress.album_done === true || isAvailableLink(progress.album_output)
        } : null
      };
    });
    res.json({ clients: rows, syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.get('/soft-files', async (_req, res, next) => {
  try {
    const [{ data: clients, error: clientsError }, { data: fileRows, error: filesError }, { data: categoryRows, error: categoriesError }] = await Promise.all([
      supabase.from('data_client').select('no,nama_cpp,nama_cpw,no_wa').order('no', { ascending: false }).limit(1000),
      supabase.from('data_data').select('*').limit(1000),
      supabase.from('data_category').select('*').limit(1000)
    ]);
    if (clientsError) throw clientsError;
    if (filesError) throw filesError;
    if (categoriesError) throw categoriesError;
    const filesByClient = new Map((fileRows || []).map(row => [String(row.no), row]));
    const categoriesByClient = new Map((categoryRows || []).map(row => [String(row.no), row]));
    const rows = (clients || []).map(client => ({
      ...client,
      data_data: filesByClient.get(String(client.no)) || null,
      data_category: categoriesByClient.get(String(client.no)) || null
    }));
    res.json({ clients: rows, syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.patch('/soft-files/:no/link', async (req, res, next) => {
  try {
    const no = Number(req.params.no);
    const field = req.body?.field;
    if (!Number.isSafeInteger(no) || no <= 0) return res.status(400).json({ error: 'Nomor client tidak valid.' });
    if (!softFileFields.has(field)) return res.status(400).json({ error: 'Kolom soft file tidak valid.' });
    let value;
    try { value = normalizeLink(req.body?.value); }
    catch (error) { return res.status(400).json({ error: error.message }); }
    const { error } = await supabase.from('data_data')
      .upsert({ no, [field]: value }, { onConflict: 'no' });
    if (error) throw error;
    res.json({ no, field, value });
  } catch (error) { next(error); }
});

router.get('/progress/:type', async (req, res, next) => {
  try {
    const field = progressFields[req.params.type];
    const progressSelect = req.params.type === 'cetakan'
      ? 'no,percetakan_progress,percetakan_output,album_progress'
      : `no,${field},${progressOutputFields[req.params.type]}`;
    if (!field) return res.status(404).json({ error: 'Jenis progress tidak ditemukan.' });
    const [{ data: clients, error: clientsError }, { data: progressRows, error: progressError }, { data: fileRows, error: filesError }] = await Promise.all([
      supabase.from('data_client').select('no,nama_cpp,nama_cpw,no_wa').order('no', { ascending: false }).limit(1000),
      supabase.from('data_progress').select(progressSelect).limit(1000),
      req.params.type === 'album'
        ? fetchAlbumFiles()
        : supabase.from('data_data').select('no,wedding_softfile_foto').limit(1000)
    ]);
    if (clientsError) throw clientsError;
    if (progressError) throw progressError;
    if (req.params.type === 'album' && filesError) throw filesError;
    const progressByClient = new Map((progressRows || []).map(row => [String(row.no), row]));
    const filesByClient = new Map((fileRows || []).map(row => [String(row.no), row]));
    const rows = (clients || []).map(client => ({
      ...client,
      data_progress: progressByClient.get(String(client.no)) || null,
      ...(req.params.type === 'album' ? { data_data: filesByClient.get(String(client.no)) || null } : {})
    }));
    res.json({ clients: rows, syncedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

router.patch('/progress/:type/:no/output', async (req, res, next) => {
  try {
    const outputField = progressOutputFields[req.params.type];
    const no = Number(req.params.no);
    const value = req.body?.value;
    if (!outputField) return res.status(404).json({ error: 'Jenis progress tidak ditemukan.' });
    if (!Number.isSafeInteger(no) || no <= 0) return res.status(400).json({ error: 'Nomor client tidak valid.' });
    if (value !== null && typeof value !== 'string') return res.status(400).json({ error: 'Output harus berupa teks atau kosong.' });
    const { data, error } = await supabase.from('data_progress')
      .upsert({
        no,
        [outputField]: value,
        ...(req.params.type === 'album' ? { album_done: isAvailableLink(value) } : {})
      }, { onConflict: 'no' })
      .select(`no,${outputField}`).single();
    if (error) throw error;
    res.json({ progress: data });
  } catch (error) { next(error); }
});

router.patch('/progress/:type/:no/links', async (req, res, next) => {
  try {
    const type = req.params.type;
    const no = Number(req.params.no);
    const field = req.body?.field;
    let value = String(req.body?.value || '').trim();
    if (!progressOutputFields[type]) return res.status(404).json({ error: 'Jenis progress tidak ditemukan.' });
    if (!Number.isSafeInteger(no) || no <= 0) return res.status(400).json({ error: 'Nomor client tidak valid.' });
    if (field !== 'output' && !(type === 'album' && ['wedding_softfile_foto','foto_group'].includes(field))) {
      return res.status(400).json({ error: 'Kolom link tidak valid.' });
    }
    if (field === 'foto_group') {
      if (!value) return res.status(400).json({ error: 'Teks Foto Group wajib diisi.' });
      if (value.length > 20000) return res.status(400).json({ error: 'Teks Foto Group maksimal 20000 karakter.' });
    } else {
      try { value = normalizeLink(value); }
      catch (error) { return res.status(400).json({ error: error.message }); }
    }
    if (field === 'output') {
      const outputField = progressOutputFields[type];
      const { error } = await supabase.from('data_progress')
        .upsert({
          no,
          [outputField]: value,
          ...(type === 'album' ? { album_done: true } : {})
        }, { onConflict: 'no' });
      if (error) throw error;
    } else {
      const { error } = await supabase.from('data_data')
        .upsert({ no, [field]: value }, { onConflict: 'no' });
      if (error) {
        if (field === 'foto_group' && /foto_group/i.test(error.message || '')) {
          return res.status(409).json({ error: 'Kolom foto_group belum tersedia di Supabase. Jalankan migrasi database/migrations/20261217_add_foto_group.sql.' });
        }
        throw error;
      }
    }
    res.json({ no, field, value });
  } catch (error) { next(error); }
});

router.patch('/progress/:type/:no', async (req, res, next) => {
  try {
    const defaultField = progressFields[req.params.type];
    const field = req.body?.field || defaultField;
    const no = Number(req.params.no);
    const value = req.body?.value;
    if (!defaultField) return res.status(404).json({ error: 'Jenis progress tidak ditemukan.' });
    if (field !== defaultField && !(req.params.type === 'cetakan' && field === 'album_progress')) {
      return res.status(400).json({ error: 'Kolom progress tidak valid.' });
    }
    if (!Number.isSafeInteger(no) || no <= 0) return res.status(400).json({ error: 'Nomor client tidak valid.' });
    const options = field === 'album_progress' ? progressOptions.album : progressOptions[req.params.type];
    if (typeof value !== 'string' || !options.has(value)) return res.status(400).json({ error: 'Pilihan progress tidak valid.' });
    const { data, error } = await supabase.from('data_progress')
      .upsert({ no, [field]: value }, { onConflict: 'no' })
      .select(`no,${field}`).single();
    if (error) throw error;
    res.json({ progress: data });
  } catch (error) { next(error); }
});

router.patch('/:id/category', async (req, res, next) => {
  try {
    const category = req.body?.category || null;
    const status = req.body?.status || 'deal';
    if (!clientStatuses.has(status)) return res.status(400).json({ error: 'Status client tidak valid.' });
    if (category !== null && !categories.has(category)) return res.status(400).json({ error: 'Kategori client tidak valid.' });
    const { data, error } = await supabase.from('conversations')
      .update({ client_category: category })
      .eq('id', req.params.id).eq('status', status)
      .select('id,client_category').single();
    if (error) throw error;
    res.json({ client: data });
  } catch (error) { next(error); }
});

export default router;
