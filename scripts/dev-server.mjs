// Local development server: serves /public with clean URLs and runs the real
// /api/*.js serverless handlers (same req/res contract as Vercel Node functions).
// Usage: node --env-file-if-exists=.env scripts/dev-server.mjs   (or `npm run dev`)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pub = path.join(root, 'public');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const candidates = [rel, rel + '.html'];
  for (const c of candidates) {
    const file = path.join(pub, path.normalize(c));
    if (!file.startsWith(pub)) break;
    try {
      if ((await stat(file)).isFile()) {
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        return res.end(await readFile(file));
      }
    } catch { /* try next */ }
  }
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(await readFile(path.join(pub, '404.html')).catch(() => 'Not found'));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/[^a-z0-9-]/gi, '');
    let fn;
    try { fn = require(path.join(root, 'api', name + '.js')); } catch { res.writeHead(404); return res.end('{"error":"Not found"}'); }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const ct = String(req.headers['content-type'] || '');
    req.body = raw && ct.includes('application/json') ? (() => { try { return JSON.parse(raw); } catch { return raw; } })() : raw;
    req.query = Object.fromEntries(url.searchParams);
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    return fn(req, res);
  }
  return serveStatic(req, res, url.pathname);
}).listen(PORT, () => console.log(`KITWRAP dev server → http://localhost:${PORT}`));
