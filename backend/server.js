const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "frontend");
const port = Number(process.env.PORT || 3000);
const types = {".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".ico": "image/x-icon"};

function send(res, code, body, type = "text/plain; charset=utf-8") {
  res.writeHead(code, {"Content-Type": type, "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin"});
  res.end(body);
}

http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD")
    return send(res, 405, "Method Not Allowed");
  let url, name;
  try {
    url = new URL(req.url, "http://localhost");
    name = decodeURIComponent(url.pathname);
  } catch { return send(res, 400, "Bad Request"); }
  if (name === "/health") return send(res, 200, '{"ok":true}\n', "application/json");
  if (name === "/") name = "/index.html";
  const file = path.resolve(root, "." + name);
  if (!file.startsWith(root + path.sep)) return send(res, 403, "Forbidden");
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, "Not Found");
    send(res, 200, req.method === "HEAD" ? "" : data,
      types[path.extname(file)] || "application/octet-stream");
  });
}).listen(port, () => console.log("thor-portfolio listening on " + port));
