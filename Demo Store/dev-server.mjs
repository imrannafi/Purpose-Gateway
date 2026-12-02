// Local development: serves /api/* with the same Web-standard handlers Vercel
// runs, and everything else through Vite. Reads .env.local. Usage: npm run dev
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createServer as createVite } from "vite";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const PORT = Number(process.env.PORT || 5180);
const vite = await createVite({ server: { middlewareMode: true }, appType: "spa" });

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const m = url.pathname.match(/^\/api\/([a-z-]+)$/);
  if (!m) return vite.middlewares(req, res);
  const file = `./api/${m[1]}.js`;
  if (!existsSync(file)) { res.statusCode = 404; return res.end("not found"); }
  try {
    const mod = await import(pathToFileURL(file).href + `?t=${Date.now()}`);
    const handler = mod[req.method];
    if (!handler) { res.statusCode = 405; return res.end("method not allowed"); }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, {
      method: req.method, headers: req.headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await handler(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.end("internal error");
  }
}).listen(PORT, () => console.log(`Nokshi Bazaar dev server: http://localhost:${PORT}`));
