// Local dev server — zero dependencies. Run:  node server.mjs
// Serves the page at http://localhost:3000 and the API at /api/check.
// Reads COINGECKO_API_KEY from the environment or from a local .env file.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { checkToken } from './lib/check.mjs';

const root = dirname(fileURLToPath(import.meta.url));

// Tiny .env loader (KEY=VALUE lines) so judges can run this in two steps.
if (!process.env.COINGECKO_API_KEY && existsSync(join(root, '.env'))) {
  for (const line of readFileSync(join(root, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const port = process.env.PORT || 3000;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === '/api/check') {
    const address = (url.searchParams.get('address') || '').trim();
    if (!address) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Paste a Solana token address first.' }));
      return;
    }
    try {
      const result = await checkToken(address);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(err.status || 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message || 'Something went wrong while checking this token.' }));
    }
    return;
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const html = await readFile(join(root, 'index.html'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
}).listen(port, () => console.log(`Before You Buy running at http://localhost:${port}`));
