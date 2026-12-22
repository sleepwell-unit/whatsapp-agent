# WhatsApp Lead Desk

Dashboard Node.js/Express untuk mengelola percakapan WhatsApp personal melalui Baileys, menyimpan data di Supabase, dan mengakses dashboard melalui login admin.

## Kebutuhan

- Node.js 20 LTS atau lebih baru
- Proyek Supabase
- WhatsApp di ponsel untuk pairing QR

## Setup lokal

1. Buat proyek Supabase, buka SQL Editor, lalu jalankan seluruh isi `database/schema.sql`.
2. Salin `.env.example` menjadi `.env`. Isi `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` dari Connect / Settings → API Keys. Proyek yang masih memakai key lama dapat mengisi `SUPABASE_SERVICE_ROLE_KEY`. Keduanya hanya boleh disimpan di server.
3. Ganti `JWT_SECRET` dengan nilai acak panjang dan ganti password admin sebelum startup pertama. Baris admin hanya di-seed bila tabel `users` kosong.
4. Instal dan jalankan:

   ```bash
   npm install
   npm start
   ```

5. Buka `http://localhost:3000/login`, masuk dengan `ADMIN_USERNAME` atau `ADMIN_EMAIL` dan `ADMIN_PASSWORD`, lalu buka halaman WhatsApp untuk memindai QR.

Pesan masuk hanya menyimpan teks (termasuk caption media). Pesan personal diproses; grup, status/broadcast, pesan keluar, dan payload tanpa teks dilewati. Kata kunci pricelist ditandai otomatis.

## Deployment VPS dengan PM2

```bash
git clone <URL-REPOSITORY> whatsapp-lead-dashboard
cd whatsapp-lead-dashboard
npm ci
cp .env.example .env
nano .env
npm install --global pm2
pm2 start src/server.js --name whatsapp-lead-dashboard
pm2 save
pm2 startup
```

Gunakan reverse proxy HTTPS (misalnya Nginx + Let's Encrypt) ke port aplikasi. Setelah HTTPS aktif, set `NODE_ENV=production`, `COOKIE_SECURE=true`, dan sesuaikan `TRUST_PROXY=1` bila proxy berada satu hop di depan. Pastikan folder kerja dan `auth_info_baileys/` berada pada disk persisten, batasi izin file `.env`, dan jangan jalankan lebih dari satu instance karena satu sesi Baileys hanya boleh dipakai oleh satu proses.

Perintah operasional: `pm2 logs whatsapp-lead-dashboard`, `pm2 restart whatsapp-lead-dashboard`, `pm2 stop whatsapp-lead-dashboard`.


## Endpoint utama

- `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/dashboard/summary`
- `GET /api/chats?search=...` (opsional `since` ISO timestamp)
- `GET /api/clients` (rekap percakapan berstatus `deal`)
- `PATCH /api/conversations/:id/status`
- `GET /api/whatsapp/status`, `POST /api/whatsapp/logout`
- `POST /webhook/whatsapp` (endpoint internal; tetap memerlukan login admin)

Semua halaman dashboard dan API selain login dilindungi cookie JWT `httpOnly`, `sameSite=strict`; sesi kedaluwarsa setelah 8 jam. Karena cookie autentikasi menjaga browser tetap login, gunakan HTTPS untuk VPS. Endpoint internal webhook ini ditujukan untuk pemanggilan dari browser admin; jangan membuka kredensial service role ke klien.

## Struktur

```text
database/schema.sql
src/
  config.js
  middleware/auth.js
  routes/{auth,dashboard,conversations,whatsapp}.js
  services/{baileys,supabase}.js
  server.js
  public/{app.css,login.js,dashboard.js,chats.js,connect.js}
  views/{login,dashboard,chats,clients,connect}.ejs
  views/partials/{head,nav}.ejs
```

Baileys menggunakan `useMultiFileAuthState` agar pairing tersimpan antar restart. Dokumentasi Baileys memberi catatan bahwa helper berbasis file tersebut cocok untuk contoh dan penggunaan sederhana, sementara deployment produksi berskala besar sebaiknya memakai auth state store yang dirancang khusus.

## Chatbot Live Chats

Chatbot tersedia pada halaman `/chats` dan nonaktif secara default. Aktifkan lewat tombol **Aktifkan chatbot** setelah memastikan tabel `jawaban_template` berisi template. Kolom yang dipakai adalah `Konteks`, `Jawaban`, dan `Jenis FAQ`. Chatbot hanya mengirim jawaban yang cocok dengan referensi; pertanyaan yang tidak cocok diarahkan ke `https://wa.me/6281229442279`. Pengaturan aktif/nonaktif disimpan lokal di `.app-data/chatbot.json`.

Status percakapan otomatis berubah dari `new` atau `pricelist` menjadi `ongoing` setelah terdeteksi tiga pertanyaan masuk. Status `booked`, `deal`, dan `completed` tidak diubah oleh aturan ini.

Untuk mode AI, isi `OPENAI_API_KEY` di `.env`. `OPENAI_MODEL` dapat diubah; default-nya `gpt-6-luna`. Setelah mengubah `.env`, restart server. API key hanya digunakan di backend. Tanpa API key, chatbot tetap memakai pencocokan template yang ketat.
