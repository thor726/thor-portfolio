const { chronosUrl, llmUrl, marketUrl } = require("../config");
const { cached } = require("../lib/cache");

// Hanya alamat publik yang memang ditautkan halaman ini.
const status = cached(async () => {
  const targets = [
    ["chronos", chronosUrl],
    ["llm", llmUrl],
    ["market", marketUrl],
  ];
  const sites = await Promise.all(
    targets.map(async ([id, url]) => {
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(6000),
          headers: { "User-Agent": "thor-portfolio" },
          redirect: "follow",
        });
        await res.body?.cancel();
        return { id, online: res.ok };
      } catch {
        return { id, online: false };
      }
    }),
  );
  return { ok: true, checkedAt: new Date().toISOString(), sites };
});

module.exports = { status };
