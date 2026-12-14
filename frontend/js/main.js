const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const tgl = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
const jam = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});
const kapan = (iso) =>
  tgl.format(new Date(iso)) + ", " + jam.format(new Date(iso)) + " WIB";

// --- tema terang/gelap, pilihan disimpan di perangkat ---
const tombolTema = $("#tombol-tema");
function lukisTema() {
  const gelap = document.documentElement.dataset.tema === "gelap";
  tombolTema?.setAttribute("aria-pressed", String(gelap));
  tombolTema?.setAttribute(
    "aria-label",
    gelap ? "Ganti ke tema terang" : "Ganti ke tema gelap",
  );
  $('meta[name="theme-color"]')?.setAttribute(
    "content",
    gelap ? "#17111f" : "#5b21b6",
  );
}
lukisTema();
tombolTema?.addEventListener("click", () => {
  const gelap = document.documentElement.dataset.tema !== "gelap";
  if (gelap) document.documentElement.dataset.tema = "gelap";
  else delete document.documentElement.dataset.tema;
  try {
    localStorage.setItem("thor-tema", gelap ? "gelap" : "terang");
  } catch {}
  lukisTema();
});

// layar muat hilang lewat CSS; ini cuma membersihkannya dari halaman
setTimeout(() => $("#muat")?.remove(), 1600);

// --- muncul saat digulir ---
// Kelas penyembunyi dipasang di sini, bukan di HTML, jadi tanpa
// JavaScript atau tanpa IntersectionObserver isi tetap terbaca.
const gerakPelan = matchMedia("(prefers-reduced-motion: reduce)").matches;
function amatiMuncul(daftar) {
  if (gerakPelan || !("IntersectionObserver" in window)) return;
  const pengamatMuncul = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        const el = e.target;
        if (e.isIntersecting) {
          el.style.transitionDelay = (el.dataset.tunda || 0) + "ms";
          el.classList.add("tampil");
          if (!el.dataset.ulangi) {
            pengamatMuncul.unobserve(el);
            setTimeout(
              () => {
                el.style.transitionDelay = "0ms";
                el.classList.add("beres");
              },
              900 + Number(el.dataset.tunda || 0),
            );
          }
        } else if (el.dataset.ulangi) {
          el.style.transitionDelay = "0ms";
          el.classList.remove("tampil");
        }
      }),
    { threshold: 0.12, rootMargin: "0px 0px -36px" },
  );
  daftar.forEach((el) => {
    el.classList.add("muncul");
    pengamatMuncul.observe(el);
  });
}
// hero naik bertahap dan hidup lagi kalau digulir kembali ke atas
[...$$(".hero-teks > *"), $(".hero-kanan")].filter(Boolean).forEach((el, i) => {
  el.dataset.tunda = i * 90;
  el.dataset.ulangi = "1";
});
$$("h2").forEach((el) => el.classList.add("dari-kiri"));
$$(".kartu").forEach((el, i) => (el.dataset.tunda = i * 110));
amatiMuncul([
  ...$$(".hero-teks > *"),
  $(".hero-kanan"),
  ...$$(
    "h2,.unggulan,.bilah-hitam,.kartu,.baris,.sistem-grid,.panel-skill," +
      ".catatan-kecil,.pengantar,#gh-panel,.catatan,.catatan-teknis,.eksperimen,.tentang-grid,.sumber,footer .dalam",
  ),
].filter(Boolean));

// --- saringan project di bilah hitam ---
$$("[data-saring]").forEach((tombol) =>
  tombol.addEventListener("click", () => {
    $$("[data-saring]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b === tombol)),
    );
    const mau = tombol.dataset.saring;
    $$("[data-kelompok]").forEach((el) => {
      el.hidden = mau !== "semua" && el.dataset.kelompok !== mau;
      if (!el.hidden) el.classList.add("tampil", "beres");
    });
    $(".grid-kartu").hidden = mau === "pribadi";
    $(".bilah-hitam").classList.toggle("sendiri", mau === "pribadi");
    $("#label-saring").textContent =
      mau === "pribadi" ? "Project pribadi" : "botdc.thormarket.site";
  }),
);

// tandai menu yang lagi dibaca
const tautan = Object.fromEntries($$("nav a").map((a) => [a.hash.slice(1), a]));
const pengamat = new IntersectionObserver(
  (es) =>
    es.forEach((e) => {
      if (!e.isIntersecting) return;
      $$("nav a").forEach((a) => a.removeAttribute("aria-current"));
      tautan[e.target.id]?.setAttribute("aria-current", "true");
    }),
  { rootMargin: "-35% 0px -55%" },
);
["tentang", "project", "sistem", "github", "catatan"].forEach((id) =>
  pengamat.observe(document.getElementById(id)),
);

