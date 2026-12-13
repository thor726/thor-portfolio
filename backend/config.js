const path = require("path");
const root = path.join(__dirname, "..", "frontend");
try {
  process.loadEnvFile(path.join(__dirname, "..", ".env"));
} catch {}
// Konfigurasi yang wajar berubah ada di .env, teks tetap di frontend.
// Env dari Thor Cloud menang: .env lokal tidak menimpa yang sudah terisi.
const env = (k, d) => (process.env[k] || "").trim() || d;
function urlEnv(k, d) {
  try {
    const u = new URL(env(k, d));
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error(k);
    return u.href.endsWith("/") ? u.href.slice(0, -1) : u.href;
  } catch {
    console.warn(k + " tidak valid, memakai nilai bawaan");
    return d;
  }
}
const siteUrl = urlEnv("SITE_URL", "https://me.thoragent.web.id");
const chronosUrl = urlEnv("CHRONOS_URL", "https://botdc.thormarket.site");
const marketUrl = urlEnv("MARKET_URL", "https://www.thormarket.site");
const llmUrl = urlEnv("LLM_URL", "https://llm.thormarket.site");
const userInput = env("GITHUB_USERNAME", "thor726");
const githubUser = /^[A-Za-z0-9-]+$/.test(userInput) ? userInput : "thor726";
const githubRepos = env(
  "GITHUB_REPOS",
  "Thor-agent,thor-portfolio,thorhub-ui,Thor-agent-Mobile",
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const cacheInput = Number(env("CACHE_SECONDS", "300"));
const cacheMs =
  (Number.isFinite(cacheInput) && cacheInput >= 10 && cacheInput <= 3600
    ? cacheInput
    : 300) * 1000;
const render = (text) =>
  text
    .replaceAll("https://me.thoragent.web.id", siteUrl)
    .replaceAll("https://botdc.thormarket.site", chronosUrl)
    .replaceAll("https://www.thormarket.site", marketUrl)
    .replaceAll("https://llm.thormarket.site", llmUrl)
    .replaceAll("thor726", githubUser);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
module.exports = {
  root,
  siteUrl,
  chronosUrl,
  marketUrl,
  llmUrl,
  githubUser,
  githubRepos,
  cacheMs,
  render,
  port,
  host,
};
