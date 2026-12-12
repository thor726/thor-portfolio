const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "frontend");
try { process.loadEnvFile(path.join(__dirname, "..", ".env")); } catch {}
// Konfigurasi yang wajar berubah ada di .env, teks tetap di frontend.
// Env dari Thor Cloud menang: .env lokal tidak menimpa yang sudah terisi.
const env = (k, d) => (process.env[k] || "").trim() || d;
function urlEnv(k, d) {
try {
const u = new URL(env(k, d));
if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error(k);
return u.href.endsWith("/") ? u.href.slice(0, -1) : u.href;
} catch { console.warn(k + " tidak valid, memakai nilai bawaan"); return d; }
}
const siteUrl = urlEnv("SITE_URL", "https://me.thoragent.web.id");
const chronosUrl = urlEnv("CHRONOS_URL", "https://botdc.thormarket.site");
const marketUrl = urlEnv("MARKET_URL", "https://www.thormarket.site");
const userInput = env("GITHUB_USERNAME", "thor726");
const githubUser = /^[A-Za-z0-9-]+$/.test(userInput) ? userInput : "thor726";
const githubRepos = env("GITHUB_REPOS", "Thor-agent,thor-portfolio,thorhub-ui,Thor-agent-Mobile").split(",").map(s => s.trim()).filter(Boolean);
const cacheInput = Number(env("CACHE_SECONDS", "300"));
  const cacheMs = (Number.isFinite(cacheInput) && cacheInput >= 10 && cacheInput <= 3600 ? cacheInput : 300) * 1000;
  const render = text => text.replaceAll("https://me.thoragent.web.id", siteUrl).replaceAll("https://botdc.thormarket.site", chronosUrl).replaceAll("https://www.thormarket.site", marketUrl).replaceAll("thor726", githubUser);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
const types = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon"};

function send(req, res, code, body, type = "text/plain; charset=utf-8", cache = "no-cache") {
  res.writeHead(code, {"Content-Type": type, "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' " +
      "https://static.cloudflareinsights.com; style-src 'unsafe-inline'; img-src 'self' data:; " +
      "connect-src 'self' https://cloudflareinsights.com; base-uri 'self'; " +
      "form-action 'self'; frame-ancestors 'none'"});
  res.end(req.method === "HEAD" ? "" : body);
}
const json = (req, res, code, value) =>
  send(req, res, code, JSON.stringify(value) + "\n", types[".json"]);

// Satu cache di memori per sumber: segar 5 menit, satu pengambilan berjalan
// untuk semua pengunjung, dan data lama tetap disajikan bila sumber gagal.
function cached(load) {
  let value = null, at = 0, failedAt = 0, flight = null;
  return () => {
    if (value && Date.now() - at < cacheMs) return Promise.resolve(value);
    if (Date.now() - failedAt < 60e3) return Promise.resolve(value);
    flight ||= load().then(v => { value = v; at = Date.now(); return v; })
      .catch(() => { failedAt = Date.now(); return value; })
      .finally(() => flight = null);
    return flight;
  };
}

// ETag disimpan supaya jawaban 304 GitHub tidak memakan kuota tanpa token
// (60 permintaan API per jam per IP; di sini maksimal 2 per 5 menit).
const etags = new Map();
async function get(url, accept) {
  const old = etags.get(url);
  const res = await fetch(url, {signal: AbortSignal.timeout(6000), headers: {
    "User-Agent": "thor-portfolio", Accept: accept,
    ...(old ? {"If-None-Match": old.etag} : {})}});
  if (res.status === 304 && old) return old.body;
  if (!res.ok) throw new Error(url + " " + res.status);
  const body = await res.text();
  if (res.headers.get("etag")) etags.set(url, {etag: res.headers.get("etag"), body});
  return body;
}
const api = async p => JSON.parse(await get("https://api.github.com" + p,
  "application/vnd.github+json"));

