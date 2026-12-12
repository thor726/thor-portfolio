const { githubUser, githubRepos } = require("../config");
const { cached } = require("../lib/cache");

// ETag disimpan supaya jawaban 304 GitHub tidak memakan kuota tanpa token
// (60 permintaan API per jam per IP; di sini maksimal 2 per 5 menit).
const etags = new Map();
async function get(url, accept) {
  const old = etags.get(url);
  const res = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: {
      "User-Agent": "thor-portfolio",
      Accept: accept,
      ...(old ? { "If-None-Match": old.etag } : {}),
    },
  });
  if (res.status === 304 && old) return old.body;
  if (!res.ok) throw new Error(url + " " + res.status);
  const body = await res.text();
  if (res.headers.get("etag"))
    etags.set(url, { etag: res.headers.get("etag"), body });
  return body;
}
const api = async (p) =>
  JSON.parse(
    await get("https://api.github.com" + p, "application/vnd.github+json"),
  );

const github = cached(async () => {
  const [html, repos, events] = await Promise.all([
    get(
      "https://github.com/users/" + githubUser + "/contributions",
      "text/html",
    ),
    api("/users/" + githubUser + "/repos?per_page=100&sort=updated"),
    api("/users/" + githubUser + "/events/public?per_page=30"),
  ]);
  const total = Number(
    (html.match(/([\d,]+)\s+contributions?\s+in the last year/) ||
      [])[1]?.replaceAll(",", ""),
  );
  const days = [
    ...new Map(
      [
        ...html.matchAll(
          /data-date="(\d{4}-\d\d-\d\d)"[^>]*data-level="([0-4])"/g,
        ),
      ].map((m) => [m[1], { d: m[1], l: Number(m[2]) }]),
    ).values(),
  ].sort((a, b) => a.d.localeCompare(b.d));
  if (!total || days.length < 300 || !Array.isArray(repos))
    throw new Error("data GitHub tidak lengkap");
  const own = repos.filter((r) => !r.fork);
  const labels = {
    PushEvent: "Push",
    IssuesEvent: "Issue",
    IssueCommentEvent: "Komentar issue",
    PullRequestEvent: "Pull request",
    ReleaseEvent: "Rilis",
  };
  const seen = new Set();
  const activity = (Array.isArray(events) ? events : [])
    .map((e) => ({
      kind:
        e.type === "CreateEvent"
          ? e.payload?.ref_type === "repository"
            ? "Repo dibuat"
            : "Branch/tag dibuat"
          : labels[e.type],
      repo: e.repo?.name?.replace(githubUser + "/", ""),
      at: e.created_at,
    }))
    .filter((e) => e.kind && own.some((r) => r.name === e.repo))
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter(
      (e) =>
        !seen.has(e.kind + e.repo + e.at.slice(0, 10)) &&
        seen.add(e.kind + e.repo + e.at.slice(0, 10)),
    )
    .slice(0, 5);
  return {
    ok: true,
    fetchedAt: new Date().toISOString(),
    total,
    days,
    activity,
    repos: githubRepos
      .map((name) => own.find((r) => r.name === name))
      .filter(Boolean)
      .map((r) => ({
        name: r.name,
        description: r.description,
        language: r.language,
        updatedAt: r.updated_at,
        url: r.html_url,
      })),
  };
});

module.exports = { github };
