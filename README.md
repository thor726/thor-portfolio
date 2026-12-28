# thor-portfolio

Portofolio thor: ThorHub LLM dan Thor Agent sebagai project utama, didukung CHRONOS, Thor Market, Thor Cloud, dan GitHub.

**Live:** https://me.thoragent.web.id

## Struktur

    frontend/
      index.html        isi halaman
      404.html          halaman tidak ditemukan
      robots.txt
      sitemap.xml
      manifest.webmanifest
      feed.xml          catatan
      css/style.css     semua tampilan
      js/main.js        data GitHub, status, dan navigasi aktif
      js/tema.js        tema terang dan gelap
      assets/images/    tangkapan layar publik, favicon, dan gambar OG
    backend/
      Cargo.toml
      src/main.rs      satu file Rust tanpa crate tambahan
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

Butuh Rust dan curl sistem. Tidak ada crate tambahan.

    cd backend && cargo build --release && cd ..
    ./backend/target/release/thor-portfolio

Port bawaan 3000 di 127.0.0.1, bisa diganti lewat environment:

    PORT=8080 HOST=127.0.0.1 ./backend/target/release/thor-portfolio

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

Backend-nya cuma satu: Rust di backend/, satu file tanpa crate tambahan.
Frontend dan .env yang sama, HTTPS keluar lewat curl sistem.

Binary hasil build ada di backend/target/release/thor-portfolio.
Folder target tidak masuk git.
