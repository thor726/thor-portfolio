# thor-portfolio

Portofolio thor: web, server, dan jaringan.

## Struktur

- `frontend/index.html` - satu file HTML dan CSS, tanpa JavaScript,
  dependency, font unduhan, atau analytics.
- `backend/server.js` - server Node tanpa dependency. Melayani folder
  frontend, endpoint `/health`, 404 untuk file yang tidak ada, dan
  menolak path di luar frontend.

## Jalankan

Butuh Node 18 atau lebih baru. Tidak ada yang perlu di-install.

    npm start

Port bawaan 3000, bisa diganti lewat environment:

    PORT=8080 npm start

Lalu buka `http://localhost:3000` dan cek `http://localhost:3000/health`.

Kode publik thor: https://github.com/thor726