const github = cached(async () => {
  const [html, repos, events] = await Promise.all([
    get("https://github.com/users/" + githubUser + "/contributions", "text/html"),
    api("/users/" + githubUser + "/repos?per_page=100&sort=updated"),
    api("/users/" + githubUser + "/events/public?per_page=30")]);
  const total = Number((html.match(/([\d,]+)\s+contributions?\s+in the last year/) || [])[1]
    ?.replaceAll(",", ""));
  const days = [...new Map([...html.matchAll(
    /data-date="(\d{4}-\d\d-\d\d)"[^>]*data-level="([0-4])"/g)]
    .map(m => [m[1], {d: m[1], l: Number(m[2])}])).values()]
    .sort((a, b) => a.d.localeCompare(b.d));
  if (!total || days.length < 300 || !Array.isArray(repos)) throw new Error("data GitHub tidak lengkap");
  const own = repos.filter(r => !r.fork);
  const labels = {PushEvent: "Push", IssuesEvent: "Issue",
    IssueCommentEvent: "Komentar issue", PullRequestEvent: "Pull request", ReleaseEvent: "Rilis"};
  const seen = new Set();
  const activity = (Array.isArray(events) ? events : [])
    .map(e => ({kind: e.type === "CreateEvent"
        ? (e.payload?.ref_type === "repository" ? "Repo dibuat" : "Branch/tag dibuat")
        : labels[e.type], repo: e.repo?.name?.replace(githubUser + "/", ""), at: e.created_at}))
    .filter(e => e.kind && own.some(r => r.name === e.repo))
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter(e => !seen.has(e.kind + e.repo + e.at.slice(0, 10)) &&
      seen.add(e.kind + e.repo + e.at.slice(0, 10)))
    .slice(0, 5);
  return {ok: true, fetchedAt: new Date().toISOString(), total, days, activity,
    repos: githubRepos
      .map(name => own.find(r => r.name === name)).filter(Boolean)
      .map(r => ({name: r.name, description: r.description, language: r.language,
        updatedAt: r.updated_at, url: r.html_url}))};
});

// Hanya dua alamat publik yang memang ditautkan halaman ini.
const status = cached(async () => {
  const targets = [["chronos", chronosUrl], ["market", marketUrl]];
  const sites = await Promise.all(targets.map(async ([id, url]) => {
    try {
      const res = await fetch(url, {signal: AbortSignal.timeout(6000),
        headers: {"User-Agent": "thor-portfolio"}, redirect: "follow"});
      await res.body?.cancel();
      return {id, online: res.ok};
    } catch { return {id, online: false}; }
  }));
  return {ok: true, checkedAt: new Date().toISOString(), sites};
});

http.createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD")
    return send(req, res, 405, "Method Not Allowed");
  let name;
  try { name = decodeURIComponent(new URL(req.url, "http://localhost").pathname); }
  catch { return send(req, res, 400, "Bad Request"); }
  if (name.includes("\0")) return send(req, res, 400, "Bad Request");
  if (name === "/health") return json(req, res, 200, {ok: true});
  if (name === "/api/github") return json(req, res, 200, await github() || {ok: false});
  if (name === "/api/status") return json(req, res, 200, await status() || {ok: false});
  if (name === "/") name = "/index.html";
  const file = path.resolve(root, "." + name);
  if (!file.startsWith(root + path.sep)) return send(req, res, 403, "Forbidden");
  fs.readFile(file, (err, data) => {
    if (!err) return send(req, res, 200, [".html", ".txt", ".xml"].includes(path.extname(file)) ? render(data.toString()) : data, types[path.extname(file)] ||
      "application/octet-stream",
      /\.(png|jpg|svg|ico)$/.test(file) ? "public, max-age=86400" : "no-cache");
    fs.readFile(path.join(root, "404.html"), (e2, page) =>
      send(req, res, 404, e2 ? "Not Found" : render(page.toString()), e2 ? undefined : types[".html"]));
  });
}).listen(port, host, () => console.log("thor-portfolio listening on " + host + ":" + port));
