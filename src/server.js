import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { seedAdmin, supabase } from './services/supabase.js';
import { whatsapp } from './services/baileys.js';
import { requireAuth } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import conversationRoutes from './routes/conversations.js';
import whatsappRoutes from './routes/whatsapp.js';
import webhookRoutes from './routes/webhook.js';
import chatbotRoutes from './routes/chatbot.js';
import { initializeChatbot } from './services/chatbot.js';
import clientsRoutes from './routes/clients.js';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
function clientSlug(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}
if (config.trustProxy) app.set('trust proxy', config.trustProxy);
app.set('view engine', 'ejs');
app.set('views', path.join(dirname, 'views'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use('/assets', express.static(path.join(dirname, 'public')));

app.get('/health', (_req, res) => res.status(200).send('ok'));
app.get('/login', (req, res) => res.render('login'));
app.use('/api/auth', authRoutes);
app.get('/clients/template/:slug', async (req, res, next) => {
  try {
    const requestedSlug = clientSlug(req.params.slug);
    const { data: clients, error: clientsError } = await supabase.from('data_client').select('*').limit(5000);
    if (clientsError) throw clientsError;
    const client = (clients || []).find(row =>
      clientSlug(`${row.nama_cpp || ''}_${row.nama_cpw || ''}`) === requestedSlug ||
      clientSlug(row.nama_cpp) === requestedSlug ||
      clientSlug(row.nama_cpw) === requestedSlug
    );
    if (!client) return res.status(404).json({ error: 'Data client tidak ditemukan.' });
    const [{ data: category, error: categoryError }, { data: files, error: filesError },
      { data: progress, error: progressError }, { data: invoicePayment, error: invoicePaymentError }] = await Promise.all([
      supabase.from('data_category').select('*').eq('no', client.no).maybeSingle(),
      supabase.from('data_data').select('*').eq('no', client.no).maybeSingle(),
      supabase.from('data_progress').select('*').eq('no', client.no).maybeSingle(),
      supabase.from('data_invoice_payment').select('*').eq('no', client.no).maybeSingle()
    ]);
    if (categoryError) throw categoryError;
    if (filesError) throw filesError;
    if (progressError) throw progressError;
    if (invoicePaymentError) throw invoicePaymentError;
    const categoryFields = ['wedding','prewedding','engagement','siraman','wisuda','maternity','produk','event'];
    const categoryValues = Object.fromEntries(categoryFields.map(field => [field, category?.[field] ?? null]));
    const sections = [
      { title: 'Kategori', values: categoryValues },
      { title: 'Data Soft File', values: files },
      { title: 'Progress', values: progress },
      { title: 'Invoice & Payment', values: invoicePayment }
    ];
    res.render('client-template', {
      title: [client.nama_cpp, client.nama_cpw].filter(Boolean).join(' ') || 'Client',
      client,
      sections
    });
  } catch (error) { next(error); }
});
app.use(requireAuth);

app.get('/', (req, res) => res.render('dashboard', { user: req.user, activePage: 'dashboard' }));
app.get('/chats', (req, res) => res.render('chats', { user: req.user, activePage: 'chats' }));
app.get('/clients', (req, res) => res.render('clients', { user: req.user, activePage: 'clients', pageType: 'deal' }));
app.get('/pitching/clients', (req, res) => res.render('clients', { user: req.user, activePage: 'pitching', pageType: 'pitching' }));
app.get('/clients/album', (req, res) => res.render('client-data-list', { user: req.user, activePage: 'album', title: 'Status Output', description: 'Pantau status pengerjaan album dan output client.', listType: 'album' }));
app.get('/clients/soft-files', (req, res) => res.render('client-data-list', { user: req.user, activePage: 'soft-files', title: 'Data Soft File', description: 'Rekap data soft file client berdasarkan kategori layanan.', listType: 'soft-files' }));
app.get('/progress/album', (req, res) => res.render('client-data-list', { user: req.user, activePage: 'progress-album', title: 'Progress Album', description: 'Pantau dan perbarui progress album client.', listType: 'progress-album' }));
app.get('/progress/video', (req, res) => res.render('client-data-list', { user: req.user, activePage: 'progress-video', title: 'Progress Video', description: 'Pantau dan perbarui progress video client.', listType: 'progress-video' }));
app.get('/progress/cetakan', (req, res) => res.render('client-data-list', { user: req.user, activePage: 'progress-cetakan', title: 'Progress Percetakan', description: 'Pantau dan perbarui progress pembesaran client.', listType: 'progress-cetakan' }));
app.get('/finance/invoice', (req, res) => res.render('invoice', { user: req.user, activePage: 'finance-invoice' }));
app.get('/finance/client-payment', (req, res) => res.render('client-data-placeholder', { user: req.user, activePage: 'finance-payment', title: 'Client Payment', description: 'Pantau pembayaran yang diterima dari client.' }));
app.get('/whatsapp-connect', (req, res) => res.render('connect', { user: req.user, activePage: 'whatsapp' }));
app.get('/settings', (req, res) => res.render('settings', { user: req.user, activePage: 'settings' }));
app.use('/api/dashboard', dashboardRoutes);
app.use('/api', conversationRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/webhook', webhookRoutes);

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  res.status(500).json({ error: config.nodeEnv === 'production' ? 'Terjadi kesalahan pada server.' : error.message });
});

app.listen(config.port, () => console.info(`Dashboard running at http://localhost:${config.port}`));
void seedAdmin().catch(error => console.error('Admin initialization failed:', error.message));
void initializeChatbot().catch(error => console.error('Chatbot initialization failed:', error.message));
void whatsapp.start().catch(error => console.error('WhatsApp startup failed:', error.message));
