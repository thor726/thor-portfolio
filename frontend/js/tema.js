// Tema tersimpan dibaca sebelum CSS, supaya halaman tidak berkedip.
try {
  if (localStorage.getItem("thor-tema") === "gelap")
    document.documentElement.dataset.tema = "gelap";
} catch {}
