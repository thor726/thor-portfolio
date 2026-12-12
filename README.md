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
