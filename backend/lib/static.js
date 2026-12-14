const fs = require("fs"),
  path = require("path");
const { root, render } = require("../config");

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function send(
  req,
  res,
  code,
  body,
  type = "text/plain; charset=utf-8",
  cache = "no-cache",
) {
  res.writeHead(code, {
    "Content-Type": type,
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' " +
      "https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
      "connect-src 'self' https://cloudflareinsights.com; base-uri 'self'; " +
      "form-action 'self'; frame-ancestors 'none'",
  });
  res.end(req.method === "HEAD" ? "" : body);
}
const json = (req, res, code, value) =>
  send(req, res, code, JSON.stringify(value) + "\n", types[".json"]);

function serveStatic(req, res, name) {
  if (name === "/") name = "/index.html";
  const file = path.resolve(root, "." + name);
  if (!file.startsWith(root + path.sep))
    return send(req, res, 403, "Forbidden");
  fs.readFile(file, (err, data) => {
    if (!err)
      return send(
        req,
        res,
        200,
        [".html", ".txt", ".xml"].includes(path.extname(file))
          ? render(data.toString())
          : data,
        types[path.extname(file)] || "application/octet-stream",
        /\.(png|jpg|svg|ico)$/.test(file)
          ? "public, max-age=86400"
          : /\.(css|js)$/.test(file)
            ? "public, max-age=3600"
            : "no-cache",
      );
    fs.readFile(path.join(root, "404.html"), (e2, page) =>
      send(
        req,
        res,
        404,
        e2 ? "Not Found" : render(page.toString()),
        e2 ? undefined : types[".html"],
      ),
    );
  });
}
module.exports = { send, json, serveStatic };
