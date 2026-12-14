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
["project", "sistem", "github", "catatan"].forEach((id) =>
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
  const warna = ["#e4def5", "#c4b5fd", "#8b5cf6", "#6d28d9", "#3b0764"];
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
        `<text x="${minggu * langkah}" y="14" fill="#5f5875" font-size="12">` +
        t.toLocaleDateString("id-ID", { month: "short", timeZone: "UTC" }) +
        `</text>`;
    }
    kotak += `<rect x="${minggu * langkah}" y="${atas + hari * langkah}" width="${sel}" height="${sel}" rx="3" fill="${warna[l]}"><title>${tgl.format(t)}</title></rect>`;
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
<div class="legend"><span>Sedikit</span>${[
        "#e4def5",
        "#c4b5fd",
        "#8b5cf6",
        "#6d28d9",
        "#3b0764",
      ]
        .map((c) => `<i style="background:${c}"></i>`)
        .join("")}<span>Banyak</span>
<span style="margin-left:auto">${aktif} hari dengan kontribusi · data diambil ${kapan(d.fetchedAt)}</span></div>`;
    const grafikEl = $(".graph");
    grafikEl.scrollLeft = grafikEl.scrollWidth;
    $("#gh-repos").innerHTML = `<h3 class="mid">Repositori pilihan</h3>
<p class="mut">Beberapa repositori publik. Daftar lengkap tersedia di profil GitHub.</p>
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
        `<h3 class="mid">Aktivitas publik terakhir</h3>
<p class="mut">Data berasal dari aktivitas publik GitHub dan dapat muncul dengan jeda.</p>
<div class="panel" style="margin-top:18px"><ul class="acts">${d.activity
          .map(
            (e) =>
              `<li><span><strong>${esc(e.kind)}</strong> / ${esc(e.repo)}</span><time datetime="${esc(e.at)}">${kapan(e.at)}</time></li>`,
          )
          .join("")}</ul></div>`;
  })
  .catch(() => {
    $("#gh-status").innerHTML =
      `Data GitHub sedang tidak dapat diambil. Profil tetap dapat dibuka di
<a href="https://github.com/thor726">github.com/thor726</a>.`;
  });
