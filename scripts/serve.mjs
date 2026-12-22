// A tiny local server for public/ that sends the same headers as Cloudflare
// Pages (public/_headers), so the strict security policy is tested locally too.
// Usage: npm start  (then open http://127.0.0.1:8791)

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// SV_ROOT: serve another copy of public/ (e.g. to compare with an older version)
const ROOT = resolve(process.env.SV_ROOT || fileURLToPath(new URL('../public', import.meta.url)));
const PORT = Number(process.env.PORT) || 8791;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

/** Parses Cloudflare's _headers format: a path pattern line, then indented "Name: value" lines. */
export function parseHeaders(text) {
  const rules = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: {} }; rules.push(cur); continue; }
    const i = line.indexOf(':');
    if (cur && i > 0) cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return rules;
}

export function headersFor(rules, path) {
  const out = {};
  for (const r of rules) {
    const re = new RegExp(`^${r.pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    if (re.test(path)) Object.assign(out, r.headers);
  }
  return out;
}

/** Starts the local server (port 0: any free port). → a promise of the http server. */
export async function startServer(port = PORT, quiet = false) {
  const rules = parseHeaders(await readFile(join(ROOT, '_headers'), 'utf8'));
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(ROOT, path));
      if (!file.startsWith(ROOT + sep) || path.includes('\0')) throw new Error('bad path');
      if (!(await stat(file)).isFile()) throw new Error('not a file');
      const headers = headersFor(rules, path);
      // plain http locally: no https upgrades here
      if (headers['Content-Security-Policy']) headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
      delete headers['Strict-Transport-Security'];
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', ...headers });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found\n');
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  if (!quiet) console.log(`salvoverse on http://127.0.0.1:${server.address().port}`);
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) await startServer();
