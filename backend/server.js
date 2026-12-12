const http = require("http");
const { port, host } = require("./config");
const { send, json, serveStatic } = require("./lib/static");
const { github } = require("./services/github");
const { status } = require("./services/status");

http
  .createServer(async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD")
      return send(req, res, 405, "Method Not Allowed");
    let name;
    try {
      name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      return send(req, res, 400, "Bad Request");
    }
    if (name.includes("\0")) return send(req, res, 400, "Bad Request");
    if (name === "/health") return json(req, res, 200, { ok: true });
    if (name === "/api/github")
      return json(req, res, 200, (await github()) || { ok: false });
    if (name === "/api/status")
      return json(req, res, 200, (await status()) || { ok: false });
    serveStatic(req, res, name);
  })
  .listen(port, host, () =>
    console.log("thor-portfolio listening on " + host + ":" + port),
  );
