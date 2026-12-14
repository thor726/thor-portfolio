# thor-portfolio

Portofolio thor: project web, bot Discord, ThorHub LLM, Thor Market, Thor Cloud, dan GitHub.

## Struktur

    frontend/
      index.html        isi halaman
      404.html          halaman tidak ditemukan
      robots.txt
      sitemap.xml
      css/style.css     semua tampilan
      js/main.js        data GitHub, status, dan navigasi aktif
      assets/images/    tangkapan layar publik, favicon, dan gambar OG
    backend/
      server.js         titik masuk dan rute
      config.js         konfigurasi dari .env
      lib/cache.js      cache memori satu pengambilan
      lib/static.js     file statis, header keamanan, dan 404
      services/github.js
      services/status.js
    .env.example

Tanpa framework dan tanpa dependency. Tangkapan layar yang dipakai
hanya halaman publik CHRONOS, ThorHub LLM, dan Thor Market.

Data GitHub diambil tanpa token dari halaman kontribusi publik dan API
publik, disimpan lima menit, satu pengambilan untuk semua pengunjung,
dan data lama tetap disajikan kalau GitHub lagi nggak bisa dihubungi.
Status yang dicek cuma alamat publik yang memang ditautkan halaman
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
CHRONOS_URL, MARKET_URL, dan LLM_URL mengatur tautan serta pemeriksaan status.
Nilai yang tidak valid diganti nilai bawaan. Teks halaman tetap di frontend.
PORT dan HOST diatur Thor Cloud. Restart layanan setelah mengubah konfigurasi.

## Backend Rust

Yang jalan sekarang backend-rust: satu file Rust tanpa crate tambahan,
frontend dan .env yang sama, HTTPS keluar lewat curl sistem. Backend
Node di backend/ sengaja tetap ada buat jalan balik.

Build-nya: masuk backend-rust, jalankan cargo build --release.
Binary-nya di target/release/thor-portfolio, folder target tidak masuk git.