// status alamat publik, dicek server dan disimpan lima menit
fetch("/api/status")
  .then((r) => r.json())
  .then((d) => {
    if (!d.ok) return;
    d.sites.forEach((s) => {
      $$(`[data-dot="${s.id}"]`).forEach((el) =>
        el.classList.add(s.online ? "on" : "off"),
      );
      $$(`[data-ringkas="${s.id}"]`).forEach(
        (el) => (el.textContent = s.online ? "online" : "belum terkonfirmasi"),
      );
      $$(`[data-cek="${s.id}"]`).forEach(
        (el) =>
          (el.textContent =
            el.tagName === "SMALL"
              ? el.textContent.split(" · ")[0] +
                " · " +
                (s.online ? "online" : "belum terkonfirmasi")
              : (s.online ? "Online, dicek " : "Belum terkonfirmasi, dicek ") +
                kapan(d.checkedAt)),
      );
    });
  })
  .catch(() => {});

function grafik(days) {
  const warna = [0,1,2,3,4].map((i)=>`var(--gh${i})`);
  const awal = new Date(days[0].d + "T00:00:00Z");
  awal.setUTCDate(awal.getUTCDate() - awal.getUTCDay());
  const sel = 13,
    jarak = 3,
    langkah = sel + jarak,
    atas = 24;
  let bulan = "",
    kotak = "",
    terakhir = -9,
    bulanLalu = -1;
  days.forEach(({ d, l }) => {
    const t = new Date(d + "T00:00:00Z");
    const minggu = Math.floor((t - awal) / (7 * 864e5)),
      hari = t.getUTCDay();
    if (t.getUTCMonth() !== bulanLalu && minggu - terakhir > 2) {
      bulanLalu = t.getUTCMonth();
      terakhir = minggu;
      bulan +=
        `<text x="${minggu * langkah}" y="14" style="fill:var(--redup)" font-size="12">` +
        t.toLocaleDateString("id-ID", { month: "short", timeZone: "UTC" }) +
        `</text>`;
    }
    kotak += `<rect x="${minggu * langkah}" y="${atas + hari * langkah}" width="${sel}" height="${sel}" rx="3" style="fill:${warna[l]}"><title>${tgl.format(t)}</title></rect>`;
  });
  const minggu =
    Math.ceil((new Date(days[days.length - 1].d) - awal) / (7 * 864e5)) + 1;
  return `<svg viewBox="0 0 ${minggu * langkah} ${atas + 7 * langkah}" aria-hidden="true">${bulan}${kotak}</svg>`;
}

fetch("/api/github")
  .then((r) => r.json())
  .then((d) => {
    if (!d.ok) throw 0;
    $("#gh-total").innerHTML =
      d.total.toLocaleString("id-ID") + "<small>kontribusi</small>";
    const aktif = d.days.filter((x) => x.l > 0).length;
    $("#gh-panel").innerHTML =
      `<p class="sr">Grafik kontribusi GitHub setahun terakhir, total ${d.total} kontribusi.</p>
<div class="graph">${grafik(d.days)}</div>
<div class="legend"><span>Sedikit</span>${[0, 1, 2, 3, 4].map((i) => `var(--gh${i})`)
        .map((c) => `<i style="background:${c}"></i>`)
        .join("")}<span>Banyak</span>
<span style="margin-left:auto">${aktif} hari dengan kontribusi · data diambil ${kapan(d.fetchedAt)}</span></div>`;
    const grafikEl = $(".graph");
    grafikEl.scrollLeft = grafikEl.scrollWidth;
    $("#gh-repos").innerHTML = `<h3 class="mid">Repositori</h3>
<div class="gh-grid">${d.repos
      .map(
        (r) => `<article class="repo">
<h4><a href="${esc(r.url)}">${esc(r.name)}</a></h4>
<p>${esc(r.description || "Tanpa deskripsi di GitHub.")}</p>
<span class="tech">${r.language ? esc(r.language) + " / " : ""}diperbarui ${tgl.format(new Date(r.updatedAt))}</span>
</article>`,
      )
      .join("")}</div>`;
    if (d.activity.length)
      $("#gh-activity").innerHTML =
        `<h3 class="mid">Aktivitas terakhir</h3>
<div class="panel" style="margin-top:18px"><ul class="acts">${d.activity
          .map(
            (e) =>
              `<li><span><strong>${esc(e.kind)}</strong> / ${esc(e.repo)}</span><time datetime="${esc(e.at)}">${kapan(e.at)}</time></li>`,
          )
          .join("")}</ul></div>`;
    amatiMuncul($$("#gh-repos > *, #gh-activity > *"));
  })
  .catch(() => {
    $("#gh-status").innerHTML =
      `Data GitHub sedang tidak dapat diambil. Profil tetap dapat dibuka di
<a href="https://github.com/thor726">github.com/thor726</a>.`;
  });
