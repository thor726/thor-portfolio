# thor-portfolio

Portofolio saya. Satu halaman, jalan di server kecil saya sendiri.

## Isinya

- `frontend/index.html` - HTML dan CSS dalam satu file, plus JavaScript
  kecil buat menampilkan data GitHub dan status dua alamat publik.
  Tanpa framework, tanpa font unduhan, tangkapan layar halaman publik CHRONOS dan Thor Market, sisanya
  visual CSS dan SVG sendiri.
- `frontend/404.html`, `favicon.svg`, `og.png`, `robots.txt`,
  `sitemap.xml` - kelengkapan kecilnya.
- `backend/server.js` - server Node tanpa dependency. Melayani folder
  frontend, `/health`, `/api/github`, dan `/api/status`.

Data GitHub diambil tanpa token dari halaman kontribusi publik dan API
publik, disimpan lima menit, satu pengambilan untuk semua pengunjung,
dan data lama tetap disajikan kalau GitHub lagi nggak bisa dihubungi.
Status yang dicek cuma dua alamat publik yang memang ditautkan halaman
ini. Nggak ada analytics tambahan dari kode ini; kalau ada beacon di
situs live, itu suntikan Cloudflare.

## Jalankan

Butuh Node 18 atau lebih baru. Tidak ada yang perlu di-install.

    npm start

Port bawaan 3000 di 127.0.0.1, bisa diganti lewat environment:

    PORT=8080 HOST=127.0.0.1 npm start

Lalu buka `http://localhost:3000` dan cek `http://localhost:3000/health`.

Kode publik saya: https://github.com/thor726

## Konfigurasi

Salin .env.example menjadi .env, atau isi nilai yang sama lewat tab .env Thor Cloud.
SITE_URL mengatur canonical, Open Graph, robots, dan sitemap.
GITHUB_USERNAME, GITHUB_REPOS, dan CACHE_SECONDS mengatur data GitHub.
CHRONOS_URL dan MARKET_URL mengatur tautan serta pemeriksaan status.
Nilai yang tidak valid diganti nilai bawaan. Teks halaman tetap di frontend.
PORT dan HOST diatur Thor Cloud. Restart layanan setelah mengubah konfigurasi.
